import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import React, { useCallback, useEffect, useState } from "react";
import "./sidebar.css";
import { sideMenu } from "../../constants/sideMenu";
import toast from "react-hot-toast";
import {
  addBooksToFavorite,
  isBookDragEvent,
  parseBookDragData,
} from "../../utils/reader/bookDrag";
import { useAppStore } from "../../store/useAppStore";

export interface SidebarState {
  hoverMode: string;
  dropTarget: string;
}

const Sidebar = () => {
  const mode = useAppStore((s) => s.sidebar.mode);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const handleMode = useAppStore((s) => s.handleMode);
  const handleSearch = useAppStore((s) => s.handleSearch);
  const handleSelectBook = useAppStore((s) => s.handleSelectBook);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [state, setState] = useState<SidebarState>(() => ({
    hoverMode: "",
    dropTarget: "",
  }));

  const handleDocumentDragEnd = useCallback(() => {
    setState((prev) => ({ ...prev, dropTarget: "" }));
  }, []);

  useEffect(() => {
    handleMode(
      document.URL.split("/").reverse()[0] === "empty"
        ? "home"
        : document.URL.split("/").reverse()[0]
    );
    document.addEventListener("dragend", handleDocumentDragEnd);
    return () => {
      document.removeEventListener("dragend", handleDocumentDragEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 路由与侧栏状态必须原子切换（详见 router/index.tsx 对
  // useTransitions 的说明）：navigate 与 handleMode/handleSearch 等
  // Zustand 更新同处同步 lane，React 自动批处理会把它们合入同一次
  // 提交，浏览器不会画出一帧「侧栏已切换、内容区仍旧视图」的混合画面。
  const handleSidebar = (mode: string) => {
    handleSelectBook(false);
    navigate(`/manager/${mode}`);
    handleMode(mode);
    handleSearch(false);
  };
  const handleHover = (mode: string) => {
    setState((prev) => ({ ...prev, hoverMode: mode }));
  };
  const handleFavoriteDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setState((prev) => ({ ...prev, dropTarget: "" }));
    if (!isBookDragEvent(event)) return;

    const bookKeys = parseBookDragData(event);
    if (bookKeys.length === 0) return;

    const added = addBooksToFavorite(bookKeys);
    if (added === 0) {
      toast(t("Duplicate book"));
      return;
    }
    toast.success(t("Addition successful"));
    handleFetchBooks();
    // 与 handleSidebar 同理：路由与 mode 同步原子提交（见 router 配置）。
    handleMode("favorite");
    navigate("/manager/favorite");
  };
  const getBookDragHandlers = (
    targetId: string,
    onDrop: (event: React.DragEvent) => void
  ) => ({
    onDragEnter: (event: React.DragEvent) => {
      if (isBookDragEvent(event)) {
        event.preventDefault();
        setState((prev) => ({ ...prev, dropTarget: targetId }));
      }
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setState((prev) => ({ ...prev, dropTarget: "" }));
      }
    },
    onDragOver: (event: React.DragEvent) => {
      if (isBookDragEvent(event)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }
    },
    onDrop,
  });
  const isBookDropTarget = (mode: string) => mode === "favorite";

  const renderSideMenu = () => {
    return sideMenu.map((item) => {
      const isDropTarget = isBookDropTarget(item.mode);
      return (
        <li
          key={item.name}
          className={
            (mode === item.mode
              ? "active side-menu-item"
              : "side-menu-item") +
            (state.dropTarget === item.mode ? " side-menu-drop-target" : "")
          }
          id={`sidebar-${item.icon}`}
          onClick={() => {
            handleSidebar(item.mode);
          }}
          onMouseEnter={() => {
            handleHover(item.mode);
          }}
          onMouseLeave={() => {
            handleHover("");
          }}
          style={isCollapsed ? { width: 40, marginLeft: 15 } : {}}
          {...(isDropTarget
            ? getBookDragHandlers(item.mode, handleFavoriteDrop)
            : {})}
        >
          {mode === item.mode ? (
            <div className="side-menu-selector-container"></div>
          ) : null}
          {state.hoverMode === item.mode ? (
            <div className="side-menu-hover-container"></div>
          ) : null}
          <div
            className={
              mode === item.mode
                ? "side-menu-selector active-selector"
                : "side-menu-selector "
            }
          >
            <div
              className="side-menu-icon"
              style={isCollapsed ? {} : { marginLeft: "38px" }}
            >
              <span
                className={
                  mode === item.mode
                    ? `icon-${item.icon}  active-icon`
                    : `icon-${item.icon}`
                }
                style={
                  isCollapsed
                    ? { position: "relative", marginLeft: "-9px" }
                    : {}
                }
              ></span>
            </div>

            <span
              style={
                isCollapsed
                  ? { display: "none", width: "70%" }
                  : { width: "60%" }
              }
            >
              {t(item.name)}
            </span>
          </div>
        </li>
      );
    });
  };

  return (
    <>
      <div
        className="sidebar"
        style={isCollapsed ? { width: "70px" } : {}}
      >
        <div
          className="side-menu-container-parent"
          style={isCollapsed ? { width: "70px" } : {}}
        >
          <ul className="side-menu-container">{renderSideMenu()}</ul>
        </div>
        {/* Stats button at the bottom */}
        <div className="side-menu-about" style={{ paddingBottom: 8 }}>
          <div
            className={"side-menu-selector"}
            style={{ cursor: "pointer" }}
            onClick={() => {
              navigate("/stats");
            }}
          >
            <div
              className="side-menu-icon"
              style={
                isCollapsed
                  ? {}
                  : { marginLeft: "20px", marginRight: "15px" }
              }
            >
              <span
                className="icon-chart sidebar-action-icon"
                style={
                  isCollapsed
                    ? {
                        position: "relative",
                        marginLeft: "-0px",
                        fontSize: 14,
                      }
                    : { fontSize: 14 }
                }
              ></span>
            </div>
            <span
              style={
                isCollapsed
                  ? { display: "none", width: "70%" }
                  : { width: "61%" }
              }
            >
              {t("Reading Stats")}
            </span>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
