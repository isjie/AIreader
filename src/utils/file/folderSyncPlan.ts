import {
  isAbsolutePath,
  isPathAtOrInside,
  normalizePathKey,
} from "./folderPath";

/**
 * 文件夹同步的纯决策层：以「文件路径」为唯一身份。
 *
 * 设计约定
 * - 一本书的身份是它的外部原文件路径（Book.path），不是内容 md5。
 *   内容相同的两个文件只要路径不同，就是两本独立的书，各自导入、各自
 *   记录笔记与进度，删除其中一本不会影响另一本。
 * - 因此这里不做任何内容比较：既没有「相同内容只留一本」的去重，也没有
 *   「文件移动后靠内容认回旧记录」的续接。文件移动表现为旧路径消失
 *   （对应记录清理）+ 新路径出现（当作新书导入），语义单一、可预测。
 * - 只处理「位于登记文件夹之内」的记录；库内托管的副本（CAJ 转换产物、
 *   kdz 解包产物）、URL 导入等不属于任何登记文件夹的记录一律不动，
 *   避免文件夹同步越权删除用户其它来源的书。
 *
 * 这一层不依赖 window、数据库、文件系统，也不调用 electronAPI.path
 * 的同步 IPC：路径归一化与归属判断全部走 folderPath 纯函数。扫描时
 * 面对几百个文件也不会因跨进程往返而阻塞界面。IO（读文件、导入、
 * 清记录、提示）留在 syncFolderLibrary，两层职责不混。
 */

export interface SyncBookRecord {
  key: string;
  path: string;
}

export interface FolderSyncPlan {
  /** 磁盘上存在、库内没有对应路径的文件（原始路径，供导入） */
  toAdd: string[];
  /** 磁盘与库内路径都存在的书，可用来顺带刷新 size 等元数据 */
  unchanged: { path: string; key: string }[];
  /** 库内记录：路径属于登记文件夹，但磁盘上已找不到，需清理 */
  toRemove: { key: string; path: string }[];
}

const isInsideAnyFolder = (
  filePath: string,
  folders: string[]
): boolean =>
  folders.some((folder) => isPathAtOrInside(filePath, folder));

export const planFolderSync = (
  diskFiles: string[],
  records: SyncBookRecord[],
  folders: string[]
): FolderSyncPlan => {
  // 1) 磁盘侧：登记了父子目录时同一文件会被递归收集多次，按归一化路径
  //    去重，保证一个文件最多导入一次。这是路径去重，不是内容去重。
  const diskByKey = new Map<string, string>();
  for (const filePath of diskFiles || []) {
    if (!filePath) continue;
    const key = normalizePathKey(filePath);
    if (!diskByKey.has(key)) diskByKey.set(key, filePath);
  }

  // 2) 库内侧：按归一化路径分组。没有可定位绝对路径的记录（库内托管
  //    产物、URL、纯文件名占位）不参与路径对齐，也不会被这里清理。
  const recordsByKey = new Map<string, SyncBookRecord[]>();
  for (const record of records || []) {
    if (!record?.key || !record.path || !isAbsolutePath(record.path)) {
      continue;
    }
    const key = normalizePathKey(record.path);
    const group = recordsByKey.get(key) || [];
    group.push(record);
    recordsByKey.set(key, group);
  }

  const plan: FolderSyncPlan = { toAdd: [], unchanged: [], toRemove: [] };

  // 3) 磁盘侧对齐：路径已登记则保持，未登记则作为新书导入。
  //    早期数据若在同一路径留下多条记录，只保留第一条，多余的清理，
  //    避免库内残留同路径的重复行。
  for (const [key, filePath] of diskByKey) {
    const group = recordsByKey.get(key);
    if (!group || group.length === 0) {
      plan.toAdd.push(filePath);
      continue;
    }
    plan.unchanged.push({ path: filePath, key: group[0].key });
    for (const duplicate of group.slice(1)) {
      plan.toRemove.push({ key: duplicate.key, path: duplicate.path });
    }
  }

  // 4) 库内侧清理：路径已从磁盘消失、且本该由登记文件夹提供的记录。
  for (const [key, group] of recordsByKey) {
    if (diskByKey.has(key)) continue;
    for (const record of group) {
      if (!isInsideAnyFolder(record.path, folders)) continue;
      plan.toRemove.push({ key: record.key, path: record.path });
    }
  }

  return plan;
};
