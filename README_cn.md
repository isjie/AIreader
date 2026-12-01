<div align="center">

# AIreader

一个专注本地阅读的电子书阅读器。基于 Koodo Reader 改造，移除账号、云同步与会员体系，不上传你的阅读数据。

[English](./README.md) · 简体中文　·　[与 Koodo Reader 的功能差异 / AGPL 说明](./DIFFERENCES.md)

</div>

## 它是什么

AIreader 把书库放在你自己的磁盘上。通过「添加本地文件夹 → 扫描」建立书库，然后像文件管理器一样逐层浏览目录、进入子文件夹、查看每层的书。它还提供笔记、高亮、字号与排版设置、系统字体、AI 翻译与朗读。

仓库只包含桌面版源码，不含移动端与网页托管服务。

## 下载打包好的程序

不想从源码构建？直接下载 Windows x64 绿色版，解压即可运行，无需安装：

- **GitHub Releases**：[下载最新版 zip](https://github.com/isjie/AIreader/releases/latest)（打开页面后下载 `AIreader-x.x.x-x64-Portable.zip` 资产）
- **夸克网盘**（GitHub 下载慢时可用）：https://pan.quark.cn/s/619f26615250

解压后双击 `AIreader.exe` 启动。绿色版不写注册表，书籍、笔记与设置都保存在本地用户目录。

## 界面预览

<table align="center" width="100%">
  <tr>
    <td align="center" width="50%"><b>文件夹书库</b><br/><br/><img src="./docs/screenshots/folder-list.png" width="100%"></td>
    <td align="center" width="50%"><b>卡片视图</b><br/><br/><img src="./docs/screenshots/book-cards.png" width="100%"></td>
  </tr>
  <tr>
    <td align="center" width="50%"><b>封面视图</b><br/><br/><img src="./docs/screenshots/book-covers.png" width="100%"></td>
    <td align="center" width="50%"><b>字体设置</b><br/><br/><img src="./docs/screenshots/font-settings.png" width="100%"></td>
  </tr>
  <tr>
    <td align="center" width="50%"><b>设置弹窗</b><br/><br/><img src="./docs/screenshots/settings.png" width="100%"></td>
    <td align="center" width="50%"></td>
  </tr>
</table>

## 主要功能

- **本地书库**：以本地文件夹为入口扫描导入，按目录逐层浏览，支持最近阅读、收藏、阅读状态筛选。
- **阅读格式**：EPUB、PDF、Kindle（AZW3 / MOBI / AZW）、TXT、漫画（CBZ / CBR / CBT / CB7）、PPTX、OFD、FB2、HTML、DOCX 等。
- **笔记与高亮**：统一管理笔记与高亮，支持按标签筛选、导出。
- **排版与字体**：字号、行距、段距、背景与文字颜色、竖排、双页 / 单页 / 滚动模式；阅读字体使用系统已安装字体，不内置字体文件。
- **AI 能力**：在设置中填入你自己的大模型 API 与密钥，即可使用 AI 翻译、总结与词典释义；另有免费的微软翻译端点。
- **插件与词典**：内置翻译、词典类插件，支持安装外部 MDX 词典与自定义插件。

## 隐私说明

- 无账号系统、无云端同步、无会员校验；所有图书、笔记与设置保存在本地。
- 不使用第三方追踪服务。
- AI 功能仅在你自己配置了 API 密钥后才会向对应服务发起请求；翻译使用微软的免费公共端点。
- 详细条款见 [LICENSE](./LICENSE)（AGPL-3.0）。

## 从源码运行

需要 Node.js ≥ 22.12 与 Yarn。

```bash
# 安装依赖
yarn

# 开发模式（Vite + Electron 桌面端）
yarn dev

# 只启动网页版开发服务器
yarn start

# 类型检查与单元测试
yarn typecheck
yarn test

# 构建前端产物
yarn build

# 打包 Windows x64 桌面程序
yarn electron-builder --win --x64
```

## 许可与来源

本项目基于 [Koodo Reader](https://github.com/troyeguo/koodo-reader) 改造，按 **GNU Affero General Public License v3.0** 分发，许可证全文见 [LICENSE](./LICENSE)，仓库页面的 AGPL-3.0 标签即来自该文件。

按 AGPL 第 5(a) 条标注修改：移除了账号、会员、云同步与官方在线服务，改为纯本地书库和用户自配 AI 服务；修改日期 2026-11-27 至 2026-12-01，修改者 isjie；修改版源码为 <https://github.com/isjie/AIreader>。

- 分发二进制时必须同时提供对应源码；继续修改必须保持 AGPL-3.0 并标注修改。
- 若把修改版包装成网络服务对外提供，须向交互用户提供源码获取途径（第 13 节）。
- 用户协议不得追加限制，不得剥夺 AGPL 赋予的修改与再分发权（第 10 节）。
- AGPL 不禁止收费，但无法在闭源前提下销售，用户仍须拿到源码。
- 名称与 Logo 属于上游商标，本项目已更名为 AIreader，请勿冒充官方版本。

完整的功能保留 / 移除 / 改造清单与原因见 [DIFFERENCES.md](./DIFFERENCES.md)。
