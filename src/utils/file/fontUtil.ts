import { isElectron } from "react-device-detect";
import i18n from "i18next";
import { getStorageLocation } from "../common";
import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import { LocalFileManager } from "./localFile";
import localforage from "localforage";
import { Buffer } from "buffer";
import {
  SystemFonts,
  getSystemFontLabel,
  isSystemFontValue,
} from "../../constants/fontConfig";

declare var window: any;

const FONT_FOLDER = "font";

export interface FontItem {
  label: string;
  value: string;
  type: string;
}

const FONT_MIME: Record<string, string> = {
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};

/**
 * Font sources, in the order the UI presents them:
 *
 *   Built-in   the renderer's own default face (empty config value)
 *   system     OS-installed families from the curated catalogue in
 *              constants/fontConfig — referenced by CSS family stack, no
 *              bytes stored by the app
 *   imported   a font file the user added, persisted under the storage
 *              directory and injected through @font-face
 *
 * The app ships no font files, so there is no "bundled" source anymore.
 */
class FontUtil {
  static normalizeFontName(fileName: string): string {
    const lastDotIndex = fileName.lastIndexOf(".");
    const base =
      lastDotIndex !== -1 ? fileName.substring(0, lastDotIndex) : fileName;
    return base.replaceAll(" ", "_").replaceAll("-", "_").replaceAll(".", "_");
  }

  static getFontExtension(fileName: string): string {
    const ext = fileName.split(".").pop()?.toLowerCase() || "ttf";
    return ext;
  }

  static isValidFontExtension(ext: string): boolean {
    return ["ttf", "otf", "woff"].includes(ext.toLowerCase());
  }

  // Chromium rejects fonts that fail the OpenType sanitizer, and such a font
  // can never be rendered, so never install one in the first place.
  static async isValidFont(buffer: ArrayBuffer): Promise<boolean> {
    try {
      const font = new FontFace("font-validation", buffer);
      await font.load();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * True only for font files the user imported. System fonts are plain CSS
   * family stacks — they must not go through the @font-face/blob pipeline,
   * and `Built-in font` means "no override at all".
   */
  static isCustomFont(value: string): boolean {
    if (!value || value === "Built-in font") return false;
    if (isSystemFontValue(value)) return false;
    const meta = ConfigService.getObjectConfig(value, "customFonts", null);
    return !!meta;
  }

  static async saveFont(
    fontKey: string,
    arrayBuffer: ArrayBuffer,
    type: string
  ): Promise<void> {
    const filename = `${fontKey}.${type}`;

    if (isElectron) {
      const fs = window.electronAPI.fs;
      const path = window.electronAPI.path;
      const dir = path.join(getStorageLocation() || "", FONT_FOLDER);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(path.join(dir, filename), Buffer.from(arrayBuffer));
    } else if (ConfigService.getItem("isUseLocal") === "yes") {
      await LocalFileManager.saveFile(filename, arrayBuffer, FONT_FOLDER);
    } else {
      const mime = FONT_MIME[type] || "font/ttf";
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      const dataUrl = `data:${mime};base64,${base64}`;
      await localforage.setItem(`font_${fontKey}`, dataUrl);
    }
  }

  static async loadFontArrayBuffer(
    fontKey: string,
    type?: string
  ): Promise<ArrayBuffer | null> {
    const meta = this.getFontMeta(fontKey);
    const ext = type || meta?.type || "ttf";
    const filename = `${fontKey}.${ext}`;

    if (isElectron) {
      const fs = window.electronAPI.fs;
      const path = window.electronAPI.path;
      const dir = path.join(getStorageLocation() || "", FONT_FOLDER);
      if (!fs.existsSync(dir)) return null;
      const files: string[] = fs.readdirSync(dir);
      const file = files.find((f) => f.startsWith(fontKey + "."));
      if (!file) return null;
      const buf: Buffer = fs.readFileSync(path.join(dir, file));
      const arrayBuffer = new ArrayBuffer(buf.byteLength);
      new Uint8Array(arrayBuffer).set(buf);
      return arrayBuffer;
    }

    if (ConfigService.getItem("isUseLocal") === "yes") {
      const buf = await LocalFileManager.readFile(filename, FONT_FOLDER);
      return buf || null;
    }

    const dataUrl = await localforage.getItem<string>(`font_${fontKey}`);
    if (!dataUrl) return null;
    const base64Data = dataUrl.replace(/^data:.*;base64,/, "");
    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
    return bytes.buffer;
  }

  static async getFontUrl(fontKey: string): Promise<string> {
    const meta = this.getFontMeta(fontKey);
    if (!meta) return "";
    const buffer = await this.loadFontArrayBuffer(fontKey, meta.type);
    if (!buffer) return "";
    const mime = FONT_MIME[meta.type] || "font/ttf";
    const blob = new Blob([buffer], { type: mime });
    return URL.createObjectURL(blob);
  }

  static async deleteFont(fontKey: string): Promise<void> {
    const meta = this.getFontMeta(fontKey);
    const ext = meta?.type;

    if (isElectron) {
      const fs = window.electronAPI.fs;
      const path = window.electronAPI.path;
      const dir = path.join(getStorageLocation() || "", FONT_FOLDER);
      if (!fs.existsSync(dir)) return;
      const files: string[] = fs.readdirSync(dir);
      const file = files.find((f) => f.startsWith(fontKey + "."));
      if (file) {
        const filePath = path.join(dir, file);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    } else if (ConfigService.getItem("isUseLocal") === "yes") {
      const extensions = ext ? [ext] : ["ttf", "otf", "woff", "woff2"];
      for (const type of extensions) {
        await LocalFileManager.deleteFile(
          `${fontKey}.${type}`,
          FONT_FOLDER
        ).catch(() => {});
      }
    } else {
      await localforage.removeItem(`font_${fontKey}`);
    }
  }

  static saveFontMeta(fontKey: string, meta: FontItem): void {
    ConfigService.setObjectConfig(fontKey, meta, "customFonts");
  }

  static getFontMeta(fontKey: string): FontItem | null {
    return ConfigService.getObjectConfig(fontKey, "customFonts", null);
  }

  static deleteFontMeta(fontKey: string): void {
    ConfigService.deleteObjectConfig(fontKey, "customFonts");
  }

  static getFontIds(): string[] {
    return ConfigService.getAllListConfig("fontList") || [];
  }

  static addFontId(fontKey: string): void {
    ConfigService.setListConfig(fontKey, "fontList");
  }

  static removeFontId(fontKey: string): void {
    ConfigService.deleteListConfig(fontKey, "fontList");
  }

  static getInstalledFonts(): FontItem[] {
    const ids = this.getFontIds();
    const fonts: FontItem[] = [];
    for (const id of ids) {
      const meta = this.getFontMeta(id);
      if (meta) fonts.push(meta);
    }
    return fonts;
  }

  /** System family options, labelled in the current UI language. */
  static getSystemFontOptions(): { label: string; value: string }[] {
    const language = i18n.language || "en";
    return SystemFonts.map((font) => ({
      label: getSystemFontLabel(font, language),
      value: font.value,
    }));
  }

  static clearFontReferences(fontKey: string): void {
    if (ConfigService.getReaderConfig("fontFamily") === fontKey) {
      ConfigService.setReaderConfig("fontFamily", "");
    }
    if (ConfigService.getReaderConfig("subFontFamily") === fontKey) {
      ConfigService.setReaderConfig("subFontFamily", "");
    }
    if (ConfigService.getReaderConfig("systemFont") === fontKey) {
      ConfigService.setReaderConfig("systemFont", "");
    }
  }

  static async getMergedFontOptions(): Promise<
    { label: string; value: string }[]
  > {
    const customOptions = this.getFontIds()
      .map((id) => this.getFontMeta(id))
      .filter((meta): meta is FontItem => !!meta)
      .map((meta) => ({ label: meta.label, value: meta.value }));

    return [
      { label: "Built-in font", value: "Built-in font" },
      ...this.getSystemFontOptions(),
      ...customOptions,
    ];
  }

  /**
   * Older installs could point fontFamily / subFontFamily / systemFont at a
   * bundled font id (e.g. "LXGWWenKai-Regular"). Those files no longer exist,
   * so the stale value would silently fall through to the wrong family.
   * Clear references that resolve to neither a system family nor an imported
   * font; everything else is left untouched. Idempotent and safe to run on
   * every launch.
   */
  static migrateRetiredFonts(): void {
    const keys = ["fontFamily", "subFontFamily", "systemFont"];
    for (const key of keys) {
      const value: string = ConfigService.getReaderConfig(key) || "";
      if (!value || value === "Built-in font") continue;
      if (isSystemFontValue(value)) continue;
      if (this.isCustomFont(value)) continue;
      ConfigService.setReaderConfig(key, "");
    }
  }

  static notifyFontListChanged(): void {
    window.dispatchEvent(new Event("font-list-changed"));
  }
}

export default FontUtil;
