import LibraryToolbar from "../../../components/libraryToolbar";
import LibraryBreadcrumb from "../../../components/libraryBreadcrumb";
import { useAppStore } from "../../../store/useAppStore";
import BookList from "../bookList";
import FolderGrid from "../folderGrid";

/**
 * 书库主区（侧栏「书籍」对应的 home 路由）。
 *
 * 只做一件事：把 library 状态翻译成「文件夹页」或「书籍列表」。
 * 工具栏是两者共享的兄弟节点，因此切换视图时面包屑与按钮不会跳变。
 * 书籍列表在文件夹视图下自行按 activeFolder 过滤，仍复用全部既有能力
 * （排序、搜索、选择、删除、视图模式），不另造一份书籍网格。
 */
const LibraryHome = () => {
  const viewMode = useAppStore((s) => s.library.viewMode);
  const activeFolder = useAppStore((s) => s.library.activeFolder);
  const isSearch = useAppStore((s) => s.manager.isSearch);

  return (
    <>
      <LibraryToolbar />
      {/* 逐级导航属于列表内容，独立锚定在书卡网格上方，不进命令条。 */}
      <LibraryBreadcrumb />
      {/* 搜索是全局动作，结果必须由书籍列表呈现；否则在文件夹页输入
          关键字会没有任何反应。 */}
      {!isSearch && viewMode === "folders" && !activeFolder ? (
        <FolderGrid />
      ) : (
        <BookList />
      )}
    </>
  );
};

export default LibraryHome;
