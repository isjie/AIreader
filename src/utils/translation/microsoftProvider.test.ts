import { describe, expect, it } from "vitest";
import { MicrosoftTranslationProvider } from "./microsoftProvider";
import {
  normalizeLanguageCode,
  splitTextIntoChunks,
  detectTextLanguage,
  resolveSourceLanguage,
  AUTO_LANGUAGE,
} from "./language";
import type { TranslationHttpClient } from "./types";

const mockHttp = (
  responder: (texts: string[]) => unknown,
  onRequest?: (url: string) => void
): TranslationHttpClient => ({
  post: async (url, data) => {
    onRequest?.(url);
    return {
      status: 200,
      data: responder(data as string[]),
    };
  },
});

const echo = (texts: string[]) =>
  texts.map((text) => ({ translations: [{ text: `T(${text})` }] }));

describe("language helpers", () => {
  it("normalizes UI codes, legacy codes and display names", () => {
    expect(normalizeLanguageCode("zh-CN", false)).toBe("zh-Hans");
    expect(normalizeLanguageCode("zhCN", false)).toBe("zh-Hans");
    expect(normalizeLanguageCode("zhTW", false)).toBe("zh-Hant");
    expect(normalizeLanguageCode("en-US", false)).toBe("en");
    expect(normalizeLanguageCode(" English ", false)).toBe("en");
    expect(normalizeLanguageCode("Chinese Simplified", false)).toBe("zh-Hans");
    expect(normalizeLanguageCode("ptBR", false)).toBe("pt");
  });

  it("keeps auto detection empty for source and defaults target to Chinese", () => {
    expect(normalizeLanguageCode("auto", true)).toBe(AUTO_LANGUAGE);
    expect(normalizeLanguageCode("Automatic", true)).toBe(AUTO_LANGUAGE);
    expect(normalizeLanguageCode("", false)).toBe("zh-Hans");
  });

  it("detects the local language and resolves auto source to an explicit code", () => {
    const poem = "豪华去后行人绝，箫筝不响歌喉咽。";
    expect(detectTextLanguage(poem)).toBe("zh");
    expect(resolveSourceLanguage([poem], "Automatic")).toBe("zh-Hans");
    expect(resolveSourceLanguage(["Hello world"], "auto")).toBe("en");
    expect(resolveSourceLanguage(["こんにちは世界"], "auto")).toBe("ja");
    expect(resolveSourceLanguage([poem], "en")).toBe("en");
  });

  it("splits long text on line or space boundaries", () => {
    const chunks = splitTextIntoChunks("a\n".repeat(100), 60);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("").length).toBeGreaterThan(0);
  });
});

describe("MicrosoftTranslationProvider", () => {
  it("returns a structured error for empty input", async () => {
    const provider = new MicrosoftTranslationProvider(mockHttp(echo));
    const result = await provider.translate([], "auto", "zh-CN");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("empty-input");
  });

  it("sends a valid target code even when given a display name", async () => {
    const urls: string[] = [];
    const provider = new MicrosoftTranslationProvider(
      mockHttp(echo, (url) => urls.push(url))
    );
    const result = await provider.translate(["你好"], "Automatic", "English");
    expect(result.ok).toBe(true);
    expect(urls[0]).toContain("from=");
    expect(new URL(urls[0]).searchParams.get("to")).toBe("en");
  });

  it("sends an explicit source code for classical Chinese under auto mode", async () => {
    const urls: string[] = [];
    const provider = new MicrosoftTranslationProvider(
      mockHttp(echo, (url) => urls.push(url))
    );
    const poem = "豪华去后行人绝，箫筝不响歌喉咽。";
    const result = await provider.translate([poem], "Automatic", "en");
    expect(result.ok).toBe(true);
    expect(new URL(urls[0]).searchParams.get("from")).toBe("zh-Hans");
  });

  it("translates texts and preserves input order", async () => {
    const provider = new MicrosoftTranslationProvider(mockHttp(echo));
    const result = await provider.translate(["a", "b", "c"], "en", "zh-CN");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(["T(a)", "T(b)", "T(c)"]);
  });

  it("passes blank lines through without sending them", async () => {
    let sent: string[] = [];
    const provider = new MicrosoftTranslationProvider(
      mockHttp((texts) => {
        sent = texts;
        return echo(texts);
      })
    );
    const result = await provider.translate(["a", "", "  ", "b"], "en", "zh-CN");
    expect(result.ok).toBe(true);
    expect(sent).toEqual(["a", "b"]);
    if (result.ok) expect(result.data).toEqual(["T(a)", "", "  ", "T(b)"]);
  });

  it("splits oversized batches and keeps order across batches", async () => {
    const calls: string[][] = [];
    const provider = new MicrosoftTranslationProvider(
      mockHttp((texts) => {
        calls.push(texts);
        return echo(texts);
      })
    );
    const texts = ["x".repeat(5000), "y".repeat(5000), "z"];
    const result = await provider.translate(texts, "en", "zh-CN");
    expect(calls.length).toBe(2);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual([
        `T(${texts[0]})`,
        `T(${texts[1]})`,
        `T(${texts[2]})`,
      ]);
    }
  });

  it("reports network errors as structured results instead of throwing", async () => {
    const provider = new MicrosoftTranslationProvider({
      post: async () => {
        throw new Error("offline");
      },
    });
    const result = await provider.translate(["a"], "en", "zh-CN");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("network");
      expect(result.error.message).toBe("offline");
    }
  });

  it("reports HTTP status failures without falling back to source text", async () => {
    const provider = new MicrosoftTranslationProvider({
      post: async () => ({ status: 400, data: "" }),
    });
    const result = await provider.translate(["你好"], "auto", "English");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("http-status");
  });

  it("reports malformed responses instead of silently returning the original text", async () => {
    const brokenPayloads: unknown[] = [
      "not-an-array",
      [],
      [{ translations: [] }],
    ];
    for (const data of brokenPayloads) {
      const provider = new MicrosoftTranslationProvider({
        post: async () => ({ status: 200, data }),
      });
      const result = await provider.translate(["你好"], "auto", "en");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("malformed-response");
    }
  });
});
