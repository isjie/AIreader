import { describe, expect, it } from "vitest";
import {
  buildBookPathIndex,
  buildChildFolders,
  countBooksByFolder,
  countBooksInSubtree,
  countUnfiledBooks,
  filterBooksByDirectFolder,
  filterBooksByFolder,
  isBookInsideFolders,
  type BookPathEntry,
} from "./bookPathIndex";

const FOLDER = "D:\\Books";

// 索引一律走真实投影函数，确保测试覆盖 pathKey / dirKey 的计算，
// 而不是手工拼装一个与生产数据结构不一致的假对象。
const sampleIndex: BookPathEntry[] = buildBookPathIndex([
  { key: "k1", path: "D:\\Books\\novel.txt" },
  { key: "k2", path: "D:\\Books\\金庸\\射雕.pdf" },
  { key: "k3", path: "D:\\Other\\outside.txt" },
  { key: "k4", path: "" }, // 库内托管产物，无外部路径
]);

// key-only 排序列表：模拟 manager.books 的真实形态
const keyOnlyBooks = [
  { key: "k1" },
  { key: "k2" },
  { key: "k3" },
  { key: "k4" },
];

describe("bookPathIndex - 路径索引投影", () => {
  it("precomputes normalized file and directory keys", () => {
    expect(sampleIndex[1]).toMatchObject({
      path: "D:\\Books\\金庸\\射雕.pdf",
      pathKey: "d:/books/金庸/射雕.pdf",
      dirKey: "d:/books/金庸",
    });
    expect(sampleIndex[3]).toMatchObject({ pathKey: "", dirKey: "" });
  });

  it("filters key-only books by the path looked up from the index", () => {
    const result = filterBooksByFolder(keyOnlyBooks, FOLDER, sampleIndex);
    expect(result.map((b) => b.key)).toEqual(["k1", "k2"]);
  });

  it("returns all books when no folder is active", () => {
    const result = filterBooksByFolder(keyOnlyBooks, "", sampleIndex);
    expect(result).toHaveLength(4);
  });

  it("counts books per registered folder including subdirectories", () => {
    const counts = countBooksByFolder([FOLDER], sampleIndex);
    expect(counts.get(FOLDER)).toBe(2);
  });

  it("counts descendants only once when parent and child are both registered", () => {
    const folders = [FOLDER, "D:\\Books\\金庸"];
    expect(countUnfiledBooks(folders, sampleIndex)).toBe(2);
  });

  it("treats books without an external path as unfiled", () => {
    expect(countUnfiledBooks([FOLDER], sampleIndex)).toBe(2);
    expect(isBookInsideFolders("", [FOLDER])).toBe(false);
  });

  it("rejects sibling and parent directories", () => {
    expect(isBookInsideFolders("D:\\Bookshelf\\a.txt", [FOLDER])).toBe(false);
    expect(isBookInsideFolders("D:\\a.txt", [FOLDER])).toBe(false);
  });

  it("is case insensitive and separator agnostic", () => {
    expect(isBookInsideFolders("d:/books/A.txt", ["D:\\Books"])).toBe(true);
  });

  it("works with an empty index without throwing", () => {
    expect(filterBooksByFolder(keyOnlyBooks, FOLDER, [])).toEqual([]);
    expect(countUnfiledBooks([FOLDER], [])).toBe(0);
  });
});

describe("bookPathIndex - 逐层浏览派生", () => {
  it("only keeps books directly inside the current directory", () => {
    const result = filterBooksByDirectFolder(keyOnlyBooks, FOLDER, sampleIndex);
    expect(result.map((b) => b.key)).toEqual(["k1"]);
  });

  it("counts a subfolder subtree without flattening it into the current layer", () => {
    expect(countBooksInSubtree("D:\\Books\\金庸", sampleIndex)).toBe(1);
    expect(countBooksInSubtree(FOLDER, sampleIndex)).toBe(2);
  });

  it("builds child folder cards from directory entries and the index", () => {
    const cards = buildChildFolders(
      FOLDER,
      [
        { name: "金庸", isDirectory: true },
        { name: "novel.txt", isDirectory: false },
        { name: "空目录", isDirectory: true },
      ],
      sampleIndex
    );
    expect(cards).toHaveLength(2);
    expect(cards.map((card) => card.name).sort()).toEqual(
      ["空目录", "金庸"].sort()
    );
    expect(cards.find((card) => card.name === "金庸")).toMatchObject({
      path: "D:\\Books\\金庸",
      bookCount: 1,
    });
    expect(cards.find((card) => card.name === "空目录")).toMatchObject({
      path: "D:\\Books\\空目录",
      bookCount: 0,
    });
  });
});
