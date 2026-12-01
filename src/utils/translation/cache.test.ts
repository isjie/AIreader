import { describe, expect, it } from "vitest";
import {
  readCachedTranslation,
  writeCachedTranslation,
  type TranslationCache,
} from "./cache";

describe("translation cache policy", () => {
  it("stores real translations and reads them back", () => {
    const cache: TranslationCache = {};
    writeCachedTranslation(cache, "en", "你好", "Hello");
    expect(readCachedTranslation(cache, "en", "你好")).toBe("Hello");
  });

  it("treats historical source-equals-target entries as cache misses", () => {
    const cache: TranslationCache = {
      en: { "豪华去后行人绝，箫筝不响歌喉咽。": "豪华去后行人绝，箫筝不响歌喉咽。" },
    };
    const source = "豪华去后行人绝，箫筝不响歌喉咽。";
    expect(readCachedTranslation(cache, "en", source)).toBeUndefined();
    expect(cache.en[source]).toBeUndefined();
  });

  it("never persists empty or unchanged translations", () => {
    const cache: TranslationCache = {};
    writeCachedTranslation(cache, "en", "你好", "");
    writeCachedTranslation(cache, "en", "世界", "世界");
    expect(cache.en).toBeUndefined();
  });
});
