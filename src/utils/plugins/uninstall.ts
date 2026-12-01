import type PluginModel from "../../models/Plugin";
import {
  AI_ASSISTANT_PLUGIN_KEY,
  AI_DICT_PLUGIN_KEY,
  getLocalDictId,
  type InstalledPluginSource,
} from "./source";

export interface PluginUninstallDeps {
  deletePluginRecord: (key: string) => Promise<unknown>;
  removeDict: (id: string) => Promise<boolean>;
  setReaderConfig: (key: string, value: string) => void;
}

type PluginIdentity = Pick<PluginModel, "key">;

/**
 * 按插件来源执行对应的卸载动作。所有副作用由调用方注入，便于测试，
 * 也避免把数据库、词典文件和阅读配置的实现细节混进 UI 组件。
 */
export const uninstallPlugin = async (
  plugin: PluginIdentity,
  source: InstalledPluginSource,
  deps: PluginUninstallDeps
): Promise<boolean> => {
  switch (source) {
    case "builtin":
    case "custom":
      await deps.deletePluginRecord(plugin.key);
      return true;

    case "local-dict": {
      const dictId = getLocalDictId(plugin.key);
      if (!dictId) return false;
      return deps.removeDict(dictId);
    }

    case "derived-ai": {
      if (plugin.key === AI_DICT_PLUGIN_KEY) {
        deps.setReaderConfig("aiDictModel", "");
      } else if (plugin.key === AI_ASSISTANT_PLUGIN_KEY) {
        deps.setReaderConfig("aiAssistanceModel", "");
      } else {
        return false;
      }
      return true;
    }

    case "unmanaged":
      return false;
  }
};
