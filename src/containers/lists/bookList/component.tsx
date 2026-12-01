import { useLatest } from "../../../utils/hooks/useLatest";
import { useTranslation } from "react-i18next";
import React, { useEffect, useMemo, useRef, useState } from "react";
import "./booklist.css";
import BookCardItem from "../../../components/bookCardItem";
import BookListItem from "../../../components/bookListItem";
import BookCoverItem from "../../../components/bookCoverItem";
import BookModel from "../../../models/Book";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import ViewMode from "../../../components/viewMode";
import SelectBook from "../../../components/selectBook";
import { Trans } from "react-i18next";
import Book from "../../../models/Book";
import { isElectron } from "react-device-detect";
import { throttle } from "../../../utils/common";
import { useAppStore } from "../../../store/useAppStore";
import {
  filterBooksByDirectFolder,
  filterBooksByFolder,
  getChildFolders,
  type FolderChild,
} from "../../../utils/file/folderLibrary";
import { useFolderLibraryActions } from "../../../utils/hooks/useFolderLibraryActions";

export interface BookListState {
  displayedBooksCount: number;
  isLoadingMore: boolean;
  fullBooksData: BookModel[];
  cardScale: number;
  readingStatusFilter: string;
}

declare var window: any;
let currentBookMode = "home";
function getBookCountPerPage() {
  const container = document.querySelector(
    ".book-list-container"
  ) as HTMLElement;
  if (!container) return 24; // fallback
  const containerWidth = container.clientWidth;
  const containerHeight = container.clientHeight;
  const bookWidth = 133;
  const bookHeight = 201;
  const columns = Math.max(1, Math.floor(containerWidth / bookWidth));
  const rows = Math.max(1, Math.floor(containerHeight / bookHeight)) + 2;
  return columns * rows;
}

const BookList = () => {
  const books = useAppStore((s) => s.manager.books);
  const mode = useAppStore((s) => s.sidebar.mode);
  const selectedBooks = useAppStore((s) => s.manager.selectedBooks);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const searchResults = useAppStore((s) => s.manager.searchResults);
  const isSearch = useAppStore((s) => s.manager.isSearch);
  const isSelectBook = useAppStore((s) => s.manager.isSelectBook);
  const viewMode = useAppStore((s) => s.manager.viewMode);
  const activeFolder = useAppStore((s) => s.library.activeFolder);
  const bookPaths = useAppStore((s) => s.library.bookPaths);
  const bookRecords = useAppStore((s) => s.library.bookRecords);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const handleLoadMore = useAppStore((s) => s.handleLoadMore);
  const handleActiveFolder = useAppStore((s) => s.handleActiveFolder);
  const { isBusy, addFolder } = useFolderLibraryActions();
  const { t } = useTranslation();
  const scrollContainer = useRef<HTMLUListElement | null>(null);
  const [state, setState] = useState<BookListState>(() => ({
    displayedBooksCount: 24,
    isLoadingMore: false,
    fullBooksData: [],
    cardScale: parseFloat(ConfigService.getReaderConfig("cardScale") || "1"),
    readingStatusFilter: "",
  }));

  const stateRef = useLatest(state);

  /**
   * 逐层浏览：当前目录的直接子文件夹。只在进入/切换目录或路径索引
   * 变化时读一次磁盘，书数由预归一化索引在内存里统计。搜索是全局
   * 动作，结果里不混入文件夹卡片。
   */
  const showFolderCards = mode === "home" && Boolean(activeFolder) && !isSearch;
  const childFolders = useMemo<FolderChild[]>(
    () =>
      showFolderCards
        ? getChildFolders(activeFolder as string, bookPaths || [])
        : [],
    [showFolderCards, activeFolder, bookPaths]
  );

  const handleKeyFilter = (items: any[], arr: string[]) => {
    let itemArr: any[] = [];
    arr.forEach((item) => {
      items.forEach((subItem: any) => {
        if (subItem.key === item) {
          itemArr.push(subItem);
        }
      });
    });
    return itemArr;
  };

  //get the searched books according to the index
  const handleIndexFilter = (items: any, arr: number[]) => {
    let itemArr: any[] = [];
    arr.forEach((item) => {
      items[item] && itemArr.push(items[item]);
    });
    return itemArr;
  };

  const filterBooksByReadingStatus = (
    books: Book[],
    status: string
  ): Book[] => {
    if (!status) return books;
    return books.filter((book) => {
      const record = ConfigService.getObjectConfig(
        book.key,
        "recordLocation",
        {}
      );
      const percentage: string =
        record && record.percentage ? record.percentage : "";
      if (status === "unread") {
        return !percentage || percentage === "0";
      } else if (status === "reading") {
        return percentage && percentage !== "0" && percentage !== "1";
      } else if (status === "finished") {
        return percentage === "1";
      }
      return true;
    });
  };

  const handleBooks = () => {
    let bookMode = isSearch
      ? "search"
      : mode === "favorite"
        ? "favorite"
        : mode === "recent"
          ? "recent"
          : "home";
    // 最近阅读：recentBooks 是有序列表（最新打开的书在最前），只保留
    // 仍在书库里的 key，并按该顺序呈现。Set 去重防御历史脏数据。
    const recentBookKeys = Array.from(
      new Set<string>(ConfigService.getAllListConfig("recentBooks") || [])
    );
    let filteredBooks =
      bookMode === "search"
        ? searchResults
        : bookMode === "favorite"
          ? handleKeyFilter(
              books,
              ConfigService.getAllListConfig("favoriteBooks")
            )
          : bookMode === "recent"
            ? handleKeyFilter(books, recentBookKeys)
            : books;
    // 逐层浏览：当前目录只显示「直接层」的书，更深层的书归到对应的
    // 子文件夹卡片（卡片展示递归总数），不再把整棵子树平铺成一堆书。
    // 搜索是全局动作，仍按整个文件夹子树过滤，保持既有搜索行为。
    if (mode === "home" && activeFolder) {
      filteredBooks = isSearch
        ? filterBooksByFolder(filteredBooks, activeFolder, bookPaths)
        : filterBooksByDirectFolder(filteredBooks, activeFolder, bookPaths);
    }
    if (stateRef.current.readingStatusFilter) {
      filteredBooks = filterBooksByReadingStatus(
        filteredBooks,
        stateRef.current.readingStatusFilter
      );
    }
    const topBookKeys: string[] = ConfigService.getAllListConfig("topBooks");
    if (topBookKeys.length > 0) {
      const topSet = new Set(topBookKeys);
      const topBooks = [...topBookKeys]
        .map((key) => filteredBooks.find((b) => b.key === key))
        .filter(Boolean) as Book[];
      const restBooks = filteredBooks.filter((b) => !topSet.has(b.key));
      filteredBooks = [...topBooks, ...restBooks];
    }
    return {
      books: filteredBooks,
      bookMode,
    };
  };

  /**
   * 首屏只做内存查找：完整记录由 handleFetchBooks 一次性缓存进 store，
   * 不再逐条 await 查库。原来几十次串行异步 IPC
   * 是打开文件夹变慢的另一处原因，IO 现已收敛在 store 一处。
   * 直接读 getState() 而非闭包变量，避免挂载时捕获到尚未刷新的空缓存。
   */
  const loadFullBooksData = (
    displayedBooksCount = stateRef.current.displayedBooksCount
  ) => {
    const { books } = handleBooks();
    const displayedBooks = books.slice(0, displayedBooksCount);
    const recordByKey = new Map(
      (useAppStore.getState().library.bookRecords || []).map((record) => [
        record.key,
        record,
      ])
    );
    const fullBooksData: Book[] = [];
    for (const entry of displayedBooks) {
      const record = recordByKey.get(entry.key);
      if (record) fullBooksData.push(record);
    }
    setState((prevState) => ({ ...prevState, fullBooksData }));
  };

  const handleFinishReading = async () => {
    if (!scrollContainer.current) return;
    if (scrollContainer.current && scrollContainer.current.scrollTop > 100) {
      //ignore if the scroll is not at top
    } else {
      handleFetchBooks();
    }
  };

  const loadMoreBooks = () => {
    const { books } = handleBooks();
    const { displayedBooksCount } = stateRef.current;

    if (displayedBooksCount >= books.length) {
      return;
    }

    setState((prevState) => ({ ...prevState, isLoadingMore: true }));
    handleLoadMore(true);
    setTimeout(() => {
      const newDisplayedBooksCount = Math.min(
        displayedBooksCount + getBookCountPerPage(),
        books.length
      );

      const newBooks = books.slice(displayedBooksCount, newDisplayedBooksCount);
      const recordByKey = new Map(
        (useAppStore.getState().library.bookRecords || []).map((record) => [
          record.key,
          record,
        ])
      );
      const newFullBooksData: Book[] = [];
      for (const entry of newBooks) {
        const record = recordByKey.get(entry.key);
        if (record) newFullBooksData.push(record);
      }

      setState((prevState) => ({
        ...prevState,
        displayedBooksCount: newDisplayedBooksCount,
        isLoadingMore: false,
        fullBooksData: [...stateRef.current.fullBooksData, ...newFullBooksData],
      }));
    }, 100);
  };

  const handleScroll = () => {
    const scrollContainerCurrent = scrollContainer.current;
    if (!scrollContainerCurrent || stateRef.current.isLoadingMore) return;

    const { scrollTop, scrollHeight, clientHeight } = scrollContainerCurrent;
    if (scrollTop + clientHeight >= scrollHeight - 300) {
      loadMoreBooks();
    }
  };

  const handleFinishReadingRef = useLatest(handleFinishReading);
  const handleScrollRef = useLatest(handleScroll);

  // 书库数据源由 Manager 启动时加载，变更动作（扫描/导入/删除）与阅读结束
  // 事件显式刷新。视图切换时不再重复拉整张 books 表：那会连锁触发三次
  // store 更新并重建整屏书卡，是「切到全部图书」卡顿的放大项（与 v101
  // NoteList 同一规矩：列表组件挂载不重复拉库）。

  useEffect(() => {
    const displayedBooksCount = getBookCountPerPage();
    setState((prevState) => ({
      ...prevState,
      displayedBooksCount,
    }));

    const resizeHandler = throttle(() => {
      //recount the book count per page when the window is resized
      handleFetchBooks();
    });
    window.addEventListener("resize", resizeHandler);

    const scrollContainerCurrent = scrollContainer.current;
    const scrollHandler = () => {
      handleScrollRef.current();
    };
    if (scrollContainerCurrent) {
      scrollContainerCurrent.addEventListener("scroll", scrollHandler);
    }

    const visibilityChangeHandler = async () => {
      if (document.visibilityState === "visible" && !isElectron) {
        await handleFinishReadingRef.current();
      }
    };
    document.addEventListener("visibilitychange", visibilityChangeHandler);

    const ipcRenderer = isElectron ? window.electronAPI : null;
    let readingFinishedHandler: ((config: any) => void) | null = null;
    if (isElectron) {
      readingFinishedHandler = async () => {
        handleFinishReadingRef.current();
      };
      ipcRenderer.on("reading-finished", readingFinishedHandler);
    }

    loadFullBooksData(displayedBooksCount);

    return () => {
      if (scrollContainerCurrent) {
        scrollContainerCurrent.removeEventListener("scroll", scrollHandler);
      }

      window.removeEventListener("resize", resizeHandler);

      document.removeEventListener("visibilitychange", visibilityChangeHandler);

      if (isElectron && readingFinishedHandler) {
        ipcRenderer.removeListener("reading-finished", readingFinishedHandler);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevPropsRef = useRef({
    books,
    searchResults,
    isSearch,
    mode,
    activeFolder,
    bookPaths,
    bookRecords,
  });
  useEffect(() => {
    const prevProps = prevPropsRef.current;
    prevPropsRef.current = {
      books,
      searchResults,
      isSearch,
      mode,
      activeFolder,
      bookPaths,
      bookRecords,
    };
    if (
      prevProps.books !== books ||
      prevProps.searchResults !== searchResults ||
      prevProps.isSearch !== isSearch ||
      prevProps.mode !== mode ||
      prevProps.activeFolder !== activeFolder ||
      prevProps.bookPaths !== bookPaths ||
      prevProps.bookRecords !== bookRecords
    ) {
      const nextDisplayedBooksCount = getBookCountPerPage();
      setState((prevState) => ({
        ...prevState,
        displayedBooksCount: nextDisplayedBooksCount,
        isLoadingMore: false,
      }));
      handleLoadMore(false);
      loadFullBooksData(nextDisplayedBooksCount);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    books,
    searchResults,
    isSearch,
    mode,
    activeFolder,
    bookPaths,
    bookRecords,
  ]);

  const prevReadingStatusFilterRef = useRef(state.readingStatusFilter);
  useEffect(() => {
    const prevReadingStatusFilter = prevReadingStatusFilterRef.current;
    prevReadingStatusFilterRef.current = state.readingStatusFilter;
    if (prevReadingStatusFilter !== state.readingStatusFilter) {
      loadFullBooksData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.readingStatusFilter]);

  const handleCardScaleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const scale = parseFloat(e.target.value);
    setState((prevState) => ({ ...prevState, cardScale: scale }));
    ConfigService.setReaderConfig("cardScale", String(scale));
  };

  const renderBookList = (books: Book[], bookMode: string) => {
    if (books.length === 0 && childFolders.length === 0 && !isSearch) {
      // 空态一律就地呈现（列表组件禁止 <Navigate> 改路由：那会把
      // LibraryHome 连同命令栏/筛选器一起踢飞，用户失去上下文——
      // 「选已读完变成图书库为空」正是这一处造成的）。按空的原因
      // 给对应提示，用户停留在原视图内可随时改筛选或返回上级。
      if (state.readingStatusFilter) {
        return (
          <li className="book-list-folder-empty">
            {t("No results found")}
          </li>
        );
      }
      if (mode === "home" && activeFolder) {
        return (
          <li className="book-list-folder-empty">
            {t("No books in this folder")}
          </li>
        );
      }
      return (
        <li className="book-list-folder-empty">
          {t(bookMode === "favorite" ? "No favorite books" : "Empty")}
        </li>
      );
    }
    if (bookMode !== currentBookMode) {
      currentBookMode = bookMode;
    }

    const filteredKeys = new Set(books.map((b) => b.key));
    const displayedBooks = isSearch
      ? books
      : state.fullBooksData.filter((b) => filteredKeys.has(b.key));

    const bookItems = displayedBooks.map((item: BookModel, index: number) => {
      return viewMode === "list" ? (
        <BookListItem
          key={index}
          {...({
            book: item,
            isSelected: selectedBooks.indexOf(item.key) > -1,
            allBooks: displayedBooks,
            bookIndex: index,
          } as any)}
        />
      ) : viewMode === "card" ? (
        <BookCardItem
          key={index}
          {...({
            book: item,
            cardScale: state.cardScale,
            isSelected: selectedBooks.indexOf(item.key) > -1,
            allBooks: displayedBooks,
            bookIndex: index,
          } as any)}
        />
      ) : (
        <BookCoverItem
          key={index}
          {...({
            book: item,
            isSelected: selectedBooks.indexOf(item.key) > -1,
            allBooks: displayedBooks,
            bookIndex: index,
          } as any)}
        />
      );
    });

    if (childFolders.length === 0) return bookItems;

    // 子文件夹卡片与书卡共用同一个 flex 网格：先目录、后当前层的书。
    // 卡片只负责导航，书籍的选中/删除/右键能力完全不受影响。
    const folderItems = childFolders.map((child) => (
      <li
        key={"folder:" + child.path}
        className={
          "book-list-folder-item" +
          (viewMode === "list" ? " book-list-folder-item--row" : "") +
          (viewMode === "cover" ? " book-list-folder-item--cover" : "")
        }
      >
        <div
          className="folder-card"
          role="button"
          tabIndex={0}
          title={child.path}
          onClick={() => handleActiveFolder(child.path)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              handleActiveFolder(child.path);
            }
          }}
        >
          <span className="icon-folder folder-card-icon"></span>
          <div className="folder-card-name">{child.name}</div>
          <div className="folder-card-meta">
            {t("Total books", { count: child.bookCount })}
          </div>
        </div>
      </li>
    ));
    return [...folderItems, ...bookItems];
  };

  if (!books) {
    return null;
  }
  if (!books[0]) {
    // home 路由整库为空：停留在书库视图内，保住命令栏（搜索 / 视图切换 /
    // 添加本地文件夹）。跳去 /manager/empty 会把 LibraryHome 连同工具栏
    // 一并拆掉，只剩一张没有按钮的插图页——这正是「点全部图书消失了」
    // 的根因。favorite / recent 在整库为空时同样不踢路由：继续走正常
    // 渲染路径，renderBookList 会就地给出空态提示。
    if (mode === "home") {
      return (
      <div
        className={
          "book-list-container-parent" +
          (mode === "home" && activeFolder
            ? " book-list-container-parent--with-breadcrumb"
            : "")
        }
        style={
          isCollapsed
            ? {
                width:
                  "calc(100vw - var(--sidebar-rail-width) - var(--content-gutter))",
                left: "calc(var(--sidebar-rail-width) + var(--content-gutter))",
              }
            : {}
        }
      >
        <div className="ui-empty-state book-list-empty-library">
            <span className="icon-books book-list-empty-library-icon"></span>
            <div className="book-list-empty-library-title">
              {t("Empty library")}
            </div>
            <div className="ui-empty-state-hint">
              {t("Use Add local folder to add books to your library")}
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
        </div>
      );
    }
  }
  const { books: displayedBookList, bookMode } = handleBooks();
  const totalBookCount = displayedBookList.length;
  return (
    <>
      <div
        className="book-list-header"
        style={
          isCollapsed
            ? {
                left: "calc(var(--sidebar-rail-width) + var(--content-gutter) + var(--book-bar-gap))",
                width:
                  "calc(100% - var(--sidebar-rail-width) - var(--content-gutter) - var(--book-bar-gap) * 2)",
              }
            : {}
        }
      >
        <SelectBook />

        <div
          style={isSelectBook ? { display: "none" } : {}}
          className="book-list-header-right"
        >
          {viewMode === "card" && (
            <input
              type="range"
              min="0.6"
              max="2"
              step="0.05"
              value={state.cardScale}
              onChange={handleCardScaleChange}
              className="book-card-scale-slider"
              title="Adjust cover size"
            />
          )}
          <div className="book-list-total-page">
            <Trans i18nKey="Total books" count={totalBookCount}>
              {"Total " + totalBookCount + " books"}
            </Trans>
          </div>
          <select
            className="lang-setting-dropdown book-list-status-filter"
            value={state.readingStatusFilter}
            onChange={(e) => {
              const value = e.target.value;
              setState((prevState) => ({
                ...prevState,
                readingStatusFilter: value,
              }));
            }}
          >
            <option value="" className="lang-setting-option">
              {t("All")}
            </option>
            <option value="unread" className="lang-setting-option">
              {t("Unread")}
            </option>
            <option value="reading" className="lang-setting-option">
              {t("CurrentlyReading")}
            </option>
            <option value="finished" className="lang-setting-option">
              {t("Finished")}
            </option>
          </select>
          <ViewMode />
        </div>
      </div>
      <div
        className={
          "book-list-container-parent" +
          (mode === "home" && activeFolder
            ? " book-list-container-parent--with-breadcrumb"
            : "")
        }
        style={
          isCollapsed
            ? {
                width:
                  "calc(100vw - var(--sidebar-rail-width) - var(--content-gutter))",
                left: "calc(var(--sidebar-rail-width) + var(--content-gutter))",
              }
            : {}
        }
      >
        <div className="book-list-container">
          <ul
            className={
              "book-list-item-box" +
              (viewMode === "cover" ? " book-list-cover-box" : "")
            }
            ref={scrollContainer}
            style={{ "--card-scale": state.cardScale } as React.CSSProperties}
          >
            {renderBookList(displayedBookList, bookMode)}
          </ul>
        </div>
      </div>
    </>
  );
};

export default BookList;
