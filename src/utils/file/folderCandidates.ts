import {
  baseName,
  isAbsolutePath,
  isPathAtOrInside,
  normalizePathKey,
  parentPath,
} from "./folderPath";

/**
 * 「按现有书籍所在目录登记文件夹」的纯规则层。
 *
 * 这一层刻意不依赖 window、ConfigService、数据库，也不调用
 * electronAPI.path（那会是同步 IPC）：所有路径运算走 folderPath 纯函数，
 * 唯一保留的外部能力是 existsSync（真实磁盘存在性，无法纯算）。
 * 因此规则本身可以独立单测，也能被别的入口复用而不需要复制判断逻辑。
 *
 * 与 folderLibrary 的视图派生层共用「包含」语义：一本书归属某个目录，
 * 当且仅当它的路径位于该目录之内（含子目录），与卡片计数方式一致，
 * 避免登记后出现「卡片数字和实际列表对不上」。
 */

/** 规则层只需要「路径」这一个字段，避免与任何模块形成循环依赖。 */
export interface PathBearing {
  path?: string;
}

export interface FolderCandidate {
  /** 绝对目录路径（保留原始大小写），写入登记列表时使用的就是它 */
  path: string;
  /** 末级目录名，用于卡片标题 */
  name: string;
  /** 当前归属该目录（含子目录）的书籍数量 */
  bookCount: number;
}

export interface DeriveFolderCandidatesOptions {
  /** 唯一保留的外部能力：目录是否真实存在于磁盘。 */
  existsSync: (target: string) => boolean;
  /**
   * 程序正在使用的数据目录。它及其子目录一律不可登记为外部真源：
   * 否则手动扫描会把库内缓存当成外部文件、删除书籍时也会误判托管路径。
   */
  protectedRoots: string[];
  /** 已经登记的文件夹，用于跳过重复以及被其包含的子目录。 */
  registeredFolders: string[];
}

/**
 * 从书库现有书籍推导出「可以登记成文件夹」的目录。
 *
 * 过滤顺序（每一步都有明确理由，不做静默兜底）：
 * 1. 只接受绝对路径；URL、纯文件名等占位记录无法定位磁盘目录，跳过。
 * 2. 取所在目录并按归一化键去重，展示用的路径保留原始大小写。
 * 3. 目录必须真实存在，否则登记出来的卡片永远标「目录已不存在」。
 * 4. 位于 protectedRoots 或已登记文件夹之内的目录跳过。
 * 5. 候选之间若存在父子嵌套，只保留最外层，避免同一本书被两张卡片
 *    重复计入（与 getFolderEntries 的递归包含语义保持一致）。
 * 6. bookCount 按「路径落在目录之内」统计，而不是只数直接子文件。
 */
export const deriveFolderCandidates = (
  books: PathBearing[],
  options: DeriveFolderCandidatesOptions
): FolderCandidate[] => {
  const { existsSync, protectedRoots, registeredFolders } = options;
  const excludedRoots = [...protectedRoots, ...registeredFolders].filter(Boolean);

  const directories: string[] = [];
  const seen = new Set<string>();
  for (const book of books || []) {
    const filePath = book?.path;
    if (!filePath || !isAbsolutePath(filePath)) continue;
    const directory = parentPath(filePath);
    if (!directory) continue;
    // 归一化键去重，避免 \ 与 /、大小写差异产生两张等价卡片。
    const key = normalizePathKey(directory);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    directories.push(directory);
  }

  const eligible = directories.filter(
    (directory) =>
      existsSync(directory) &&
      !excludedRoots.some((root) => isPathAtOrInside(directory, root))
  );

  // 去掉被其他候选包含的目录，只保留最外层。
  const outermost = eligible.filter(
    (directory) =>
      !eligible.some(
        (other) =>
          other !== directory && isPathAtOrInside(directory, other)
      )
  );

  const usablePaths = (books || [])
    .map((book) => book?.path)
    .filter((filePath): filePath is string =>
      Boolean(filePath) && isAbsolutePath(filePath as string)
    );

  return outermost
    .map((directory) => ({
      path: directory,
      name: baseName(directory) || directory,
      bookCount: usablePaths.filter((filePath) =>
        isPathAtOrInside(filePath, directory)
      ).length,
    }))
    .sort(
      (a, b) => b.bookCount - a.bookCount || a.path.localeCompare(b.path)
    );
};
