/**
 * 阅读器云端能力适配层（本地版）。
 *
 * AIreader 是不连接任何云端账号体系的本地阅读器。原先这些函数会实例化
 * ReaderRequest 请求官方云 API，账号体系移除后必然失败。本地版统一返回
 * UNAVAILABLE 响应，不再发起网络请求，也不再在调用方静默吞错。
 *
 * 返回值形状与云端响应保持一致（code / data / msg），使既有调用方的
 * 错误分支无需修改即可正确降级；code 固定为 503，msg 说明原因。
 *
 * 全文翻译不属于云端能力，已迁移到 src/utils/translation/ 服务层。
 */
const UNAVAILABLE_CODE = 503;
const UNAVAILABLE_MSG = "Unavailable in the local build";

// data 用宽松类型以兼容既有调用方对云端响应形状的访问（运行时为 null，
// 各调用方的 `res && res.data && ...` 判断会自然走降级分支）。
const unavailable = (): {
  code: number;
  msg: string;
  data: any;
  done?: boolean;
} => ({
  code: UNAVAILABLE_CODE,
  msg: UNAVAILABLE_MSG,
  data: null,
});

// 保留导出以兼容既有调用方（账号重置流程）；本地版没有可重置的云连接。
export const resetReaderRequest = () => {};

export const getTransStream = async (
  _text: string,
  _from: string,
  _to: string,
  _onMessage: (result) => void
) => unavailable();

export const getAnswerStream = async (
  _text: string,
  _question: string,
  _history: any[],
  _mode: string,
  _onMessage: (result) => void
) => unavailable();

export const getDictionaryStream = async (
  _word: string,
  _from: string,
  _to: string,
  _sentence: string,
  _isFullAnalysis: boolean,
  _onMessage: (result) => void
) => ({ ...unavailable(), done: true });

export const getDictionary = async (
  _word: string,
  _from: string,
  _to: string
) => unavailable();

export const getDictText = async (
  _word: string,
  _from: string,
  _to: string
): Promise<string> => "";

export const getOcrResult = async (_imageBase64: string) => unavailable();

export const getOcrResultV2 = async (_file: any) => unavailable();

export const getTTSAudio = async (
  _text: string,
  _language: string,
  _voice: string,
  _speed: number,
  _pitch: number,
  _isFirst: boolean
) => unavailable();

export const getWordDefinitions = async (
  _texts: string[],
  _level: string,
  _lang: string
) => unavailable();

export const getBookMetadata = async (
  _name: string,
  _author: string
) => unavailable();

export const analyzeBookTitle = async (_title: string) => unavailable();

export const getSplitSentence = async (
  _texts: { text: string; index: number }[]
) => unavailable();

export const detectLanguage = async (_text: string) => unavailable();
