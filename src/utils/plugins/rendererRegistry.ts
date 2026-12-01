import type {
  DictionaryPlugin,
  OCRPlugin,
  TranslatePlugin,
} from "./types";
import { translate as microsoftFreeTranslate } from "./renderer/translation/microsoftFreeTranslate";
import { getDictText as wikipediaDictText } from "./renderer/dictionary/wikipediaDict";
import { getDictText as dictionaryapiDictText } from "./renderer/dictionary/dictionaryapiDict";
import { getDictText as wiktionaryDictText } from "./renderer/dictionary/wiktionaryDict";
import { getDictText as cambridgeEmbedDictText } from "./renderer/dictionary/cambridgeEmbedDict";
import { getDictText as youdaoEmbedDictText } from "./renderer/dictionary/youdaoEmbedDict";
import { getDictText as bingEmbedDictText } from "./renderer/dictionary/bingEmbedDict";
import { getDictText as eudicEmbedDictText } from "./renderer/dictionary/eudicEmbedDict";
import { getDictText as esdictEmbedDictText } from "./renderer/dictionary/esdictEmbedDict";
import { getDictText as frdicEmbedDictText } from "./renderer/dictionary/frdicEmbedDict";
import { getDictText as godicEmbedDictText } from "./renderer/dictionary/godicEmbedDict";
import { getDictText as merriamWebsterEmbedDictText } from "./renderer/dictionary/merriamWebsterEmbedDict";
import { getDictText as baiduEmbedDictText } from "./renderer/dictionary/baiduEmbedDict";
import { getDictText as googleEmbedDictText } from "./renderer/dictionary/googleEmbedDict";
import { getDictText as jishoEmbedDictText } from "./renderer/dictionary/jishoEmbedDict";
import { getDictText as collinsEmbedDictText } from "./renderer/dictionary/collinsEmbedDict";
import { getDictText as cuteslatorEmbedDictText } from "./renderer/dictionary/cuteslatorEmbedDict";
import { getDictText as hanyuguoxueEmbedDictText } from "./renderer/dictionary/hanyuguoxueEmbedDict";
import { getDictText as zdicEmbedDictText } from "./renderer/dictionary/zdicEmbedDict";
import { getDictText as cedictEmbedDictText } from "./renderer/dictionary/cedictEmbedDict";
import { getDictText as weblioEmbedDictText } from "./renderer/dictionary/weblioEmbedDict";
import { getDictText as openrussianEmbedDictText } from "./renderer/dictionary/openrussianEmbedDict";
import { recognize as baiduOcrGeneral } from "./renderer/ocr/baiduOcrGeneral";
import { recognize as baiduOcrAccurate } from "./renderer/ocr/baiduOcrAccurate";
import { recognize as tencentOcrGeneral } from "./renderer/ocr/tencentOcrGeneral";
import { recognize as tencentOcrAccurate } from "./renderer/ocr/tencentOcrAccurate";
import { recognize as aliyunOcrAllText } from "./renderer/ocr/aliyunOcrAllText";
import { recognize as aliyunOcrGeneral } from "./renderer/ocr/aliyunOcrGeneral";
import { recognize as aliyunOcrAdvanced } from "./renderer/ocr/aliyunOcrAdvanced";
import { recognize as aliyunQwenOcr } from "./renderer/ocr/aliyunQwenOcr";
import { recognize as amazonTextract } from "./renderer/ocr/amazonTextract";
import { recognize as googleCloudVision } from "./renderer/ocr/googleCloudVision";
import { recognize as googleDocumentAi } from "./renderer/ocr/googleDocumentAi";
import { recognize as azureDocumentIntelligence } from "./renderer/ocr/azureDocumentIntelligence";
import { recognize as azureComputerVisionOcr } from "./renderer/ocr/azureComputerVisionOcr";
import { recognize as openaiCompatibleOcr } from "./renderer/ocr/openaiCompatibleOcr";
import { recognize as ocrSpace } from "./renderer/ocr/ocrSpace";

const translations: Partial<Record<string, TranslatePlugin>> = {
  "microsoft-free-translate-plugin": microsoftFreeTranslate,
};

const dictionaries: Partial<Record<string, DictionaryPlugin>> = {
  "wikipedia-dict-plugin": wikipediaDictText,
  "dictionaryapi-dict-plugin": dictionaryapiDictText,
  "wiktionary-dict-plugin": wiktionaryDictText,
  "cambridge-embed-dict-plugin": cambridgeEmbedDictText,
  "youdao-embed-dict-plugin": youdaoEmbedDictText,
  "bing-embed-dict-plugin": bingEmbedDictText,
  "eudic-embed-dict-plugin": eudicEmbedDictText,
  "esdict-embed-dict-plugin": esdictEmbedDictText,
  "frdic-embed-dict-plugin": frdicEmbedDictText,
  "godic-embed-dict-plugin": godicEmbedDictText,
  "merriam-webster-embed-dict-plugin": merriamWebsterEmbedDictText,
  "baidu-embed-dict-plugin": baiduEmbedDictText,
  "google-embed-dict-plugin": googleEmbedDictText,
  "jisho-embed-dict-plugin": jishoEmbedDictText,
  "collins-embed-dict-plugin": collinsEmbedDictText,
  "cuteslator-embed-dict-plugin": cuteslatorEmbedDictText,
  "hanyuguoxue-embed-dict-plugin": hanyuguoxueEmbedDictText,
  "zdic-embed-dict-plugin": zdicEmbedDictText,
  "cedict-embed-dict-plugin": cedictEmbedDictText,
  "weblio-embed-dict-plugin": weblioEmbedDictText,
  "openrussian-embed-dict-plugin": openrussianEmbedDictText,
};

const ocrPlugins: Partial<Record<string, OCRPlugin>> = {
  "baidu-ocr-general-plugin": baiduOcrGeneral,
  "baidu-ocr-accurate-plugin": baiduOcrAccurate,
  "tencent-ocr-general-plugin": tencentOcrGeneral,
  "tencent-ocr-accurate-plugin": tencentOcrAccurate,
  "aliyun-ocr-alltext-plugin": aliyunOcrAllText,
  "aliyun-ocr-general-plugin": aliyunOcrGeneral,
  "aliyun-ocr-advanced-plugin": aliyunOcrAdvanced,
  "aliyun-qwen-ocr-plugin": aliyunQwenOcr,
  "amazon-textract-plugin": amazonTextract,
  "google-cloud-vision-plugin": googleCloudVision,
  "google-document-ai-plugin": googleDocumentAi,
  "azure-document-intelligence-plugin": azureDocumentIntelligence,
  "azure-computer-vision-ocr-plugin": azureComputerVisionOcr,
  "openai-compatible-ocr-plugin": openaiCompatibleOcr,
  "ocrspace-plugin": ocrSpace,
};

export const getBuiltinTranslation = (key: string) =>
  Object.prototype.hasOwnProperty.call(translations, key)
    ? translations[key]
    : undefined;

export const getBuiltinDictionary = (key: string) =>
  Object.prototype.hasOwnProperty.call(dictionaries, key)
    ? dictionaries[key]
    : undefined;

export const getBuiltinOcr = (key: string): OCRPlugin | undefined =>
  Object.prototype.hasOwnProperty.call(ocrPlugins, key)
    ? ocrPlugins[key]
    : undefined;
