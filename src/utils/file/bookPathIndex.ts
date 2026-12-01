import {
  dirNameKey,
  isPathAtOrInside,
  joinPath,
  normalizePathKey,
} from "./folderPath";

/**
 * 书籍路径索引：key → 外部原文件路径（Book.path）的最小投影。
 *
 * 本模块只含纯类型与纯函数，不 import 数据库或 window，因此可以独立
 * 单测；IO（读取 books 表）由 store 负责，投影规则在这里统一定义。
 *
 * 为什么需要这一层：store.manager.books 是排序后的 key-only 列表
 * （原版为分页渲染设计，完整记录由 loadFullBooksData 逐条补读）。
 * 文件夹页、书籍列表过滤、一键登记都要求「按路径判断归属」，
 * 直接读 key-only 列表会全部得到空结果。因此由 store 在刷新书库时
 * 统一读一次 books 表，把真实路径投影成这份索引，三个消费方共用，
 * 保证卡片册数、文件夹内列表、候选目录看到的是同一份事实。
 *
 * 性能约定：索引在构建时就把路径归一化成 pathKey / dirKey（纯 JS），
 * 视图层所有归属判断都退化成字符串比较，不再调用 electronAPI.path
 * 的同步 IPC。这正是「打开文件夹卡顿」的根治点。
 */

export interface BookPathEntry {
  key: string;
  /** 外部原文件路径原文；库内托管产物或 URL 导入可能为空 */
  path: string;
  /** 归一化后的文件路径键，用于归属判断 */
  pathKey: string;
  /** 归一化后的所在目录键，用于「当前层直接书」判断 */
  dirKey: string;
}

/** 把 books 表的记录投影成路径索引，并在这一步完成全部归一化计算。 */
export const buildBookPathIndex = (
  records: Array<{ key: string; path?: string }> | null | undefined
): BookPathEntry[] =>
  (records || []).map((record) => {
    const filePath = record.path || "";
    return {
      key: record.key,
      path: filePath,
      pathKey: normalizePathKey(filePath),
      dirKey: dirNameKey(filePath),
    };
  });

/** 一本书的路径是否落在任一登记文件夹之内（含子目录）。 */
export const isBookInsideFolders = (
  filePath: string,
  folders: string[]
): boolean => {
  if (!filePath) return false;
  return folders.some((folder) => isPathAtOrInside(filePath, folder));
};

/**
 * 过滤出归属某个登记文件夹的书（含子目录）。books 只需带 key（key-only
 * 排序列表同样适用），路径统一从索引按 key 查，避免依赖完整 Book 对象。
 * 逐层浏览请用 filterBooksByDirectFolder，那个才是「只看当前目录」。
 */
export const filterBooksByFolder = <T extends { key: string }>(
  books: T[],
  folderPath: string,
  pathIndex: BookPathEntry[]
): T[] => {
  if (!folderPath) return books;
  const rootKey = normalizePathKey(folderPath);
  const keyByBook = new Map(pathIndex.map((entry) => [entry.key, entry.pathKey]));
  return books.filter((book) => {
    const pathKey = keyByBook.get(book.key);
    return Boolean(pathKey) && isPathAtOrInside(pathKey!, rootKey);
  });
};

/** 只保留直接位于 folderPath 之下的书，供逐层浏览的当前目录使用。 */
export const filterBooksByDirectFolder = <T extends { key: string }>(
  books: T[],
  folderPath: string,
  pathIndex: BookPathEntry[]
): T[] => {
  const dirKey = normalizePathKey(folderPath);
  const dirByBook = new Map(pathIndex.map((entry) => [entry.key, entry.dirKey]));
  return books.filter((book) => dirByBook.get(book.key) === dirKey);
};

/** 统计每个登记文件夹（含子目录）下的书数量。 */
export const countBooksByFolder = (
  folders: string[],
  pathIndex: BookPathEntry[]
): Map<string, number> => {
  const keys = folders.map((folder) => normalizePathKey(folder));
  const counts = new Map<string, number>(folders.map((folder) => [folder, 0]));
  for (const entry of pathIndex) {
    if (!entry.pathKey) continue;
    folders.forEach((folder, index) => {
      if (isPathAtOrInside(entry.pathKey, keys[index])) {
        counts.set(folder, (counts.get(folder) || 0) + 1);
      }
    });
  }
  return counts;
};

/** 某个目录（含所有子目录）下的书数量，用于子文件夹卡片。 */
export const countBooksInSubtree = (
  dirPath: string,
  pathIndex: BookPathEntry[]
): number => {
  const rootKey = normalizePathKey(dirPath);
  return pathIndex.reduce(
    (total, entry) =>
      entry.pathKey && isPathAtOrInside(entry.pathKey, rootKey)
        ? total + 1
        : total,
    0
  );
};

/** 不在任何登记文件夹里的书数量；嵌套登记目录不会重复计数。 */
export const countUnfiledBooks = (
  folders: string[],
  pathIndex: BookPathEntry[]
): number => {
  const keys = folders.map((folder) => normalizePathKey(folder));
  return pathIndex.filter(
    (entry) =>
      !entry.pathKey ||
      !keys.some((key) => isPathAtOrInside(entry.pathKey, key))
  ).length;
};

export interface FolderChildItem {
  path: string;
  name: string;
  /** 该子目录（含更深层）下的书数量 */
  bookCount: number;
}

/**
 * 把磁盘 readdir 返回的直接子项整理成子文件夹卡片数据。
 * 纯函数：目录名与书数都来自入参和预归一化索引，不碰文件系统，
 * 因此可以独立单测；真正的一次 readdir 留在 folderLibrary 适配层。
 */
export const buildChildFolders = (
  dirPath: string,
  entries: Array<{ name: string; isDirectory: boolean }> | null | undefined,
  pathIndex: BookPathEntry[]
): FolderChildItem[] =>
  (entries || [])
    .filter((entry) => entry && entry.isDirectory && entry.name)
    .map((entry) => {
      const childPath = joinPath(dirPath, entry.name);
      return {
        path: childPath,
        name: entry.name,
        bookCount: countBooksInSubtree(childPath, pathIndex),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
