import { useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import "./manager.css";
import Sidebar from "../../containers/sidebar";
import Header from "../../containers/header";
import DeleteDialog from "../../components/dialogs/deleteDialog";
import EditDialog from "../../components/dialogs/editDialog";
import { Route, Routes } from "react-router-dom";
import { routes } from "../../router/routes";
import LoadingDialog from "../../components/dialogs/loadingDialog";
import { Toaster } from "react-hot-toast";
import DetailDialog from "../../components/dialogs/detailDialog";
import { Tooltip } from "react-tooltip";
import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import PopupNote from "../../components/popups/popupNote";
import Footer from "../../components/footer";
import AppChrome from "../../components/appChrome";
import ProtectionOverlay from "../../components/protection";
import { useAppStore } from "../../store/useAppStore";

export interface ManagerState {
  totalBooks: number;
}

const Manager = () => {
  const books = useAppStore((s) => s.manager.books);
  const isShowPopupNote = useAppStore((s) => s.manager.isShowPopupNote);
  const isSettingOpen = useAppStore((s) => s.manager.isSettingOpen);
  const isAboutDialogOpen = useAppStore((s) => s.manager.isAboutDialogOpen);
  const isShowNew = useAppStore((s) => s.manager.isShowNew);
  const isOpenDeleteDialog = useAppStore((s) => s.book.isOpenDeleteDialog);
  const isOpenEditDialog = useAppStore((s) => s.book.isOpenEditDialog);
  const isDetailDialog = useAppStore((s) => s.manager.isDetailDialog);
  const isShowLoading = useAppStore((s) => s.manager.isShowLoading);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const handleFetchPlugins = useAppStore((s) => s.handleFetchPlugins);
  const handleFetchNotes = useAppStore((s) => s.handleFetchNotes);
  const handleFetchBookmarks = useAppStore((s) => s.handleFetchBookmarks);
  const handleFetchViewMode = useAppStore((s) => s.handleFetchViewMode);
  const handleReadingState = useAppStore((s) => s.handleReadingState);
  const handleEditDialog = useAppStore((s) => s.handleEditDialog);
  const handleDeleteDialog = useAppStore((s) => s.handleDeleteDialog);
  const handleDetailDialog = useAppStore((s) => s.handleDetailDialog);
  const handleLoadingDialog = useAppStore((s) => s.handleLoadingDialog);
  const handleShowPopupNote = useAppStore((s) => s.handleShowPopupNote);
  const handleSetting = useAppStore((s) => s.handleSetting);
  const handleAboutDialog = useAppStore((s) => s.handleAboutDialog);
  const navigate = useNavigate();
  const [state, setState] = useState<ManagerState>({
    totalBooks: parseInt(ConfigService.getReaderConfig("totalBooks")) || 0,
  });
  const prevBooksRef = useRef(books);

  useEffect(() => {
    handleFetchBooks();
    handleFetchPlugins();
    handleFetchNotes();
    handleFetchBookmarks();
    handleFetchViewMode();
    handleReadingState(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (books && state.totalBooks !== books.length) {
      const totalBooks = books.length;
      setState((prev) =>
        prev.totalBooks === totalBooks ? prev : { ...prev, totalBooks }
      );
      ConfigService.setReaderConfig("totalBooks", totalBooks.toString());
    }
    if (books && books.length === 1 && !prevBooksRef.current) {
      navigate("/manager/home");
    }
    prevBooksRef.current = books;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books]);

  const PopupProps = {
    chapterDocIndex: 0,
    chapter: "test",
  };

  // 任意弹窗/浮层打开时显示这一层点击遮罩，点击空白处统一关闭。
  // 它不再是拖拽导入的放置区：书库的唯一来源是「添加本地文件夹」。
  const isAnyOverlayOpen =
    isSettingOpen ||
    isAboutDialogOpen ||
    isShowNew ||
    isOpenDeleteDialog ||
    isOpenEditDialog ||
    isDetailDialog ||
    isShowPopupNote ||
    isShowLoading;

  return (
    <div className="manager">
      <ProtectionOverlay />
      {/* 提示层：必须高于弹窗（--z-tooltip > --z-dialog），
          因为被提示的控件常常就在弹窗内部。 */}
      <Tooltip id="my-tooltip" style={{ zIndex: "var(--z-tooltip)" }} />
      {isShowPopupNote && (
        <div
          className="popup-box-container"
          style={{
            marginLeft: 0,
            height: "360px",
          }}
        >
          <PopupNote {...(PopupProps as any)} />
        </div>
      )}

      <div
        className="drag-background"
        onClick={() => {
          handleEditDialog(false);
          handleDeleteDialog(false);
          handleDetailDialog(false);
          handleLoadingDialog(false);
          handleShowPopupNote(false);
          handleSetting(false);
          handleAboutDialog(false);
        }}
        style={isAnyOverlayOpen ? {} : { display: "none" }}
      />
      <AppChrome />
      <Sidebar />
      <Toaster
        toastOptions={{
          style: {
            padding: "8px 10px",
            wordWrap: "break-word",
            wordBreak: "break-word",
            whiteSpace: "normal",
            overflowWrap: "break-word",
          },
        }}
      />
      <Header />
      {isOpenDeleteDialog && <DeleteDialog />}
      {isOpenEditDialog && <EditDialog />}
      {isShowLoading && <LoadingDialog />}
      {isDetailDialog && <DetailDialog />}
      {/* 路由区始终渲染：书库为空时由 BookList 的就地空态（home 路由，
       * 保留命令栏与「添加本地文件夹」按钮）或 empty 路由接管，而不是
       * 按历史 totalBooks 拆掉整个路由区导致白屏。加载中由 BookList 的
       * `!books → null` 自然兜底。 */}
      <Routes>
        {routes.map((ele) => (
          <Route element={<ele.component />} key={ele.path} path={ele.path} />
        ))}
      </Routes>
      <Footer />
    </div>
  );
};
export default Manager;
