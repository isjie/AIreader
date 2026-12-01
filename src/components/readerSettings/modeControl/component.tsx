import "./modeControl.css";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import { isPaginatedBook } from "../../../utils/common";
import { Trans } from "react-i18next";
import { useAppStore } from "../../../store/useAppStore";

const ModeControl = () => {
  const renderBookFunc = useAppStore((s) => s.book.renderBookFunc);
  const readerMode = useAppStore((s) => s.reader.readerMode);
  const currentBook = useAppStore((s) => s.book.currentBook);
  const handleReaderMode = useAppStore((s) => s.handleReaderMode);
  const handleChangeMode = (mode: string) => {
    if (isPaginatedBook(currentBook)) {
      ConfigService.setReaderConfig("pdfReaderMode", mode);
    } else {
      ConfigService.setReaderConfig("readerMode", mode);
    }

    handleReaderMode(mode);
    renderBookFunc();
  };
  return (
    <div className="background-color-setting">
      <div
        className="background-color-text"
        style={{ position: "relative", bottom: "15px" }}
      >
        <Trans>View mode</Trans>
      </div>
      <div className="ui-segmented single-control-container">
        {[
          { mode: "single", icon: "icon-single-page", label: "Single page" },
          { mode: "double", icon: "icon-two-page", label: "Double page" },
          { mode: "scroll", icon: "icon-scroll", label: "Scroll" },
        ].map((item) => (
          <button
            key={item.mode}
            type="button"
            className="ui-segmented-item single-mode-container double-mode-container"
            aria-selected={readerMode === item.mode}
            aria-label={item.label}
            onClick={() => handleChangeMode(item.mode)}
          >
            <span className={`${item.icon} two-page-icon`}></span>
          </button>
        ))}
      </div>
    </div>
  );
};
export default ModeControl;
