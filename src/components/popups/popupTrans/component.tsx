import { useLatest } from "../../../utils/hooks/useLatest";
import { useTranslation } from "react-i18next";
import React, { useEffect, useReducer, useRef, useState } from "react";
import "./popupTrans.css";
import {
  ConfigService,
  KookitConfig,
} from "../../../assets/lib/kookit-extra-browser.min";
import axios from "axios";
import { Trans } from "react-i18next";
import toast from "react-hot-toast";
import { getDefaultTransTarget, openExternalUrl } from "../../../utils/common";
import { getIframeDoc } from "../../../utils/reader/docUtil";
import { getBuiltinTranslation } from "../../../utils/plugins/rendererRegistry";
import type { PluginConfig } from "../../../utils/plugins/types";
import {
  executeCustomTranslation,
  isCustomRendererPlugin,
} from "../../../utils/plugins/customPlugin";
import { useAppStore } from "../../../store/useAppStore";

export interface PopupTransProps {
  isDockedRight: boolean;
}

export interface PopupTransState {
  translatedText: string;
  transService: string;
  isAddNew: boolean;
  isFinishOutput: boolean;
  isAiWaiting: boolean;
  originalText: string;
}

const PopupTrans = (props: PopupTransProps) => {
  const originalText = useAppStore((s) => s.reader.originalText);
  const plugins = useAppStore((s) => s.manager.plugins);
  const currentBook = useAppStore((s) => s.book.currentBook);
  const handleOpenMenu = useAppStore((s) => s.handleOpenMenu);
  const handleMenuMode = useAppStore((s) => s.handleMenuMode);
  const handleSetting = useAppStore((s) => s.handleSetting);
  const handleSettingMode = useAppStore((s) => s.handleSettingMode);
  const handlePluginSettingTab = useAppStore((s) => s.handlePluginSettingTab);
  const { t } = useTranslation();
  const [state, setState] = useState<PopupTransState>({
    translatedText: "",
    originalText: "",
    transService: ConfigService.getReaderConfig("transService") || "",
    isAddNew: false,
    isFinishOutput: false,
    isAiWaiting: false,
  });
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);

  const textAccumulator = useRef<string>("");
  const updateInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const startUpdateInterval = () => {
    if (updateInterval.current) {
      clearInterval(updateInterval.current);
    }
    updateInterval.current = setInterval(() => {
      const text = textAccumulator.current;
      if (text) {
        setState((prev) => ({
          ...prev,
          translatedText: text,
        }));
      }
    }, 150);
  };

  const stopUpdateInterval = () => {
    if (updateInterval.current) {
      clearInterval(updateInterval.current);
      updateInterval.current = null;
    }
    const finalText = textAccumulator.current;
    if (finalText) {
      setState((prev) => ({
        ...prev,
        translatedText: finalText,
      }));
    }
  };

  const handleTrans = async (text: string) => {
    // AIreader 本地版：仅使用内置的微软免费翻译插件。
    // 旧版本可能在配置里残留已移除的 transService key，这里统一兜底到微软免费翻译。
    const FREE_KEY = "microsoft-free-translate-plugin";
    let service = ConfigService.getReaderConfig("transService") || FREE_KEY;
    let plugin = plugins.find((item) => item.key === service);
    if (!plugin) {
      service = FREE_KEY;
      plugin = plugins.find((item) => item.key === FREE_KEY);
      ConfigService.setReaderConfig("transService", FREE_KEY);
      setState((prev) => ({ ...prev, transService: FREE_KEY }));
    }
    if (!plugin) return;

    const builtinTranslate = getBuiltinTranslation(plugin.key);
    const translate = builtinTranslate
      ? builtinTranslate
      : isCustomRendererPlugin(plugin)
        ? executeCustomTranslation(plugin)
        : undefined;
    if (!translate) return;

    translate(
      text,
      ConfigService.getReaderConfig("transSource") || "",
      ConfigService.getReaderConfig("transTarget") ||
        getDefaultTransTarget(plugin.langList),
      axios,
      plugin.config as PluginConfig
    )
      .then((res: string) => {
        setState((prev) => ({ ...prev, translatedText: res }));
      })
      .catch((err) => {
        toast.error(
          t("Translation failed") +
            ": " +
            (err instanceof Error ? err.message : String(err))
        );
        console.error(err);
      });
  };

  // 让回调始终调用最新一次渲染的 handleTrans
  const handleTransRef = useLatest(handleTrans);

  // componentDidMount: 初始化翻译服务并发起首次翻译
  useEffect(() => {
    const nextOriginalText = originalText.replace(/(\r\n|\n|\r)/gm, "");
    setState((prev) => ({ ...prev, originalText: nextOriginalText }));
    (async () => {
      // AIreader 本地版：翻译服务固定为内置的微软免费翻译。
      const FREE_KEY = "microsoft-free-translate-plugin";
      let pluginList = plugins.filter((item) => item.type === "translation");
      if (pluginList.length === 0 || !pluginList.some((p) => p.key === FREE_KEY)) {
        setState((prev) => ({ ...prev, isAddNew: true }));
      } else {
        setState((prev) => ({ ...prev, transService: FREE_KEY }));
        ConfigService.setReaderConfig("transService", FREE_KEY);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      handleTransRef.current(nextOriginalText);
    })();
    return () => {
      if (updateInterval.current) {
        clearInterval(updateInterval.current);
        updateInterval.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // UNSAFE_componentWillReceiveProps: originalText 变化时重新翻译
  const prevOriginalTextRef = useRef(originalText);
  useEffect(() => {
    const prevOriginalText = prevOriginalTextRef.current;
    prevOriginalTextRef.current = originalText;
    if (originalText !== prevOriginalText) {
      let nextOriginalText = originalText.replace(/(\r\n|\n|\r)/gm, "");
      setState((prev) => ({
        ...prev,
        originalText: nextOriginalText,
        translatedText: "",
      }));
      handleTransRef.current(nextOriginalText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalText]);

  const handleChangeService = (target: string) => {
    setState((prev) => ({ ...prev, transService: target }));
    ConfigService.setReaderConfig("transService", target);
    let plugin = plugins.find((item) => item.key === target);
    if (!plugin) {
      return;
    }
    let autoValue = plugin.autoValue;
    ConfigService.setReaderConfig(
      "transTarget",
      getDefaultTransTarget(plugin?.langList)
    );
    ConfigService.setReaderConfig("transSource", autoValue);
    handleTrans(originalText.replace(/(\r\n|\n|\r)/gm, ""));
  };

  const renderNoteEditor = () => {
    return (
      <div className="trans-container">
        <div className="trans-service-selector-container">
          <div
            className="trans-service-selector-inactive"
            onClick={() => {
              handleOpenMenu(false);
              handleMenuMode("");
              handlePluginSettingTab("translation");
              handleSetting(true);
              handleSettingMode("plugins");
            }}
          >
            <span className="icon-add trans-add-icon"></span>
            <Trans>Add</Trans>
          </div>
          {plugins
            .filter((item) => item.type === "translation")
            .map((item) => {
              return (
                <div
                  className={
                    state.transService === item.key
                      ? "trans-service-selector"
                      : "trans-service-selector-inactive"
                  }
                  onClick={() => {
                    setState((prev) => ({ ...prev, isAddNew: false }));
                    handleChangeService(item.key);
                  }}
                >
                  <span className={`icon-${item.icon} trans-icon`}></span>
                  {t(item.displayName)}
                </div>
              );
            })}
        </div>
        {state.isAddNew && (
          <div
            style={{
              marginTop: "50px",
              textAlign: "center",
              fontSize: "17px",
              color: "#f16464",
            }}
          >
            <span
              style={{
                textDecoration: "underline",
                cursor: "pointer",
                textAlign: "center",
              }}
              onClick={() => {
                handleOpenMenu(false);
                handleMenuMode("");
                handlePluginSettingTab("translation");
                handleSetting(true);
                handleSettingMode("plugins");
              }}
            >
              <Trans>Add new plugin</Trans>
            </span>
          </div>
        )}
        {!state.isAddNew && (
          <>
            <div
              className="trans-box"
              style={
                props.isDockedRight
                  ? { flexDirection: "column", height: "calc(100% - 80px)" }
                  : undefined
              }
            >
              <div
                className="original-text-box"
                style={
                  props.isDockedRight
                    ? {
                        flex: 1,
                        minHeight: 0,
                        borderRight: "1px solid rgba(0,0,0,0.05)",
                        borderBottom: "1px solid rgba(0,0,0,0.05)",
                        borderBottomLeftRadius: 0,
                        borderTopRightRadius: "7px",
                      }
                    : undefined
                }
              >
                <div className="original-lang-box">
                  <select
                    className="original-lang-selector"
                    style={{ maxWidth: "120px", margin: 0 }}
                    value={ConfigService.getReaderConfig("transSource")}
                    onChange={(
                      event: React.ChangeEvent<HTMLSelectElement>
                    ) => {
                      let targetLang = event.target.value;
                      ConfigService.setReaderConfig("transSource", targetLang);
                      handleTrans(
                        originalText.replace(/(\r\n|\n|\r)/gm, "")
                      );
                      forceUpdate();
                    }}
                  >
                    {plugins.find(
                      (item) => item.key === state.transService
                    )?.langList &&
                      Object.keys(
                        plugins.find(
                          (item) => item.key === state.transService
                        )?.langList as any
                      ).map((item, index) => {
                        return (
                          <option
                            value={item}
                            key={index}
                            className="add-dialog-list-option"
                          >
                            {t(
                              Object.values(
                                plugins.find(
                                  (item) => item.key === state.transService
                                )?.langList as any[]
                              )[index]
                            )}
                          </option>
                        );
                      })}
                  </select>
                </div>
                <div className="original-text">{state.originalText}</div>
              </div>
              <div
                className="trans-text-box"
                style={
                  props.isDockedRight ? { flex: 1, minHeight: 0 } : undefined
                }
              >
                <div className="trans-lang-box">
                  <select
                    className="trans-lang-selector"
                    style={{ maxWidth: "120px", margin: 0 }}
                    value={
                      ConfigService.getReaderConfig("transTarget") ||
                      getDefaultTransTarget(
                        plugins.find(
                          (item) => item.key === state.transService
                        )?.langList
                      )
                    }
                    onChange={(
                      event: React.ChangeEvent<HTMLSelectElement>
                    ) => {
                      let targetLang = event.target.value;
                      ConfigService.setReaderConfig("transTarget", targetLang);
                      handleTrans(
                        originalText.replace(/(\r\n|\n|\r)/gm, "")
                      );
                      forceUpdate();
                    }}
                  >
                    {plugins.find(
                      (item) => item.key === state.transService
                    )?.langList &&
                      Object.keys(
                        plugins.find(
                          (item) => item.key === state.transService
                        )?.langList as any
                      ).map((item, index) => {
                        return (
                          <option
                            value={item}
                            key={index}
                            className="add-dialog-list-option"
                          >
                            {t(
                              Object.values(
                                plugins.find(
                                  (item) => item.key === state.transService
                                )?.langList as any[]
                              )[index]
                            )}
                          </option>
                        );
                      })}
                  </select>
                </div>
                <div className="trans-text">
                  {state.isAiWaiting && !state.translatedText ? (
                    <div className="dict-ai-answer-waiting">
                      <span className="icon-loading popup-assistant-loading"></span>
                      <span>
                        {t("Thinking, please wait...")}
                      </span>
                    </div>
                  ) : (
                    state.translatedText
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  return renderNoteEditor();
};
export default PopupTrans;
