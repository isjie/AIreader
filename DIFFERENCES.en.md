<div align="center">

# AIreader vs. Koodo Reader

### Feature differences · architectural decisions · licensing

[中文](./DIFFERENCES.md) · [English](./DIFFERENCES.en.md)

[![Version](https://img.shields.io/badge/version-2.4.9-2f81f7?style=flat-square)](https://github.com/isjie/AIreader/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-2f81f7?style=flat-square)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-2f81f7?style=flat-square)](https://github.com/isjie/AIreader/releases/latest)
[![CI](https://github.com/isjie/AIreader/actions/workflows/ci.yml/badge.svg?style=flat-square)](https://github.com/isjie/AIreader/actions/workflows/ci.yml)

</div>

> [!NOTE]
> **Document metadata**　Applies to: AIreader 2.4.9　·　Last updated: 2026-12-01  
> Source: <https://github.com/isjie/AIreader>　·　Upstream: <https://github.com/troyeguo/koodo-reader>

---

## Contents

1. [Executive summary](#1-executive-summary)
2. [Design principles](#2-design-principles)
3. [AGPL-3.0 and modification notice](#3-agpl-30-and-modification-notice)
4. [Capability matrix](#4-capability-matrix)
5. [Difference overview](#5-difference-overview)
6. [What was removed, and why](#6-what-was-removed-and-why)
7. [What was changed, and why](#7-what-was-changed-and-why)
8. [Windows 11-inspired theme and interaction](#8-windows-11-inspired-theme-and-interaction)
9. [What was added](#9-what-was-added)
10. [Data boundaries](#10-data-boundaries)
11. [Migration guide](#11-migration-guide)
12. [Verify it yourself](#12-verify-it-yourself)
13. [References](#13-references)

---

## 1. Executive summary

AIreader is a **local-only, single-machine fork** of Koodo Reader. Accounts, membership, cloud sync and upstream online services are gone. The library is built from local folders and browsed level by level. AI features use a model endpoint you configure yourself.

The project does **not** include a mobile app, a hosted web service, or anything that requires a login.

> [!IMPORTANT]
> This is a reorientation around "data never leaves the machine", not a temporary toggle of features. Removed capabilities have no remaining call path in the architecture.

## 2. Design principles

| Principle | How it is applied in AIreader |
|:---|:---|
| Local first | Library, notes and settings all live on the user's disk; no account, no cloud, no telemetry |
| Single entry point | Import is only "add a local folder + scan", avoiding inconsistent state from multiple dedup rules |
| Path is identity | A book is identified by its absolute path; identical content at different paths is stored separately |
| Minimal egress | Upstream domains are isolated; only the Microsoft free translation endpoint, user-triggered Douban lookup and user-configured AI remain |
| System native | System fonts and system TTS are used; fonts and dictionaries are not bundled |

## 3. AGPL-3.0 and modification notice

### 3.1 License facts

- The upstream [LICENSE](./LICENSE) (GNU Affero General Public License v3.0, 19 November 2007) is kept verbatim. The **AGPL-3.0 license** tab on GitHub comes from this file.
- Upstream copyright notices, including the AGPL header in `dict-reader.js`, are preserved.
- AGPL-3.0 is strong copyleft: derivative works must stay under AGPL-3.0. You cannot make this code closed-source and distribute it.

### 3.2 Modification notice

> [!IMPORTANT]
> **Modification notice (AGPL-3.0 §5(a))**  
> Based on Koodo Reader (<https://github.com/troyeguo/koodo-reader>, AGPL-3.0).  
> Changes: removed accounts, membership, cloud sync and upstream online services; replaced them with a local folder library and user-configured AI.  
> Dates: 2026-11-27 to 2026-12-01　·　Modifier: isjie.  
> Modified source: <https://github.com/isjie/AIreader>

### 3.3 Distribution obligations at a glance

| What you do | What you must do |
|:---|:---|
| Distribute binaries | Provide the corresponding source, or a valid written offer (§6) |
| Modify the code | Mark changes conspicuously with dates and keep AGPL-3.0 (§5(a)) |
| Offer a network service built from it | Give interacting users a way to obtain the source (§13) |
| Add restrictions | Not allowed — users must keep AGPL rights (§10) |
| Sell it | Allowed, but not as closed-source software; users must still receive the source |

### 3.4 Trademarks and branding

AGPL governs copyright, not trademarks. Koodo Reader's name and logo belong to upstream. They have been replaced with AIreader in UI text, update entries and export filenames. Remaining `Koodo` strings are limited to the license, this attribution, and internal identifiers kept for compatibility.

> [!WARNING]
> Do not present this project as the official Koodo Reader.

## 4. Capability matrix

| Area | Feature | Notes |
|:---|:---|:---|
| Library | Add local folder + scan | The only import path; browse real directories level by level with clickable breadcrumbs |
| Library | Recent, favorites, reading-status filters | Sidebar switching; empty results are shown in place instead of navigating away |
| Library | One-click registration of uncatalogued books | Registers the containing folder after a scan |
| Reading | EPUB, PDF, Kindle (AZW3 / MOBI / AZW), TXT, comics (CBZ / CBR / CBT / CB7), PPTX, OFD, FB2, HTML, DOCX and more | Bookmarks, TOC, search, reading progress |
| Reading | Typography | Font size, line / paragraph spacing, colors, vertical layout, single / double-page / scroll modes, responsive toolbar |
| Notes | Notes and highlights | Tag filtering and export; no blank frame when switching from the book list |
| Translation | Microsoft free translation endpoint | No API key required |
| Metadata | Fetch book metadata from Douban | "Edit book → Get metadata from Douban": paste a book URL or bare ID, then apply it only after confirming. Fetches only `book.douban.com` and `.doubanio.com` images; never overwrites existing fields automatically |
| AI | User-configured models | "Settings → AI Service" accepts any OpenAI-compatible endpoint (including domestic providers and local Ollama); the key stays local |
| Speech | System TTS | Uses installed voices; no quota or upstream service |
| OCR | Paddle OCR / Tesseract | Local recognition; the Paddle model base URL comes from the local `paddleModelBaseUrl` setting and fails explicitly when unset |
| Appearance | Windows 11 Fluent theme | Mica / acrylic materials, light and dark themes, custom accent, unified radius and layering — see section 8 |
| Appearance | System fonts only | No font files bundled |
| Plugins | Plugin marketplace, dictionary category, external / custom MDX dictionaries | No separate dictionary settings page; dictionary features live in the plugin page and lookup popup |
| Privacy | Local password lock, local import / export, reading stats | Independent of any account |

## 5. Difference overview

| Area | Koodo Reader | AIreader | Change |
|:---|:---|:---|:---:|
| Accounts | Login, OAuth, redeem codes, Pro | None | Removed |
| Library sources | Single files, drag & drop, URLs, 17 cloud drives | Local folder + scan only | Narrowed |
| Organization | Flat list, sortable | Real directory hierarchy, path as identity | Reworked |
| Identity | Content md5 | Absolute file path | Reworked |
| Sync | Cloud, WebDAV, S3, many drives | None | Removed |
| Online services | Official translation, AI assistant / dictionary / voice / OCR, official metadata service | User-configured AI + Microsoft free translation + Douban metadata (user pastes the link) | Replaced |
| Fonts | Bundled | System fonts | Removed |
| Dictionaries | 11 bundled MDX files | User imports their own | Removed |
| Updates | In-app updater | Releases / cloud drive download | Removed |
| Network proxy | Settings page | None | Removed |
| OPDS | Go server | None | Removed |
| Discord RPC | Present | None | Removed |
| Package size | Fonts, dictionaries and server included | Portable zip about 164 MB in 2.4.9 | Significantly reduced |

## 6. What was removed, and why

### 6.1 Accounts and membership

- Login, account settings, Pro dialogs, trial / upgrade notices, TTS quota purchases, and all `(Pro)` markers and `Please upgrade to Pro` gates.
- **Reason**: a single-machine reader needs no identity, and most upstream membership features depended on servers we cannot operate. Keeping the gates would only make local features unusable.

### 6.2 Cloud sync and upstream services

- 17 cloud drives, WebDAV, S3, OPDS server, Discord RPC and proxy settings.
- Every call to `api.koodoreader.com` / `storage.koodoreader.com`, plus the forced DNS mapping for the translation host in `main.js`.
- **Reason**: these services need accounts and upstream infrastructure. We neither run them nor want book lists, notes and device information leaving the machine. A local-only model makes "works offline, data stays put" verifiable.

> [!NOTE]
> There are two built-in outbound requests: the **Microsoft free translation endpoint** `edge.microsoft.com/translate/translatetext` (triggered by word translation), and the **Douban book page and image CDN** (only when you paste a Douban link and confirm the fetch). AI requests are sent only after you supply your own key, and only to the provider you configured. Douban fetching enforces HTTPS and a domain whitelist (`book.douban.com` / `*.doubanio.com`) in the main process, sends the source-page Referer, and applies a 15-second timeout, at most 5 redirects and a 12 MB size cap; redirects outside the whitelist are rejected.

### 6.3 Redundant entry points

- Single-file import, drag & drop, URL import and sorting UI are gone; so is the separate dictionary settings page.
- The duplicate "All books" label at the top of the library and the auto-import dialog are gone.
- **Reason**: multiple import paths produced multiple dedup rules and inconsistent states, sometimes creating two records for one book. One path means one set of rules.

### 6.4 Large bundled resources

- About 526 MB of fonts and 188 MB of MDX dictionaries removed, along with the dead installer code for the bundled dictionaries. User dictionaries are imported manually.
- The in-app updater (upstream address no longer valid) and the cloud publishing CI are gone.
- **Reason**: these resources accounted for most of the unpacked size, and their licenses are not ours to redistribute. The download is smaller and the distribution path is clearer: GitHub Releases or a cloud drive zip.

## 7. What was changed, and why

| Change | Approach | Reason |
|:---|:---|:---|
| Book identity | Absolute source path; same path is rejected as a duplicate; md5 dedup removed | You asked that identical content at different paths be allowed as separate books |
| Moving a file | Old record removed + new book imported; notes do not follow | A necessary consequence of path identity; safer than guessing by similarity |
| Folder browsing | `activeFolder` can be any directory; real subdirectories (including empty ones) are shown; breadcrumbs are clickable | Makes the library match your disk rather than a flat list |
| Path checks | Pure functions in `folderPath.ts` plus a one-time path index | The old code performed four synchronous IPC round-trips per check and visibly froze the UI |
| Covers / existence | One async scan builds a cover index, invalidated on writes | 28 cards used to trigger ~280 synchronous IPC calls; long tasks dropped from 155 ms to 0 |
| List state | Notes, highlights and book cards derive from the store synchronously | Removes first-frame blank lists and switching flicker |
| Routing | `<HashRouter useTransitions={false}>` | Router transitions and Zustand updates used to land in different frames, producing a mixed view |
| Empty states | Shown in place instead of navigating to a full-screen page | Navigating away removed the command bar and stranded the user |
| Progress label | 0 progress renders as `0.00%`, not "New" | The translated string meant "create new", unrelated to reading progress |
| Network policy | Only upstream domains are isolated; everything else follows user settings | Makes self-hosted endpoints and self-supplied keys actually work while keeping zero upstream calls |

## 8. Windows 11-inspired theme and interaction

AIreader replaces upstream hard-coded colors and sizes with a Fluent 2 design token system, bringing the interface and interaction in line with Windows 11 design conventions.

| Area | Implementation | Result |
|:---|:---|:---|
| Design tokens | `src/assets/styles/ui.css` is the single source: `--fluent-*` palette primitives plus `--ui-*` and legacy semantic aliases | Pages no longer declare their own color variables or hard-code hex values |
| Light / dark | `data-theme` switches themes; the accent color is injected through the single `--accent-rgb` variable | One switch updates every surface; light and dark cannot drift apart |
| Material and depth | Mica app background, acrylic controls, four radius levels and separate shadows for cards / flyouts / dialogs | Windows 11 depth without stacking expensive visual filters |
| Window chrome | The manager window uses Window Controls Overlay with the app menu in the title bar; reader windows stay frameless with in-app controls | Title bar matches content; dialogs never slide under the system caption buttons |
| Stacking order | Unified `--z-content` → `--z-page-chrome` → `--z-overlay-mask` → `--z-dialog` → `--z-tooltip`; `--dialog-safe-top` reserves the window-chrome strip | Fixes settings dialogs being covered by the top bar or page controls |
| Layout anchors | `--sidebar-width: 190px`, `--sidebar-rail-width: 70px`, `--content-gutter: 12px`, shared by command bar, breadcrumbs and list containers | Removes the 30 px phantom gap on the left and inconsistent insets |
| List visuals | Folder rows and book rows share one set of row-geometry variables and Fluent hover material; folder placeholders use the same card size as books in cover view | Both entry types align and speak the same visual language |
| Narrow windows | Reader toolbar steps down at 640 / 520 / 460 px; optional icons are hidden as a group rather than clipped | Buttons never overlap at small widths; core actions stay available |
| Scan feedback | Scanning shows a progress toast with the current file and completed count | First import into an empty library no longer looks unresponsive |
| System fonts | UI and reading text use Segoe UI Variable / installed system fonts; no font files are bundled | Matches the system look and keeps the package smaller |

> [!NOTE]
> Themes only affect appearance — reading engine behavior is unchanged. Custom accent colors and dark mode still work.

## 9. What was added

- **User-configured AI**: "Settings → AI Service", 35 built-in providers plus any OpenAI-compatible endpoint (for example `http://localhost:11434/v1`). Keys are stored locally.
- **Folder library and one-click registration**: the library is organized by disk directory, with uncatalogued folders offered for registration after a scan.
- **Recent reading sidebar**: books still on disk, ordered by reading time.
- **Douban metadata lookup**: "Edit book → Get metadata from Douban" accepts full URLs, protocol-less URLs and bare IDs. It parses title, author, publisher, publication date, ISBN, page count, description and cover, and applies them only after confirmation. Domain whitelist and Referer are enforced in the main process; the parser is a pure function covered by unit tests.
- **Real download path**: Windows x64 portable zip published automatically through GitHub Releases, with a cloud-drive mirror in the README.
- **Lightweight CI**: typecheck and unit tests only, using `yarn --frozen-lockfile` for reproducible dependencies.

## 10. Data boundaries

| Data | Stored | Leaves the machine? |
|:---|:---|:---:|
| Books, cover cache, progress | Local user directory | No |
| Notes, highlights, bookmarks, tags | Local database | No |
| Settings, API keys | Local configuration | No (keys go only to the provider you chose) |
| Selected text for translation | Sent to the Microsoft free endpoint | Yes |
| Douban link and cover | Sent to Douban book pages / image CDN only after you paste a link and confirm | Yes |
| AI dictionary / assistant content | Sent only to your configured provider | Yes |

No analytics, telemetry or update callbacks.

## 11. Migration guide

> [!WARNING]
> Review the following five points before switching from Koodo Reader to avoid surprises.

1. Cloud data is not migrated — export it from the original version first.
2. md5 deduplication is gone; the same book in two folders appears twice.
3. Moving or renaming a file counts as remove + import; notes do not follow.
4. Drag & drop and URL import are gone — place files in a registered folder and scan.
5. Official online translation / AI / voice / OCR are unavailable; use Microsoft free translation or your own model.

## 12. Verify it yourself

```bash
yarn typecheck
yarn test          # 17 files, 161 tests
yarn build
```

Then start the app offline: the library, reading, notes, speech and lookup should work; settings should contain no account, sync, dictionary or proxy page; and AI requests should go only to endpoints you configured.

## 13. References

- Upstream: <https://github.com/troyeguo/koodo-reader>
- Source and releases: <https://github.com/isjie/AIreader>
- Full license: [LICENSE](./LICENSE)
