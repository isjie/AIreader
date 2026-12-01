import { useTranslation } from "react-i18next";
import { useAppStore } from "../../store/useAppStore";
import { getFolderTrail } from "../../utils/file/folderLibrary";
import "./libraryBreadcrumb.css";

/**
 * 文件夹逐级导航，锚定在书卡列表正上方（内容区顶部），仅在进入具体
 * 文件夹时渲染。它是列表的一部分，与页眉命令条完全分离：目录名再长
 * 也只会在这里省略号收缩，不会挤压搜索框或导入按钮。
 *
 * 层级路径由派生层 getFolderTrail 统一生成，每一级都可点；返回按钮
 * 取倒数第二级，只剩登记根一级时回到顶层文件夹页。
 */
const LibraryBreadcrumb = () => {
  const activeFolder = useAppStore((s) => s.library.activeFolder);
  const handleActiveFolder = useAppStore((s) => s.handleActiveFolder);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const { t } = useTranslation();

  const trail = activeFolder ? getFolderTrail(activeFolder) : [];
  if (trail.length === 0) return null;
  const parentFolder =
    trail.length > 1 ? trail[trail.length - 2].path : null;

  return (
    <div
      className="library-breadcrumb"
      style={
        isCollapsed
          ? {
              left: "calc(var(--sidebar-rail-width) + var(--content-gutter))",
              width: "calc(100% - var(--sidebar-rail-width) - var(--content-gutter))",
            }
          : {}
      }
    >
      <button
        type="button"
        className="ui-btn ui-btn--ghost library-breadcrumb-back"
        onClick={() => handleActiveFolder(parentFolder)}
      >
        <span aria-hidden="true">&#8592;</span>
        {t("Back")}
      </button>
      <div className="library-breadcrumb-trail" title={activeFolder || ""}>
        <button
          type="button"
          className="library-breadcrumb-item"
          onClick={() => handleActiveFolder(null)}
        >
          {t("Folders")}
        </button>
        {trail.map((item, index) => (
          <span key={item.path} className="library-breadcrumb-segment">
            <span className="library-breadcrumb-sep">/</span>
            <button
              type="button"
              className={
                "library-breadcrumb-item" +
                (index === trail.length - 1 ? " is-current" : "")
              }
              title={item.path}
              onClick={() => handleActiveFolder(item.path)}
            >
              {item.name}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
};

export default LibraryBreadcrumb;
