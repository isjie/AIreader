/**
 * 豆瓣图书链接校验与页面解析。
 *
 * 职责边界：本模块只做纯数据转换（URL 归一化、HTML → 结构化字段），
 * 不发起任何网络请求；抓取由主进程的 douban-fetch 通道负责（带 Referer
 * 与域名白名单）。两者分离，使解析逻辑可在无 DOM 的 Node 环境单元测试。
 *
 * 解析基于豆瓣图书页稳定结构：#info 区块内每行形如
 *   <span class="pl">出版社:</span> 人民文学出版社 <br>
 * 书名与封面取自 og: meta，简介取自 #link-report 的 .all / .short 版本。
 */

export interface DoubanBookInfo {
  name: string;
  author: string;
  publisher: string;
  published: string;
  isbn: string;
  pages: string;
  coverUrl: string;
  description: string;
}

const DOUBAN_HOST = "book.douban.com";
const SUBJECT_PATH = /^\/subject\/(\d+)\/?$/;

/** 把用户输入（完整链接 / 裸 ID / 带 query 的链接）归一化为标准 subject 页面 URL。 */
export function normalizeDoubanUrl(input: string): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 允许直接粘贴数字 ID
  if (/^\d+$/.test(trimmed)) {
    return `https://${DOUBAN_HOST}/subject/${trimmed}/`;
  }

  let url: URL;
  try {
    // 无协议时补 https，方便用户直接粘贴 book.douban.com/subject/xxx
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    url = new URL(withProtocol);
  } catch {
    return null;
  }

  // 用户可能粘贴 http 旧链接，输入侧放行，输出统一为 https
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.hostname.toLowerCase() !== DOUBAN_HOST
  ) {
    return null;
  }
  if (!SUBJECT_PATH.test(url.pathname)) return null;

  const id = url.pathname.match(SUBJECT_PATH)![1];
  return `https://${DOUBAN_HOST}/subject/${id}/`;
}

/** 判断一个 URL 是否是豆瓣图片 CDN，供封面抓取做二次校验。 */
export function isDoubanImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase().endsWith(".doubanio.com")
    );
  } catch {
    return false;
  }
}

/** 去除 HTML 标签、解码常见实体、折叠空白。 */
const cleanText = (value: string): string =>
  value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 从 #info 区块读取指定标签同行、直到 <br> 为止的值。 */
const readInfoField = (info: string, label: string): string => {
  const pattern = new RegExp(
    `<span class="pl">\\s*${escapeRegExp(label)}\\s*:?\\s*</span>([\\s\\S]*?)<br\\s*/?>`,
    "i"
  );
  const match = info.match(pattern);
  return match ? cleanText(match[1]).replace(/\s*\/\s*/g, " / ") : "";
};

const readMeta = (html: string, property: string): string => {
  const pattern = new RegExp(
    `<meta[^>]+property=["']${escapeRegExp(property)}["'][^>]+content=["']([^"']*)["'][^>]*>`,
    "i"
  );
  const reverse = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${escapeRegExp(property)}["'][^>]*>`,
    "i"
  );
  const match = html.match(pattern) || html.match(reverse);
  return match ? cleanText(match[1]) : "";
};

/** 解析豆瓣图书页面 HTML。书名缺失视为失败，返回 null 由调用方提示。 */
export function parseDoubanPage(html: string): DoubanBookInfo | null {
  if (typeof html !== "string" || !html.trim()) return null;

  const name = readMeta(html, "og:title");
  if (!name) return null;

  const infoMatch = html.match(/<div id="info"[^>]*>([\s\S]*?)<\/div>/i);
  const info = infoMatch ? infoMatch[1] : "";

  // 作者行含多个 <a>，单独提取并用 " / " 连接
  const authorMatch = info.match(
    /<span class="pl">\s*作者\s*:?\s*<\/span>([\s\S]*?)<br\s*\/?>/i
  );
  const authorLinks = authorMatch
    ? Array.from(authorMatch[1].matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)).map((m) =>
        cleanText(m[1])
      )
    : [];
  const author = authorLinks.filter(Boolean).join(" / ");

  // 简介优先取完整版 .all，回退到 .short
  const allIntro = html.match(
    /<span class="all[^"]*">[\s\S]*?<div class="intro">([\s\S]*?)<\/div>[\s\S]*?<\/span>/i
  );
  const shortIntro = html.match(
    /<span class="short">[\s\S]*?<div class="intro">([\s\S]*?)<\/div>[\s\S]*?<\/span>/i
  );
  const introSource = allIntro || shortIntro;
  const description = introSource
    ? cleanText(
        introSource[1].replace(/<a[^>]*>[\s\S]*?<\/a>/gi, "")
      ).replace(/\s*\.\.\.\s*$/, "")
    : "";

  return {
    name,
    author: author || readInfoField(info, "作者"),
    publisher: readInfoField(info, "出版社"),
    published: readInfoField(info, "出版时间"),
    isbn: readInfoField(info, "ISBN"),
    pages: readInfoField(info, "页数"),
    coverUrl: readMeta(html, "og:image"),
    description,
  };
}
