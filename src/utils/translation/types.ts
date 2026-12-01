/**
 * 翻译服务的公共契约。
 *
 * 这一层只描述"翻译"本身：输入文本数组与语言代码，输出结果数组或结构化错误。
 * 刻意不依赖 React、Zustand、i18n 或具体 HTTP 库，使翻译逻辑可以独立测试与复用。
 */

/** 翻译所需的最小 HTTP 依赖。axios 原生满足该接口，测试时可注入 mock。 */
export interface TranslationHttpClient {
  post(
    url: string,
    data: unknown,
    config?: Record<string, unknown>
  ): Promise<{ status: number; data: unknown }>;
}

export type TranslationErrorCode =
  | "network"
  | "http-status"
  | "malformed-response"
  | "empty-input";

export interface TranslationError {
  code: TranslationErrorCode;
  message: string;
  cause?: unknown;
}

/** 判别联合：调用方必须显式处理失败分支，错误不会被静默吞掉。 */
export type TranslationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: TranslationError };

export interface TranslationProvider {
  readonly id: string;
  translate(
    texts: string[],
    from: string,
    to: string
  ): Promise<TranslationResult<string[]>>;
}
