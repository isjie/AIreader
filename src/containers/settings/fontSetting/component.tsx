import { useLatest } from "../../../utils/hooks/useLatest";
import { useTranslation } from "react-i18next";
import React, { useCallback, useEffect, useRef, useState } from "react";
import "./fontSetting.css";
import { Trans } from "react-i18next";
import { ConfigService } from "../../../assets/lib/kookit-extra-browser.min";
import toast from "react-hot-toast";
import FontUtil from "../../../utils/file/fontUtil";
import { applyCustomSystemFont } from "../../../utils/reader/launchUtil";
import { useAppStore } from "../../../store/useAppStore";

import { FontItem } from "../../../utils/file/fontUtil";

/** Where a listed font comes from — decides preview and delete behaviour. */
export type FontSource = "system" | "imported";

export interface InstalledFont extends FontItem {
  key: string;
  source: FontSource;
}

export interface SettingInfoState {
  fonts: InstalledFont[];
  /** Blob URLs of imported fonts, created lazily for preview. */
  loadedUrls: Record<string, string>;
  isLoading: boolean;
  previewFont: InstalledFont | null;
  previewLoading: boolean;
  appFontKey: string;
  readerFontKey: string;
}

/**
 * Font settings: the system font catalogue plus user-imported files.
 *
 * The app ships no font files anymore (a CJK family alone is 15–120 MB), so
 * there is no "built-in" group to list. System entries carry a CSS family
 * stack as their value; previewing them needs no loading step — the renderer
 * resolves the family directly. Only imported files go through the blob
 * pipeline.
 */
const FontSetting = () => {
  const renderBookFunc = useAppStore((s) => s.book.renderBookFunc);
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<SettingInfoState>(() => ({
    fonts: [],
    loadedUrls: {},
    isLoading: true,
    previewFont: null,
    previewLoading: false,
    appFontKey: ConfigService.getReaderConfig("systemFont") || "",
    readerFontKey: ConfigService.getReaderConfig("fontFamily") || "",
  }));

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stateRef = useLatest(state);

  const loadAllFonts = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true }));

    const system: InstalledFont[] = FontUtil.getSystemFontOptions().map(
      (option) => ({
        key: option.value,
        label: option.label,
        value: option.value,
        type: t("System font"),
        source: "system" as const,
      })
    );

    const imported: InstalledFont[] = FontUtil.getFontIds()
      .map((id) => FontUtil.getFontMeta(id))
      .filter((meta): meta is FontItem => !!meta)
      .map((meta) => ({
        key: meta.value,
        ...meta,
        source: "imported" as const,
      }));

    setState((prev) => ({
      ...prev,
      fonts: [...system, ...imported],
      isLoading: false,
      appFontKey: ConfigService.getReaderConfig("systemFont") || "",
      readerFontKey: ConfigService.getReaderConfig("fontFamily") || "",
    }));
  }, [t, i18n.resolvedLanguage]);

  useEffect(() => {
    loadAllFonts();
    window.addEventListener("font-list-changed", loadAllFonts);
    return () => {
      window.removeEventListener("font-list-changed", loadAllFonts);
      Object.values(stateRef.current.loadedUrls).forEach((url) => {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      });
    };
  }, [loadAllFonts]);

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    e.target.value = "";

    const ext = FontUtil.getFontExtension(file.name);
    if (!FontUtil.isValidFontExtension(ext)) {
      toast.error(t("Only ttf, otf, woff files are supported"));
      return;
    }

    const fontKey = FontUtil.normalizeFontName(file.name);
    if (FontUtil.getFontMeta(fontKey)) {
      toast.error(t("Font already exists"));
      return;
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      if (!(await FontUtil.isValidFont(arrayBuffer))) {
        toast.error(t("Invalid or corrupted font file"));
        return;
      }
      await FontUtil.saveFont(fontKey, arrayBuffer, ext);
      const label = file.name.replace(/\.[^.]+$/, "");
      FontUtil.saveFontMeta(fontKey, { label, value: fontKey, type: ext });
      FontUtil.addFontId(fontKey);
      const newFont: InstalledFont = {
        key: fontKey,
        label,
        value: fontKey,
        type: ext,
        source: "imported",
      };
      setState((prev) => ({
        ...prev,
        fonts: [...prev.fonts, newFont],
      }));
      FontUtil.notifyFontListChanged();
      toast.success(t("Font added successfully"));
    } catch (err) {
      console.error(err);
      toast.error(t("Import failed"));
    }
  };

  const handleDelete = async (e: React.MouseEvent, font: InstalledFont) => {
    e.stopPropagation();
    if (font.source !== "imported") return;
    try {
      await FontUtil.deleteFont(font.key);
      FontUtil.deleteFontMeta(font.key);
      FontUtil.removeFontId(font.key);
      FontUtil.clearFontReferences(font.key);

      const updatedUrls = { ...stateRef.current.loadedUrls };
      if (updatedUrls[font.key]?.startsWith("blob:")) {
        URL.revokeObjectURL(updatedUrls[font.key]);
      }
      delete updatedUrls[font.key];

      setState((prev) => ({
        ...prev,
        fonts: prev.fonts.filter((f) => f.key !== font.key),
        loadedUrls: updatedUrls,
        previewFont:
          prev.previewFont?.key === font.key ? null : prev.previewFont,
        previewLoading:
          prev.previewFont?.key === font.key ? false : prev.previewLoading,
        appFontKey: prev.appFontKey === font.key ? "" : prev.appFontKey,
        readerFontKey:
          prev.readerFontKey === font.key ? "" : prev.readerFontKey,
      }));
      FontUtil.notifyFontListChanged();
      toast.success(t("Deletion successful"));
    } catch (err) {
      console.error(err);
      toast.error(t("Deletion failed"));
    }
  };

  const handlePreview = async (font: InstalledFont) => {
    // System families need no blob: the preview element can request the
    // family stack directly, exactly how the reader renders it.
    if (font.source === "system") {
      setState((prev) => ({
        ...prev,
        previewFont: font,
        previewLoading: false,
      }));
      return;
    }

    setState((prev) => ({
      ...prev,
      previewFont: font,
      previewLoading: true,
    }));
    let url = stateRef.current.loadedUrls[font.key];
    if (!url) {
      url = await FontUtil.getFontUrl(font.key);
      if (!url) {
        toast.error(t("Import failed"));
        setState((prev) => ({
          ...prev,
          previewFont: null,
          previewLoading: false,
        }));
        return;
      }
      const fontUrl = url;
      setState((prev) => ({
        ...prev,
        loadedUrls: { ...prev.loadedUrls, [font.key]: fontUrl },
      }));
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    try {
      await document.fonts.load(`16px "${font.key}"`);
    } catch {
      // font may still render via @font-face injection
    }
    setState((prev) => ({ ...prev, previewLoading: false }));
  };

  const handleClosePreview = () => {
    setState((prev) => ({
      ...prev,
      previewFont: null,
      previewLoading: false,
    }));
  };

  const handleSetAppFont = async (font: InstalledFont) => {
    ConfigService.setReaderConfig("systemFont", font.key);
    await applyCustomSystemFont();
    setState((prev) => ({ ...prev, appFontKey: font.key }));
    FontUtil.notifyFontListChanged();
    toast.success(t("Change successful"));
  };

  const handleClearAppFont = async () => {
    ConfigService.setReaderConfig("systemFont", "");
    await applyCustomSystemFont();
    setState((prev) => ({ ...prev, appFontKey: "" }));
    FontUtil.notifyFontListChanged();
    toast.success(t("Change successful"));
  };

  const handleSetReaderFont = (font: InstalledFont) => {
    ConfigService.setReaderConfig("fontFamily", font.key);
    setState((prev) => ({ ...prev, readerFontKey: font.key }));
    FontUtil.notifyFontListChanged();
    renderBookFunc?.();
    toast.success(t("Change successful"));
  };

  const handleClearReaderFont = () => {
    ConfigService.setReaderConfig("fontFamily", "");
    setState((prev) => ({ ...prev, readerFontKey: "" }));
    FontUtil.notifyFontListChanged();
    renderBookFunc?.();
    toast.success(t("Change successful"));
  };

  const renderBadge = (font: InstalledFont) => {
    const isApp = state.appFontKey === font.key;
    const isReader = state.readerFontKey === font.key;
    if (!isApp && !isReader) return null;
    return (
      <span className="font-setting-badge">
        {isApp && <Trans>App</Trans>}
        {isApp && isReader && " · "}
        {isReader && <Trans>Reader</Trans>}
      </span>
    );
  };

  const renderPreviewActions = (previewFont: InstalledFont) => {
    const isApp = state.appFontKey === previewFont.key;
    const isReader = state.readerFontKey === previewFont.key;
    return (
      <div
        className="font-preview-actions"
        onClick={(e) => e.stopPropagation()}
      >
        {isApp ? (
          <span
            className="ui-btn ui-btn--sm ui-btn--ghost"
            onClick={handleClearAppFont}
          >
            <Trans>Clear app font</Trans>
          </span>
        ) : (
          <span
            className="ui-btn ui-btn--sm ui-btn--ghost"
            onClick={() => handleSetAppFont(previewFont)}
          >
            <Trans>Set as app font</Trans>
          </span>
        )}
        {isReader ? (
          <span
            className="ui-btn ui-btn--sm ui-btn--ghost"
            onClick={handleClearReaderFont}
          >
            <Trans>Clear book font</Trans>
          </span>
        ) : (
          <span
            className="ui-btn ui-btn--sm ui-btn--ghost"
            onClick={() => handleSetReaderFont(previewFont)}
          >
            <Trans>Set as book font</Trans>
          </span>
        )}
      </div>
    );
  };

  /** @font-face injection for imported files; system stacks need none. */
  const injectFontFace = (fontKey: string, url?: string) => {
    if (!url) return null;
    const styleId = `font-preview-${fontKey}`;
    return (
      <style key={styleId}>{`
        @font-face {
          font-family: "${fontKey}";
          src: url("${url}");
        }
      `}</style>
    );
  };

  const { fonts, loadedUrls, isLoading, previewFont, previewLoading } = state;

  return (
    <>
      {previewFont &&
        injectFontFace(previewFont.key, loadedUrls[previewFont.key])}

      <div className="font-setting-grid">
        {isLoading ? (
          <div className="ui-empty">
            <Trans>Loading...</Trans>
          </div>
        ) : fonts.length === 0 ? (
          <div className="ui-empty">
            <Trans>No fonts added yet</Trans>
          </div>
        ) : (
          fonts.map((font) => (
            <div
              key={font.key}
              className={
                "font-setting-item" +
                (state.appFontKey === font.key ||
                state.readerFontKey === font.key
                  ? " active-font-item"
                  : "")
              }
              onClick={() => handlePreview(font)}
              title={font.label}
            >
              <div
                className="font-setting-label"
                title={font.label}
                style={{ fontFamily: font.key }}
              >
                {font.label}
              </div>
              <div className="font-setting-type">{font.type}</div>
              {renderBadge(font)}
              {font.source === "imported" && (
                <span
                  className="font-setting-delete icon-close"
                  onClick={(e) => handleDelete(e, font)}
                />
              )}
            </div>
          ))
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".ttf,.otf,.woff"
        style={{ display: "none" }}
        onChange={handleFileChange}
      />

      <div className="font-setting-actions">
        <div
          className="ui-btn-row setting-add-row"
          onClick={handleImportClick}
        >
          <span className="ui-btn ui-btn--sm ui-btn--ghost">
            <Trans>Import local font</Trans>
          </span>
        </div>
      </div>

      {previewFont && (
        <div className="ui-overlay" onClick={handleClosePreview}>
          <span
            className="ui-dialog-close icon-close"
            onClick={handleClosePreview}
          />
          {previewLoading ? (
            <div
              className="ui-dialog-panel font-preview-content font-preview-loading"
              onClick={(e) => e.stopPropagation()}
            >
              <Trans>Loading...</Trans>
            </div>
          ) : (
            <div
              className="ui-dialog-panel font-preview-content"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="font-preview-sample"
                style={{ fontFamily: previewFont.key }}
              >
                Aa 字体 123
              </div>
              <div
                className="font-preview-paragraph"
                style={{ fontFamily: previewFont.key }}
              >
                <Trans>
                  The quick brown fox jumps over the lazy dog.
                  天地玄黄，宇宙洪荒。
                </Trans>
              </div>
              <div className="font-preview-name">{previewFont.label}</div>
              {renderPreviewActions(previewFont)}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default FontSetting;
