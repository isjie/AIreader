import { describe, expect, it, vi } from "vitest";
import {
  AI_ASSISTANT_PLUGIN_KEY,
  AI_DICT_PLUGIN_KEY,
  getInstalledPluginSource,
  getLocalDictId,
} from "./source";
import { uninstallPlugin, type PluginUninstallDeps } from "./uninstall";

const createDeps = (): PluginUninstallDeps => ({
  deletePluginRecord: vi.fn().mockResolvedValue(undefined),
  removeDict: vi.fn().mockResolvedValue(true),
  setReaderConfig: vi.fn(),
});

describe("installed plugin source", () => {
  it("recognizes builtin plugins regardless of dict in the key", () => {
    expect(
      getInstalledPluginSource({ key: "dictionaryapi-dict-plugin" }, [])
    ).toBe("builtin");
    expect(
      getInstalledPluginSource({ key: "wiktionary-dict-plugin" }, [])
    ).toBe("builtin");
  });

  it("recognizes local dictionaries through their registered ids", () => {
    expect(getLocalDictId("dict-abc123")).toBe("abc123");
    expect(
      getInstalledPluginSource({ key: "dict-abc123" }, ["abc123"])
    ).toBe("local-dict");
    expect(getInstalledPluginSource({ key: "dict-abc123" }, [])).toBe(
      "unmanaged"
    );
  });

  it("recognizes AI-derived and custom plugins", () => {
    expect(getInstalledPluginSource({ key: AI_DICT_PLUGIN_KEY }, [])).toBe(
      "derived-ai"
    );
    expect(getInstalledPluginSource({ key: AI_ASSISTANT_PLUGIN_KEY }, [])).toBe(
      "derived-ai"
    );
    expect(
      getInstalledPluginSource(
        { key: "my-plugin", script: "function(){}", scriptSHA256: "abc" },
        []
      )
    ).toBe("custom");
  });

  it("leaves unknown plugins unmanaged", () => {
    expect(getInstalledPluginSource({ key: "unknown-plugin" }, [])).toBe(
      "unmanaged"
    );
  });
});

describe("uninstallPlugin", () => {
  it("deletes the database record for builtin and custom plugins", async () => {
    const deps = createDeps();

    expect(
      await uninstallPlugin(
        { key: "dictionaryapi-dict-plugin" },
        "builtin",
        deps
      )
    ).toBe(true);
    expect(
      await uninstallPlugin(
        { key: "my-plugin" },
        "custom",
        deps
      )
    ).toBe(true);

    expect(deps.deletePluginRecord).toHaveBeenCalledTimes(2);
    expect(deps.removeDict).not.toHaveBeenCalled();
  });

  it("removes the local dictionary files through DictUtil", async () => {
    const deps = createDeps();

    expect(
      await uninstallPlugin({ key: "dict-abc123" }, "local-dict", deps)
    ).toBe(true);

    expect(deps.removeDict).toHaveBeenCalledWith("abc123");
    expect(deps.deletePluginRecord).not.toHaveBeenCalled();
  });

  it("clears the matching AI feature configuration", async () => {
    const deps = createDeps();

    expect(
      await uninstallPlugin({ key: AI_DICT_PLUGIN_KEY }, "derived-ai", deps)
    ).toBe(true);
    expect(
      await uninstallPlugin(
        { key: AI_ASSISTANT_PLUGIN_KEY },
        "derived-ai",
        deps
      )
    ).toBe(true);

    expect(deps.setReaderConfig).toHaveBeenNthCalledWith(
      1,
      "aiDictModel",
      ""
    );
    expect(deps.setReaderConfig).toHaveBeenNthCalledWith(
      2,
      "aiAssistanceModel",
      ""
    );
  });

  it("reports failures instead of pretending the plugin was removed", async () => {
    const deps = createDeps();
    vi.mocked(deps.removeDict).mockResolvedValue(false);

    expect(
      await uninstallPlugin({ key: "dict-abc123" }, "local-dict", deps)
    ).toBe(false);
    expect(
      await uninstallPlugin({ key: "unknown-plugin" }, "unmanaged", deps)
    ).toBe(false);
  });
});
