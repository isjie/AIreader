import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import "./actionDialog.css";
import { Trans } from "react-i18next";
import { useAppStore } from "../../../store/useAppStore";
import toast from "react-hot-toast";
import MoreAction from "../moreAction";
import MarkAction from "../markAction";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import {
  CONTEXT_MENU_WIDTH,
  shouldSubmenuOpenLeft,
} from "../../../utils/common";

import BookModel from "../../../models/Book";

export interface ActionDialogProps {
  book: BookModel;

  left: number;
  top: number;

  handleFetchBookmarks: () => void;
  handleFetchNotes: () => void;
}

export interface ActionDialogState {
  isShowExport: boolean;
  isShowMark: boolean;

  isExceed: boolean;
}

declare var window: any;

// 主菜单与子菜单是两个独立的 DOM 节点，鼠标移入子菜单时主菜单会先收到
// mouseleave。延迟关闭可以给子菜单的 mouseenter 留出取消关闭的时机。
const MENU_CLOSE_DELAY = 150;

const ActionDialog = (props: Pick<ActionDialogProps, "left" | "top">) => {
  const currentBook = useAppStore((s) => s.book.currentBook);
  const mode = useAppStore((s) => s.sidebar.mode);
  const handleEditDialog = useAppStore((s) => s.handleEditDialog);
  const handleDeleteDialog = useAppStore((s) => s.handleDeleteDialog);
  const handleReadingBook = useAppStore((s) => s.handleReadingBook);
  const handleActionDialog = useAppStore((s) => s.handleActionDialog);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const handleDetailDialog = useAppStore((s) => s.handleDetailDialog);
  const handleSelectBook = useAppStore((s) => s.handleSelectBook);
  const handleSelectedBooks = useAppStore((s) => s.handleSelectedBooks);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [state, setState] = useState<ActionDialogState>(() => ({
    isShowExport: false,
    isShowMark: false,
    isExceed: shouldSubmenuOpenLeft(props.left, CONTEXT_MENU_WIDTH),
  }));
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      handleActionDialog(false);
    }, MENU_CLOSE_DELAY);
  };
  useEffect(() => cancelClose, []);

  const updateState = (patch: Partial<ActionDialogState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  };

  const handleDeleteBook = () => {
    handleReadingBook(currentBook);
    handleDeleteDialog(true);
    handleActionDialog(false);
  };
  const handleEditBook = () => {
    handleEditDialog(true);
    handleReadingBook(currentBook);
    handleActionDialog(false);
  };
  const handleDetailBook = () => {
    handleDetailDialog(true);
    handleReadingBook(currentBook);
    handleActionDialog(false);
  };
  const handleLoveBook = () => {
    ConfigService.setListConfig(currentBook.key, "favoriteBooks");
    toast.success(t("Addition successful"));
    handleActionDialog(false);
  };
  const handleMultiSelect = () => {
    handleSelectBook(true);
    handleSelectedBooks([currentBook.key]);
    handleActionDialog(false);
  };
  const handleTopBook = () => {
    ConfigService.setListConfig(currentBook.key, "topBooks");
    toast.success(t("Addition successful"));
    handleActionDialog(false);
    handleFetchBooks();
  };
  const handleCancelTopBook = () => {
    ConfigService.deleteListConfig(currentBook.key, "topBooks");
    toast.success(t("Cancellation successful"));
    handleActionDialog(false);
    handleFetchBooks();
  };
  const handleCancelLoveBook = () => {
    ConfigService.deleteListConfig(currentBook.key, "favoriteBooks");
    if (
      Object.keys(ConfigService.getAllListConfig("favoriteBooks")).length ===
        0 &&
      mode === "favorite"
    ) {
      navigate("/manager/empty");
    }
    toast.success(t("Cancellation successful"));
    handleActionDialog(false);
    handleFetchBooks();
  };
  const handleMoreAction = (isShow: boolean) => {
    updateState({ isShowExport: isShow });
  };
  const handleMarkAction = (isShow: boolean) => {
    updateState({ isShowMark: isShow });
  };

  const isFavorite =
    ConfigService.getAllListConfig("favoriteBooks").indexOf(currentBook.key) >
    -1;
  const moreActionProps = {
    left: props.left,
    top: props.top,
    isShowExport: state.isShowExport,
    isExceed: state.isExceed,
    menuItemIndex: 7,
    handleMoreAction: handleMoreAction,
    handleMenuEnter: cancelClose,
    handleMenuLeave: scheduleClose,
  };
  const markActionProps = {
    left: props.left,
    top: props.top,
    isShowMark: state.isShowMark,
    isExceed: state.isExceed,
    handleMarkAction: handleMarkAction,
    handleMenuEnter: cancelClose,
    handleMenuLeave: scheduleClose,
    menuItemIndex: 5,
  };
  return (
    <>
      <div
        className="action-dialog-container"
        onMouseLeave={() => {
          scheduleClose();
        }}
        onMouseEnter={() => {
          cancelClose();
          handleActionDialog(true);
        }}
        style={{ left: props.left, top: props.top }}
      >
        <div className="action-dialog-actions-container">
          <div
            className="action-dialog-add"
            onClick={() => {
              if (isFavorite) {
                handleCancelLoveBook();
              } else {
                handleLoveBook();
              }
            }}
          >
            <span className="icon-heart view-icon"></span>
            <p className="action-name">
              {isFavorite ? (
                <Trans>Remove from favorite</Trans>
              ) : (
                <Trans>Add to favorite</Trans>
              )}
            </p>
          </div>
          <div
            className="action-dialog-add"
            onClick={() => {
              handleMultiSelect();
            }}
          >
            <span className="icon-select view-icon"></span>
            <p className="action-name">
              <Trans>Multiple selection</Trans>
            </p>
          </div>
          <div
            className="action-dialog-add"
            onClick={() => {
              if (
                ConfigService.getAllListConfig("topBooks").indexOf(
                  currentBook.key
                ) > -1
              ) {
                handleCancelTopBook();
              } else {
                handleTopBook();
              }
            }}
          >
            <span
              className="icon-sort-desc view-icon"
              style={{ display: "inline-block", transform: "rotate(180deg)" }}
            ></span>
            <p className="action-name">
              {ConfigService.getAllListConfig("topBooks").indexOf(
                currentBook.key
              ) > -1 ? (
                <Trans>Unpin from top</Trans>
              ) : (
                <Trans>Pin to top</Trans>
              )}
            </p>
          </div>
          <div
            className="action-dialog-delete"
            onClick={() => {
              handleDeleteBook();
            }}
          >
            <span className="icon-trash-line view-icon"></span>
            <p className="action-name">
              <Trans>Delete</Trans>
            </p>
          </div>
          <div
            className="action-dialog-edit"
            onClick={() => {
              handleEditBook();
            }}
          >
            <span className="icon-edit-line view-icon"></span>
            <p className="action-name">
              <Trans>Edit</Trans>
            </p>
          </div>
          <div
            className="action-dialog-edit"
            onMouseEnter={(event) => {
              updateState({
                isShowMark: true,
                isShowExport: false,
                isExceed: shouldSubmenuOpenLeft(props.left, CONTEXT_MENU_WIDTH),
              });
              const e = event || window.event;
              let x = e.clientX;
              if (x > document.body.clientWidth - 300) {
                updateState({ isExceed: true });
              } else {
                updateState({ isExceed: false });
              }
            }}
            onMouseLeave={(event) => {
              updateState({ isShowMark: false });
              event.stopPropagation();
            }}
            style={{ display: "flex", justifyContent: "space-between" }}
          >
            <p className="action-name" style={{ marginLeft: "0px" }}>
              <span
                className="icon-check view-icon"
                style={{
                  display: "inline-block",
                  marginRight: "12px",
                  marginLeft: "3px",
                  fontSize: "14px",
                }}
              ></span>
              <Trans>Mark as</Trans>
            </p>
            <span
              className="icon-dropdown icon-export-all"
              style={{ left: "95px" }}
            ></span>
          </div>
          <div
            className="action-dialog-edit"
            onClick={() => {
              handleDetailBook();
            }}
          >
            <span
              className="icon-idea-line view-icon"
              style={{ fontSize: "18px" }}
            ></span>
            <p className="action-name" style={{ marginLeft: "12px" }}>
              <Trans>Details</Trans>
            </p>
          </div>
          <div
            className="action-dialog-edit"
            onMouseEnter={(event) => {
              updateState({
                isShowExport: true,
                isShowMark: false,
                isExceed: shouldSubmenuOpenLeft(
                  props.left,
                  CONTEXT_MENU_WIDTH
                ),
              });
              const e = event || window.event;
              let x = e.clientX;
              if (x > document.body.clientWidth - 300) {
                updateState({ isExceed: true });
              } else {
                updateState({ isExceed: false });
              }
            }}
            onMouseLeave={(event) => {
              updateState({ isShowExport: false });
              event.stopPropagation();
            }}
            style={{ display: "flex", justifyContent: "space-between" }}
          >
            <p className="action-name" style={{ marginLeft: "0px" }}>
              <span
                className="icon-more view-icon"
                style={{
                  display: "inline-block",
                  marginRight: "12px",
                  marginLeft: "3px",
                  transform: "rotate(90deg)",
                  fontSize: "14px",
                }}
              ></span>
              <Trans>More actions</Trans>
            </p>

            <span
              className="icon-dropdown icon-export-all"
              style={{ left: "95px" }}
            ></span>
          </div>
        </div>
      </div>
      <MarkAction {...(markActionProps as any)} />
      <MoreAction {...(moreActionProps as any)} />
    </>
  );
};

export default ActionDialog;
