import { useLatest } from "../../../utils/hooks/useLatest";
import { useTranslation } from "react-i18next";
import React, { useEffect, useRef, useState } from "react";
import "./editDialog.css";
import "../metadataDialog/metadataDialog.css";

import { Trans } from "react-i18next";
import { useAppStore } from "../../../store/useAppStore";
import toast from "react-hot-toast";
import DatabaseService from "../../../utils/storage/databaseService";
import CoverUtil from "../../../utils/file/coverUtil";
import { isElectron } from "react-device-detect";
import MetadataDialog from "../metadataDialog";
import { MetadataResult } from "../metadataDialog/types";
import { formatDateToDay } from "../../../utils/common";

export interface EditDialogState {
  isCheck: boolean;
  coverPreview: string;
  bookPath: string;
  isMetadataDialogOpen: boolean;
  pendingName: string;
  pendingAuthor: string;
  pendingPublisher: string;
  pendingDescription: string;
  pendingPublishedDate: string;
  pendingCover: string;
}

declare var window: any;

const EditDialog = () => {
  const currentBook = useAppStore((s) => s.book.currentBook);
  const handleFetchBooks = useAppStore((s) => s.handleFetchBooks);
  const handleEditDialog = useAppStore((s) => s.handleEditDialog);
  const handleActionDialog = useAppStore((s) => s.handleActionDialog);
  const handleRefreshBookCover = useAppStore((s) => s.handleRefreshBookCover);
  const { t } = useTranslation();
  const [state, setState] = useState<EditDialogState>(() => ({
    isCheck: false,
    coverPreview: "",
    bookPath: "",
    isMetadataDialogOpen: false,
    pendingName: "",
    pendingAuthor: "",
    pendingPublisher: "",
    pendingDescription: "",
    pendingPublishedDate: "",
    pendingCover: "",
  }));

  const nameRef = useRef<HTMLInputElement>(null);
  const authorRef = useRef<HTMLInputElement>(null);
  const publisherRef = useRef<HTMLInputElement>(null);
  const publishedRef = useRef<HTMLInputElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const languageRef = useRef<HTMLInputElement>(null);
  const isbnRef = useRef<HTMLInputElement>(null);
  const layoutRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const stateRef = useLatest(state);

  useEffect(() => {
    (async () => {
      if (nameRef.current) {
        nameRef.current.value = currentBook.name || "";
      }
      if (authorRef.current) {
        authorRef.current.value = currentBook.author || "";
      }
      if (publisherRef.current) {
        publisherRef.current.value = currentBook.publisher || "";
      }
      if (publishedRef.current) {
        publishedRef.current.value = formatDateToDay(
          currentBook.published
        );
      }
      if (identifierRef.current) {
        identifierRef.current.value = currentBook.identifier || "";
      }
      if (languageRef.current) {
        languageRef.current.value = currentBook.language || "";
      }
      if (isbnRef.current) {
        isbnRef.current.value = currentBook.isbn || "";
      }
      if (layoutRef.current) {
        layoutRef.current.value = currentBook.layout || "";
      }
      if (descriptionRef.current) {
        descriptionRef.current.value = currentBook.description || "";
      }
      const cover = await CoverUtil.getCover(currentBook);
      if (cover) {
        setState((prev) => ({ ...prev, coverPreview: cover }));
      }
      setState((prev) => ({
        ...prev,
        bookPath: currentBook.path || "",
      }));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApplyMetadata = (metadata: MetadataResult) => {
    const published = metadata.published || metadata.publishedDate;
    if (metadata.name !== undefined && nameRef.current) {
      nameRef.current.value = metadata.name;
    }
    if (metadata.author !== undefined && authorRef.current) {
      authorRef.current.value = metadata.author;
    }
    if (metadata.publisher !== undefined && publisherRef.current) {
      publisherRef.current.value = metadata.publisher;
    }
    if (published !== undefined && publishedRef.current) {
      publishedRef.current.value = formatDateToDay(published);
    }
    if (metadata.identifier !== undefined && identifierRef.current) {
      identifierRef.current.value = metadata.identifier;
    }
    if (metadata.language !== undefined && languageRef.current) {
      languageRef.current.value = metadata.language;
    }
    if (metadata.isbn !== undefined && isbnRef.current) {
      isbnRef.current.value = metadata.isbn;
    }
    if (metadata.layout !== undefined && layoutRef.current) {
      layoutRef.current.value = metadata.layout;
    }
    if (metadata.description !== undefined && descriptionRef.current) {
      descriptionRef.current.value = metadata.description;
    }
    setState((prev) => ({
      ...prev,
      pendingName: metadata.name || "",
      pendingAuthor: metadata.author || "",
      pendingPublisher: metadata.publisher || "",
      pendingDescription: metadata.description || "",
      pendingPublishedDate: metadata.published || metadata.publishedDate || "",
      pendingCover: metadata.cover || "",
      coverPreview: metadata.cover
        ? metadata.cover.replace(/^http:/, "https:")
        : prev.coverPreview,
    }));
  };

  const handleCancel = () => {
    handleEditDialog(false);
  };

  const handleCoverSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      setState((prev) => ({ ...prev, coverPreview: base64 }));
    };
    reader.readAsDataURL(file);
  };

  const handleSelectBookPath = async () => {
    if (!isElectron) return;
    const ipcRenderer = window.electronAPI;
    const filePath = await ipcRenderer.invoke("select-file");
    if (!filePath) return;
    setState((prev) => ({ ...prev, bookPath: filePath }));
  };

  const handleComfirm = async () => {
    const name = nameRef.current?.value || "";
    const author = authorRef.current?.value || "";
    const publisher = publisherRef.current?.value || "";
    const published = publishedRef.current?.value || "";
    const identifier = identifierRef.current?.value || "";
    const language = languageRef.current?.value || "";
    const isbn = isbnRef.current?.value || "";
    const layout = layoutRef.current?.value || "";
    const description = descriptionRef.current?.value || "";

    currentBook.name = name;
    currentBook.author = author;
    currentBook.publisher = publisher;
    currentBook.published = published;
    currentBook.identifier = identifier;
    currentBook.language = language;
    currentBook.isbn = isbn;
    currentBook.layout = layout;
    currentBook.description = description;
    if (stateRef.current.bookPath) {
      currentBook.path = stateRef.current.bookPath;
    }

    // Handle cover update: if user picked a new image (base64 data URL) or got cover from metadata
    let { coverPreview, pendingCover } = stateRef.current;
    if (coverPreview && coverPreview.startsWith("data:")) {
      currentBook.cover = coverPreview;
      await CoverUtil.addCover(currentBook);
      handleRefreshBookCover(currentBook.key);
    } else if (pendingCover) {
      if (pendingCover.startsWith("http")) {
        let response = await fetch(pendingCover);
        let blob = await response.blob();
        pendingCover = await CoverUtil.blobToBase64(blob);
      }
      currentBook.cover = pendingCover;
      await CoverUtil.addCover(currentBook);
      handleRefreshBookCover(currentBook.key);
    }

    await DatabaseService.updateRecord(currentBook, "books");
    handleEditDialog(false);
    handleFetchBooks();
    toast.success(t("Edition successful"));
    handleActionDialog(false);
  };

  const { coverPreview } = state;
  return (
    <div className="edit-dialog-container ui-panel">
      {state.isMetadataDialogOpen && (
        <MetadataDialog
          handleMetadataDialog={(isShow) => {
            setState((prev) => ({
              ...prev,
              isMetadataDialogOpen: isShow,
            }));
          }}
          handleApplyMetadata={handleApplyMetadata}
        />
      )}
      <div className="edit-dialog-title">
        <span className="edit-dialog-title-text">
          <Trans>Edit Book</Trans>
        </span>
        <button
          type="button"
          className="ui-btn ui-btn--link edit-dialog-metadata"
          onClick={() => {
            setState((prev) => ({ ...prev, isMetadataDialogOpen: true }));
          }}
        >
          <Trans>Get metadata from Douban</Trans>
        </button>
      </div>

      <div className="edit-dialog-body">
        {/* Cover */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Cover</Trans>
          </span>
          <div
            className="edit-dialog-cover-box"
            onClick={() => coverInputRef.current?.click()}
            title={t("Click to select image")}
          >
            {coverPreview ? (
              <img
                src={coverPreview}
                alt="cover"
                className="edit-dialog-cover-img"
              />
            ) : (
              <span className="edit-dialog-cover-placeholder">
                <Trans>Click to select image</Trans>
              </span>
            )}
          </div>
          <input
            type="file"
            accept="image/*"
            ref={coverInputRef}
            style={{ display: "none" }}
            onChange={handleCoverSelect}
          />
        </div>

        {/* Book name */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Book name</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={nameRef} />
        </div>

        {/* Author */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Author</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={authorRef} />
        </div>

        {/* Publisher */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Publisher</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={publisherRef} />
        </div>

        {/* Published date */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Published date</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={publishedRef} />
        </div>

        {/* Identifier */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Identifier</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={identifierRef} />
        </div>

        {/* Language */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Language</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={languageRef} />
        </div>

        {/* ISBN */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>ISBN</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={isbnRef} />
        </div>

        {/* Layout */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Layout</Trans>
          </span>
          <input className="ui-input edit-dialog-input" ref={layoutRef} />
        </div>

        {/* Description */}
        <div className="edit-dialog-field">
          <span className="edit-dialog-label">
            <Trans>Description</Trans>
          </span>
          <textarea
            className="ui-textarea edit-dialog-textarea"
            ref={descriptionRef}
            rows={3}
          />
        </div>

        {/* Book path */}
        {isElectron && (
          <div className="edit-dialog-field">
            <div className="edit-dialog-path-row">
              <span className="edit-dialog-label">
                <Trans>Book path</Trans>
              </span>

              <div className="edit-dialog-path-actions">
                <button
                  type="button"
                  className="ui-btn ui-btn--ghost edit-dialog-path-action"
                  onClick={() => {
                    const ipcRenderer = window.electronAPI;
                    const fs = window.electronAPI.fs;
                    if (
                      !state.bookPath ||
                      !fs.existsSync(state.bookPath)
                    ) {
                      toast.error(t("Book not exists"));
                      return;
                    }
                    ipcRenderer.invoke("open-explorer-folder", {
                      path: state.bookPath,
                      isFolder: false,
                    });
                  }}
                >
                  <Trans>Locate</Trans>
                </button>
                <button
                  type="button"
                  className="ui-btn ui-btn--ghost edit-dialog-path-action"
                  onClick={handleSelectBookPath}
                >
                  <Trans>Relink</Trans>
                </button>
              </div>
            </div>
            <div className="edit-dialog-path-value">
              {state.bookPath || "-"}
            </div>
          </div>
        )}
      </div>

      <div className="edit-dialog-footer">
        <button
          type="button"
          className="ui-btn ui-btn--ghost"
          onClick={handleCancel}
        >
          <Trans>Cancel</Trans>
        </button>
        <button
          type="button"
          className="ui-btn ui-btn--primary"
          onClick={handleComfirm}
        >
          <Trans>Confirm</Trans>
        </button>
      </div>
    </div>
  );
};

export default EditDialog;
