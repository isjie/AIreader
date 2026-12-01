import { describe, expect, it } from "vitest";
import {
  baseName,
  buildFolderTrail,
  dirNameKey,
  isAbsolutePath,
  isPathAtOrInside,
  isPathDirectlyInside,
  joinPath,
  normalizePathKey,
  parentPath,
} from "./folderPath";

const BOOKS = "D:\\Books";

describe("normalizePathKey", () => {
  it("unifies separators, lowercases and strips trailing separators", () => {
    expect(normalizePathKey("D:\\Books\\")).toBe("d:/books");
    expect(normalizePathKey("d:/books")).toBe("d:/books");
    expect(normalizePathKey("D:\\\\Books\\\\")).toBe("d:/books");
  });

  it("resolves . and .. segments the same way path.resolve would", () => {
    expect(normalizePathKey("D:\\Books\\a\\..\\novel.txt")).toBe(
      "d:/books/novel.txt"
    );
    expect(normalizePathKey("D:\\Books\\.\\novel.txt")).toBe(
      "d:/books/novel.txt"
    );
  });

  it("handles POSIX and UNC roots without losing the prefix", () => {
    expect(normalizePathKey("/home/user/a.txt")).toBe("/home/user/a.txt");
    expect(normalizePathKey("\\\\server\\share\\a.txt")).toBe(
      "//server/share/a.txt"
    );
  });

  it("is idempotent, so precomputed keys can be passed back in", () => {
    const once = normalizePathKey("D:\\Books\\A.TXT");
    expect(normalizePathKey(once)).toBe(once);
  });
});

describe("isAbsolutePath", () => {
  it("accepts drive, UNC and POSIX absolute paths", () => {
    expect(isAbsolutePath("D:\\Books\\a.txt")).toBe(true);
    expect(isAbsolutePath("\\\\server\\share\\a.txt")).toBe(true);
    expect(isAbsolutePath("/home/user/a.txt")).toBe(true);
  });

  it("rejects placeholders, relative names and URLs", () => {
    expect(isAbsolutePath("")).toBe(false);
    expect(isAbsolutePath("novel.txt")).toBe(false);
    expect(isAbsolutePath("https://example.com/book.epub")).toBe(false);
  });
});

describe("isPathAtOrInside", () => {
  it("treats equal paths as inside", () => {
    expect(isPathAtOrInside(BOOKS, BOOKS)).toBe(true);
  });

  it("accepts descendants but rejects prefix-sharing siblings", () => {
    expect(isPathAtOrInside("D:\\Books\\金庸\\a.pdf", BOOKS)).toBe(true);
    expect(isPathAtOrInside("D:\\Bookshelf\\a.pdf", BOOKS)).toBe(false);
    expect(isPathAtOrInside("D:\\a.pdf", BOOKS)).toBe(false);
  });

  it("is case insensitive and separator agnostic", () => {
    expect(isPathAtOrInside("d:/books/A.pdf", BOOKS)).toBe(true);
    expect(isPathAtOrInside("D:\\Books", "d:/books")).toBe(true);
  });

  it("never treats an empty path as inside", () => {
    expect(isPathAtOrInside("", BOOKS)).toBe(false);
    expect(isPathAtOrInside("D:\\Books\\a.pdf", "")).toBe(false);
  });
});

describe("展示用路径工具", () => {
  it("keeps original case and separators for display", () => {
    expect(parentPath("D:\\Books\\金庸")).toBe("D:\\Books");
    expect(baseName("D:\\Books\\金庸")).toBe("金庸");
    expect(joinPath("D:\\Books", "金庸")).toBe("D:\\Books\\金庸");
    expect(joinPath("/home/Books", "子目录")).toBe("/home/Books/子目录");
  });

  it("computes the containing directory key", () => {
    expect(dirNameKey("D:\\Books\\金庸\\a.pdf")).toBe("d:/books/金庸");
  });

  it("distinguishes direct children from deeper descendants", () => {
    expect(isPathDirectlyInside("D:\\Books\\a.pdf", BOOKS)).toBe(true);
    expect(isPathDirectlyInside("D:\\Books\\金庸\\a.pdf", BOOKS)).toBe(false);
    expect(isPathDirectlyInside("D:\\Books\\a.pdf", "d:/books")).toBe(true);
  });
});

describe("buildFolderTrail", () => {
  it("returns nothing at the top level", () => {
    expect(buildFolderTrail(null, [BOOKS])).toEqual([]);
  });

  it("returns the registered root itself when browsing that root", () => {
    expect(buildFolderTrail(BOOKS, [BOOKS])).toEqual([
      { path: BOOKS, name: "Books" },
    ]);
  });

  it("lists every level from the registered root down to the current folder", () => {
    expect(
      buildFolderTrail("D:\\Books\\金庸\\射雕", [BOOKS]).map((item) => item.name)
    ).toEqual(["Books", "金庸", "射雕"]);
  });

  it("uses the deepest registered root when parent and child are both watched", () => {
    expect(
      buildFolderTrail("D:\\Books\\金庸\\射雕", [BOOKS, "D:\\Books\\金庸"]).map(
        (item) => item.name
      )
    ).toEqual(["金庸", "射雕"]);
  });

  it("only shows the current folder when no root contains it", () => {
    expect(buildFolderTrail("D:\\Books\\金庸", []).map((item) => item.name)).toEqual(
      ["金庸"]
    );
  });
});
