/**
 * 微软免费翻译插件：仅做契约适配。
 *
 * 翻译的核心逻辑（语言归一化、分段、批量、错误分类）位于
 * src/utils/translation/，与插件框架解耦。本文件把服务的结构化结果
 * 转换为 TranslatePlugin 要求的 Promise<string>：成功返回文本，失败抛出。
 */
import type { TranslatePlugin } from "../../types";
import { MicrosoftTranslationProvider } from "../../../translation/microsoftProvider";
import { splitTextIntoChunks } from "../../../translation/language";
import type { TranslationHttpClient } from "../../../translation/types";

export const microsoftFreeTranslate: TranslatePlugin = async (
  text,
  from,
  to,
  axios
) => {
  const provider = new MicrosoftTranslationProvider(
    axios as TranslationHttpClient
  );
  const result = await provider.translate(
    splitTextIntoChunks(text),
    from,
    to
  );
  if (!result.ok) {
    throw new Error(`[${result.error.code}] ${result.error.message}`);
  }
  return result.data.join("\n");
};

// 兼容既有注册处使用的默认导出命名
export const translate = microsoftFreeTranslate;
