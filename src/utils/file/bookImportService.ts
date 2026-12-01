/**
 * 单文件入库服务层。
 *
 * 从旧的 <ImportLocal> UI 组件里抽出的纯逻辑：把一个带磁盘路径的书籍
 * 文件解析成 BookModel 并写入书库。文件夹扫描（folderLibrary.syncFolderLibrary）
 * 是它唯一的调用方；程序已不再提供「导入单本图书 / 拖拽 / URL」等入口，
 * 书库的唯一来源变为用户登记的外部文件夹。
 *
 * 设计约定
 * - 不依赖任何 React 组件、store 订阅或路由导航，可被服务与脚本直接调用，
 *   也便于单测替换 window.electronAPI。
 * - 书籍身份是外部原文件路径（Book.path），不是内容 md5；md5 仅作为元数据
 *   保留（笔记导出/恢复、PDF 阅读位置迁移等链路需要）。
 * - 只负责「解析 + 入库」：不写 recentBooks（最近阅读只由真正打开阅读触发），
 *   不设置当前阅读书、不刷新书库列表（由扫描动作统一收尾），也不弹逐本
 *   成功提示。失败以抛出 Error 的方式交给调用方统计，避免旧组件静默吞错。
 * - 外部原文件存在时不把书体复制进库内，只登记元数据、封面与 book.path。
 */
import BookModel from "../../models/Book";
import JSZip from "jszip";
import toast from "react-hot-toast";
import i18n from "../../i18n";
import { isElectron } from "react-device-detect";
import * as Kookit from "../../assets/lib/kookit.min";
import { BookHelper } from "../../assets/lib/kookit.min";
import {
  CommonTool,
  ConfigService,
} from "../../assets/lib/kookit-extra-browser.min";
import {
  calculateFileMD5,
  clearComicTemp,
  getTextRules,
  isFixedLayoutBook,
  supportedFormats,
  throttle,
} from "../common";
import { analyzeBookTitle } from "../request/reader";
import { convertCajToPdf, isCajFormat } from "./cajUtil";
import { buildImportRecords, importNoteRecords } from "./import";
import BookUtil from "./bookUtil";
import CoverUtil from "./coverUtil";
import DatabaseService from "../storage/databaseService";

declare var window: any;

// 漫画封面规则与 kookit comic-book.js 保持一致：取自然排序后的第一张图片。
const COMIC_IMAGE_EXTS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".svg",
  ".bmp",
  ".tif",
  ".tiff",
  ".jfif",
  ".jpe",
  ".heic",
  ".heif",
  ".avif",
];
const getComicImageExt = (name: string) => {
  const ext = name.split(".").pop()?.toLowerCase() || "png";
  return ext === "jpg" ? "jpeg" : ext;
};

/** 只有实际存在于磁盘上的绝对路径才算可定位的外部原文件。 */
const resolveSourcePath = (file: File): string => {
  const candidate = (file as any).path;
  if (!isElectron || !candidate) return "";
  const fs = window.electronAPI?.fs;
  return fs && typeof fs.existsSync === "function" && fs.existsSync(candidate)
    ? candidate
    : "";
};

const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      if (!event.target) {
        reject(new Error("FileReader failed"));
        return;
      }
      resolve(event.target.result as ArrayBuffer);
    };
    reader.onerror = () => reject(new Error("FileReader failed"));
    reader.readAsArrayBuffer(file);
  });

/**
 * 可选的书名 AI 归一（用户自配大模型）。本地版不需要鉴权；开关关闭时
 * 直接跳过，避免文件夹批量扫描产生大量无谓请求。
 */
const analyzeBookMetadata = async (book: BookModel, bookName: string) => {
  if (
    ConfigService.getReaderConfig("isAIAnalyzeTitle") !== "yes" ||
    book.name !== bookName
  ) {
    return;
  }
  try {
    const response = await analyzeBookTitle(book.name);
    if (response && response.code === 200 && response.data?.name) {
      book.name = response.data.name;
      book.author = response.data.author || book.author;
    }
  } catch (error) {
    console.error(error, bookName);
  }
};

/** 把生成好的书籍记录落到书库；失败直接抛出，由调用方统计。 */
const persistBook = async (
  book: BookModel,
  buffer: ArrayBuffer
): Promise<BookModel> => {
  // 外部原文件是书库的唯一数据源，书文件本体不再复制到库内。
  // 只有「没有可读磁盘原文件」的产物（CAJ 转换出的 PDF、kdz 包内
  // 解出的书）才必须写入库内，否则无法打开。
  const hasReadableSource =
    isElectron &&
    !!book.path &&
    window.electronAPI.fs.existsSync(book.path);
  if (!hasReadableSource) {
    await BookUtil.addBook(book.key, book.format.toLowerCase(), buffer);
  }
  await CoverUtil.addCover(book);
  await DatabaseService.saveRecord(book, "books");
  return book;
};

/** 从文件内容生成书籍元数据并入库（CAJ / 预缓存 / 普通格式）。 */
const importSource = async (
  bookName: string,
  extension: string,
  md5: string,
  fileContent: ArrayBuffer,
  fileSize: number,
  recordPath: string
): Promise<BookModel> => {
  if (extension === "kdz") {
    return importKdzBook(bookName, fileContent);
  }

  let content = fileContent;
  let size = fileSize;
  let path = recordPath;
  try {
    if (isCajFormat(extension)) {
      toast.loading(
        i18n.t("Converting to PDF") + ": " + bookName.substring(0, 50),
        { id: "add-book" }
      );
      const reportProgress = throttle((fraction: number) => {
        toast.loading(
          i18n.t("Converting to PDF") +
            " (" +
            Math.round(fraction * 100) +
            "%)" +
            ": " +
            bookName.substring(0, 50),
          { id: "add-book" }
        );
      }, 500);
      content = await convertCajToPdf(content, reportProgress);
      // 后续链路把转换后的字节当普通 PDF 处理，原 .caj 不再被引用。
      extension = "pdf";
      size = content.byteLength;
      path = "";
    }
    const rendition = BookHelper.getRendition(
      content,
      {
        format: extension.toUpperCase(),
        readerMode: "",
        charset: "",
        animation: ConfigService.getReaderConfig("animation") || "none",
        convertChinese: ConfigService.getReaderConfig("convertChinese"),
        bookLayout: ConfigService.getReaderConfig("bookLayout"),
        textRules: getTextRules(),
        codeHighlight: ConfigService.getReaderConfig("codeHighlight") || "",
        fullTranslationMode: "no",
        textOrientation: ConfigService.getReaderConfig("textOrientation"),
        parserRegex: "",
        isDarkMode: "no",
        isMobile: "no",
        password: "",
        isScannedPDF: "no",
        isKeepPDFBackground: "no",
      },
      Kookit
    );
    const result = (await BookHelper.generateBook(
      bookName,
      extension,
      md5,
      size,
      path,
      content,
      rendition
    )) as BookModel;

    if (
      ConfigService.getReaderConfig("isPrecacheBook") === "yes" &&
      extension !== "pdf" &&
      !isFixedLayoutBook(result)
    ) {
      const cache = await rendition.preCache(content);
      if (cache !== "err" || cache) {
        await BookUtil.addBook("cache-" + result.key, "zip", cache);
      }
    }

    if (!result || !result.key) {
      throw new Error("get metadata failed");
    }
    await analyzeBookMetadata(result, bookName);
    return persistBook(result, content as ArrayBuffer);
  } catch (error) {
    console.error(error, bookName);
    throw new Error(i18n.t("Import failed") + ": " + bookName);
  }
};

/** 解析 kdz 包：解出书籍源文件走正常导入，随后导入包内笔记/高亮/生词。 */
const importKdzBook = async (
  bookName: string,
  fileContent: ArrayBuffer
): Promise<BookModel> => {
  try {
    const zip = await JSZip.loadAsync(fileContent);
    const innerEntry = Object.entries(zip.files).find(([name, file]) => {
      if (file.dir) return false;
      const innerExt = name.split(".").pop()?.toLowerCase();
      return (
        innerExt &&
        innerExt !== "kdz" &&
        supportedFormats.includes(`.${innerExt}`)
      );
    });
    if (!innerEntry) {
      throw new Error("Invalid kdz package");
    }
    const innerEntryName = innerEntry[0];
    const innerName = innerEntryName.split("/").pop() || innerEntryName;
    const innerExt = innerName.split(".").pop()?.toLowerCase() || "";
    const innerBuffer = await innerEntry[1].async("arraybuffer");
    // innerMd5 只作为 Book.md5 元数据保存，不再作为书籍身份参与查重。
    const innerMd5 = await calculateFileMD5(
      new File([innerBuffer], innerName)
    );
    if (!innerMd5) {
      throw new Error("Md5 error: " + innerName);
    }
    const innerBookName = innerName.substring(
      0,
      innerName.length - innerExt.length - 1
    );
    // 先校验包内笔记/高亮/生词数据，避免书籍已入库但数据损坏的半导入状态。
    const records = await parseKdzRecords(zip);
    // 书籍源文件在包内，磁盘上无可引用的原始路径，必须写入书库。
    const innerBook = await importSource(
      innerBookName,
      innerExt,
      innerMd5,
      innerBuffer,
      innerBuffer.byteLength,
      ""
    );
    if (records.length > 0) {
      const preparedRecords = buildImportRecords(records);
      if (!preparedRecords) {
        console.error("Invalid data in kdz package: " + bookName);
        toast.error(i18n.t("Invalid data"));
        return innerBook;
      }
      const result = await importNoteRecords(preparedRecords, {
        targetBookKey: innerBook.key,
      });
      if (result === "failed") {
        toast.error(i18n.t("Failed to import"));
        return innerBook;
      }
      const { imported, skipped } = result as {
        imported: number;
        skipped: number;
      };
      toast.success(
        i18n.t("Imported {{imported}} records, skipped {{skipped}} existing records", {
          imported,
          skipped,
        })
      );
    }
    return innerBook;
  } catch (error) {
    console.error(error, bookName);
    throw new Error(i18n.t("Import failed") + ": " + bookName);
  }
};

/** 读取 kdz 包内的 notes.json / highlights.json / words.json。 */
const parseKdzRecords = async (zip: JSZip): Promise<any[]> => {
  const jsonNames = ["notes.json", "highlights.json", "words.json"];
  const rawRecords: any[] = [];
  for (const jsonName of jsonNames) {
    const entry = zip.file(jsonName);
    if (!entry) continue;
    const content = await entry.async("string");
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) {
      throw new Error("Invalid data in kdz package: " + jsonName);
    }
    rawRecords.push(...parsed);
  }
  return rawRecords;
};

/** CBZ / CBT 漫画：只读取归档索引与首张封面图，不解压完整文件。 */
const importComicBook = async (
  file: File,
  bookName: string,
  extension: string,
  md5: string,
  sourcePath: string
): Promise<BookModel> => {
  try {
    if (!isElectron) {
      throw new Error("Comic import requires Electron");
    }
    const ipcRenderer = window.electronAPI;
    const fs = window.electronAPI.fs;
    const isZip = extension.toUpperCase() === "CBZ";
    const entryList: {
      entryPath: string;
      size: number;
      fileName: string;
    }[] = await ipcRenderer.invoke(
      isZip ? "list-zip-file" : "list-tar-file",
      { filePath: sourcePath }
    );
    const images = entryList
      .filter((entry) =>
        COMIC_IMAGE_EXTS.some((ext) =>
          entry.entryPath.toLowerCase().endsWith(ext)
        )
      )
      .sort((a, b) =>
        a.entryPath.localeCompare(b.entryPath, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      );
    if (images.length === 0) {
      throw new Error(i18n.t("No image found in archive"));
    }
    const coverEntry = images[0].entryPath;
    const extracted: string[] = await ipcRenderer.invoke(
      isZip ? "unzip-file" : "untar-file",
      { filePath: sourcePath, entries: [coverEntry] }
    );
    const extractedPath =
      Array.isArray(extracted) && extracted.length > 0 ? extracted[0] : "";
    if (!extractedPath || !fs.existsSync(extractedPath)) {
      throw new Error(i18n.t("Extract cover failed"));
    }
    const buf = fs.readFileSync(extractedPath);
    clearComicTemp();
    const cover = `data:image/${getComicImageExt(
      coverEntry
    )};base64,${CommonTool.arrayBufferToBase64(buf)}`;
    const stat = fs.statSync(sourcePath);
    const key = new Date().getTime() + "" + Math.floor(Math.random() * 1000);
    const book = new BookModel(
      key,
      bookName,
      "",
      "",
      md5,
      cover,
      extension.toUpperCase(),
      "",
      stat.size || file.size || 0,
      images.length,
      sourcePath,
      ""
    );
    await analyzeBookMetadata(book, bookName);
    return persistBook(book, new ArrayBuffer(0));
  } catch (error) {
    console.error(error, bookName);
    throw new Error(i18n.t("Import failed") + ": " + bookName);
  }
};

const handleBook = async (
  file: File,
  md5: string,
  content: ArrayBuffer
): Promise<BookModel | null> => {
  const extension = (file.name || "")
    .split(".")
    .reverse()[0]
    .toLocaleLowerCase();
  const bookName = file.name.substring(
    0,
    file.name.length - extension.length - 1
  );
  const sourcePath = resolveSourcePath(file);
  // 路径即身份：同一个磁盘文件已入库就不再新增，避免库内出现指向同一
  // 原文件的两条记录。内容相同、位于别处的另一份文件会正常入库。
  if (sourcePath) {
    const existingBook: BookModel | null = await BookUtil.getBookByPath(
      sourcePath
    );
    if (existingBook) return null;
  }
  if (
    sourcePath &&
    (extension.toUpperCase() === "CBZ" || extension.toUpperCase() === "CBT")
  ) {
    // 漫画走归档索引读取封面，不用已读入内存的文件内容。
    return importComicBook(file, bookName, extension, md5, sourcePath);
  }
  return importSource(
    bookName,
    extension,
    md5,
    content,
    file.size || content.byteLength,
    sourcePath || (file as any).path || file.name
  );
};

/**
 * 按外部原文件路径把一本书解析并入库（文件夹扫描的唯一入口）。
 *
 * 自己负责读磁盘、算 md5（仅作元数据）、解析与落库，调用方只传路径，
 * 不再需要构造 File 或注入导入回调。返回新入库的 BookModel；路径已存在
 * （重复）时返回 null，供扫描层区分「新增」与「跳过」。任何解析/入库
 * 失败都会抛出 Error，由扫描层统一统计，不再静默吞错。
 */
export const importBookFromPath = async (
  filePath: string
): Promise<BookModel | null> => {
  const fs = window.electronAPI.fs;
  const path = window.electronAPI.path;
  const raw: Uint8Array = await fs.promises.readFile(filePath);
  // 拷进一段独立的 ArrayBuffer：既是 File 的内容，也是后续解析的输入，
  // 保证同一本书只读盘一次，且类型稳定为 ArrayBuffer（而非 ArrayBufferLike）。
  const content = new Uint8Array(raw).buffer as ArrayBuffer;
  const fileName = path.basename(filePath);
  const file: any = new File([content], fileName);
  file.path = filePath;
  const md5 = await calculateFileMD5(file);
  if (!md5) {
    throw new Error(i18n.t("Import failed") + ": " + fileName);
  }
  return handleBook(file, md5, content);
};
