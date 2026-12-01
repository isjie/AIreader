import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import "./noteList.css";
import CardList from "../cardList";
import NoteTag from "../../../components/noteTag";
import Empty from "../../emptyPage";
import { Trans } from "react-i18next";
import ConfigUtil from "../../../utils/file/configUtil";
import BookUtil from "../../../utils/file/bookUtil";
import Note from "../../../models/Note";
import { useAppStore } from "../../../store/useAppStore";

/**
 * 笔记 / 高亮列表（note 与 highlight 两个路由共用本组件）。
 *
 * 数据流（v101 重构）：列表内容一律从 store **派生**，不再复制到本地
 * state。旧实现把 notes/highlights 镜像进 useState([]) 再用 effect
 * 异步同步，导致每次挂载的首帧必然是「空数组 → 全屏空态插图」的假空
 * 帧，随后才被真实数据替换——这正是切换视图时列表闪一下的根源。
 *
 * 本地 state 只保留真正的用户交互状态：标签筛选与按书筛选的查询结果
 * （null = 未筛选，直接显示 store 全量）。store 数据在 Manager 启动时
 * 已加载，笔记的新增/编辑/删除由各自动作显式调用 handleFetchNotes
 * 刷新，因此本组件不再重复拉库。
 */
const NoteList = () => {
  const notes = useAppStore((s) => s.reader.notes);
  const highlights = useAppStore((s) => s.reader.highlights);
  const isSearch = useAppStore((s) => s.manager.isSearch);
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const searchResults = useAppStore((s) => s.manager.searchResults);
  const tabMode = useAppStore((s) => s.sidebar.mode);
  const { t } = useTranslation();
  const [tag, setTag] = useState<string[]>([]);
  const [filterResult, setFilterResult] = useState<Note[] | null>(null);
  const [bookNamesMap, setBookNamesMap] = useState<Record<string, string>>({});

  // 当前 tab 的全量数据：同步派生，首帧即有内容，无空窗帧。
  const sourceNotes = tabMode === "note" ? notes : highlights;
  const cards = isSearch ? searchResults : filterResult ?? sourceNotes;

  // 切换笔记/高亮时重置筛选交互状态。本组件被两个路由复用（React
  // 保留实例不重挂载），必须显式重置，否则旧 tab 的筛选会泄漏过去。
  useEffect(() => {
    setTag([]);
    setFilterResult(null);
  }, [tabMode]);

  // 书名映射是纯展示加速：异步补全不影响列表骨架，首帧缺失时书名
  // 留空，随后无缝填入。cancelled 守卫防止快速切换 tab 后旧请求覆盖。
  useEffect(() => {
    let cancelled = false;
    const keys = Array.from(new Set(sourceNotes.map((note) => note.bookKey)));
    BookUtil.getBookNamesMapByKeys(keys).then((map) => {
      if (!cancelled) setBookNamesMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, [sourceNotes]);

  const handleTag = async (newTag: string[]) => {
    setTag(newTag);
    if (newTag.length === 0) {
      setFilterResult(null);
      return;
    }
    const tagged = await ConfigUtil.getNoteWithTags(newTag);
    setFilterResult(
      tagged.filter((note) =>
        tabMode === "note"
          ? note.notes !== "" && note.notes !== "annotation"
          : note.notes === ""
      )
    );
  };

  const handleBookFilter = async (bookKey: string) => {
    // 「Please select」等价于清除筛选，回到全量视图。
    if (!bookKey) {
      setFilterResult(null);
      return;
    }
    setFilterResult(
      await ConfigUtil.getNotesByBookKeyAndTypeWithSort(bookKey, tabMode)
    );
  };

  return (
    <div
      className="note-list-container-parent"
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
      <div className="note-list-header">
        <div className="note-tags" style={{ width: "calc(100% - 240px)" }}>
          <NoteTag {...({ handleTag: handleTag } as any)} />
        </div>
        {cards.length > 0 && (
          <div style={{ marginRight: "10px", marginTop: "3px" }}>
            <span className="note-list-filter-label">
              <Trans>Filter by book</Trans>
            </span>

            <select
              name=""
              className="lang-setting-dropdown"
              onChange={(event) => handleBookFilter(event.target.value)}
            >
              {[
                { value: "", label: t("Please select") },
                ...sourceNotes
                  .map((note) => {
                    return {
                      label: bookNamesMap[note.bookKey] || "Unknown book",
                      value: note.bookKey,
                    };
                  })
                  .filter(
                    (item, index, self) =>
                      self.findIndex((t) => t.label === item.label) === index
                  ),
              ].map((item) => (
                <option
                  value={item.value}
                  key={item.value}
                  className="lang-setting-option"
                >
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {cards.length === 0 ? (
        /* 空态容器沿用 fixed 视口坐标层：Empty 的 .empty-page-container
         * 以视口为参照绝对定位（与 empty 路由一致），包一层 fixed 才能让
         * 它在 note 路由内复用同一套坐标。筛选无结果时不显示插图。 */
        <div
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            width: "100%",
            height: "100%",
            zIndex: -1,
          }}
        >
          {tag.length === 0 && <Empty />}
        </div>
      ) : (
        /* searchResults 在 store 中声明为 number[]，与卡片数据结构错位，
         * 是搜索联动笔记列表的历史遗留（旧实现同样以 as any 传入）。
         * 保持既有运行时行为，待搜索功能专项时再统一类型。 */
        <CardList
          {...({ cards, mode: tabMode, bookNamesMap } as any)}
        />
      )}
    </div>
  );
};

export default NoteList;
