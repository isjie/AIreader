import { useTranslation } from "react-i18next";
import { useAppStore } from "../../store/useAppStore";
import { useFolderLibraryActions } from "../../utils/hooks/useFolderLibraryActions";
import SearchBox from "../searchBox";
import "./libraryToolbar.css";

/**
 * 书库命令条：搜索 + 视图切换 + 扫描/导入动作，恒为单行。
 *
 * 面包屑导航是列表内容的一部分，由 LibraryBreadcrumb 独立渲染在
 * 书卡列表上方，不进这条命令栏——目录名再长也不会挤压动作按钮
 * （v95 两行方案被否，v96 起两个组件彻底分离）。
 * 窄窗口下按「隐藏状态文字 → 按钮退化为图标」的次序自适应。
 */
const LibraryToolbar = () => {
  const viewMode = useAppStore((s) => s.library.viewMode);
  const handleLibraryView = useAppStore((s) => s.handleLibraryView);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const { isBusy, status, addFolder, scan } = useFolderLibraryActions();
  const { t } = useTranslation();

  return (
    <div
      className="library-toolbar"
      style={
        isCollapsed
          ? {
              left: "calc(var(--sidebar-rail-width) + var(--content-gutter))",
              width:
                "calc(100% - var(--sidebar-rail-width) - var(--content-gutter) * 2)",
            }
          : {}
      }
    >
      <div className="library-toolbar-search">
        <SearchBox />
      </div>
      <div className="library-toolbar-spacer" />

      {status ? (
        <div className="library-toolbar-status" title={status}>
          {status}
        </div>
      ) : null}

      <div className="library-toolbar-segment" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "folders"}
          className={
            "library-toolbar-segment-item" +
            (viewMode === "folders" ? " is-active" : "")
          }
          onClick={() => handleLibraryView("folders")}
        >
          {t("Folders")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "all"}
          className={
            "library-toolbar-segment-item" +
            (viewMode === "all" ? " is-active" : "")
          }
          onClick={() => handleLibraryView("all")}
        >
          {t("All books")}
        </button>
      </div>

      <button
        type="button"
        className="ui-btn ui-btn--ghost library-toolbar-scan"
        disabled={isBusy}
        title={t("Scan for new books")}
        onClick={scan}
      >
        <span className="icon-search"></span>
        <span className="library-toolbar-btn-text">
          {t("Scan for new books")}
        </span>
      </button>
      <button
        type="button"
        className="ui-btn ui-btn--primary library-toolbar-add"
        disabled={isBusy}
        title={t("Add local folder")}
        onClick={addFolder}
      >
        <span className="icon-folder"></span>
        <span className="library-toolbar-btn-text">
          {t("Add local folder")}
        </span>
      </button>
    </div>
  );
};

export default LibraryToolbar;
