/**
 * 语言代码与文本分段的纯函数。
 *
 * 这一层收拢所有"语言描述"的差异：UI 下拉框代码（en / zhCN）、
 * 旧版本写入配置的英文显示名（English / Chinese Simplified）、
 * 标准 BCP-47 代码（zh-Hans / pt-PT）最终都归一化为翻译服务可识别的代码。
 * 逻辑与具体 provider 无关，可独立单测。
 */

/** 自动检测用空字符串表达；新端点不接受 auto 作为源语言代码。 */
export const AUTO_LANGUAGE = "";

/** 旧版 UI 配置代码与地区变体 → 微软翻译代码。 */
const LANGUAGE_CODE_ALIASES: Record<string, string> = {
  zh: "zh-Hans",
  "zh-cn": "zh-Hans",
  "zh-hans": "zh-Hans",
  "zh-sg": "zh-Hans",
  zhcn: "zh-Hans",
  "zh-tw": "zh-Hant",
  "zh-hant": "zh-Hant",
  "zh-hk": "zh-Hant",
  "zh-mo": "zh-Hant",
  zhtw: "zh-Hant",
  zhmo: "zh-Hant",
  "zh-yue": "yue",
  "en-us": "en",
  "en-gb": "en",
  "pt-br": "pt",
  ptbr: "pt",
  "pt-pt": "pt-PT",
};

/**
 * 旧版本曾把显示名直接写入配置（ConvertLangMap 的 value）。
 * 保留这张表，确保历史配置不会被当作语言代码发给服务端。
 */
const LANGUAGE_NAME_ALIASES: Record<string, string> = {
  english: "en",
  chinese: "zh-Hans",
  "chinese simplified": "zh-Hans",
  "chinese traditional": "zh-Hant",
  "chinese (literary)": "lzh",
  cantonese: "yue",
  arabic: "ar",
  amharic: "am",
  bengali: "bn",
  bulgarian: "bg",
  czech: "cs",
  danish: "da",
  dutch: "nl",
  finnish: "fi",
  french: "fr",
  german: "de",
  greek: "el",
  hindi: "hi",
  hungarian: "hu",
  indonesian: "id",
  interlingue: "ie",
  irish: "ga",
  italian: "it",
  japanese: "ja",
  korean: "ko",
  persian: "fa",
  polish: "pl",
  portuguese: "pt",
  romanian: "ro",
  russian: "ru",
  serbian: "sr",
  slovenian: "sl",
  spanish: "es",
  swedish: "sv",
  tagalog: "tl",
  tamil: "ta",
  thai: "th",
  tibetan: "bo",
  turkish: "tr",
  ukrainian: "uk",
  vietnamese: "vi",
  armenian: "hy",
};

export const normalizeLanguageCode = (
  lang: string | undefined,
  isSource: boolean
): string => {
  const raw = typeof lang === "string" ? lang.trim() : "";
  const key = raw.toLowerCase();
  if (!raw || key === "auto" || key === "automatic") {
    return isSource ? AUTO_LANGUAGE : "zh-Hans";
  }
  return LANGUAGE_CODE_ALIASES[key] || LANGUAGE_NAME_ALIASES[key] || raw;
};

/**
 * 本地粗略判断文本主语言。返回 zh / ja / ko / en。
 * 从 common.ts 迁到这里，让翻译服务不依赖 React 与工具库也能判断源语言。
 */
export const detectTextLanguage = (text: string): string => {
  const chinesePattern = /[\u4e00-\u9fff\u3000-\u303f\uf900-\ufaff]/g;
  const japanesePattern = /[\u3040-\u309f\u30a0-\u30ff]/g;
  const koreanPattern = /[\uac00-\ud7af\u1100-\u11ff]/g;

  const chineseCount = (text.match(chinesePattern) || []).length;
  const japaneseCount = (text.match(japanesePattern) || []).length;
  const koreanCount = (text.match(koreanPattern) || []).length;

  const cjkTotal = chineseCount + japaneseCount + koreanCount;
  if (text.length === 0 || cjkTotal / text.length <= 0.3) return "en";
  if (chineseCount >= japaneseCount && chineseCount >= koreanCount) return "zh";
  if (japaneseCount >= chineseCount && japaneseCount >= koreanCount) return "ja";
  return "ko";
};

/**
 * 解析源语言：用户显式选择优先；auto 时按文本本地检测。
 *
 * 微软端点对古汉语短句（如"豪华去后行人绝，箫筝不响歌喉咽。"）
 * 的自动检测会判成英文并把原文原样返回，因此 auto 必须落到一个明确代码。
 */
export const resolveSourceLanguage = (
  texts: string[],
  configured?: string
): string => {
  const explicit = normalizeLanguageCode(configured, true);
  if (explicit !== AUTO_LANGUAGE) return explicit;
  const sample = texts.join(" ").slice(0, 5000);
  if (!sample.trim()) return AUTO_LANGUAGE;
  return normalizeLanguageCode(detectTextLanguage(sample), false);
};

/** 长文本按段落/空格边界切分，避免超出端点单次请求的字数上限。 */
export const splitTextIntoChunks = (text: string, maxLen = 4000): string[] => {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > maxLen) {
    let cut = rest.lastIndexOf("\n", maxLen);
    if (cut < maxLen / 2) cut = rest.lastIndexOf(" ", maxLen);
    if (cut < maxLen / 2) cut = maxLen;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^[\r\n]+/, "");
  }
  if (rest) chunks.push(rest);
  return chunks;
};
