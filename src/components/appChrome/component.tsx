import TopMenuBar from "../topMenuBar";
import SettingDialog from "../dialogs/settingDialog";
import AboutDialog from "../dialogs/aboutDialog";
import { useAppStore } from "../../store/useAppStore";

/**
 * Window chrome shared by every full-page route (manager home, reading
 * stats, ...).
 *
 * Bundles the title-bar menu with the two dialogs it opens, so a route gets
 * a fully working menu bar (collapse / setting / about) just by mounting
 * this component once. The dialogs are driven by global store flags and
 * only one route is mounted at a time, so there is never a double mount.
 *
 * The chrome is intentionally prop-free: menu composition is a property of
 * the window, not of the route. Every full-page route gets the identical
 * menu, so no page has to remember to opt in to (or out of) an entry.
 */
const AppChrome = () => {
  const isSettingOpen = useAppStore((s) => s.manager.isSettingOpen);
  const isAboutDialogOpen = useAppStore((s) => s.manager.isAboutDialogOpen);

  return (
    <>
      <TopMenuBar />
      {isSettingOpen && <SettingDialog />}
      {isAboutDialogOpen && <AboutDialog />}
    </>
  );
};

export default AppChrome;
