import { isElectron } from "react-device-detect";
import { getStorageLocation } from "../common";
import { ConfigService } from "../../assets/lib/kookit-extra-browser.min";
import toast from "react-hot-toast";
import i18n from "../../i18n";

export type DictKind =
  | "mdict"
  | "stardict"
  | "dict"
  | "slob"
  | "bgl"
  | "unknown";

export interface DictFiles {
  [key: string]: string | string[];
}

export interface DictMeta {
  id: string;
  name: string;
  kind: DictKind;
  files: DictFiles;
  addedAt: number;
  unsupported?: boolean;
  unsupportedReason?: string;
}

interface MigrateResult {
  migrated?: DictMeta[];
  removedIds?: string[];
}

declare var window: any;

const DICT_LAYOUT_VERSION = "2";

class DictUtil {
  private static getStoragePath(): string {
    return getStorageLocation() || "";
  }

  private static async invoke<T>(channel: string, args: any): Promise<T> {
    return await window.electronAPI.invoke(channel, {
      storagePath: this.getStoragePath(),
      ...args,
    });
  }

  /**
   * One-time upgrade from the old loose `<storage>/dict/<id>.<ext>` layout to
   * the directory layout `<storage>/dict/<id>/<file>`.  Failures are ignored
   * per item so a single broken dictionary never blocks the rest.
   */
  static async ensureMigrated(): Promise<void> {
    if (!isElectron) return;
    const layoutVersion = ConfigService.getItem("dictLayoutVersion");
    if (layoutVersion === DICT_LAYOUT_VERSION) {
      return;
    }

    const ids: string[] = this.getDictIds();
    const dicts = ids.map((id) => ({
      id,
      name: this.getDictMeta(id)?.name || "",
    }));

    try {
      const result = await this.invoke<MigrateResult>("dict-migrate", { dicts });
      for (const dict of result?.migrated || []) {
        if (!dict || !dict.id) continue;
        ConfigService.setObjectConfig(dict.id, dict, "customDicts");
      }
      for (const id of result?.removedIds || []) {
        this.deleteDictMeta(id);
        this.removeDictId(id);
      }
      ConfigService.setItem("dictLayoutVersion", DICT_LAYOUT_VERSION);
    } catch (error) {
      console.error("Dictionary migration failed:", error);
    }
  }

  /** Remove a dictionary and all of its files. */
  static async removeDict(id: string): Promise<boolean> {
    if (!isElectron) return false;
    const result = await this.invoke<{ ok: boolean }>("dict-remove", {
      dictId: id,
    });
    if (result?.ok) {
      this.deleteDictMeta(id);
      this.removeDictId(id);
    }
    return !!result?.ok;
  }

  /** Look up a word in a local dictionary. */
  static async lookupWord(
    id: string,
    word: string,
    options?: { silent?: boolean }
  ): Promise<string> {
    if (!isElectron) return "";
    try {
      const result = await this.invoke<{
        ok: boolean;
        content?: string;
        reason?: string;
        message?: string;
      }>("dict-lookup", { dictId: id, word });
      if (!result || !result.ok) {
        if (result?.reason === "error") {
          console.error("Dict lookup error:", result.message);
        }
        if (!options?.silent) {
          if (result?.reason === "not-found") {
            toast.error(i18n.t("Word not found in dictionary"));
          } else if (result?.reason === "unsupported") {
            toast.error(i18n.t("This dictionary format is not supported"));
          } else if (result?.reason === "error") {
            toast.error(i18n.t("Dictionary lookup failed"));
          }
        }
        return "";
      }
      return String(result.content || "");
    } catch (error) {
      console.error("Dict lookup error:", error);
      return "";
    }
  }

  private static persistDict(dict: DictMeta): void {
    if (!dict || !dict.id) return;
    ConfigService.setObjectConfig(dict.id, dict, "customDicts");
    this.addDictId(dict.id);
  }

  /** Get dict metadata */
  static getDictMeta(id: string): DictMeta | null {
    return ConfigService.getObjectConfig(id, "customDicts", null);
  }

  /** Delete dict metadata */
  static deleteDictMeta(id: string): void {
    ConfigService.deleteObjectConfig(id, "customDicts");
  }

  /** Return all stored dict ids */
  static getDictIds(): string[] {
    return ConfigService.getAllListConfig("dictList") || [];
  }

  static addDictId(id: string): void {
    ConfigService.setListConfig(id, "dictList");
  }

  static removeDictId(id: string): void {
    ConfigService.deleteListConfig(id, "dictList");
  }
}

export default DictUtil;
