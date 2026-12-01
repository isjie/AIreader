/**
 * 微软 Edge 免费翻译 provider。
 *
 * 端点：edge.microsoft.com/translate/translatetext（免鉴权，请求体为字符串数组）。
 * 只负责"把文本翻成目标语言"这一件事：语言归一化、分批发、结果保序、错误分类。
 * HTTP 客户端由外部注入，因此本文件不依赖 axios 全局实例。
 */
import type {
  TranslationHttpClient,
  TranslationProvider,
  TranslationResult,
  TranslationError,
} from "./types";
import { normalizeLanguageCode, resolveSourceLanguage } from "./language";

const EDGE_TRANSLATE_URL =
  "https://edge.microsoft.com/translate/translatetext";
const EDGE_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36 Edg/113.0.1774.42";
const MAX_BATCH_LEN = 8000;

interface EdgeTranslationItem {
  translations?: { text?: string }[];
}

const classifyError = (error: unknown): TranslationError => {
  if (error && typeof error === "object" && "code" in error) {
    const candidate = error as Partial<TranslationError> & {
      response?: { status?: number };
    };
    if (candidate.code && candidate.message) {
      return {
        code: candidate.code,
        message: candidate.message,
        cause: error,
      };
    }
    const status = candidate.response?.status;
    if (typeof status === "number") {
      return {
        code: "http-status",
        message: `Microsoft translation failed: HTTP ${status}`,
        cause: error,
      };
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  return { code: "network", message, cause: error };
};

export class MicrosoftTranslationProvider implements TranslationProvider {
  readonly id = "microsoft-free-translate-plugin";

  constructor(private readonly http: TranslationHttpClient) {}

  async translate(
    texts: string[],
    from: string,
    to: string
  ): Promise<TranslationResult<string[]>> {
    if (!Array.isArray(texts) || texts.length === 0) {
      return {
        ok: false,
        error: { code: "empty-input", message: "No text to translate" },
      };
    }

    const source = resolveSourceLanguage(texts, from);
    const target = normalizeLanguageCode(to, false);
    // 按输入下标存放结果，保证返回顺序与输入严格一致。
    const results: string[] = new Array(texts.length);
    const batchTexts: string[] = [];
    const batchIndexes: number[] = [];
    let batchLen = 0;

    /** 返回 null 表示成功；有错误时返回结构化错误，由调用方转成失败结果。 */
    const flush = async (): Promise<TranslationError | null> => {
      if (batchTexts.length === 0) return null;
      const params = new URLSearchParams();
      params.set("from", source);
      params.set("to", target);
      params.set("isEnterpriseClient", "false");

      let response: { status: number; data: unknown };
      try {
        response = await this.http.post(
          `${EDGE_TRANSLATE_URL}?${params.toString()}`,
          batchTexts.slice(),
          {
            headers: {
              "Content-Type": "application/json",
              "User-Agent": EDGE_UA,
              Accept: "*/*",
            },
            timeout: 20000,
          }
        );
      } catch (error) {
        return classifyError(error);
      }

      if (response.status !== 200) {
        return {
          code: "http-status",
          message: `Microsoft translation failed: HTTP ${response.status}`,
        };
      }
      if (!Array.isArray(response.data)) {
        return {
          code: "malformed-response",
          message: "Microsoft translation returned a non-array payload",
        };
      }

      const items = response.data as EdgeTranslationItem[];
      if (items.length !== batchTexts.length) {
        return {
          code: "malformed-response",
          message: "Microsoft translation returned an unexpected item count",
        };
      }
      for (let i = 0; i < items.length; i++) {
        const piece = items[i]?.translations?.[0]?.text;
        if (typeof piece !== "string") {
          return {
            code: "malformed-response",
            message: "Microsoft translation omitted translated text",
          };
        }
        results[batchIndexes[i]] = piece;
      }
      batchTexts.length = 0;
      batchIndexes.length = 0;
      batchLen = 0;
      return null;
    };

    for (let index = 0; index < texts.length; index++) {
      const raw = texts[index];
      const value = typeof raw === "string" ? raw : String(raw ?? "");
      if (!value.trim()) {
        results[index] = value;
        continue;
      }
      if (batchLen + value.length > MAX_BATCH_LEN && batchTexts.length > 0) {
        const error = await flush();
        if (error) return { ok: false, error };
      }
      batchTexts.push(value);
      batchIndexes.push(index);
      batchLen += value.length;
    }
    const error = await flush();
    if (error) return { ok: false, error };
    return { ok: true, data: results };
  }
}
