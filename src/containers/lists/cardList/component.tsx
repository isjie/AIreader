import { useLatest } from "../../../utils/hooks/useLatest";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import "./cardList.css";
import NoteModel from "../../../models/Note";
import { Trans } from "react-i18next";
import { Navigate } from "react-router-dom";
import BookUtil from "../../../utils/file/bookUtil";
import toast from "react-hot-toast";
import BookModel from "../../../models/Book";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import DatabaseService from "../../../utils/storage/databaseService";
import Note from "../../../models/Note";
import NoteContent from "../../../components/noteContent";
import { useAppStore } from "../../../store/useAppStore";

export interface CardListProps {
  cards: NoteModel[];
  mode: string;
  bookNamesMap: { [key: string]: string };
}

const CardList = (props: CardListProps) => {
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const chapters = useAppStore((s) => s.reader.chapters);
  const books = useAppStore((s) => s.manager.books);
  const handleReadingBook = useAppStore((s) => s.handleReadingBook);
  const handleShowPopupNote = useAppStore((s) => s.handleShowPopupNote);
  const handleNoteKey = useAppStore((s) => s.handleNoteKey);
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<any>(null);
  const [state, setState] = useState<Record<string, any>>({
    displayedCards: [],
    currentPage: 1,
    itemsPerPage: 16,
    // 首屏记录需要异步查库补全（列表数据只是投影），加载期间渲染占位
    // 卡片撑住布局，避免「空白容器 → 卡片突现」的第二层闪烁。
    isLoading: true,
  });
  const stateRef = useLatest(state);
  const propsRef = useLatest(props);

  const loadInitialCards = async () => {
    const sortedCards = [...propsRef.current.cards];
    const { itemsPerPage } = stateRef.current;

    const screenHeight = window.innerHeight;
    const adaptiveItemsPerPage =
      screenHeight > 800 ? itemsPerPage + 8 : itemsPerPage;
    const initialCards = sortedCards.slice(0, adaptiveItemsPerPage);
    // 并发取全量记录：列表数据只是 key 投影，逐条串行 await 会把首屏
    // 空窗放大 N 倍往返时间。
    const records = await Promise.all(
      initialCards.map((card) => DatabaseService.getRecord(card.key, "notes"))
    );

    setState({
      displayedCards: records.filter(Boolean),
      currentPage: 1,
      isLoading: false,
      itemsPerPage: adaptiveItemsPerPage,
    });
  };

  const loadMoreCards = () => {
    let sortedCards = [...propsRef.current.cards];
    const { displayedCards, currentPage, itemsPerPage, isLoading } =
      stateRef.current;

    if (isLoading || displayedCards.length >= sortedCards.length) {
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true }));

    setTimeout(async () => {
      const nextPage = currentPage + 1;
      const startIndex = currentPage * itemsPerPage;
      const endIndex = nextPage * itemsPerPage;
      const newCards = sortedCards.slice(startIndex, endIndex);
      const records = await Promise.all(
        newCards.map((card) => DatabaseService.getRecord(card.key, "notes"))
      );

      setState((prev) => ({
        ...prev,
        displayedCards: [
          ...prev.displayedCards,
          ...records.filter(Boolean),
        ],
        currentPage: nextPage,
        isLoading: false,
      }));
    }, 200);
  };

  const handleScroll = () => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }

    scrollTimerRef.current = setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;

      const { scrollTop, scrollHeight, clientHeight } = container;

      if (scrollHeight - scrollTop - clientHeight < 100) {
        loadMoreCards();
      }
    }, 100);
  };

  useEffect(() => {
    loadInitialCards();
    const container = containerRef.current;
    if (container) {
      container.addEventListener("scroll", handleScroll);
    }
    return () => {
      if (container) {
        container.removeEventListener("scroll", handleScroll);
      }
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const isFirstRef = useRef(true);
  useEffect(() => {
    if (isFirstRef.current) {
      isFirstRef.current = false;
      return;
    }
    loadInitialCards();
  }, [props.cards]);

  const formatTimestamp = (timestamp: string) => {
    try {
      const date = new Date(parseInt(timestamp));
      return date.toLocaleString();
    } catch (error) {
      return timestamp;
    }
  };

  const handleJump = async (note: NoteModel) => {
    note = await DatabaseService.getRecord(note.key, "notes");
    let book: BookModel | null = null;
    for (let i = 0; i < books.length; i++) {
      if (books[i].key === note.bookKey) {
        book = await DatabaseService.getRecord(books[i].key, "books");
        break;
      }
    }
    if (!book) {
      toast(t("Book not exists"));
      return;
    }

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
    ConfigService.setObjectConfig(note.bookKey, bookLocation, "recordLocation");

    BookUtil.redirectBook(book);
  };

  let { cards } = props;
  const { displayedCards, isLoading } = state;

  // 空态由 NoteList 统一裁决（未筛选且无数据才显示空态插图）；本组件
  // 只负责渲染卡片，绝不自行改路由——历史上的 <Navigate to="empty">
  // 兜底曾让筛选/搜索的短暂空数组把用户整个踢出当前视图。

  // 首屏占位数量：与 loadInitialCards 的自适应条数同口径，同步可算。
  const placeholderCount = Math.min(
    window.innerHeight > 800 ? 16 + 8 : 16,
    cards.length
  );
  const placeholderStyle =
    props.mode === "note" ? { height: "250px" } : {};

  const renderCardListItem = (notes: any[]) => {
    return notes.map((item: NoteModel, index: number) => {
      return (
        <li
          className="card-list-item"
          key={index}
          style={
            props.mode === "note" && !isCollapsed
              ? { height: "250px" }
              : props.mode === "note" && isCollapsed
                ? { height: "250px", width: "calc(50vw - 70px)" }
                : isCollapsed
                  ? { width: "calc(50vw - 70px)" }
                  : {}
          }
        >
          <div className="card-list-item-card">
            <div
              className="card-list-item-title"
              style={{ padding: 15, opacity: 0.6 }}
            >
              {formatTimestamp(item.key)}
            </div>
            <div className="card-list-item-text-parent">
              <div className="card-list-item-note">
                {props.mode === "note" ? (
                  <NoteContent content={item.notes} type={item.type} />
                ) : (
                  item.text
                )}
              </div>
            </div>
            {props.mode === "note" ? (
              <div className="card-list-item-text-note">
                <div className="card-list-item-text">{item.text}</div>
              </div>
            ) : null}

            <div className="card-list-item-citation">
              <div className="card-list-item-title">
                <Trans>From</Trans>《
              </div>
              <div className="card-list-item-chapter card-list-item-title">
                {props.bookNamesMap[item.bookKey]}
              </div>
              <div className="card-list-item-chapter card-list-item-title">
                》{item.chapter}
              </div>
            </div>
            <div className="card-list-item-show-more-container">
              <span
                data-tooltip-id="my-tooltip"
                data-tooltip-content={t("Edit")}
              >
                <span
                  className="icon-edit-line"
                  style={{
                    fontSize: "22px",
                    marginRight: "15px",
                    marginLeft: "15px",
                  }}
                  onClick={() => {
                    handleNoteKey(item.key);
                    handleShowPopupNote(true);
                  }}
                ></span>
              </span>

              <span
                data-tooltip-id="my-tooltip"
                data-tooltip-content={t("Show in the book")}
              >
                <span
                  className="icon-idea-line"
                  style={{
                    fontSize: "22px",

                    fontWeight: 400,
                  }}
                  onClick={() => {
                    handleJump(item);
                  }}
                ></span>
              </span>

              <span
                data-tooltip-id="my-tooltip"
                data-tooltip-content={t("Copy note link")}
              >
                <span
                  className="icon-copy-line"
                  style={{
                    fontSize: "18px",
                    marginLeft: "15px",
                    position: "relative",
                    top: "2px",
                  }}
                  onClick={() => {
                    const link = `aireader://open-note?noteKey=${item.key}`;
                    navigator.clipboard.writeText(link).then(() => {
                      toast(t("Copied"));
                    });
                  }}
                ></span>
              </span>
            </div>
          </div>
        </li>
      );
    });
  };

  return (
    <div className="card-list-container" ref={containerRef}>
      {renderCardListItem(displayedCards)}
      {isLoading &&
        Array.from({ length: placeholderCount }).map((_, index) => (
          <li
            className="card-list-item card-list-item--placeholder"
            key={"placeholder-" + index}
            style={placeholderStyle}
          >
            <div className="card-list-item-card"></div>
          </li>
        ))}
    </div>
  );
};

export default CardList;
