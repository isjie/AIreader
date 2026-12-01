import { useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import "./header.css";
import SearchBox from "../../components/searchBox";
import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import { isElectron } from "react-device-detect";
import {
  upgradeConfig,
  upgradeStorage,
} from "../../utils/file/common";
import DatabaseService from "../../utils/storage/databaseService";
import BookUtil from "../../utils/file/bookUtil";
import { getNotification } from "../../utils/request/common";
import { useAppStore } from "../../store/useAppStore";

export interface HeaderState {
  isHidePro: boolean;
  notificationCount: number;
}

declare var window: any;

const Header = () => {
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const isHome = useAppStore((s) => s.sidebar.mode === "home");
  const currentBook = useAppStore((s) => s.book.currentBook);
  const isAuthed = useAppStore((s) => s.manager.isAuthed);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const handleFetchAuthed = useAppStore((s) => s.handleFetchAuthed);
  const handleReadingBook = useAppStore((s) => s.handleReadingBook);
  const navigate = useNavigate();
  const [state, setState] = useState<HeaderState>({
    isHidePro: false,
    notificationCount: 0,
  });

  const prevIsAuthedRef = useRef<boolean>(isAuthed);

  const setPartialState = (partial: Partial<HeaderState>) => {
    setState((prevState) => ({ ...prevState, ...partial }));
  };

  const handleOpenLastReadBook = async () => {
    let hasExternalFile = false;
    //open book when app start
    if (isElectron) {
      hasExternalFile = await window.electronAPI.invoke(
        "has-external-open-request"
      );
    }
    if (
      ConfigService.getReaderConfig("isOpenBook") === "yes" &&
      !currentBook.key &&
      !hasExternalFile
    ) {
      let lastReadBookKey = ConfigService.getAllListConfig("recentBooks")[0];
      if (lastReadBookKey) {
        let fullBook = await DatabaseService.getRecord(
          lastReadBookKey,
          "books"
        );
        if (fullBook) {
          handleReadingBook(fullBook);
          BookUtil.redirectBook(fullBook);
        }
      }
    }
  };

  const handleFinishUpgrade = () => {
    handleFetchBooks();
    setTimeout(() => {
      if (useAppStore.getState().sidebar.mode === "home") {
        navigate("/manager/home");
      }
    }, 2000);
  };


  useEffect(() => {
    const registeredIpcHandlers: [string, (...args: any[]) => any][] = [];

    const init = async () => {
      handleFetchAuthed();
      if (isElectron) {
        const fs = window.electronAPI.fs;
        const path = window.electronAPI.path;
        const ipcRenderer = window.electronAPI;
        const dirPath = ipcRenderer.sendSync("user-data", "ping");
        if (!fs.existsSync(dirPath)) {
          fs.mkdirSync(path.join(dirPath, "data", "book"), { recursive: true });
        }

        if (
          ConfigService.getReaderConfig("storageLocation") &&
          !ConfigService.getItem("storageLocation")
        ) {
          ConfigService.setItem(
            "storageLocation",
            ConfigService.getReaderConfig("storageLocation")
          );
        }
        if (ConfigService.getReaderConfig("isHidePro") === "yes") {
          setPartialState({ isHidePro: true });
        }

        //Check for data update
        //upgrade data from old version
        let res1 = await upgradeStorage(handleFinishUpgrade);
        let res2 = await upgradeConfig();
        if (!res1 || !res2) {
          console.error("upgrade failed");
        }

        const openBookFromLinkHandler = async (config: any) => {
          const book = await DatabaseService.getRecord(config.bookKey, "books");
          if (book) {
            BookUtil.redirectBook(book);
          }
        };
        const openNoteFromLinkHandler = async (config: any) => {
          const note = await DatabaseService.getRecord(config.noteKey, "notes");
          if (!note) return;
          const book = await DatabaseService.getRecord(note.bookKey, "books");
          if (!book) return;
          let bookLocation: any = {};
          try {
            bookLocation = JSON.parse(note.cfi) || {};
          } catch (error) {
            bookLocation.cfi = note.cfi;
            bookLocation.chapterTitle = note.chapter;
          }
          if (bookLocation.fingerprint) {
            bookLocation.chapterDocIndex = bookLocation.page - 1 + "";
            bookLocation.chapterHref = "title" + (bookLocation.page - 1);
          }
          ConfigService.setObjectConfig(
            note.bookKey,
            bookLocation,
            "recordLocation"
          );
          BookUtil.redirectBook(book);
        };
        const chatMessageHandler = async (msg: any) => {
          if (msg.payload.event === "new-message") {
            ConfigService.setReaderConfig("isAllowNotification", "yes");
          }
        };
        registeredIpcHandlers.push(
          ["open-book-from-link", openBookFromLinkHandler],
          ["open-note-from-link", openNoteFromLinkHandler],
          ["chat-message", chatMessageHandler]
        );
        for (const [channel, handler] of registeredIpcHandlers) {
          ipcRenderer.on(channel, handler);
        }
      } else {
        await upgradeConfig();
      }
      handleOpenLastReadBook();
    };
    init();

    return () => {
      if (isElectron) {
        const ipcRenderer = window.electronAPI;
        for (const [channel, handler] of registeredIpcHandlers) {
          ipcRenderer.removeListener(channel, handler);
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const wasAuthed = prevIsAuthedRef.current;
    prevIsAuthedRef.current = isAuthed;
    if (!isAuthed || wasAuthed) {
      return;
    }
    const handleAuthed = async () => {
      if (ConfigService.getReaderConfig("isAllowNotification") === "yes") {
        getNotification().then((res) => {
          if (
            res.data &&
            res.data.result === "ok" &&
            res.data.unread &&
            res.data.unread > 0
          ) {
            setPartialState({ notificationCount: res.data.unread });
            ConfigService.setReaderConfig("isAllowNotification", "no");
          }
        });
      }
    };
    handleAuthed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed]);

  return (
    <div className="header" style={isCollapsed ? { left: "70px" } : {}}>
      {/* home 路由的搜索框已并入书库命令栏（LibraryToolbar），这里只保留
       * 页眉带本身作为命令栏的背景区；其余路由（笔记 / 高亮 / 最近 / 喜爱）
       * 没有命令栏，仍由页眉承载全书库搜索框。 */}
      {!isHome && (
        <div className="header-search-container">
          <SearchBox />
        </div>
      )}
    </div>
  );
};

export default Header;
