import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const localesDir = path.join(root, "src", "assets", "locales");
const srcDir = path.join(root, "src");

const load = (name: string): Record<string, string> =>
  JSON.parse(fs.readFileSync(path.join(localesDir, name), "utf-8"));

describe("locale catalogs", () => {
  it("keeps English and Chinese keys in sync", () => {
    const en = load("en.json");
    const zh = load("zh-CN.json");
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
  });

  it("contains every statically referenced t() key", () => {
    const en = load("en.json");
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return walk(full);
        return entry.name.endsWith(".tsx") ? [full] : [];
      });

    const missing = new Set<string>();
    for (const file of walk(srcDir)) {
      const source = fs.readFileSync(file, "utf-8");
      for (const match of source.matchAll(/\bt\(\s*"([^"]+)"\s*\)/g)) {
        // The source literal contains JS escapes (\n, \\b); resolve them to
        // the runtime key before comparing with the JSON catalog.
        let key = match[1];
        try {
          key = JSON.parse(`"${key.replace(/"/g, '\\"')}"`);
        } catch {
          // keep the raw literal when it is not valid JSON string syntax
        }
        if (!(key in en)) missing.add(match[1]);
      }
    }
    expect([...missing].sort()).toEqual([]);
  });
});
