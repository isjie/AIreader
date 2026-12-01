import { useTranslation } from "react-i18next";
import { useState } from "react";
import "./metadataDialog.css";
import { Trans } from "react-i18next";
import Parser from "html-react-parser";
import { MetadataDialogProps, MetadataResult } from "./types";
import toast from "react-hot-toast";
import { fetchDoubanBook } from "../../../utils/metadata/doubanService";
import { DoubanBookInfo } from "../../../utils/metadata/douban";
import { formatDateToDay, sanitizeUnsafeHtml } from "../../../utils/common";

/**
 * 豆瓣图书元数据对话框。
 *
 * 输入豆瓣图书链接，抓取并展示单条结果，由用户确认后应用到编辑表单。
 * 抓取与主进程 IPC 由 doubanService 统一编排，本组件只负责输入与呈现。
 */
const MetadataDialog = (
  props: Pick<
    MetadataDialogProps,
    "handleMetadataDialog" | "handleApplyMetadata"
  >
) => {
  const { t } = useTranslation();
  const [doubanUrl, setDoubanUrl] = useState("");
  const [info, setInfo] = useState<DoubanBookInfo | null>(null);
  const [cover, setCover] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleFetch = async () => {
    if (!doubanUrl.trim() || isLoading) return;
    setIsLoading(true);
    setError("");
    setInfo(null);
    setCover("");
    try {
      const result = await fetchDoubanBook(doubanUrl);
      if (result.ok && result.info) {
        setInfo(result.info);
        setCover(result.cover || "");
      } else {
        const messages: Record<string, string> = {
          invalid_url: "Invalid Douban link",
          blocked: "Douban request blocked",
          network_error: "Douban request failed",
          parse_failed: "Douban metadata not found",
          not_electron: "Douban request failed",
        };
        setError(
          t(messages[result.reason || "fetch_failed"] || "Douban request failed")
        );
      }
    } catch {
      setError(t("Douban request failed"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleApply = () => {
    if (!info) return;
    props.handleApplyMetadata({
      name: info.name,
      author: info.author,
      publisher: info.publisher,
      published: info.published,
      isbn: info.isbn,
      description: info.description,
      cover,
    } as MetadataResult);
    props.handleMetadataDialog(false);
    toast.success(t("Douban metadata applied"));
  };

  return (
    <div className="metadata-dialog-container edit-dialog-container">
      <div className="metadata-dialog-title">
        <Trans>Get metadata from Douban</Trans>
      </div>

      <div className="metadata-dialog-search-bar">
        <input
          className="metadata-dialog-search-input"
          value={doubanUrl}
          placeholder={t("Paste Douban book link")}
          onChange={(e) => setDoubanUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleFetch()}
          autoFocus
        />
        <button
          className="ui-btn--primary ui-btn metadata-dialog-search-btn add-dialog-confirm"
          onClick={handleFetch}
          disabled={isLoading}
        >
          <Trans>{isLoading ? "Fetching" : "Fetch"}</Trans>
        </button>
      </div>

      <div className="metadata-dialog-body">
        {isLoading && (
          <div className="metadata-dialog-loading">
            <Trans>Fetching</Trans>...
          </div>
        )}
        {!isLoading && error && (
          <div className="metadata-dialog-error">{error}</div>
        )}
        {!isLoading && !error && !info && (
          <div className="metadata-dialog-empty">
            <Trans>Paste a Douban book link to fetch metadata</Trans>
          </div>
        )}
        {!isLoading && info && (
          <div className="metadata-book-item metadata-book-item--static">
            <div className="metadata-book-item-header">
              {cover ? (
                <img src={cover} alt="cover" className="metadata-book-cover" />
              ) : (
                <div className="metadata-book-cover-placeholder">N/A</div>
              )}
              <div className="metadata-book-basic">
                <div className="metadata-book-name">{info.name}</div>
                <div className="metadata-book-author">{info.author}</div>
                {info.publisher && (
                  <div className="metadata-book-publisher">
                    {info.publisher}
                  </div>
                )}
              </div>
            </div>
            <div className="metadata-book-detail">
              {info.isbn && (
                <div className="metadata-book-detail-row">
                  <span className="metadata-book-detail-label">
                    <Trans>ISBN</Trans>:
                  </span>
                  <span className="metadata-book-detail-value">{info.isbn}</span>
                </div>
              )}
              {info.published && (
                <div className="metadata-book-detail-row">
                  <span className="metadata-book-detail-label">
                    <Trans>Publish date</Trans>:
                  </span>
                  <span className="metadata-book-detail-value">
                    {formatDateToDay(info.published)}
                  </span>
                </div>
              )}
              {info.pages && (
                <div className="metadata-book-detail-row">
                  <span className="metadata-book-detail-label">
                    <Trans>Pages</Trans>:
                  </span>
                  <span className="metadata-book-detail-value">{info.pages}</span>
                </div>
              )}
              {info.description && (
                <div className="metadata-book-detail-row">
                  <span className="metadata-book-detail-label">
                    <Trans>Description</Trans>:
                  </span>
                  <span className="metadata-book-detail-value">
                    {Parser(sanitizeUnsafeHtml(info.description))}
                  </span>
                </div>
              )}
              <div className="metadata-dialog-apply-row">
                <button
                  className="ui-btn--primary ui-btn metadata-dialog-apply-btn add-dialog-confirm"
                  onClick={handleApply}
                >
                  <Trans>Apply</Trans>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="metadata-dialog-footer">
        <button
          type="button"
          className="ui-btn--ghost ui-btn add-dialog-cancel"
          onClick={() => props.handleMetadataDialog(false)}
        >
          <Trans>Cancel</Trans>
        </button>
      </div>
    </div>
  );
};

export default MetadataDialog;
