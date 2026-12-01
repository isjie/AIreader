import { useTranslation } from "react-i18next";
import { Trans } from "react-i18next";
import { useAppStore } from "../../store/useAppStore";
import "./topMenuBar.css";

/**
 * App-level menu in the window title bar (WorkBuddy-style).
 *
 * Window chrome is deliberately identical on every route: three entry
 * points — the sidebar collapse/expand toggle, the settings dialog (always
 * opened on its general page), and the standalone About dialog. The About
 * page is deliberately not part of the settings dialog: it is product
 * information, not a preference.
 *
 * The collapse toggle is a *global* control: `isCollapsed` lives in the
 * store and is persisted to readerConfig, so it outlives any single page.
 * Hiding it on a route that happens not to mount the sidebar (reading
 * stats) would make that global state invisible and leave the library
 * sidebar in an unexplained state on return. The toggle therefore stays
 * visible on every route, even though a full-screen stats page has no
 * sidebar to show until the user navigates back.
 */
const TopMenuBar = () => {
  const isCollapsed = useAppStore((s) => s.sidebar.isCollapsed);
  const handleCollapse = useAppStore((s) => s.handleCollapse);
  const handleSetting = useAppStore((s) => s.handleSetting);
  const handleSettingMode = useAppStore((s) => s.handleSettingMode);
  const handleAboutDialog = useAppStore((s) => s.handleAboutDialog);
  const { t } = useTranslation();

  return (
    <div className="menu-bar">
      <button
        type="button"
        className="menu-bar-icon-btn"
        aria-label={isCollapsed ? t("Expand") : t("Collapse")}
        data-tooltip-id="my-tooltip"
        data-tooltip-content={isCollapsed ? t("Expand") : t("Collapse")}
        data-tooltip-place="bottom"
        onClick={() => {
          handleCollapse(!isCollapsed);
        }}
      >
        <span className="icon-menu menu-bar-collapse-icon"></span>
      </button>
      <button
        type="button"
        className="menu-bar-item"
        onClick={() => {
          handleSettingMode("general");
          handleSetting(true);
        }}
      >
        <Trans>Setting</Trans>
      </button>
      <button
        type="button"
        className="menu-bar-item"
        onClick={() => {
          handleAboutDialog(true);
        }}
      >
        <Trans>About</Trans>
      </button>
    </div>
  );
};

export default TopMenuBar;
