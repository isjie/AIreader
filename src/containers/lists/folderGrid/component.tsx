import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../../store/useAppStore";
import {
  getFolderEntries,
  getRegisterableFolderCandidates,
  getUnfiledBookCount,
} from "../../../utils/file/folderLibrary";
import { useFolderLibraryActions } from "../../../utils/hooks/useFolderLibraryActions";
import "./folderGrid.css";

/**
 * 文件夹页：把已登记的本机目录当作可浏览的一等对象呈现。
 *
 * 这里只负责展示与交互，文件夹的登记/同步/移除全部走共享 hook，
 * 归属统计走 folderLibrary 的派生层，路径统一取 store 维护的
 * library.bookPaths 索引，不直接读 manager.books（只有 key）。
 */
const FolderGrid = () => {
  const bookPaths = useAppStore((s) => s.library.bookPaths);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const handleActiveFolder = useAppStore((s) => s.handleActiveFolder);
  const handleLibraryView = useAppStore((s) => s.handleLibraryView);
  const { isBusy, addFolder, removeFolder, registerFromBooks } =
    useFolderLibraryActions();
  const { t } = useTranslation();

  const pathIndex = bookPaths || [];
  const entries = getFolderEntries(pathIndex);
  // 早期拖拽导入的书可能没有落在任何登记文件夹里。明确告知数量并给出
  // 「全部图书」入口，避免用户打开文件夹页看不到书以为数据丢失。
  // 用路径索引直接统计，嵌套登记目录也不会把同一本书重复计数。
  const unfiledCount = getUnfiledBookCount(pathIndex);
  // 只在确实存在可登记目录时展示一键登记入口；规则层已经排除了程序
  // 当前数据目录与已登记目录，因此这里的结果可以直接作为按钮可用性依据。
  const candidates = useMemo(
    () => getRegisterableFolderCandidates(pathIndex),
    [pathIndex]
  );

  return (
    <div
      className="folder-grid-container"
      style={
        isCollapsed
          ? {
              left: "calc(var(--sidebar-rail-width) + var(--content-gutter))",
              width:
                "calc(100vw - var(--sidebar-rail-width) - var(--content-gutter))",
            }
          : {}
      }
    >
      <div className="folder-grid-scroll">
        {unfiledCount > 0 ? (
          <div className="folder-grid-unfiled">
            <span className="folder-grid-unfiled-text">
              {t("Books not in any folder", { count: unfiledCount })}
            </span>
            <div className="folder-grid-unfiled-actions">
              {candidates.length > 0 ? (
                <button
                  type="button"
                  className="ui-btn ui-btn--primary"
                  disabled={isBusy}
                  onClick={registerFromBooks}
                >
                  {t("Register folders from books")} ({candidates.length})
                </button>
              ) : null}
              <button
                type="button"
                className="ui-btn ui-btn--ghost"
                onClick={() => handleLibraryView("all")}
              >
                {t("All books")}
              </button>
            </div>
          </div>
        ) : null}

        {entries.length === 0 ? (
          <div className="ui-empty-state folder-grid-empty">
            <span className="icon-folder folder-grid-empty-icon"></span>
            <div className="folder-grid-empty-title">
              {t("No auto import folder added yet")}
            </div>
            <div className="ui-empty-state-hint">
              {t(
                "Books are listed from these folders and synced only when you click Scan"
              )}
            </div>
            <button
              type="button"
              className="ui-btn ui-btn--primary"
              disabled={isBusy}
              onClick={addFolder}
            >
              <span className="icon-folder"></span>
              {t("Add local folder")}
            </button>
          </div>
        ) : (
          <div className="folder-grid">
            {entries.map((entry) => (
              <div
                key={entry.path}
                className={
                  "folder-card" + (entry.exists ? "" : " folder-card--missing")
                }
                role="button"
                tabIndex={0}
                title={entry.path}
                onClick={() => handleActiveFolder(entry.path)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleActiveFolder(entry.path);
                  }
                }}
              >
                <span className="icon-folder folder-card-icon"></span>
                <div className="folder-card-name">{entry.name}</div>
                <div className="folder-card-meta">
                  {t("Total books", { count: entry.bookCount })}
                </div>
                {entry.exists ? null : (
                  <div className="folder-card-warning">
                    {t("Folder is missing")}
                  </div>
                )}
                <button
                  type="button"
                  className="ui-icon-btn ui-icon-btn--danger folder-card-remove"
                  aria-label={t("Remove folder")}
                  title={t("Remove folder")}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeFolder(entry.path);
                  }}
                >
                  <span className="icon-trash"></span>
                </button>
              </div>
            ))}

            <button
              type="button"
              className="folder-card folder-card--add"
              disabled={isBusy}
              onClick={addFolder}
            >
              <span className="icon-folder folder-card-add-icon"></span>
              <span>{t("Add local folder")}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FolderGrid;
