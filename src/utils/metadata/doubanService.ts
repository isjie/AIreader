/**
 * 豆瓣图书元数据获取编排层。
 *
 * 把「链接校验 → 主进程抓取页面 → 解析字段 → 抓取封面转 base64」串成
 * 单一调用，供编辑图书弹窗使用。纯解析逻辑在 douban.ts，本模块只负责
 * IPC 编排与错误信息归一，不重复实现解析。
 */

import {
  DoubanBookInfo,
  isDoubanImageUrl,
  normalizeDoubanUrl,
  parseDoubanPage,
} from "./douban";

export interface DoubanFetchResult {
  ok: boolean;
  info?: DoubanBookInfo;
  /** 封面 base64 data URL（已带 Referer 抓取），失败时为空 */
  cover?: string;
  reason?:
    | "invalid_url"
    | "not_electron"
    | "fetch_failed"
    | "parse_failed"
    | "blocked"
    | "network_error";
  detail?: string;
}

interface FetchResponse {
  ok: boolean;
  status?: number;
  body?: string;
  reason?: string;
  detail?: string;
}

const FAILURE_REASON: Record<string, DoubanFetchResult["reason"]> = {
  blocked: "blocked",
  network_error: "network_error",
  timeout: "network_error",
  domain_not_allowed: "invalid_url",
};

export const fetchDoubanBook = async (
  rawUrl: string
): Promise<DoubanFetchResult> => {
  const pageUrl = normalizeDoubanUrl(rawUrl);
  if (!pageUrl) return { ok: false, reason: "invalid_url" };

  if (typeof window === "undefined" || !window.electronAPI?.invoke) {
    return { ok: false, reason: "not_electron" };
  }

  const pageResponse: FetchResponse = await window.electronAPI.invoke(
    "douban-fetch",
    { url: pageUrl, kind: "page" }
  );
  if (!pageResponse?.ok || !pageResponse.body) {
    return {
      ok: false,
      reason: FAILURE_REASON[pageResponse?.reason || ""] || "fetch_failed",
      detail: pageResponse?.detail,
    };
  }

  const info = parseDoubanPage(pageResponse.body);
  if (!info) return { ok: false, reason: "parse_failed" };

  // 封面是可选字段：豆瓣图片需带 Referer 才能取到，且失败不应阻断文本字段
  let cover = "";
  if (info.coverUrl && isDoubanImageUrl(info.coverUrl)) {
    const imageResponse: FetchResponse = await window.electronAPI.invoke(
      "douban-fetch",
      { url: info.coverUrl, kind: "image" }
    );
    if (imageResponse?.ok && imageResponse.body?.startsWith("data:image/")) {
      cover = imageResponse.body;
    }
  }

  return { ok: true, info, cover };
};
