import { describe, expect, it } from "vitest";
import { isAllowedDoubanUrl } from "./network-util";

describe("isAllowedDoubanUrl (SSRF 白名单)", () => {
  it("allows book.douban.com pages and doubanio image CDN", () => {
    expect(isAllowedDoubanUrl("https://book.douban.com/subject/1007305/")).toBe(
      true
    );
    expect(
      isAllowedDoubanUrl("https://img3.doubanio.com/view/subject/l/public/x.jpg")
    ).toBe(true);
  });

  it("rejects other domains, http and lookalike hosts", () => {
    expect(isAllowedDoubanUrl("https://evil.com/")).toBe(false);
    expect(
      isAllowedDoubanUrl("https://book.douban.com.evil.com/subject/1/")
    ).toBe(false);
    expect(isAllowedDoubanUrl("http://book.douban.com/subject/1/")).toBe(false);
    expect(isAllowedDoubanUrl("https://book.douban.io/subject/1/")).toBe(false);
    expect(isAllowedDoubanUrl("not a url")).toBe(false);
    expect(isAllowedDoubanUrl("file:///C:/Windows/win.ini")).toBe(false);
  });
});
