import { useState } from "react";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ReactSortable } from "react-sortablejs";
import { useAppStore } from "../../../store/useAppStore";
import {
  getPopupOptionSettingList,
  POPUP_OPTION_LIMIT,
  savePopupOptionSettingList,
} from "../../../constants/popupList";

import { PopupOptionItem } from "../../../constants/popupList";
import "./popupOptionDialog.css";

export interface PopupOptionDialogItem extends PopupOptionItem {
  id: string;
  enabled: boolean;
}

const PopupOptionDialog = () => {
  const handlePopupOptionDialog = useAppStore((s) => s.handlePopupOptionDialog);
  const handlePopupOptionUpdate = useAppStore((s) => s.handlePopupOptionUpdate);
  const { t } = useTranslation();
  const [popupOptionList, setPopupOptionList] = useState<
    PopupOptionDialogItem[]
  >(getPopupOptionSettingList());

  const handleClose = () => {
    handlePopupOptionDialog(false);
  };

  const handleToggleOption = (targetKey: string) => {
    const enabledCount = popupOptionList.filter((item) => item.enabled).length;
    const targetOption = popupOptionList.find(
      (item) => item.key === targetKey
    );

    if (!targetOption) return;

    if (!targetOption.enabled && enabledCount >= POPUP_OPTION_LIMIT) {
      toast(
        t("You can enable up to {{count}} options", {
          count: POPUP_OPTION_LIMIT,
        })
      );
      return;
    }

    const nextList = popupOptionList.map((item) => {
      if (item.key !== targetKey) {
        return item;
      }

      return {
        ...item,
        enabled: !item.enabled,
      };
    });

    setPopupOptionList(nextList);
    savePopupOptionSettingList(nextList);
    handlePopupOptionUpdate(Date.now());
  };

  return (
    <div className="ui-overlay" onMouseDown={handleClose}>
      <div
        className="ui-dialog-panel popup-option-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onDragEnter={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <div className="popup-option-dialog-header">
          <h2 className="popup-option-dialog-title">
            {t("Customize popup menu")}
          </h2>
          <button
            type="button"
            className="ui-dialog-close"
            aria-label={t("Close")}
            onClick={handleClose}
          >
            <span className="icon-close"></span>
          </button>
        </div>

        <div className="popup-option-dialog-body">
          <ReactSortable<PopupOptionDialogItem>
            list={popupOptionList}
            setList={(nextList) => {
              setPopupOptionList(nextList);
              savePopupOptionSettingList(nextList);
              handlePopupOptionUpdate(Date.now());
            }}
            animation={200}
            delayOnTouchStart={true}
            delay={2}
            scroll={true}
            scrollSensitivity={140}
            scrollSpeed={20}
            bubbleScroll={true}
            handle=".popup-option-dialog-drag"
          >
            {popupOptionList.map((item) => (
              <div
                key={item.key}
                className="popup-option-dialog-item"
                style={item.enabled ? {} : { opacity: 0.6 }}
              >
                <span
                  className={`icon-${item.icon} ${item.name}-icon popup-option-dialog-item-icon`}
                ></span>
                <span className="popup-option-dialog-item-label">
                  {t(item.title)}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.enabled}
                  aria-label={t(item.title)}
                  className="ui-switch"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleToggleOption(item.key);
                  }}
                />
                <span className="icon-menu popup-option-dialog-drag"></span>
              </div>
            ))}
          </ReactSortable>
        </div>

        <div className="popup-option-dialog-footer">
          <span className="ui-empty-state-hint">
            {t("You can enable up to {{count}} options", {
              count: POPUP_OPTION_LIMIT,
            })}
            {" · "}
            {t("Drag to sort")}
          </span>
        </div>
      </div>
    </div>
  );
};

export default PopupOptionDialog;
