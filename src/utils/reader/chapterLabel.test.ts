import { describe, expect, it } from "vitest";
import { normalizeChapterLabel } from "./chapterLabel";

describe("normalizeChapterLabel", () => {
  it("collapses multiple spaces into one", () => {
    expect(normalizeChapterLabel("第一回    西门庆热结十弟兄")).toBe(
      "第一回 西门庆热结十弟兄"
    );
  });

  it("normalizes full-width and non-breaking spaces", () => {
    expect(normalizeChapterLabel("第一回\u3000\u3000西门庆\n\t热结十弟兄")).toBe(
      "第一回 西门庆 热结十弟兄"
    );
    expect(normalizeChapterLabel("第一回\u00a0\u00a0西门庆")).toBe(
      "第一回 西门庆"
    );
  });

  it("trims leading and trailing whitespace", () => {
    expect(normalizeChapterLabel("  第一回  西门庆  ")).toBe(
      "第一回 西门庆"
    );
  });

  it("keeps an already normalized label unchanged", () => {
    expect(normalizeChapterLabel("第一回 西门庆热结十弟兄")).toBe(
      "第一回 西门庆热结十弟兄"
    );
  });

  it("returns an empty string for nullish or non-string input", () => {
    expect(normalizeChapterLabel(null)).toBe("");
    expect(normalizeChapterLabel(undefined)).toBe("");
    expect(normalizeChapterLabel(123 as any)).toBe("");
  });
});
