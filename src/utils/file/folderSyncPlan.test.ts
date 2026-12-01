import { describe, expect, it } from "vitest";
import { planFolderSync, type SyncBookRecord } from "./folderSyncPlan";

// 规则层现在完全不依赖 pathApi：路径归一化由 folderPath 纯函数完成，
// 因此测试也不需要再模拟 win32 语义的注入对象。
const FOLDER = "D:\\Books";
const OTHER = "D:\\Other";

const record = (key: string, filePath: string): SyncBookRecord => ({
  key,
  path: filePath,
});

const plan = (
  diskFiles: string[],
  records: SyncBookRecord[],
  folders: string[] = [FOLDER]
) => planFolderSync(diskFiles, records, folders);

describe("planFolderSync - 路径是唯一身份", () => {
  it("imports every distinct path, even when file contents are identical", () => {
    // 同一本书在两处各存一份，md5 必然相同；路径身份下必须各自入库。
    const result = plan(
      ["D:\\Books\\novel.txt", "D:\\Books\\副本\\novel.txt"],
      []
    );
    expect(result.toAdd).toEqual([
      "D:\\Books\\novel.txt",
      "D:\\Books\\副本\\novel.txt",
    ]);
    expect(result.unchanged).toEqual([]);
    expect(result.toRemove).toEqual([]);
  });

  it("keeps an already registered path instead of importing it again", () => {
    const result = plan(
      ["D:\\Books\\novel.txt"],
      [record("k1", "D:\\Books\\novel.txt")]
    );
    expect(result.toAdd).toEqual([]);
    expect(result.unchanged).toEqual([
      { path: "D:\\Books\\novel.txt", key: "k1" },
    ]);
    expect(result.toRemove).toEqual([]);
  });

  it("deduplicates a file collected twice from nested registered folders", () => {
    // 登记了 D:\Books 和 D:\Books\副本 时，子目录文件会被递归收集两次。
    const result = plan(
      [
        "D:\\Books\\副本\\novel.txt",
        "D:\\Books\\副本\\novel.txt",
      ],
      [],
      [FOLDER, "D:\\Books\\副本"]
    );
    expect(result.toAdd).toEqual(["D:\\Books\\副本\\novel.txt"]);
  });

  it("normalizes path spelling before matching", () => {
    const result = plan(
      ["D:\\Books\\a\\..\\novel.txt"],
      [record("k1", "D:/Books/novel.txt")]
    );
    expect(result.toAdd).toEqual([]);
    expect(result.unchanged).toHaveLength(1);
    expect(result.unchanged[0].key).toBe("k1");
  });

  it("matches paths that differ only by case", () => {
    // Windows 文件系统大小写不敏感，同一文件的两种拼写应视为同一路径。
    const result = plan(
      ["d:\\books\\Novel.txt"],
      [record("k1", "D:\\Books\\novel.txt")]
    );
    expect(result.toAdd).toEqual([]);
    expect(result.unchanged).toHaveLength(1);
  });

  it("removes records whose file vanished from a registered folder", () => {
    const result = plan(
      [],
      [
        record("k1", "D:\\Books\\gone.txt"),
        record("k2", "D:\\Books\\子目录\\gone.txt"),
      ]
    );
    expect(result.toRemove.map((item) => item.key)).toEqual(["k1", "k2"]);
  });

  it("never touches records outside registered folders or without an absolute path", () => {
    const result = plan(
      [],
      [
        record("k1", "D:\\Other\\outside.txt"),
        record("k2", ""),
        record("k3", "relative-name.txt"),
        record("k4", "https://example.com/book.epub"),
      ]
    );
    expect(result.toRemove).toEqual([]);
  });

  it("treats a moved file as remove + add, with no content-based reattachment", () => {
    // 这是去掉 md5 身份后的预期行为：笔记不随文件移动自动续接。
    const result = plan(
      ["D:\\Books\\new-name.txt"],
      [record("old-key", "D:\\Books\\old-name.txt")]
    );
    expect(result.toAdd).toEqual(["D:\\Books\\new-name.txt"]);
    expect(result.toRemove).toEqual([
      { key: "old-key", path: "D:\\Books\\old-name.txt" },
    ]);
    expect(result.unchanged).toEqual([]);
  });

  it("cleans up duplicate rows left at the same path by older data", () => {
    const result = plan(
      ["D:\\Books\\novel.txt"],
      [
        record("k1", "D:\\Books\\novel.txt"),
        record("k2", "D:\\Books\\novel.txt"),
      ]
    );
    expect(result.unchanged).toEqual([
      { path: "D:\\Books\\novel.txt", key: "k1" },
    ]);
    expect(result.toRemove).toEqual([
      { key: "k2", path: "D:\\Books\\novel.txt" },
    ]);
  });

  it("does not remove outside-library records when no folder is registered", () => {
    const result = plan(
      [],
      [record("k1", "D:\\Books\\novel.txt")],
      []
    );
    expect(result.toRemove).toEqual([]);
  });

  it("removes a missing registered book even while another folder gains a file", () => {
    const result = plan(
      ["D:\\Other\\new.txt"],
      [record("k1", "D:\\Books\\kept.txt")],
      [FOLDER, OTHER]
    );
    // D:\Books\kept.txt 不在磁盘列表里，但它位于登记文件夹内，会被清理；
    // 这正是「全部图书等于文件夹实际内容」的既有约定。
    expect(result.toAdd).toEqual(["D:\\Other\\new.txt"]);
    expect(result.toRemove).toEqual([
      { key: "k1", path: "D:\\Books\\kept.txt" },
    ]);
  });
});
