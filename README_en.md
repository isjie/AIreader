<div align="center">

# AIreader

**A local-first ebook reader. Your library never leaves your machine.**

[English](./README_en.md) · [简体中文](./README.md) · [How AIreader differs / AGPL notes](./DIFFERENCES.en.md)

[![Version](https://img.shields.io/badge/version-2.4.9-2f81f7?style=flat-square)](https://github.com/isjie/AIreader/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-2f81f7?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-2f81f7?style=flat-square)](https://github.com/isjie/AIreader/releases/latest)
[![CI](https://github.com/isjie/AIreader/actions/workflows/ci.yml/badge.svg?style=flat-square)](https://github.com/isjie/AIreader/actions/workflows/ci.yml)

</div>

> [!NOTE]
> Forked from [Koodo Reader](https://github.com/troyeguo/koodo-reader) with accounts, cloud sync and membership removed. This repository contains the desktop source only — no mobile app and no hosted web service.

---

## Contents

1. [Overview](#1-overview)
2. [Get the app](#2-get-the-app)
3. [Screenshots](#3-screenshots)
4. [Features](#4-features)
5. [What was removed](#5-what-was-removed)
6. [Privacy](#6-privacy)
7. [Build from source](#7-build-from-source)
8. [License & upstream](#8-license--upstream)
9. [Support this project](#9-support-this-project)

---

## 1. Overview

AIreader keeps your library on your own disk. Add a local folder, scan it, and browse directories level by level — just like a file manager. It also includes notes, highlights, typography controls, system fonts, AI translation and text-to-speech.

## 2. Get the app

> [!TIP]
> **Don't want to build from source?** Download the Windows x64 portable build, unzip it and run. No installer, no registry writes.

| Channel | Link | Notes |
|:---|:---|:---|
| GitHub Releases | [Latest release](https://github.com/isjie/AIreader/releases/latest) | Download the `AIreader-x.x.x-x64-Portable.zip` asset |
| Quark Cloud Drive | <https://pan.quark.cn/s/619f26615250> | Use this mirror if GitHub downloads are slow |

Unzip and double-click `AIreader.exe`. Books, notes and settings stay in your local user directory.

## 3. Screenshots

<table align="center" width="100%">
  <tr>
    <td align="center" width="50%"><b>Folder library</b><br/><br/><img src="./docs/screenshots/folder-list.png" width="100%"></td>
    <td align="center" width="50%"><b>Card view</b><br/><br/><img src="./docs/screenshots/book-cards.png" width="100%"></td>
  </tr>
  <tr>
    <td align="center" width="50%"><b>Cover view</b><br/><br/><img src="./docs/screenshots/book-covers.png" width="100%"></td>
    <td align="center" width="50%"><b>Font settings</b><br/><br/><img src="./docs/screenshots/font-settings.png" width="100%"></td>
  </tr>
  <tr>
    <td align="center" width="50%"><b>Settings</b><br/><br/><img src="./docs/screenshots/settings.png" width="100%"></td>
    <td align="center" width="50%"></td>
  </tr>
</table>

## 4. Features

| Area | What you get |
|:---|:---|
| Library | Import by adding a local folder and scanning it; browse directories level by level, with recent books, favorites and reading-status filters |
| Formats | EPUB, PDF, Kindle (AZW3 / MOBI / AZW), TXT, comics (CBZ / CBR / CBT / CB7), PPTX, OFD, FB2, HTML, DOCX and more |
| Notes | Manage and export notes and highlights, filter by tag |
| Typography | Font size, line / paragraph spacing, background and text colors, vertical layout, double-page / single-page / scroll modes. Reading fonts come from your system — no bundled font files |
| Interface | Windows 11 Fluent styling: Mica / acrylic materials, light and dark themes with a custom accent, unified radius and elevation, Window Controls Overlay, responsive narrow-window layout |
| Metadata | Paste a Douban book URL or bare ID while editing a book to fetch title, author, publisher, ISBN, page count, description and cover. Applied only after confirmation; the domain whitelist is enforced in the main process |
| AI | Supply your own model API and key in settings for AI translation, summarization and dictionary lookup. A free Microsoft translation endpoint is also available |
| Plugins | Built-in translation and dictionary plugins, with support for external MDX dictionaries and custom plugins |

## 5. What was removed

The following capabilities exist in upstream Koodo Reader but have been removed from AIreader outright — they are not hidden behind a toggle:

| Category | Removed | Replacement |
|:---|:---|:---|
| Accounts & membership | Login / registration, OAuth, redeem codes, Pro subscription, account settings page | No account needed; every local feature works directly |
| Paywall | Pro upgrade dialogs, trial / renewal notices, TTS quota purchases, `Please upgrade to Pro` gates | No gates |
| Cloud sync | 17 cloud / network drives, WebDAV, S3, sync settings page | No sync; the library comes from local folder scans |
| Official online services | Online translation, AI assistant / dictionary / voice / OCR, **official** metadata service | Microsoft free translation endpoint + user-configured models + Douban metadata (user pastes the link) |
| Server & egress | OPDS server, Discord RPC, network proxy settings, in-app updater | None; releases go through Releases / cloud drive |
| Network patch | Forced DNS mapping for upstream domains and calls to those domains | Removed — zero upstream calls |
| Redundant import paths | Single-file import, drag & drop, URL import, auto-import dialog | "Add local folder + scan" only |
| Sorting | Sorting UI and the full sort configuration | Fixed order: recent books first, then by key |
| Duplicated UI | Separate dictionary settings page, duplicate "All books" label | Dictionary features live in the plugin page and lookup popup |
| Bundled resources | Bundled fonts (~526 MB), 11 bundled MDX dictionaries (~188 MB) and dead import code | System fonts; users import their own dictionaries |
| Dedup rule | md5 content deduplication | Path-based identity — identical content at different paths can coexist |
| Release scope | Mobile app, hosted web service, cloud publishing CI | Desktop source only |

> [!IMPORTANT]
> These removals are architectural: directories, settings pages and call chains are gone, not switched off. For the reasoning behind each item and migration notes, see [DIFFERENCES.en.md](./DIFFERENCES.en.md) sections 6 and 11.

## 6. Privacy

- No accounts, no cloud sync, no membership checks. Books, notes and settings all stay local.
- No third-party trackers.
- AI features only contact the provider you configure with your own API key; translation uses Microsoft's free public endpoint.
- Douban is contacted only when you paste a book link and confirm the fetch. Your library and notes are never uploaded.
- See [LICENSE](./LICENSE) for the full terms (AGPL-3.0).

> [!IMPORTANT]
> For the exact data boundaries and a full account of what was kept, removed or reworked, see [DIFFERENCES.en.md](./DIFFERENCES.en.md).

## 7. Build from source

Requires Node.js ≥ 22.12 and Yarn.

```bash
# install dependencies
yarn

# development mode (Vite + Electron desktop)
yarn dev

# web dev server only
yarn start

# typecheck and unit tests
yarn typecheck
yarn test

# build the frontend bundle
yarn build

# package the Windows x64 desktop app
yarn electron-builder --win --x64
```

## 8. License & upstream

Based on [Koodo Reader](https://github.com/troyeguo/koodo-reader) and distributed under the **GNU Affero General Public License v3.0**. The full text is [LICENSE](./LICENSE); the AGPL-3.0 tab on GitHub comes from that file.

> [!IMPORTANT]
> **Modification notice (AGPL §5(a))**  
> Accounts, membership, cloud sync and upstream online services were removed in favour of a local folder library and user-configured AI. Dates: 2026-11-27 to 2026-12-01. Modifier: isjie. Modified source: <https://github.com/isjie/AIreader>.

- Binary distribution must include the corresponding source; derivative works must stay under AGPL-3.0 and be marked as modified.
- If you offer a network service built from this code, users interacting with it must be able to obtain the source (§13).
- No extra restrictions may be added (§10). Selling is allowed, but not as closed-source software.
- Koodo Reader's name and logo are upstream trademarks; this project is AIreader and is not an official Koodo Reader release.

## 9. Support this project

If AIreader is useful to you, you can support its maintenance through the WeChat reward code below. Contributions are entirely voluntary — no feature is gated behind them.

<div align="center">

<img src="./docs/support/wechat-reward.png" width="240" alt="WeChat reward code">

</div>
