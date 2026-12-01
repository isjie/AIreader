/* AIREADER-OFFLINE-GUARD */
import { create } from "zustand";
import BookModel from "../models/Book";
import PluginModel from "../models/Plugin";
import NoteModel from "../models/Note";
import BookmarkModel from "../models/Bookmark";
import HtmlBookModel from "../models/HtmlBook";
import Note from "../models/Note";
import Bookmark from "../models/Bookmark";
import {
  ConfigService,
  HighlightUtil,
  KookitConfig,
} from "../assets/lib/kookit-extra-browser.min";
import DatabaseService from "../utils/storage/databaseService";
import {
  fetchUserInfo,
  getUserRequest,
  resetUserRequest,
} from "../utils/request/user";
import { resetReaderRequest } from "../utils/request/reader";
import { resetThirdpartyRequest } from "../utils/request/thirdparty";
import { officialDictList, officialTranList } from "../constants/settingList";
import { buildBookPathIndex } from "../utils/file/bookPathIndex";
import type { BookPathEntry } from "../utils/file/bookPathIndex";
import { coverIndex } from "../utils/file/coverIndex";
import ConfigUtil from "../utils/file/configUtil";
import DictUtil from "../utils/file/dictUtil";
import TokenService from "../utils/storage/tokenService";
import { resolveStoredPlugin } from "../utils/plugins/records";
import { NATURAL_VOICE_SAPI_ADAPTER_PLUGIN_KEY } from "../utils/plugins/catalog";
import type { PluginConfig, PluginVoice } from "../utils/plugins/types";
import { handleExitApp } from "../utils/request/common";
import { HighlightValue } from "../utils/common";
import toast from "react-hot-toast";

const highlightUtil = new HighlightUtil(ConfigService);

// NaturalVoiceSAPIAdapter 的音色列表是动态的：每次加载插件时向主进程取一次。
// 主进程按应用生命周期缓存 PowerShell 枚举结果，重启应用后自动重新枚举。
const fetchDynamicVoiceList = async (
  plugin: PluginModel
): Promise<PluginVoice[] | null> => {
  if (window.electronAPI?.runtime?.platform !== "win32") {
    return null;
  }
  try {
    const request: { pluginKey: string; config: PluginConfig } = {
      pluginKey: plugin.key,
      config: (plugin.config || {}) as PluginConfig,
    };
    const voices = await window.electronAPI.invoke<PluginVoice[]>(
      "get-tts-voices",
      request
    );
    if (!Array.isArray(voices) || voices.length === 0) return null;
    return voices.map((voice) => ({
      ...voice,
      plugin: plugin.key,
    }));
  } catch (error) {
    console.error("Failed to load SAPI voice list:", error);
    return null;
  }
};

const initialManager = {
  books: null as unknown as BookModel[],
  plugins: null as unknown as PluginModel[],
  searchResults: [] as number[],
  isSearch: false,
  isShowPopupNote: false,
  isAuthed: true,
  userInfo: null as any,
  userConfig: null as any,
  isSettingOpen: false,
  isAboutDialogOpen: false,
  viewMode: "card",
  isShowLoading: false,
  isNewWarning: false,
  isDetailDialog: false,
  isLoadMore: false,
  isShowNew: false,
  isSelectBook: false,
  message: "Addition successful",
  refreshBookKey: "",
  settingMode: "general",
  pluginSettingTab: "",
  settingDrive: "",
  selectedBooks: [] as string[],
};

const initialBook = {
  isOpenEditDialog: false,
  isDetailDialog: false,
  isOpenDeleteDialog: false,
  isOpenActionDialog: false,
  isReading: false,
  currentBook: {} as BookModel,
  renderBookFunc: (() => {}) as () => void,
};

const initialReader = {
  bookmarks: [] as BookmarkModel[],
  notes: [] as NoteModel[],
  highlights: [] as NoteModel[],
  chapters: null as unknown as any[],
  currentChapter: "",
  currentChapterIndex: 0,
  highlight: highlightUtil.getNoteHighlightValue() as HighlightValue,
  backgroundColor:
    ConfigService.getReaderConfig("isMergeWord") === "yes"
      ? "rgba(0,0,0,0)"
      : ConfigService.getReaderConfig("backgroundColor")
        ? ConfigService.getReaderConfig("backgroundColor")
        : ConfigService.getReaderConfig("appSkin") === "night" ||
            (ConfigService.getReaderConfig("appSkin") === "system" &&
              ConfigService.getReaderConfig("isOSNight") === "yes")
          ? "rgba(44,47,49,1)"
          : "rgba(255,255,255,1)",
  noteKey: "",
  originalText: "",
  originalSentence: "",
  quoteText: "",
  htmlBook: null as unknown as HtmlBookModel,
  scale: ConfigService.getReaderConfig("scale") || "1",
  isFitPage: ConfigService.getReaderConfig("isFitPage") === "yes",
  margin: ConfigService.getReaderConfig("margin") || "0",
  section: null as any,
  readerMode: "double",
  isConvertOpen: false,
  isScaleOpen: false,
  isPdfCropOpen: false,
  isStudyLangOpen: false,
  isAssistReadOpen: false,
  isSpeechOpen: false,
  isAnnotationOpen: false,
  speechStartText: "",
  isSpeechAutoStart: false,
  isNavLocked: ConfigService.getReaderConfig("isNavLocked") === "yes",
  isSettingLocked: ConfigService.getReaderConfig("isSettingLocked") === "yes",
  isDockedRight: ConfigService.getReaderConfig("isDockedRight") === "yes",
  isHideFooter: ConfigService.getReaderConfig("isHideFooter") === "yes",
  isHideHeader: ConfigService.getReaderConfig("isHideHeader") === "yes",
  isHideBackground: ConfigService.getReaderConfig("isHideBackground") === "yes",
  isParagraphMode: false,
  isReadingRuler: false,
  isSpeedReading: false,
  isAutoReading: false,
  isMergeWord: ConfigService.getReaderConfig("isMergeWord") === "yes",
  isShowPageBorder: ConfigService.getReaderConfig("isShowPageBorder") === "yes",
  textOrientation: ConfigService.getReaderConfig("textOrientation") || "",
  jumpPosition: null as object | null,
};

const initialProgressPanel = {
  percentage: null as unknown as number,
};

const initialViewArea = {
  menuMode: "menu",
  isOpenMenu: false,
  isChangeDirection: false,
  isShowBookmark: false,
};

const initialSidebar = {
  mode: "home",
  isCollapsed: ConfigService.getReaderConfig("isCollapsed") === "yes",
};

/**
 * 文件夹书库的浏览状态。
 * - viewMode "folders"：网盘式文件夹页；"all"：全部图书平铺。
 * - activeFolder 为 null 表示停在文件夹页，非 null 表示已进入某个文件夹。
 * 两者正交但由下面的 action 统一维护，避免视图出现「在全部图书里却还
 * 带着某个文件夹」这类不可能状态。
 */
const initialLibrary = {
  viewMode: "folders" as "folders" | "all",
  activeFolder: null as string | null,
  /**
   * key → 外部原文件路径 的投影。manager.books 是排序后的 key-only 列表，
   * 不能用于路径归属判断；文件夹页、列表过滤、一键登记统一消费这份索引。
   * 由 handleFetchBooks 在每次书库刷新时重载，保证与 books 列表同步。
   */
  bookPaths: [] as BookPathEntry[],
  /**
   * books 表的完整记录缓存。原来 BookList 首屏/翻页要按 key 逐条
   * await DatabaseService.getRecord，几十次异步 IPC 串行下来明显拖慢
   * 打开文件夹。既然 handleFetchBooks 本来就读了一次全表，就在这里
   * 一起缓存，视图层只按 key 做内存查找，IO 收敛在 store 一处。
   */
  bookRecords: [] as BookModel[],
};

const initialBackupPage = {
  isBackup: false,
  isOpenTokenDialog: false,
  isOpenPopupOptionDialog: false,
  popupOptionUpdateIndex: 0,
  dataSourceList: [] as string[],
  loginOptionList: [] as { email: string; provider: string }[],
  defaultSyncOption: "",
};

export type stateType = {
  manager: typeof initialManager;
  book: typeof initialBook;
  reader: typeof initialReader;
  progressPanel: typeof initialProgressPanel;
  viewArea: typeof initialViewArea;
  sidebar: typeof initialSidebar;
  library: typeof initialLibrary;
  backupPage: typeof initialBackupPage;
};

export type AppActionName =
  | "handleAboutDialog"
  | "handleActionDialog"
  | "handleActiveFolder"
  | "handleAnnotationDialog"
  | "handleAssistReadDialog"
  | "handleAuthed"
  | "handleAutoReading"
  | "handleBackgroundColor"
  | "handleBookmarks"
  | "handleBooks"
  | "handleBookPaths"
  | "handleBookRecords"
  | "handleChangeDirection"
  | "handleCollapse"
  | "handleConvertDialog"
  | "handleCurrentChapter"
  | "handleCurrentChapterIndex"
  | "handleDataSourceList"
  | "handleDefaultSyncOption"
  | "handleDeleteDialog"
  | "handleDetailDialog"
  | "handleDockedRight"
  | "handleEditDialog"
  | "handleFetchAuthed"
  | "handleFetchBookmarks"
  | "handleFetchBooks"
  | "handleFetchDataSourceList"
  | "handleFetchDefaultSyncOption"
  | "handleFetchLoginOptionList"
  | "handleFetchNotes"
  | "handleFetchPercentage"
  | "handleFetchPlugins"
  | "handleFetchUserInfo"
  | "handleFetchViewMode"
  | "handleFitPage"
  | "handleHideBackground"
  | "handleHideFooter"
  | "handleHideHeader"
  | "handleHighlight"
  | "handleHighlights"
  | "handleHtmlBook"
  | "handleJumpPosition"
  | "handleLibraryView"
  | "handleLoadMore"
  | "handleLoadingDialog"
  | "handleLoginOptionList"
  | "handleMargin"
  | "handleMenuMode"
  | "handleMergeWord"
  | "handleMode"
  | "handleNavLock"
  | "handleNewDialog"
  | "handleNewWarning"
  | "handleNoteKey"
  | "handleNotes"
  | "handleOpenMenu"
  | "handleOriginalSentence"
  | "handleOriginalText"
  | "handleParagraphMode"
  | "handlePdfCropDialog"
  | "handlePercentage"
  | "handlePluginSettingTab"
  | "handlePlugins"
  | "handlePopupOptionDialog"
  | "handlePopupOptionUpdate"
  | "handleQuoteText"
  | "handleReaderMode"
  | "handleReadingBook"
  | "handleReadingRuler"
  | "handleReadingState"
  | "handleRefreshBookCover"
  | "handleRenderBookFunc"
  | "handleScale"
  | "handleScalePageDialog"
  | "handleSearch"
  | "handleSearchResults"
  | "handleSelectBook"
  | "handleSelectedBooks"
  | "handleSetting"
  | "handleSettingDrive"
  | "handleSettingLock"
  | "handleSettingMode"
  | "handleShowBookmark"
  | "handleShowBorder"
  | "handleShowPopupNote"
  | "handleSpeechAutoStart"
  | "handleSpeechDialog"
  | "handleSpeechStartText"
  | "handleSpeedReading"
  | "handleStudyLangDialog"
  | "handleTextOrientation"
  | "handleTokenDialog"
  | "handleUserInfo"
  | "handleViewMode";

export type AppState = stateType & {
  [K in AppActionName]: (...args: any[]) => any;
};

export const useAppStore = create<AppState>()((set, get) => {
  const setManager = (patch: Partial<typeof initialManager>) =>
    set((s) => ({ manager: { ...s.manager, ...patch } }));
  const setBook = (patch: Partial<typeof initialBook>) =>
    set((s) => ({ book: { ...s.book, ...patch } }));
  const setReader = (patch: Partial<typeof initialReader>) =>
    set((s) => ({ reader: { ...s.reader, ...patch } }));
  const setProgressPanel = (patch: Partial<typeof initialProgressPanel>) =>
    set((s) => ({ progressPanel: { ...s.progressPanel, ...patch } }));
  const setViewArea = (patch: Partial<typeof initialViewArea>) =>
    set((s) => ({ viewArea: { ...s.viewArea, ...patch } }));
  const setSidebar = (patch: Partial<typeof initialSidebar>) =>
    set((s) => ({ sidebar: { ...s.sidebar, ...patch } }));
  const setLibrary = (patch: Partial<typeof initialLibrary>) =>
    set((s) => ({ library: { ...s.library, ...patch } }));
  const setBackupPage = (patch: Partial<typeof initialBackupPage>) =>
    set((s) => ({ backupPage: { ...s.backupPage, ...patch } }));

  return {
    manager: initialManager,
    book: initialBook,
    reader: initialReader,
    progressPanel: initialProgressPanel,
    viewArea: initialViewArea,
    sidebar: initialSidebar,
    library: initialLibrary,
    backupPage: initialBackupPage,

    // manager
    handleBooks: (books: BookModel[]) => setManager({ books }),
    handleBookPaths: (bookPaths: BookPathEntry[]) => setLibrary({ bookPaths }),
    handleBookRecords: (bookRecords: BookModel[]) =>
      setLibrary({ bookRecords }),
    handlePlugins: (plugins: PluginModel[]) => setManager({ plugins }),
    handleSearch: (isSearch: boolean) => setManager({ isSearch }),
    handleRefreshBookCover: (key: string) =>
      setManager({ refreshBookKey: key }),
    handleUserInfo: (userInfo: any) => setManager({ userInfo }),
    handleDetailDialog: (isDetailDialog: boolean) =>
      setManager({ isDetailDialog }),
    handleSetting: (isSettingOpen: boolean) => setManager({ isSettingOpen }),
    handleAboutDialog: (isAboutDialogOpen: boolean) =>
      setManager({ isAboutDialogOpen }),
    handleSettingMode: (settingMode: string) => setManager({ settingMode }),
    handlePluginSettingTab: (pluginSettingTab: string) =>
      setManager({ pluginSettingTab }),
    handleShowPopupNote: (isShowPopupNote: boolean) =>
      setManager({ isShowPopupNote }),
    handleSettingDrive: (settingDrive: string) => setManager({ settingDrive }),
    handleViewMode: (mode: string) => setManager({ viewMode: mode }),
    handleLoadingDialog: (isShowLoading: boolean) =>
      setManager({ isShowLoading }),
    handleNewDialog: (isShowNew: boolean) => setManager({ isShowNew }),
    handleSelectBook: (isSelectBook: boolean) => setManager({ isSelectBook }),
    handleSelectedBooks: (selectedBooks: string[]) =>
      setManager({ selectedBooks }),
    handleNewWarning: (isNewWarning: boolean) => setManager({ isNewWarning }),
    handleLoadMore: (isLoadMore: boolean) => setManager({ isLoadMore }),
    handleAuthed: (isAuthed: boolean) => setManager({ isAuthed }),
    handleSearchResults: (searchResults: number[]) =>
      setManager({ searchResults }),
    handleFetchBooks: async () => {
      // 排序控件已移除，书库采用单一、稳定的默认顺序：最近阅读过的书
      // （按 recentBooks 的先后顺序）排在前面，其余保持数据库顺序。
      // 这样既让书库有确定的展示顺序，也不再需要一份没人能修改的
      // bookSortCode 配置和七分支的死排序代码。
      const allBookKeys: string[] =
        await DatabaseService.getAllRecordKeys("books");
      const recentBookKeys: string[] =
        ConfigService.getAllListConfig("recentBooks") || [];
      const sortedKeys = [
        ...recentBookKeys.filter((key) => allBookKeys.includes(key)),
        ...allBookKeys.filter((key) => !recentBookKeys.includes(key)),
      ];
      const bookList: { key: string }[] = sortedKeys.map((key) => ({ key }));

      get().handleBooks(bookList as BookModel[]);
      // 路径索引、完整记录缓存与排序后的 key 列表在同一次刷新中更新，
      // 避免文件夹页、列表过滤、一键登记读到与 books 不一致的旧数据。
      // 全表只读一次：索引的投影规则交给纯函数，完整记录直接缓存，
      // 视图层因此不再需要逐条查库，IO 收敛在 store 这一处。
      const pathRecords: BookModel[] =
        (await DatabaseService.getAllRecords("books")) || [];
      get().handleBookPaths(buildBookPathIndex(pathRecords));
      get().handleBookRecords(pathRecords);
      // 封面索引与书库数据同批刷新：一次异步 readdir（不阻塞渲染线程），
      // 之后书卡挂载只做内存查表。写/删封面处会 invalidate，下次 ensure 重建。
      coverIndex.invalidate();
      void coverIndex.ensure();
    },
    handleFetchUserInfo: async () => {
      let response = await fetchUserInfo();
      let userInfo: any = null;
      if (response.code === 200) {
        userInfo = response.data;
        ConfigService.setReaderConfig(
          "isEnableCloudSync",
          userInfo.is_enable_cloud_sync || "no"
        );
        if (
          userInfo.is_enable_cloud_sync === "yes" &&
          userInfo.default_sync_option &&
          userInfo.default_sync_token
        ) {
          if (
            ConfigService.getItem("defaultSyncOption") ===
            userInfo.default_sync_option
          ) {
            let encryptedToken = await TokenService.getToken(
              userInfo.default_sync_option + "_token"
            );
            if (encryptedToken !== userInfo.default_sync_token) {
              await TokenService.setToken(
                userInfo.default_sync_option + "_token",
                userInfo.default_sync_token
              );
            }
          }
        }
      }
      if (userInfo && userInfo.valid_until && userInfo.token_valid_until) {
        if (
          userInfo.valid_until > 0 &&
          userInfo.token_valid_until > 0 &&
          userInfo.valid_until > userInfo.token_valid_until
        ) {
          let userRequest = await getUserRequest();
          await userRequest.refreshUserToken();
          resetReaderRequest();
          resetUserRequest();
          resetThirdpartyRequest();
        }
      }

      get().handleUserInfo(userInfo);
      return userInfo;
    },
    handleFetchPlugins: async () => {
      DatabaseService.getAllRecords("plugins").then(async (pluginList) => {
        try {
          const legacyAiPlugins = pluginList.filter(
            (p: PluginModel) => p.type === "ai"
          );
          for (const p of legacyAiPlugins) {
            const existing = ConfigService.getObjectConfig(
              p.key,
              "aiModelConfig",
              null
            );
            if (!existing) {
              ConfigService.setObjectConfig(
                p.key,
                { key: p.key, displayName: p.displayName, config: p.config },
                "aiModelConfig"
              );
            }
            await DatabaseService.deleteRecord(p.key, "plugins");
          }
          pluginList = pluginList.filter((p: PluginModel) => p.type !== "ai");

          const resolvedPlugins = await Promise.all(
            pluginList.map((plugin) => resolveStoredPlugin(plugin))
          );
          pluginList = resolvedPlugins.filter((plugin): plugin is PluginModel =>
            Boolean(plugin)
          );

          await DictUtil.ensureMigrated();
          const localDictIds = DictUtil.getDictIds();
          for (const dictId of localDictIds) {
            const meta = DictUtil.getDictMeta(dictId);
            if (meta) {
              let localDictPlugin = new PluginModel(
                `dict-${dictId}`,
                "dictionary",
                meta.name,
                "dict",
                "1.0.0",
                "",
                { dictId },
                [],
                [],
                "",
                ""
              );
              pluginList.push(localDictPlugin);
            }
          }

          if (ConfigService.getReaderConfig("aiDictModel")) {
            const modelKey = ConfigService.getReaderConfig("aiDictModel");
            const entry = ConfigService.getObjectConfig(
              modelKey,
              "aiModelConfig",
              null
            );
            if (entry && entry.key) {
              let dictPlugin = new PluginModel(
                "custom-ai-dict-plugin",
                "dictionary",
                "Custom AI Dictionary",
                "dict",
                "1.0.0",
                "",
                entry.config || {},
                officialDictList,
                [],
                "",
                ""
              );
              pluginList.push(dictPlugin);
            }
          }
          if (ConfigService.getReaderConfig("aiAssistanceModel")) {
            const modelKey = ConfigService.getReaderConfig("aiAssistanceModel");
            const entry = ConfigService.getObjectConfig(
              modelKey,
              "aiModelConfig",
              null
            );
            if (entry && entry.key) {
              let assistPlugin = new PluginModel(
                "custom-ai-assistant-plugin",
                "assistant",
                "Custom AI Assistance",
                "assistant",
                "1.0.0",
                "",
                entry.config || {},
                officialTranList,
                [],
                "",
                ""
              );
              pluginList.push(assistPlugin);
            }
          }
          get().handlePlugins(pluginList);
          const sapiPlugin = pluginList.find(
            (item) => item.key === NATURAL_VOICE_SAPI_ADAPTER_PLUGIN_KEY
          );
          if (sapiPlugin) {
            void fetchDynamicVoiceList(sapiPlugin).then((voiceList) => {
              if (!voiceList) return;
              // 音色枚举可能比插件删除更慢，只更新仍然存在于当前列表中的插件
              const currentPlugins = get().manager.plugins;
              const current = currentPlugins?.find(
                (item) => item.key === sapiPlugin.key
              );
              if (!currentPlugins || !current) return;
              current.voiceList = voiceList;
              const selectedEngine = ConfigService.getReaderConfig("voiceEngine");
              const selectedVoice = ConfigService.getReaderConfig("voiceName");
              if (
                selectedEngine === current.key &&
                !voiceList.some((voice) => voice.name === selectedVoice)
              ) {
                ConfigService.setReaderConfig("voiceName", voiceList[0].name);
              }
              get().handlePlugins([...currentPlugins]);
            });
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          toast.error(errorMessage);
          console.error(error);
        }
      });
    },
    handleFetchAuthed: () => { setManager({ isAuthed: true }); },
    handleFetchViewMode: () => {
      let viewMode = ConfigService.getReaderConfig("viewMode") || "card";
      get().handleViewMode(viewMode);
    },

    // book
    handleEditDialog: (mode: boolean) => setBook({ isOpenEditDialog: mode }),
    handleDeleteDialog: (mode: boolean) =>
      setBook({ isOpenDeleteDialog: mode }),
    handleRenderBookFunc: (renderBookFunc: () => void) =>
      setBook({ renderBookFunc }),
    handleActionDialog: (mode: boolean) =>
      setBook({ isOpenActionDialog: mode }),
    handleReadingState: (state: boolean) => setBook({ isReading: state }),
    handleReadingBook: (book: BookModel) => setBook({ currentBook: book }),

    // reader
    handleNotes: (notes: NoteModel[]) => setReader({ notes }),
    handleHighlights: (highlights: NoteModel[]) => setReader({ highlights }),
    handleOriginalText: (originalText: string) => setReader({ originalText }),
    handleQuoteText: (quoteText: string) => setReader({ quoteText }),
    handleOriginalSentence: (originalSentence: string) =>
      setReader({ originalSentence }),
    handleHighlight: (highlight: HighlightValue) => setReader({ highlight }),
    handleConvertDialog: (isConvertOpen: boolean) =>
      setReader({ isConvertOpen }),
    handleScalePageDialog: (isScaleOpen: boolean) => setReader({ isScaleOpen }),
    handlePdfCropDialog: (isPdfCropOpen: boolean) =>
      setReader({ isPdfCropOpen }),
    handleStudyLangDialog: (isStudyLangOpen: boolean) =>
      setReader({ isStudyLangOpen }),
    handleAssistReadDialog: (isAssistReadOpen: boolean) =>
      setReader({ isAssistReadOpen }),
    handleSpeechDialog: (isSpeechOpen: boolean) => setReader({ isSpeechOpen }),
    handleAnnotationDialog: (isAnnotationOpen: boolean) =>
      setReader({ isAnnotationOpen }),
    handleSpeechStartText: (speechStartText: string) =>
      setReader({ speechStartText }),
    handleSpeechAutoStart: (isSpeechAutoStart: boolean) =>
      setReader({ isSpeechAutoStart }),
    handleBookmarks: (bookmarks: BookmarkModel[]) => setReader({ bookmarks }),
    handleHtmlBook: (htmlBook: HtmlBookModel) => setReader({ htmlBook }),
    handleCurrentChapter: (currentChapter: string) =>
      setReader({ currentChapter }),
    handleCurrentChapterIndex: (currentChapterIndex: number) =>
      setReader({ currentChapterIndex }),
    handleJumpPosition: (jumpPosition: object | null) =>
      setReader({ jumpPosition }),
    handleNoteKey: (key: string) => setReader({ noteKey: key }),
    handleReaderMode: (readerMode: string) => setReader({ readerMode }),
    handleScale: (scale: string) => setReader({ scale }),
    handleBackgroundColor: (backgroundColor: string) =>
      setReader({ backgroundColor }),
    handleNavLock: (isNavLocked: boolean) => setReader({ isNavLocked }),
    handleDockedRight: (isDockedRight: boolean) => setReader({ isDockedRight }),
    handleHideHeader: (isHideHeader: boolean) => setReader({ isHideHeader }),
    handleHideBackground: (isHideBackground: boolean) =>
      setReader({ isHideBackground }),
    handleParagraphMode: (isParagraphMode: boolean) =>
      setReader({ isParagraphMode }),
    handleReadingRuler: (isReadingRuler: boolean) =>
      setReader({ isReadingRuler }),
    handleSpeedReading: (isSpeedReading: boolean) =>
      setReader({ isSpeedReading }),
    handleAutoReading: (isAutoReading: boolean) => setReader({ isAutoReading }),
    handleMergeWord: (isMergeWord: boolean) => setReader({ isMergeWord }),
    handleShowBorder: (isShowPageBorder: boolean) =>
      setReader({ isShowPageBorder }),
    handleFitPage: (isFitPage: boolean) => setReader({ isFitPage }),
    handleMargin: (margin: string) => setReader({ margin }),
    handleSettingLock: (isSettingLocked: boolean) =>
      setReader({ isSettingLocked }),
    handleHideFooter: (isHideFooter: boolean) => setReader({ isHideFooter }),
    handleTextOrientation: (textOrientation: string) =>
      setReader({ textOrientation }),
    handleFetchNotes: async () => {
      // 排序控件已移除：笔记/高亮固定按创建时间倒序（与原先默认一致），
      // 不再读取一份无人修改的 noteSortCode 配置。
      const notes: Note[] = await ConfigUtil.getNotesByBookKeyAndTypeWithSort(
        "",
        "note",
        "key",
        "DESC"
      );
      const highlights: Note[] =
        await ConfigUtil.getNotesByBookKeyAndTypeWithSort(
          "",
          "highlight",
          "key",
          "DESC"
        );
      get().handleHighlights(highlights);
      get().handleNotes(notes);
    },
    handleFetchBookmarks: () => {
      DatabaseService.getAllRecords("bookmarks").then(
        (bookmarks: Bookmark[]) => {
          get().handleBookmarks(bookmarks);
        }
      );
    },

    // progressPanel
    handlePercentage: (percentage: number) => setProgressPanel({ percentage }),
    handleFetchPercentage: (book: BookModel) => {
      let percentage =
        ConfigService.getObjectConfig(book.key, "recordLocation", {})
          .percentage || 0;
      get().handlePercentage(percentage);
    },

    // viewArea
    handleOpenMenu: (isOpenMenu: boolean) => setViewArea({ isOpenMenu }),
    handleMenuMode: (menuMode: string) => setViewArea({ menuMode }),
    handleChangeDirection: (isChangeDirection: boolean) =>
      setViewArea({ isChangeDirection }),
    handleShowBookmark: (isShowBookmark: boolean) =>
      setViewArea({ isShowBookmark }),

    // sidebar
    // Collapse/expand is persisted here so every caller (top menu bar,
    // sidebar) shares one definition of "toggle the navigation pane".
    handleCollapse: (isCollapsed: boolean) => {
      setSidebar({ isCollapsed });
      ConfigService.setReaderConfig("isCollapsed", isCollapsed ? "yes" : "no");
    },
    handleMode: (mode: string) => setSidebar({ mode }),

    // library (folder browsing)
    handleLibraryView: (viewMode: "folders" | "all") =>
      setLibrary({ viewMode, activeFolder: null }),
    handleActiveFolder: (activeFolder: string | null) =>
      setLibrary({ activeFolder, viewMode: "folders" }),

    // backupPage
    handlePopupOptionDialog: (isOpen: boolean) =>
      setBackupPage({ isOpenPopupOptionDialog: isOpen }),
    handlePopupOptionUpdate: (popupOptionUpdateIndex: number) =>
      setBackupPage({ popupOptionUpdateIndex }),
    handleTokenDialog: (mode: boolean) =>
      setBackupPage({ isOpenTokenDialog: mode }),
    handleDataSourceList: (dataSource: any) =>
      setBackupPage({ dataSourceList: dataSource }),
    handleLoginOptionList: (loginOptionList: any) =>
      setBackupPage({ loginOptionList }),
    handleDefaultSyncOption: (option: string) =>
      setBackupPage({ defaultSyncOption: option }),
    handleFetchDataSourceList: () => {
      let dataSourceList =
        ConfigService.getAllListConfig("dataSourceList") || [];
      get().handleDataSourceList(dataSourceList);
    },
    handleFetchLoginOptionList: async () => {
      let loginOptionList: { email: string; provider: string }[] = [];
      let userRequest = await getUserRequest();
      let response = await userRequest.getLoginsV2();
      if (response.code === 200) {
        loginOptionList = response.data;
      } else if (response.code === 401) {
        handleExitApp();
      }
      get().handleLoginOptionList(loginOptionList);
    },
    handleFetchDefaultSyncOption: () => {
      let defaultSyncOption = ConfigService.getItem("defaultSyncOption") || "";
      get().handleDefaultSyncOption(defaultSyncOption);
    },
  };
});
