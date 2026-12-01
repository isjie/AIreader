# How AIreader Differs from Koodo Reader

> Updated: 2026-12-01　Applies to: 2.4.9
> Source: <https://github.com/isjie/AIreader>　Upstream: <https://github.com/troyeguo/koodo-reader>

## 1. In short

AIreader is a **local-only, single-machine fork** of Koodo Reader. Accounts, membership, cloud sync and upstream online services are gone. The library is built from local folders and browsed level by level. AI features use a model endpoint you configure yourself. There is no mobile app, no hosted web service and nothing that requires a login.

## 2. AGPL-3.0 and modification notice

- The upstream [LICENSE](./LICENSE) (GNU Affero General Public License v3.0, 19 November 2007) is kept verbatim. The **AGPL-3.0 license** tab on GitHub comes from this file.
- Upstream copyright notices, including the AGPL header in `dict-reader.js`, are preserved.
- AGPL-3.0 is strong copyleft: derivative works must stay under AGPL-3.0. You cannot make this code closed-source and distribute it.

**Modification notice (AGPL §5(a))**

> Based on Koodo Reader (<https://github.com/troyeguo/koodo-reader>, AGPL-3.0).
> Changes: removed accounts, membership, cloud sync and upstream online services; replaced them with a local folder library and user-configured AI.
> Dates: 2026-11-27 to 2026-12-01. Modifier: isjie.
> Modified source: <https://github.com/isjie/AIreader>

| What you do | What you must do |
|---|---|
| Distribute binaries | Provide the corresponding source, or a valid written offer (§6) |
| Modify the code | Mark changes conspicuously with dates and keep AGPL-3.0 (§5(a)) |
| Offer a network service built from it | Give interacting users a way to obtain the source (§13) |
| Add restrictions | Not allowed — users must keep AGPL rights (§10) |
| Sell it | Allowed, but not as closed-source software; users must still receive the source |

Trademarks are separate from copyright. Koodo Reader's name and logo belong to upstream. They have been replaced with AIreader in UI text, update entries and export filenames. Remaining `Koodo` strings are limited to the license, this attribution, and internal identifiers kept for compatibility. Do not present this project as the official Koodo Reader.

## 3. What is in AIreader now

| Area | Feature | Notes |
|---|---|---|
| Library | Add local folder + scan | The only import path; browse real directories level by level with clickable breadcrumbs |
| Library | Recent, favorites, reading-status filters | Empty results are shown in place instead of navigating away |
| Library | One-click registration of uncatalogued books | Registers the containing folder after a scan |
| Reading | EPUB, PDF, Kindle (AZW3/MOBI/AZW), TXT, comics (CBZ/CBR/CBT/CB7), PPTX, OFD, FB2, HTML, DOCX and more | Bookmarks, TOC, search, reading progress |
| Reading | Typography | Font size, line/paragraph spacing, colors, vertical layout, single/double-page/scroll modes, responsive toolbar |
| Notes | Notes and highlights | Tag filtering and export; no blank frame when switching from the book list |
| Translation | Microsoft free translation endpoint | No key required |
| AI | User-configured models | 35 built-in providers plus any OpenAI-compatible endpoint, including local Ollama; keys stay local |
| Speech | System TTS | Uses installed voices; no quota or upstream service |
| OCR | Paddle OCR / Tesseract | Local recognition; the Paddle model base URL comes from the local `paddleModelBaseUrl` setting and fails explicitly when unset |
| Appearance | System fonts only | No font files bundled |
| Plugins | Plugin marketplace, dictionary category, external/custom MDX dictionaries | No separate dictionary settings page; dictionary features live in the plugin page and lookup popup |
| Privacy | Local password lock, local import/export, reading stats | Independent of any account |

## 4. Difference overview

| Area | Koodo Reader | AIreader | Change |
|---|---|---|---|
| Accounts | Login, OAuth, redeem codes, Pro | None | Removed |
| Library sources | Single files, drag & drop, URLs, 17 cloud drives | Local folder + scan only | Narrowed |
| Organization | Flat list, sortable | Real directory hierarchy | Reworked |
| Identity | Content md5 | Absolute file path | Reworked |
| Sync | Cloud, WebDAV, S3, many drives | None | Removed |
| Online services | Official translation, AI assistant/dictionary/voice/OCR, metadata | User-configured AI + Microsoft free translation | Replaced |
| Fonts | Bundled | System fonts | Removed |
| Dictionaries | 11 bundled MDX files | User imports their own | Removed |
| Updates | In-app updater | Releases / cloud drive download | Removed |
| Network proxy | Settings page | None | Removed |
| OPDS | Go server | None | Removed |
| Discord RPC | Present | None | Removed |

## 5. What was removed, and why

**Accounts and membership.** Login, account settings, Pro dialogs, trial/upgrade notices, TTS quota purchases and all `Please upgrade to Pro` gates. A single-machine reader needs no identity, and most of those features depended on upstream servers that we cannot operate.

**Cloud sync and upstream services.** 17 cloud drives, WebDAV, S3, OPDS server, Discord RPC, proxy settings, and every call to `api.koodoreader.com` / `storage.koodoreader.com`. The forced DNS mapping for the translation host was also removed. We neither run those services nor want book lists and notes leaving the machine.

**Redundant entry points.** Single-file import, drag & drop, URL import and sorting UI are gone; so is the separate dictionary settings page. Multiple import paths produced multiple dedup rules and inconsistent states. One path means one set of rules.

**Large bundled resources.** About 526 MB of fonts and 188 MB of MDX dictionaries were removed, along with the dead installer code for the bundled dictionaries. Fonts and dictionary licenses are not ours to redistribute, and the download size drops accordingly.

## 6. What was changed, and why

| Change | Approach | Reason |
|---|---|---|
| Book identity | Absolute source path; same path is rejected as duplicate | You asked that identical content in different paths be allowed as separate books |
| Moving a file | Old record removed + new book imported; notes do not follow | A necessary consequence of path identity; safer than guessing by similarity |
| Folder browsing | `activeFolder` can be any directory; real subdirectories (including empty ones) are shown | Makes the library match your disk |
| Path checks | Pure functions in `folderPath.ts` plus a one-time path index | The old code performed four synchronous IPC round-trips per check and visibly froze the UI |
| Covers / existence | One async scan builds a cover index, invalidated on writes | 28 cards used to trigger ~280 synchronous IPC calls; long tasks dropped from 155 ms to 0 |
| List state | Notes, highlights and book cards derive from the store synchronously | Removes first-frame blank lists and switching flicker |
| Routing | `<HashRouter useTransitions={false}>` | Router transitions and Zustand updates used to land in different frames, producing a mixed view |
| Empty states | Shown in place | Navigating away removed the command bar and stranded the user |
| Progress label | 0 progress renders as `0.00%`, not "New" | The translated string meant "create new", unrelated to reading progress |
| Network policy | Only upstream domains are isolated; everything else follows user settings | Makes self-hosted endpoints and self-supplied keys actually work |

## 7. What was added

- **User-configured AI**: Settings → AI Service, 35 built-in providers plus any OpenAI-compatible endpoint (for example `http://localhost:11434/v1`). Keys are stored locally.
- **Folder library and one-click registration**.
- **Recent reading** sidebar.
- **Real downloads**: Windows x64 portable zip published through GitHub Releases, with a cloud-drive mirror in the README.
- **Lightweight CI**: typecheck and unit tests with `yarn --frozen-lockfile` for reproducible dependencies.

## 8. Data boundaries

| Data | Stored | Leaves the machine? |
|---|---|---|
| Books, cover cache, progress | Local user directory | No |
| Notes, highlights, bookmarks, tags | Local database | No |
| Settings, API keys | Local configuration | No (keys go only to the provider you chose) |
| Selected text for translation | Sent to the Microsoft free endpoint | Yes |
| AI dictionary / assistant content | Sent only to your configured provider | Yes |

No analytics, telemetry or update callbacks.

## 9. Migrating from Koodo Reader

1. Cloud data is not migrated — export it from the original version first.
2. md5 deduplication is gone; the same book in two folders appears twice.
3. Moving or renaming a file counts as remove + import; notes do not follow.
4. Drag & drop and URL import are gone — place files in a registered folder and scan.
5. Official online translation/AI/voice/OCR are unavailable; use Microsoft free translation or your own model.

## 10. Verify it yourself

```bash
yarn typecheck
yarn test          # 17 files, 161 tests
yarn build
```

Then start the app offline: the library, reading, notes, speech and lookup should work; settings should contain no account, sync, dictionary or proxy page; and AI requests should go only to endpoints you configured.

## 11. References

- Upstream: <https://github.com/troyeguo/koodo-reader>
- Source and releases: <https://github.com/isjie/AIreader>
- Full license: [LICENSE](./LICENSE)
