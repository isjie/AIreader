import { describe, expect, it } from "vitest";
import path from "node:path";
import Book from "../../models/Book";
import {
  deriveFolderCandidates,
  type DeriveFolderCandidatesOptions,
} from "./folderCandidates";
import { isPathAtOrInside } from "./folderPath";

// 规则层的路径判断已收敛到 folderPath 纯函数，不再注入 pathApi；
// 这里保留 node:path 只用于拼装 Windows 风格的测试数据。
const ROOT = "C:\\Users\\me\\AppData\\Roaming\\aireader\\uploads\\data";
const BOOK = "D:\\Book\\book";
const BOOKS = "D:\\Books";

/** 只构造规则真正读取的 path 字段，其余字段与推导无关。 */
const bookAt = (filePath: string) => ({ path: filePath } as Book);

const options = (
  overrides: Partial<DeriveFolderCandidatesOptions> = {}
): DeriveFolderCandidatesOptions => ({
  existsSync: () => true,
  protectedRoots: [ROOT],
  registeredFolders: [],
  ...overrides,
});

describe("isPathAtOrInside", () => {
  it("treats a directory equal to its root as inside", () => {
    expect(isPathAtOrInside(ROOT, ROOT)).toBe(true);
  });

  it("accepts descendants but rejects siblings and parents", () => {
    expect(isPathAtOrInside(path.win32.join(ROOT, "book"), ROOT)).toBe(true);
    expect(isPathAtOrInside("D:\\Book\\book", ROOT)).toBe(false);
    expect(isPathAtOrInside("C:\\Users\\me", ROOT)).toBe(false);
  });

  it("does not confuse a sibling directory sharing a prefix", () => {
    expect(isPathAtOrInside("D:\\Bookshelf\\a.txt", BOOKS)).toBe(false);
    expect(isPathAtOrInside("D:\\Books\\金庸\\a.txt", BOOKS)).toBe(true);
  });

  it("is case insensitive and separator agnostic", () => {
    expect(isPathAtOrInside("d:/books/A.txt", "D:\\Books")).toBe(true);
  });
});

describe("deriveFolderCandidates", () => {
  it("groups books by their containing directory and counts descendants", () => {
    const books = [
      bookAt("D:\\Books\\novel.txt"),
      bookAt("D:\\Books\\金庸\\射雕.pdf"),
      bookAt("D:\\Books\\金庸\\神雕.pdf"),
      bookAt("D:\\Book\\book\\1795947044666.pdf"),
    ];
    const candidates = deriveFolderCandidates(books, options());
    expect(candidates.map((c) => c.path)).toEqual([BOOKS, BOOK]);
    expect(candidates[0]).toMatchObject({ name: "Books", bookCount: 3 });
    expect(candidates[1]).toMatchObject({ name: "book", bookCount: 1 });
  });

  it("keeps only the outermost directory when candidates are nested", () => {
    const books = [
      bookAt("D:\\Books\\novel.txt"),
      bookAt("D:\\Books\\金庸\\射雕.pdf"),
    ];
    const candidates = deriveFolderCandidates(books, options());
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ path: BOOKS, bookCount: 2 });
  });

  it("deduplicates directories that differ only by spelling", () => {
    const books = [
      bookAt("D:\\Books\\novel.txt"),
      bookAt("d:/books/another.txt"),
    ];
    const candidates = deriveFolderCandidates(books, options());
    expect(candidates).toHaveLength(1);
    expect(candidates[0].bookCount).toBe(2);
  });

  it("never registers the active data directory or anything inside it", () => {
    const books = [
      bookAt(path.win32.join(ROOT, "book", "cached.pdf")),
      bookAt(path.win32.join(ROOT, "cover", "cover.png")),
      bookAt("D:\\Books\\novel.txt"),
    ];
    const candidates = deriveFolderCandidates(books, options());
    expect(candidates.map((c) => c.path)).toEqual([BOOKS]);
  });

  it("skips directories already covered by a registered folder", () => {
    const books = [
      bookAt("D:\\Books\\金庸\\射雕.pdf"),
      bookAt("D:\\Book\\book\\1795947044666.pdf"),
    ];
    const candidates = deriveFolderCandidates(
      books,
      options({ registeredFolders: [BOOKS] })
    );
    expect(candidates.map((c) => c.path)).toEqual([BOOK]);
  });

  it("ignores relative paths, URLs and empty placeholders", () => {
    const books = [
      bookAt(""),
      bookAt("novel.txt"),
      bookAt("https://example.com/book.epub"),
      bookAt("D:\\Books\\novel.txt"),
    ];
    const candidates = deriveFolderCandidates(books, options());
    expect(candidates.map((c) => c.path)).toEqual([BOOKS]);
  });

  it("excludes directories that no longer exist on disk", () => {
    const books = [
      bookAt("D:\\Books\\novel.txt"),
      bookAt("D:\\Gone\\old.epub"),
    ];
    const candidates = deriveFolderCandidates(
      books,
      options({ existsSync: (target) => target !== "D:\\Gone" })
    );
    expect(candidates.map((c) => c.path)).toEqual([BOOKS]);
  });

  it("returns an empty list when there is nothing eligible", () => {
    expect(deriveFolderCandidates([], options())).toEqual([]);
    expect(
      deriveFolderCandidates(
        [bookAt(path.win32.join(ROOT, "book", "cached.pdf"))],
        options()
      )
    ).toEqual([]);
  });
});
