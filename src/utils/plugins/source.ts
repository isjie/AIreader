import type PluginModel from "../../models/Plugin";
import { isBuiltinPluginKey } from "./catalog";

export type InstalledPluginSource =
  | "builtin"
  | "custom"
  | "local-dict"
  | "derived-ai"
  | "unmanaged";

export const AI_DICT_PLUGIN_KEY = "custom-ai-dict-plugin";
export const AI_ASSISTANT_PLUGIN_KEY = "custom-ai-assistant-plugin";
export const LOCAL_DICT_PLUGIN_PREFIX = "dict-";

type PluginIdentity = Pick<PluginModel, "key" | "script" | "scriptSHA256">;

/**
 * 本地词典插件的 key 为 `dict-<词典ID>`，词典本体由 DictUtil 管理。
 */
export const getLocalDictId = (key: string): string =>
  key.startsWith(LOCAL_DICT_PLUGIN_PREFIX)
    ? key.slice(LOCAL_DICT_PLUGIN_PREFIX.length)
    : "";

/**
 * 按插件的真实来源分类，而不是按 key 前缀猜测。
 * `dictIds` 必须来自 DictUtil.getDictIds()，用于区分本地词典插件与
 * 普通内置插件（后者的 key 也可能包含 `dict`）。
 */
export const getInstalledPluginSource = (
  plugin: PluginIdentity,
  dictIds: readonly string[] = []
): InstalledPluginSource => {
  if (
    plugin.key === AI_DICT_PLUGIN_KEY ||
    plugin.key === AI_ASSISTANT_PLUGIN_KEY
  ) {
    return "derived-ai";
  }

  if (plugin.script || plugin.scriptSHA256) {
    return "custom";
  }

  const dictId = getLocalDictId(plugin.key);
  if (dictId && dictIds.includes(dictId)) {
    return "local-dict";
  }

  if (isBuiltinPluginKey(plugin.key)) {
    return "builtin";
  }

  return "unmanaged";
};
