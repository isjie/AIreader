import { useState } from "react";
import toast from "react-hot-toast";
import i18n from "../../i18n";
import { useAppStore } from "../../store/useAppStore";
import {
  getRegisterableFolderCandidates,
  getWatchedFolders,
  purgeFolderRecords,
  setWatchedFolders,
  syncFolderLibrary,
} from "../file/folderLibrary";
import type { FolderSyncProgress } from "../file/folderLibrary";

declare var window: any;

/** 导入进行中的常驻进度气泡 id：同一 id 反复调用只更新文案，不堆叠。 */
const SYNC_TOAST_ID = "folder-sync";

/**
 * 文件夹书库的共享操作。
 *
 * 「选目录 → 登记 → 同步 → 刷新书库 → 反馈」这条链路只在这里实现一次，
 * 顶栏工具栏与文件夹页空状态卡片调用同一组动作，避免两处逻辑漂移。
 * 视图层因此不需要知道 ConfigService、同步算法或导入函数的存在。
 *
 * 同步过程有持续的进度反馈（toast 常驻气泡显示「导入中 x/y 文件名」），
 * 并在导入期间每 5 本刷新一次列表——书卡片逐步出现，而不是整批结束后
 * 才一次性冒出来。
 */
export const useFolderLibraryActions = () => {
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState("");

  const handleSyncProgress = (progress: FolderSyncProgress) => {
    const label =
      progress.phase === "importing"
        ? i18n.t("Importing books", {
            current: progress.current,
            total: progress.total,
          })
        : i18n.t("Cleaning library", {
            current: progress.current,
            total: progress.total,
          });
    toast.loading(label + "  " + progress.fileName, { id: SYNC_TOAST_ID });
    // 导入期中途刷新列表：新书边导边出现。收尾还有一次全量刷新，
    // 这里只在导入阶段、且不是最后一本时触发，避免重复。
    if (
      progress.phase === "importing" &&
      progress.current < progress.total &&
      progress.current % 5 === 0
    ) {
      handleFetchBooks();
    }
  };

  const runSync = async (): Promise<void> => {
    try {
      const result = await syncFolderLibrary(handleSyncProgress);
      toast.dismiss(SYNC_TOAST_ID);
      setStatus(
        i18n.t("Auto import complete") +
          `  +${result.added} / -${result.removed}` +
          (result.failed ? ` / !${result.failed}` : "")
      );
      if (result.added || result.removed) {
        handleFetchBooks();
      }
      if (result.failed > 0) {
        toast.error(i18n.t("Import failed") + ": " + result.failed);
      }
    } catch (error) {
      toast.dismiss(SYNC_TOAST_ID);
      console.error("Folder library sync error:", error);
      toast.error(i18n.t("Import failed"));
    }
  };

  const withBusy = async (action: () => Promise<void>): Promise<void> => {
    setIsBusy(true);
    try {
      await action();
    } finally {
      setIsBusy(false);
    }
  };

  /** 选择一个本机目录并登记为书库文件夹，随后立即同步一次。 */
  const addFolder = (): Promise<void> =>
    withBusy(async () => {
      const newPath: string = await window.electronAPI.invoke("select-path");
      if (!newPath) return;
      const folders = getWatchedFolders();
      if (folders.includes(newPath)) {
        toast.error(i18n.t("Folder already added"));
        return;
      }
      setWatchedFolders([...folders, newPath]);
      await runSync();
    });

  /** 取消登记：只清库内记录，绝不删除磁盘上的原文件。 */
  const removeFolder = (folderPath: string): Promise<void> =>
    withBusy(async () => {
      setWatchedFolders(
        getWatchedFolders().filter((item) => item !== folderPath)
      );
      await purgeFolderRecords(folderPath);
      handleFetchBooks();
      toast.success(i18n.t("Folder removed"));
      await runSync();
    });

  const scan = (): Promise<void> =>
    withBusy(async () => {
      await runSync();
    });

  /**
   * 按现有书籍所在目录批量登记文件夹。
   *
   * 刻意与 scan 分开：这里只写登记配置，不扫描、不导入、不删除任何文件，
   * 因此完全可逆（移除文件夹同样不碰磁盘）。同步对齐仍由用户手动点「扫描」，
   * 与文件夹书库「同步时机手动」的既有约定保持一致。
   */
  const registerFromBooks = (): Promise<void> =>
    withBusy(async () => {
      // 与文件夹页、书籍列表共用同一份路径索引，不从 manager.books
      // （key-only）推导，否则候选目录会恒为空。
      const pathIndex = useAppStore.getState().library.bookPaths || [];
      const candidates = getRegisterableFolderCandidates(pathIndex);
      if (candidates.length === 0) {
        setStatus(i18n.t("No folders to register"));
        return;
      }
      const folders = getWatchedFolders();
      const fresh = candidates
        .map((candidate) => candidate.path)
        .filter((directory) => !folders.includes(directory));
      if (fresh.length === 0) {
        setStatus(i18n.t("No folders to register"));
        return;
      }
      setWatchedFolders([...folders, ...fresh]);
      setStatus(i18n.t("Folders registered") + ": " + fresh.length);
      toast.success(i18n.t("Folders registered") + ": " + fresh.length);
      await handleFetchBooks();
    });

  return { isBusy, status, addFolder, removeFolder, scan, registerFromBooks };
};
