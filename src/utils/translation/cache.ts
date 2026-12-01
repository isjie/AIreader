/**
 * 翻译缓存策略。
 *
 * 缓存只保存"确实发生了变化"的译文。早期版本在翻译失败或自动检测误判时
 * 把原文当成译文写进缓存，导致这些段落之后再也不会被翻译。
 * 这里统一处理读取时的历史脏数据清理与写入时的防护。
 */
export type TranslationCache = Record<string, Record<string, string>>;

/** 读取缓存；命中"原文=译文"的脏数据时顺手清除并返回未命中。 */
export const readCachedTranslation = (
  cache: TranslationCache,
  language: string,
  source: string
): string | undefined => {
  const bucket = cache[language];
  if (!bucket) return undefined;
  const cached = bucket[source];
  if (cached === undefined) return undefined;
  if (cached === source) {
    delete bucket[source];
    return undefined;
  }
  return cached;
};

/** 只缓存真实译文；空串或与原文相同的"译文"一律不落盘。 */
export const writeCachedTranslation = (
  cache: TranslationCache,
  language: string,
  source: string,
  translated: string
): void => {
  if (!translated || translated === source) return;
  const bucket = cache[language] || (cache[language] = {});
  bucket[source] = translated;
};
