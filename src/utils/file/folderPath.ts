/**
 * 文件夹书库的路径语义层。
 *
 * 为什么需要这一层
 * ----------------
 * preload 暴露的 electronAPI.path 每个方法都是 ipcRenderer.sendSync：一次
 * 跨进程同步往返，调用期间渲染进程的整条 JS 线程会被阻塞。而书库视图里
 * 「一本书属不属于某个目录」是高频判断：253 本书 × 若干目录 × 每次判断
 * 4 个 path 调用，一次渲染就是上万次同步 IPC，这正是打开文件夹卡顿的根因。
 *
 * 因此本模块用纯 JS 完成全部路径运算，不依赖 window、不依赖 node:path、
 * 不触发任何 IPC。书库刷新时把路径归一化结果算好存进索引，视图层只做
 * 字符串比较；磁盘目录枚举等真正需要 IO 的动作则由派生层单独、按需执行。
 *
 * 语义约定
 * --------
 * - 比较用「键」：统一分隔符、消解 . / ..、按 Windows 语义大小写不敏感。
 *   Windows 文件系统本身不区分大小写，D:\Books 与 d:\books 是同一目录。
 * - 展示用「原值」：baseName / parentPath / joinPath 保留原始大小写与
 *   分隔符，卡片标题与面包屑才不会变成全小写。
 * - 输入假定是 collectSupportedFiles / ConfigService 产出的绝对路径；
 *   相对路径、URL、库内占位记录由 isAbsolutePath 先行排除。
 */

/** 把任意路径折算成可比较的键：统一分隔符、消解 . / ..、小写化。 */
export const normalizePathKey = (value: string): string => {
  if (!value) return "";
  const unified = value.replace(/\\/g, "/");

  // 拆出绝对前缀，避免把它当普通段处理（盘符、UNC、POSIX 根）。
  let prefix = "";
  let rest = unified;
  const drive = /^([A-Za-z]:)\//.exec(unified);
  if (drive) {
    prefix = drive[1] + "/";
    rest = unified.slice(drive[0].length);
  } else if (unified.startsWith("//")) {
    prefix = "//";
    rest = unified.slice(2);
  } else if (unified.startsWith("/")) {
    prefix = "/";
    rest = unified.slice(1);
  }

  const segments: string[] = [];
  for (const segment of rest.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      if (segments.length && segments[segments.length - 1] !== "..") {
        segments.pop();
      } else if (!prefix) {
        segments.push("..");
      }
      continue;
    }
    segments.push(segment);
  }
  return (prefix + segments.join("/")).toLowerCase();
};

/** 纯 JS 的绝对路径判定；URL / 纯文件名 / 库内占位一律返回 false。 */
export const isAbsolutePath = (value: string): boolean => {
  if (!value) return false;
  return /^[A-Za-z]:[\\/]/.test(value) || /^\\\\/.test(value) || /^\//.test(value);
};

/**
 * target 是否等于 root 或位于 root 之内（含子目录）。
 * 与旧版 path.relative 判定等价，但零 IPC；前缀后补 "/" 保证
 * D:\Bookshelf 不会被误判为属于 D:\Books。
 */
export const isPathAtOrInside = (target: string, root: string): boolean => {
  const targetKey = normalizePathKey(target);
  const rootKey = normalizePathKey(root);
  if (!targetKey || !rootKey) return false;
  return targetKey === rootKey || targetKey.startsWith(rootKey + "/");
};

/** 取上级目录，保留原始大小写与分隔符；已到根时返回空串。 */
export const parentPath = (value: string): string => {
  const trimmed = value.replace(/[\\/]+$/, "");
  const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (slash < 0) return "";
  if (slash === 0) return "/";
  return trimmed.slice(0, slash);
};

/** 末级名称，保留原始大小写。 */
export const baseName = (value: string): string => {
  const trimmed = value.replace(/[\\/]+$/, "");
  const slash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return slash < 0 ? trimmed : trimmed.slice(slash + 1);
};

/** 拼接子项路径，沿用父目录的分隔符以便展示一致；纯字符串，零 IPC。 */
export const joinPath = (dir: string, name: string): string => {
  const trimmed = dir.replace(/[\\/]+$/, "");
  const separator =
    trimmed.includes("\\") && !trimmed.includes("/") ? "\\" : "/";
  return trimmed + separator + name;
};

/** 文件所在目录的比较键，供索引预计算。 */
export const dirNameKey = (filePath: string): string =>
  normalizePathKey(parentPath(filePath));

/** 文件是否直接位于 dir 之下（不含更深层子目录）。 */
export const isPathDirectlyInside = (filePath: string, dir: string): boolean =>
  dirNameKey(filePath) === normalizePathKey(dir);

export interface FolderTrailItem {
  path: string;
  name: string;
}

/**
 * 面包屑：从所属登记根到当前目录的逐层路径。
 *
 * 顶层返回空数组；未落在任何登记根时只显示自身，避免生成一条指向
 * 磁盘根的假路径。取最深的登记根，兼容父子目录同时登记的情况。
 * 纯函数，watchedFolders 由调用方注入，便于单测。
 */
export const buildFolderTrail = (
  activeFolder: string | null,
  watchedFolders: string[]
): FolderTrailItem[] => {
  if (!activeFolder) return [];
  const roots = (watchedFolders || []).filter((root) =>
    isPathAtOrInside(activeFolder, root)
  );
  const rootKey = roots.length
    ? normalizePathKey(
        roots.sort(
          (a, b) => normalizePathKey(b).length - normalizePathKey(a).length
        )[0]
      )
    : normalizePathKey(activeFolder);

  const trail: FolderTrailItem[] = [];
  let current = activeFolder;
  for (let depth = 0; depth < 64; depth++) {
    const key = normalizePathKey(current);
    trail.unshift({ path: current, name: baseName(current) || current });
    if (key === rootKey) break;
    const parent = parentPath(current);
    if (!parent || normalizePathKey(parent) === key) break;
    current = parent;
  }
  return trail;
};
