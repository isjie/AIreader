const checkCloudUrl = (url) => {
  const https = require("https");
  const http = require("http");
  const { URL } = require("url");
  return new Promise((resolve) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch (e) {
      return resolve({ ok: false, reason: "invalid_url", detail: e.message });
    }
    const isHttps = parsedUrl.protocol === "https:";
    const lib = isHttps ? https : http;
    const port = parsedUrl.port
      ? parseInt(parsedUrl.port)
      : isHttps
        ? 443
        : 80;
    const options = {
      hostname: parsedUrl.hostname,
      port,
      path: parsedUrl.pathname || "/",
      method: "HEAD",
      timeout: 8000,
      rejectUnauthorized: true,
    };
    const req = lib.request(options, (res) => {
      resolve({
        ok: true,
        status: res.statusCode,
        detail: `HTTP ${res.statusCode}`,
      });
    });
    req.on("timeout", () => {
      req.destroy();
      resolve({
        ok: false,
        reason: "timeout",
        detail: `Connection to ${parsedUrl.hostname}:${port} timed out after 8s`,
      });
    });
    req.on("error", (err) => {
      let reason = "unknown";
      if (err.code === "ENOTFOUND") {
        reason = "dns_failed";
      } else if (err.code === "ECONNREFUSED") {
        reason = "connection_refused";
      } else if (err.code === "ECONNRESET") {
        reason = "connection_reset";
      } else if (err.code === "ETIMEDOUT") {
        reason = "timeout";
      } else if (
        err.code === "CERT_HAS_EXPIRED" ||
        err.code === "ERR_TLS_CERT_ALTNAME_INVALID" ||
        err.code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE"
      ) {
        reason = "ssl_error";
      } else if (err.message && err.message.includes("SSL")) {
        reason = "ssl_error";
      }
      resolve({
        ok: false,
        reason,
        code: err.code || "",
        detail: err.message,
      });
    });
    req.end();
  });
};

/**
 * 豆瓣图书资源抓取（本地阅读器唯一允许的对外请求）。
 *
 * 设计约束：
 * - 目标域名严格白名单：页面仅 book.douban.com，封面仅 *.doubanio.com；
 *   其他域名（含用户可控 URL）一律拒绝，避免被当作通用 SSRF 代理。
 * - 豆瓣对个人爬虫有风控：页面与图片都需要正常 UA 与 Referer，图片缺少
 *   Referer 会返回 418，因此统一在这里注入请求头。
 * - 请求走 Electron net 模块，自动遵循 setProxyToSession 配置的代理；
 *   net 也负责跟随重定向。
 * - 只返回数据（HTML 文本或图片 base64），不含任何解析逻辑；HTML 解析在
 *   渲染层的纯函数模块完成，便于单元测试。
 */

const DOUBAN_PAGE_HOST = "book.douban.com";
const DOUBAN_IMAGE_HOST_SUFFIX = ".doubanio.com";
const DOUBAN_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const DOUBAN_PAGE_REFERER = "https://book.douban.com/";
const DOUBAN_TIMEOUT_MS = 15000;
const DOUBAN_MAX_REDIRECTS = 5;
const DOUBAN_MAX_BYTES = 12 * 1024 * 1024;

const isAllowedDoubanUrl = (rawUrl) => {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  const isPage = host === DOUBAN_PAGE_HOST;
  const isImage = host.endsWith(DOUBAN_IMAGE_HOST_SUFFIX);
  return isPage || isImage;
};

/**
 * @param {{url: string, kind: "page"|"image"}} args
 * @param {{net?: any}} deps 依赖注入，便于在无 Electron 环境下测试
 * @returns {Promise<{ok: boolean, status?: number, body?: string, reason?: string, detail?: string}>}
 */
const fetchDoubanResource = (args, deps = {}) => {
  const { url, kind } = args || {};
  if (kind !== "page" && kind !== "image") {
    return Promise.resolve({ ok: false, reason: "invalid_kind" });
  }
  if (typeof url !== "string" || !isAllowedDoubanUrl(url)) {
    return Promise.resolve({ ok: false, reason: "domain_not_allowed" });
  }

  const net = deps.net || require("electron").net;
  const isImage = kind === "image";

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const requestOnce = (targetUrl, redirectsLeft) => {
      // 不传 session：net 默认使用 defaultSession，继承 applyProxyToSession 的代理配置
      const request = net.request({
        method: "GET",
        url: targetUrl,
        redirect: "manual",
      });
      request.setHeader("User-Agent", DOUBAN_USER_AGENT);
      request.setHeader("Accept", isImage ? "image/*,*/*;q=0.8" : "text/html,application/xhtml+xml");
      request.setHeader("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
      // 豆瓣风控：页面与图片都必须带来源页 Referer
      request.setHeader("Referer", DOUBAN_PAGE_REFERER);

      const timer = setTimeout(() => {
        request.abort();
        finish({ ok: false, reason: "timeout" });
      }, DOUBAN_TIMEOUT_MS);

      let chunks = [];
      let total = 0;
      let overflowed = false;

      request.on("response", (response) => {
        const status = response.statusCode;
        if (status >= 300 && status < 400 && redirectsLeft > 0) {
          const location = response.headers.location;
          response.resume();
          clearTimeout(timer);
          if (!location) {
            finish({ ok: false, status, reason: "redirect_without_location" });
            return;
          }
          let next;
          try {
            next = new URL(Array.isArray(location) ? location[0] : location, targetUrl).toString();
          } catch {
            finish({ ok: false, status, reason: "invalid_redirect" });
            return;
          }
          if (!isAllowedDoubanUrl(next)) {
            finish({ ok: false, status, reason: "redirect_domain_not_allowed" });
            return;
          }
          requestOnce(next, redirectsLeft - 1);
          return;
        }
        if (status >= 300 && status < 400) {
          response.resume();
          clearTimeout(timer);
          finish({ ok: false, status, reason: "too_many_redirects" });
          return;
        }
        if (status !== 200) {
          response.resume();
          clearTimeout(timer);
          finish({ ok: false, status, reason: status === 418 ? "blocked" : "http_error" });
          return;
        }

        response.on("data", (chunk) => {
          total += chunk.length;
          if (total > DOUBAN_MAX_BYTES) {
            overflowed = true;
            chunks = [];
            request.abort();
            clearTimeout(timer);
            finish({ ok: false, status, reason: "too_large" });
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => {
          clearTimeout(timer);
          if (overflowed) return;
          const buffer = Buffer.concat(chunks);
          finish({
            ok: true,
            status,
            body: isImage ? `data:image/jpeg;base64,${buffer.toString("base64")}` : buffer.toString("utf-8"),
          });
        });
        response.on("error", () => {
          clearTimeout(timer);
          finish({ ok: false, status, reason: "response_error" });
        });
      });

      request.on("error", (error) => {
        clearTimeout(timer);
        finish({ ok: false, reason: "network_error", detail: error && error.message });
      });
      request.end();
    };

    requestOnce(url, DOUBAN_MAX_REDIRECTS);
  });
};

module.exports = {
  checkCloudUrl,
  fetchDoubanResource,
  isAllowedDoubanUrl,
};
