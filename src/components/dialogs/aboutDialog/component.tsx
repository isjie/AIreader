import { useEffect } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import packageJson from "../../../../package.json";
import { useAppStore } from "../../../store/useAppStore";
import "./aboutDialog.css";

/* AIreader-AGPL-NOTICE */
const AGPL_NOTICE =
  "本软件基于 " +
  "Koodo " +
  "Reader" +
  "（AGPL-3.0）修改，修改日期 2026-11-28，源码地址：https://github.com/aireader/aireader";

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="about-dialog-section">
    <div className="about-dialog-section-title">{title}</div>
    <div className="about-dialog-section-body">{children}</div>
  </div>
);

const Line = ({ children }: { children: ReactNode }) => (
  <div className="about-dialog-line">{children}</div>
);

/**
 * Standalone About window. Product information is not a preference, so it
 * is intentionally kept out of the settings dialog: this overlay is opened
 * from the title-bar menu and owns its own open state in the app store.
 */
const AboutDialog = () => {
  const handleAboutDialog = useAppStore((s) => s.handleAboutDialog);
  const { t } = useTranslation();

  const close = () => handleAboutDialog(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ui-overlay" onMouseDown={close}>
      <div
        className="ui-dialog-panel about-dialog"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="about-dialog-header">
          <span className="about-dialog-logo" aria-hidden="true">
            A
          </span>
          <div>
            <div className="about-dialog-title">AIreader</div>
            <div className="about-dialog-subtitle">
              版本 {packageJson.version} · 本地单机版电子书阅读器
            </div>
          </div>
          <button
            type="button"
            className="ui-dialog-close"
            aria-label={t("Close")}
            onClick={close}
          >
            <span className="icon-close"></span>
          </button>
        </div>

        <div className="about-dialog-body">
          <Section title="软件说明">
            <Line>
              AIreader 是一款完全在个人电脑上运行的电子书阅读器。它以你指定的本地文件夹作为书库，书籍、笔记、高亮、书签与阅读进度全部保存在本机；不需要注册账号，不连接任何云服务，也没有会员等级或付费限制。
            </Line>
          </Section>

          <Section title="书库与文件格式">
            <Line>
              支持 EPUB、PDF、TXT、MOBI、AZW3 等常见电子书格式，以及压缩包内的漫画图片。添加本地文件夹后，程序直接读取其中的书籍，不复制、不搬迁原文件；在文件夹里增删书籍后，手动执行一次扫描即可与书库对齐。重命名或移动文件不会丢失已有的笔记与进度。书库可排序，并支持全书检索。
            </Line>
          </Section>

          <Section title="阅读功能">
            <Line>· 章节目录与进度跳转，字体、行距、页边距与主题可自定义</Line>
            <Line>· 高亮、批注、书签与笔记集中管理，笔记与高亮可导出为多种格式</Line>
            <Line>· 内置全书搜索与词典查词，可一键翻译选中文本</Line>
            <Line>· 支持文字转语音朗读，可在本机选择系统语音</Line>
          </Section>

          <Section title="翻译与 AI">
            <Line>
              划词翻译默认使用微软免费翻译服务，无需自己申请密钥。词典查询与阅读助手也可接入你自己的大模型：在「设置 → AI 服务」中填写接口地址与 API Key，拉取或指定模型后，可为翻译、词典和阅读助手分别选用不同模型；兼容 OpenAI 格式的接口，也可连接本机或局域网服务。程序不内置任何官方 AI 账号，也不会把你的密钥发送到别处。
            </Line>
          </Section>

          <Section title="数据与隐私">
            <Line>
              书籍文件始终保留在你登记的文件夹中，程序只在本机数据目录保存元数据、封面缓存与阅读记录，不复制书籍，也不上传任何内容；程序不含账号登录、云同步和会员校验模块。
            </Line>
            <Line>
              在书库中删除书籍会同时删除磁盘上的原文件，此操作不可撤销，请谨慎。直接清除本机数据目录只会移除笔记、进度与书库记录，不会影响文件夹里的书籍；备份时请直接复制原文件夹。
            </Line>
          </Section>

          <div className="about-dialog-notice">{AGPL_NOTICE}</div>
        </div>
      </div>
    </div>
  );
};

export default AboutDialog;
