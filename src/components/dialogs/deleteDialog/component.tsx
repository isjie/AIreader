import { useTranslation } from "react-i18next";
import { useState } from "react";
import "./deleteDialog.css";
import "../addDialog/addDialog.css";
import { Trans } from "react-i18next";
import { useAppStore } from "../../../store/useAppStore";
import toast from "react-hot-toast";
import DatabaseService from "../../../utils/storage/databaseService";
import {
  deleteSourceFile,
  purgeBookRecord,
} from "../../../utils/file/folderLibrary";

export interface DeleteDialogProps {
  title?: string;
  name?: string;
  description?: string;
  confirmText?: string;
  successText?: string;
  handleClose?: () => void;
  handleConfirm?: () => void;
}

/**
 * 书籍删除确认。外部文件夹是书籍唯一数据源，所以删除是「一步到位」：
 * 先删磁盘原文件，再清除库内记录与派生数据（笔记/书签/进度/封面）。
 * 删原文件失败时中止该书的库内清理，避免书还在磁盘上却从列表消失。
 */
const DeleteDialog = (props: DeleteDialogProps) => {
  const isSearch = useAppStore((s) => s.manager.isSearch);
  const currentBook = useAppStore((s) => s.book.currentBook);
  const selectedBooks = useAppStore((s) => s.manager.selectedBooks);
  const isSelectBook = useAppStore((s) => s.manager.isSelectBook);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const handleSelectBook = useAppStore((s) => s.handleSelectBook);
  const handleDeleteDialog = useAppStore((s) => s.handleDeleteDialog);
  const handleFetchBookmarks = useAppStore((s) => s.handleFetchBookmarks);
  const handleSelectedBooks = useAppStore((s) => s.handleSelectedBooks);
  const handleFetchNotes = useAppStore((s) => s.handleFetchNotes);
  const handleSearch = useAppStore((s) => s.handleSearch);
  const { t } = useTranslation();
  const [isDeleting, setIsDeleting] = useState(false);

  const isGeneric = Boolean(props.handleClose && props.handleConfirm);
  if (isGeneric) {
    const handleGenericCancel = () => props.handleClose?.();
    const handleGenericConfirm = () => {
      props.handleClose?.();
      props.handleConfirm?.();
      toast.success(t(props.successText || "Deletion successful"));
    };
    return (
      <div className="delete-dialog-container">
        <div className="delete-dialog-title">
          <Trans>{props.title}</Trans>
        </div>
        <div className="delete-dialog-book">
          <div className="delete-dialog-book-title">{props.name}</div>
        </div>
        <div className="delete-dialog-other-option">
          <Trans>{props.description}</Trans>
        </div>
        <div className="add-dialog-button-container">
          <div
            className="ui-btn--ghost ui-btn add-dialog-cancel"
            onClick={handleGenericCancel}
          >
            <Trans>Cancel</Trans>
          </div>
          <div
            className="ui-btn--primary ui-btn add-dialog-confirm"
            onClick={handleGenericConfirm}
          >
            {props.confirmText ? (
              <Trans>{props.confirmText}</Trans>
            ) : (
              <Trans>Delete</Trans>
            )}
          </div>
        </div>
      </div>
    );
  }

  const bookKeys = isSelectBook ? selectedBooks : [currentBook.key];
  const total = bookKeys.filter(Boolean).length;

  const handleCancel = () => {
    if (!isDeleting) handleDeleteDialog(false);
  };

  const handleConfirmDelete = async () => {
    if (isDeleting || total === 0) return;
    setIsDeleting(true);
    let deleted = 0;
    const failed: string[] = [];

    for (const key of bookKeys) {
      if (!key) continue;
      try {
        const book = await DatabaseService.getRecord(key, "books");
        if (book) {
          await deleteSourceFile(book);
        }
        await purgeBookRecord(key, ((book && book.format) || "epub").toLowerCase());
        deleted++;
      } catch (error) {
        failed.push(key);
        console.error("Delete book failed:", key, error);
      }
    }

    await handleFetchBooks();
    handleFetchBookmarks();
    handleFetchNotes();
    if (isSelectBook) {
      handleSelectedBooks([]);
      handleSelectBook(false);
    }
    if (isSearch) {
      handleSearch(false);
    }
    handleDeleteDialog(false);
    setIsDeleting(false);

    if (failed.length > 0) {
      toast.error(
        "Delete book error: " +
          failed.length +
          (failed.length === 1 ? " book" : " books") +
          " could not be removed",
        { id: "delete-books", duration: 4000 }
      );
    } else {
      toast.success(t("Deletion successful"), { id: "delete-books" });
    }
  };

  return (
    <div className="delete-dialog-container">
      <div className="delete-dialog-title">
        {isSelectBook && total > 1 ? (
          <Trans>Delete selected books</Trans>
        ) : (
          <Trans>Delete this book</Trans>
        )}
      </div>
      <div className="delete-dialog-book">
        <div className="delete-dialog-book-title">
          {isSelectBook ? (
            <Trans i18nKey="Total books" count={total}>
              {"Total " + total + " books"}
            </Trans>
          ) : (
            currentBook.name
          )}
        </div>
      </div>
      <div className="delete-dialog-other-option" style={{ top: "100px" }}>
        {t(
          "This action will permanently delete the original file on disk, together with the book's notes, bookmarks and reading progress"
        )}
      </div>
      <div className="add-dialog-button-container">
        <div
          className="ui-btn--ghost ui-btn add-dialog-cancel"
          onClick={handleCancel}
        >
          <Trans>Cancel</Trans>
        </div>
        <div
          className="ui-btn--primary ui-btn add-dialog-confirm"
          onClick={handleConfirmDelete}
        >
          {isDeleting ? <Trans>Deleting...</Trans> : <Trans>Delete</Trans>}
        </div>
      </div>
    </div>
  );
};

export default DeleteDialog;
