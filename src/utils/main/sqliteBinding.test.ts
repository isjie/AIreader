import { describe, expect, it, vi } from "vitest";
import { bindParameters, executeStatement } from "./sqliteBinding";

describe("sqlite binding adapter", () => {
  it("expands positional arrays instead of binding them as named params", () => {
    expect(bindParameters(["a", "b"])).toEqual(["a", "b"]);
    expect(bindParameters("key")).toEqual(["key"]);
    expect(bindParameters(undefined)).toEqual([]);
  });

  it("keeps record objects as a single named parameter", () => {
    const record = { key: "book", name: "Book" };
    expect(bindParameters(record, true)).toEqual([record]);
  });

  it("forwards expanded arguments to the prepared statement", () => {
    const all = vi.fn(() => []);
    const statement = { all };
    executeStatement(statement, "all", ["a", "b"]);
    expect(all).toHaveBeenCalledWith("a", "b");
  });
});
