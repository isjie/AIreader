import Book from "../../models/Book";
import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import {
  AUTO_IMPORT_FOLDERS_KEY,
  collectSupportedFiles,
  getStorageLocation,
  supportedFormats,
} from "../common";
import {
  deriveFolderCandidates,
  type FolderCandidate,
} from "./folderCandidates";
import {
  baseName,
  buildFolderTrail,
  isPathAtOrInside,
} from "./folderPath";
import { planFolderSync } from "./folderSyncPlan";
import {
  buildChildFolders,
  countBooksByFolder,
  countUnfiledBooks,
  filterBooksByFolder as filterByFolderIndex,
  filterBooksByDirectFolder as filterDirectByFolderIndex,
  type BookPathEntry,
} from "./bookPathIndex";
import DatabaseService from "../storage/databaseService";
import CoverUtil from "./coverUtil";
import BookUtil from "./bookUtil";
import { importBookFromPath } from "./bookImportService";

declare var window: any;

/**
 * 文件夹书库：外部文件夹是书籍的唯一数据源。
 *
 * 设计约定
 * - 书文件本体永不复制到库内；books 表只保存元数据、封面缓存与
 *   book.path（指向外部原文件），阅读时按 path 就地读取。
 * - 书籍身份是外部原文件路径（Book.path），不是内容 md5。内容相同的
 *   两个文件只要路径不同，就是两本各自独立的书；不做内容去重，也不靠
 *   内容认回移动后的旧记录。文件移动 = 旧路径记录清理 + 新路径导入新书。
 * - 因此不再有「重命名/移动续接笔记」：路径变了就是另一本书。Book.md5
 *   仍作为元数据保留（笔记导出、PDF 阅读位置迁移等链路需要），但不再
 *   参与任何身份判定或去重。
 * - 同步只由用户手动触发；启动时直接读 books 表缓存，不做后台监视。
 * - 某本书的原文件从所有登记文件夹消失，视为用户删除该书：一并清除
 *   其记录与派生数据，保证「全部图书」等于文件夹的实际内容。
 *
 * 性能约定：归属判断一律走 folderPath 纯函数 + 预归一化的路径索引，
 * 渲染热路径零同步 IPC。唯一保留的磁盘 IO 是「进入某个目录时读一次
 * 直接子目录」，以及顶层卡片的存在性检查（数量等于登记目录数）。
 */
export interface FolderScanResult {
  added: number;
  removed: number;
  failed: number;
}

/** 同步进度：交给 UI 层（toast / 状态条）做导入动画反馈。 */
export interface FolderSyncProgress {
  /** importing = 正在导入新书；cleaning = 正在清理失效记录 */
  phase: "importing" | "cleaning";
  current: number;
  total: number;
  /** 当前处理的文件名（不含目录） */
  fileName: string;
}

/**
 * 让出渲染：同步导入链路（md5、PDF/EPUB 解析）中每本书的重活都跑在
 * 渲染进程主线程上，await 边界只是微任务、不会给绘制机会；setTimeout
 * 是宏任务，浏览器可以在两次调用之间绘制一帧。没有它，进度提示永远
 * 没机会画出来，界面表现为整段冻结。
 */
const yieldToRenderer = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));

export const getWatchedFolders = (): string[] => {
  try {
    return ConfigService.getAllListConfig(AUTO_IMPORT_FOLDERS_KEY) || [];
  } catch {
    return [];
  }
};

export const setWatchedFolders = (folders: string[]) => {
  ConfigService.setAllListConfig(folders, AUTO_IMPORT_FOLDERS_KEY);
};

/**
 * 一本书是否归属某个登记文件夹（含子目录）。
 * 与同步规则层共用 isPathAtOrInside，保证展示、清理、同步三处同源。
 */
const isInsideFolders = (
  filePath: string,
  folders: string[]
): boolean => {
  if (!filePath) return false;
  return folders.some((folder) => isPathAtOrInside(filePath, folder));
};

/**
 * 删除磁盘上的外部原文件。返回 false 表示「没有可删的外部原文件」，
 * 库内记录与派生数据仍由 purgeBookRecord 清理，调用方不应视为失败：
 * - path 为空或非绝对路径（URL、纯文件名占位）→ 没有可定位的磁盘文件；
 * - 扩展名不是受支持的书籍格式 → 护栏宁可漏删、绝不误删未知文件；
 * - 文件位于库内 book/ 目录 → 属托管副本，由 purgeBookRecord 统一删除；
 * - 文件已不存在 → 用户已手工移走。
 * 只有真正执行 unlink 时抛出的 IO 错误才向上传播、中止该书的删除流程。
 */
export const deleteSourceFile = async (book: Book): Promise<boolean> => {
  const fs = window.electronAPI.fs;
  const filePath = book.path;
  if (!filePath) return false;
  const path = window.electronAPI.path;
  if (!path.isAbsolute(filePath)) return false;
  if (!supportedFormats.includes(path.extname(filePath).toLowerCase())) {
    return false;
  }
  const libraryBookDir = path.resolve(getStorageLocation() || "", "book");
  if (path.dirname(path.resolve(filePath)) === libraryBookDir) {
    return false;
  }
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
};

/** 清除一本书在库内的记录与所有派生数据；磁盘原文件由调用方单独处理。 */
export const purgeBookRecord = async (key: string, format: string) => {
  await DatabaseService.deleteRecord(key, "books", false);
  await BookUtil.deleteBook(key, format);
  await BookUtil.deleteBook("cache-" + key, "zip");
  await CoverUtil.deleteCover(key);
  ConfigService.deleteListConfig(key, "favoriteBooks");
  ConfigService.deleteListConfig(key, "recentBooks");
  ConfigService.deleteObjectConfig(key, "recordLocation");
  ConfigService.deleteObjectConfig(key, "pdfCrop");
  ConfigService.deleteObjectConfig(key, "readingTime");
  await DatabaseService.deleteRecordsByBookKey(key, "bookmarks");
  await DatabaseService.deleteRecordsByBookKey(key, "notes");
};

/**
 * 移除登记文件夹时，清掉该文件夹下所有书的库内记录。
 * 只清理元数据/派生数据，绝不删除磁盘文件（移除文件夹 ≠ 删除书籍）。
 */
export const purgeFolderRecords = async (
  folderPath: string
): Promise<number> => {
  const records: Book[] = await DatabaseService.getAllRecords("books");
  let removed = 0;
  for (const record of records) {
    if (!isInsideFolders(record.path, [folderPath])) continue;
    await purgeBookRecord(
      record.key,
      (record.format || "epub").toLowerCase()
    );
    removed++;
  }
  return removed;
};

/**
 * 手动同步：把登记文件夹的实际内容对齐到 books 表。
 *
 * 身份判定与增删决策全部委托给 folderSyncPlan（纯规则层，可单测）；
 * 单文件解析与入库委托给 bookImportService（无 UI 依赖的服务层）；
 * 这里只负责编排：枚举磁盘文件、触发导入、清理记录、汇总结果。
 * 内容相同的两个文件会因为路径不同而各自导入，互不合并。
 *
 * onProgress：可选进度回调，每处理一本书触发一次，UI 层用它绘制
 * 「导入中 x/y」反馈；循环内每本书之前让出渲染，保证回调真正有机会
 * 上屏、窗口保持响应。单本失败只记 console 与 failed 计数（结束时有
 * 汇总 toast），不再逐本弹错误气泡刷屏。
 */
export const syncFolderLibrary = async (
  onProgress?: (progress: FolderSyncProgress) => void
): Promise<FolderScanResult> => {
  const result: FolderScanResult = { added: 0, removed: 0, failed: 0 };
  const folders = getWatchedFolders();
  const fs = window.electronAPI.fs;
  const path = window.electronAPI.path;
  const records: Book[] = await DatabaseService.getAllRecords("books");

  const files: string[] = [];
  for (const folder of folders) {
    if (!fs.existsSync(folder)) continue;
    files.push(...(await collectSupportedFiles(fs, folder)));
  }

  const syncPlan = planFolderSync(
    files,
    records.map((record) => ({ key: record.key, path: record.path || "" })),
    folders
  );
  const formatByKey = new Map(
    records.map((record) => [
      record.key,
      (record.format || "epub").toLowerCase(),
    ])
  );

  // 路径未变的书就是同一本：身份是路径，不需要靠内容重新确认，
  // 也不写回数据库（避免每次扫描都产生无意义的全表写操作）。
  let importIndex = 0;
  for (const filePath of syncPlan.toAdd) {
    // 先让出渲染再干活：上一本的重活（解析/落库）结束后给浏览器
    // 一帧绘制窗口，进度提示与按钮态才能上屏。
    await yieldToRenderer();
    importIndex++;
    onProgress?.({
      phase: "importing",
      current: importIndex,
      total: syncPlan.toAdd.length,
      fileName: path.basename(filePath),
    });
    try {
      // 返回 null 表示该路径已入库（重复），不计入新增。
      const imported = await importBookFromPath(filePath);
      if (imported) result.added++;
    } catch (error) {
      result.failed++;
      console.error("Folder library import failed for", filePath, error);
    }
  }

  let removeIndex = 0;
  for (const stale of syncPlan.toRemove) {
    await yieldToRenderer();
    removeIndex++;
    onProgress?.({
      phase: "cleaning",
      current: removeIndex,
      total: syncPlan.toRemove.length,
      fileName: path.basename(stale.path),
    });
    try {
      await purgeBookRecord(stale.key, formatByKey.get(stale.key) || "epub");
      result.removed++;
    } catch (error) {
      result.failed++;
      console.error("Folder library cleanup failed for", stale.key, error);
    }
  }

  return result;
};

/* ------------------------------------------------------------------ *
 * 视图派生层
 *
 * 文件夹页、书籍列表、一键登记都消费 store 统一维护的 BookPathEntry[]
 * 路径索引，不各自实现「一本书属于哪个文件夹」的判断，也不直接读
 * manager.books（那份列表只有 key）。边界判定统一收敛到 folderPath，
 * 保证展示、清理、同步三处同源，且渲染时零同步 IPC。
 * ------------------------------------------------------------------ */

export interface FolderEntry {
  /** 登记的完整绝对路径，作为唯一标识 */
  path: string;
  /** 末级目录名，用于卡片标题 */
  name: string;
  /** 该文件夹（含子目录）下的书数量 */
  bookCount: number;
  /** 目录当前是否仍存在于磁盘 */
  exists: boolean;
}

export interface FolderChild {
  /** 直接子目录的完整路径 */
  path: string;
  /** 目录名（磁盘原名） */
  name: string;
  /** 该子目录（含更深层）下的书数量 */
  bookCount: number;
}

export interface FolderTrailItem {
  path: string;
  name: string;
}

export const getFolderDisplayName = (folderPath: string): string =>
  baseName(folderPath) || folderPath;

/** 过滤出归属某个登记文件夹的书（含子目录）。 */
export const filterBooksByFolder = <T extends { key: string }>(
  books: T[],
  folderPath: string,
  pathIndex: BookPathEntry[]
): T[] => filterByFolderIndex(books, folderPath, pathIndex);

/**
 * 只保留直接位于当前目录之下的书。逐层浏览时，当前目录里的书和
 * 子文件夹卡片并列展示；递归汇总交给子文件夹卡片的 bookCount。
 */
export const filterBooksByDirectFolder = <T extends { key: string }>(
  books: T[],
  folderPath: string,
  pathIndex: BookPathEntry[]
): T[] => filterDirectByFolderIndex(books, folderPath, pathIndex);

/** 汇总文件夹页顶层的登记卡片数据。 */
export const getFolderEntries = (pathIndex: BookPathEntry[]): FolderEntry[] => {
  const fs = window.electronAPI.fs;
  const folders = getWatchedFolders();
  const counts = countBooksByFolder(folders, pathIndex);
  return folders.map((folder) => ({
    path: folder,
    name: getFolderDisplayName(folder),
    bookCount: counts.get(folder) || 0,
    exists: typeof fs?.existsSync === "function" ? fs.existsSync(folder) : true,
  }));
};

/**
 * 列出某个目录的直接子文件夹，供逐层浏览。
 *
 * 这里刻意读一次真实磁盘目录（而非只从书籍路径反推）：网盘式浏览必须
 * 能显示磁盘上确实存在、但尚未扫描入库或暂时没有书的目录。一次
 * readdir 就够，不是每本书一次 IO；书数由预归一化索引纯内存统计。
 * 目录不可读时明确告警并返回空，不把异常抛进渲染流程。
 */
export const getChildFolders = (
  dirPath: string,
  pathIndex: BookPathEntry[]
): FolderChild[] => {
  const fs = window.electronAPI.fs;
  if (!dirPath || typeof fs?.readdirSync !== "function") return [];
  let entries: Array<{ name: string; isDirectory: boolean }> = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true }) || [];
  } catch (error) {
    console.warn("Unable to list subfolders of", dirPath, error);
    return [];
  }
  // 目录名整理与书数统计交给纯函数，这里只负责那一次 readdir。
  return buildChildFolders(dirPath, entries, pathIndex);
};

/**
 * 面包屑：从所属登记根到当前目录的逐层路径。
 * 只做「读登记配置 + 委托纯函数」的适配；层级推导规则在 folderPath
 * 里独立单测，这里不含任何判断逻辑。
 */
export const getFolderTrail = (
  activeFolder: string | null
): FolderTrailItem[] =>
  buildFolderTrail(activeFolder, getWatchedFolders());

/** 不在任何登记文件夹里的书数量（供文件夹页的护栏提示使用）。 */
export const getUnfiledBookCount = (pathIndex: BookPathEntry[]): number =>
  countUnfiledBooks(getWatchedFolders(), pathIndex);

/**
 * 运行时适配：把磁盘存在性检查与当前数据目录注入纯规则层。
 *
 * 只做依赖注入，不写配置、不触发同步；动作编排留在 useFolderLibraryActions。
 * protectedRoots 传入「当前正在使用的」数据目录（getStorageLocation），
 * 避免把库内 book/ 缓存登记成外部真源后，扫描自我引用、删除误判托管路径。
 * 历史遗留数据目录不在其中：程序已不再读写，登记它是安全的。
 */
export const getRegisterableFolderCandidates = (
  pathIndex: BookPathEntry[]
): FolderCandidate[] => {
  const fs = window.electronAPI.fs;
  return deriveFolderCandidates(pathIndex, {
    existsSync: (target) =>
      typeof fs?.existsSync === "function" ? fs.existsSync(target) : true,
    protectedRoots: [getStorageLocation() || ""],
    registeredFolders: getWatchedFolders(),
  });
};
