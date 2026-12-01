import { describe, expect, it } from "vitest";
import {
  isDoubanImageUrl,
  normalizeDoubanUrl,
  parseDoubanPage,
} from "./douban";

const SAMPLE_PAGE = `
<html><head>
<meta property="og:title" content="红楼梦" />
<meta property="og:image" content="https://img3.doubanio.com/view/subject/l/public/s1070959.jpg" />
<meta property="og:description" content="简介摘要" />
</head><body>
<div id="info">
  <span>
    <span class="pl"> 作者</span>:
      <a href="/author/4508611">(清)曹雪芹</a> /
      <a href="/search/x">(清)无名氏</a>
  </span><br/>
  <span class="pl">出版社:</span>
    <a href="https://book.douban.com/press/2287">人民文学出版社</a>
  <br>
  <span class="pl">出版时间:</span> 1982-3<br/>
  <span class="pl">ISBN:</span> 9787020002207<br/>
  <span class="pl">页数:</span> 1606<br/>
  <span class="pl">装帧:</span> 平装<br/>
</div>
<div id="link-report">
  <span class="short"><div class="intro">
    <p>《红楼梦》是一部百科全书式的长篇小说。</p>
    <p><a href="javascript:void(0)" class="j a_show_full">(展开全部)</a></p>
  </div></span>
  <span class="all hidden"><div class="intro">
    <p>《红楼梦》是一部百科全书式的长篇小说。</p>
    <p>以宝黛爱情悲剧为主线。</p>
  </div></span>
</div>
</body></html>
`;

describe("normalizeDoubanUrl", () => {
  it("accepts full page url and drops query/hash", () => {
    expect(
      normalizeDoubanUrl("https://book.douban.com/subject/1007305/?from=tag#x")
    ).toBe("https://book.douban.com/subject/1007305/");
  });

  it("accepts protocol-less url, http url and bare id", () => {
    expect(normalizeDoubanUrl("book.douban.com/subject/1007305/")).toBe(
      "https://book.douban.com/subject/1007305/"
    );
    expect(normalizeDoubanUrl("http://book.douban.com/subject/1007305")).toBe(
      "https://book.douban.com/subject/1007305/"
    );
    expect(normalizeDoubanUrl("  1007305  ")).toBe(
      "https://book.douban.com/subject/1007305/"
    );
  });

  it("rejects non-douban hosts and non-subject paths", () => {
    expect(normalizeDoubanUrl("https://example.com/subject/1007305/")).toBeNull();
    expect(normalizeDoubanUrl("https://book.douban.com/subject/abc/")).toBeNull();
    expect(normalizeDoubanUrl("https://book.douban.com/")).toBeNull();
    expect(normalizeDoubanUrl("")).toBeNull();
  });
});

describe("isDoubanImageUrl", () => {
  it("only accepts https doubanio cdn", () => {
    expect(isDoubanImageUrl("https://img3.doubanio.com/view/x.jpg")).toBe(true);
    expect(isDoubanImageUrl("http://img3.doubanio.com/view/x.jpg")).toBe(false);
    expect(isDoubanImageUrl("https://evil.doubanio.com.evil.com/x.jpg")).toBe(
      false
    );
  });
});

describe("parseDoubanPage", () => {
  it("extracts all supported fields from a book page", () => {
    const result = parseDoubanPage(SAMPLE_PAGE);
    expect(result).not.toBeNull();
    expect(result).toMatchObject({
      name: "红楼梦",
      author: "(清)曹雪芹 / (清)无名氏",
      publisher: "人民文学出版社",
      published: "1982-3",
      isbn: "9787020002207",
      pages: "1606",
      coverUrl: "https://img3.doubanio.com/view/subject/l/public/s1070959.jpg",
    });
    expect(result!.description).toContain("百科全书");
    expect(result!.description).toContain("宝黛爱情");
    expect(result!.description).not.toContain("展开全部");
  });

  it("returns null when page has no title", () => {
    expect(parseDoubanPage("<html><body></body></html>")).toBeNull();
    expect(parseDoubanPage("")).toBeNull();
  });
});
