<div align="center">

# AIreader

A local-first ebook reader. Forked from Koodo Reader with accounts, cloud sync and membership removed — your library never leaves your machine.

English · [简体中文](./README_cn.md)

</div>

## What it is

AIreader keeps your library on your own disk. Add a local folder, scan it, and browse directories level by level — just like a file manager. It also includes notes, highlights, typography controls, system fonts, AI translation and text-to-speech.

This repository contains the desktop source only. Mobile apps and hosted web services are not included.

## Download the packaged app

Don't want to build from source? Grab the Windows x64 portable build — unzip and run, no installer:

- **GitHub Releases**: [Download the latest zip](https://github.com/isjie/AIreader/releases/latest) (then download the `AIreader-x.x.x-x64-Portable.zip` asset)
- **Quark Cloud Drive** (use this if GitHub downloads are slow): https://pan.quark.cn/s/619f26615250

Unzip and double-click `AIreader.exe`. The portable build writes nothing to the registry; books, notes and settings stay in your local user directory.

## Screenshots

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

## Features

- **Local library**: import by adding a local folder and scanning it; browse directories level by level, with recent books, favorites and reading-status filters.
- **Formats**: EPUB, PDF, Kindle (AZW3 / MOBI / AZW), TXT, comics (CBZ / CBR / CBT / CB7), PPTX, OFD, FB2, HTML, DOCX and more.
- **Notes & highlights**: manage and export notes and highlights, filter by tag.
- **Typography & fonts**: font size, line and paragraph spacing, background and text colors, vertical layout, double-page / single-page / scroll modes. Reading fonts come from your system — no bundled font files.
- **AI features**: supply your own model API and key in settings to enable AI translation, summarization and dictionary lookup. A free Microsoft translation endpoint is also available.
- **Plugins & dictionaries**: built-in translation and dictionary plugins, with support for external MDX dictionaries and custom plugins.

## Privacy

- No accounts, no cloud sync, no membership checks. Books, notes and settings all stay local.
- No third-party trackers.
- AI features only contact the provider you configure with your own API key; translation uses Microsoft's free public endpoint.
- See [LICENSE](./LICENSE) for the full terms (AGPL-3.0).

## Run from source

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

## License & upstream

Based on [Koodo Reader](https://github.com/troyeguo/koodo-reader) and distributed under the **GNU Affero General Public License v3.0** — see [LICENSE](./LICENSE).

Derivative works offered as a service must comply with AGPL-3.0 source-disclosure requirements.
