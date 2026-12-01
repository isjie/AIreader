/**
 * System font catalogue.
 *
 * AIreader ships no font files. A CJK family is 15–120 MB on its own, and
 * Windows already installs high quality CJK families, so bundling them only
 * inflated the installer by half a gigabyte. Every entry below is a plain
 * CSS font-family stack resolved by the operating system at paint time: the
 * app carries zero font payload and always honours the fonts the user
 * actually has.
 *
 * `value` is what gets persisted in the reader config and dropped into CSS
 * `font-family` verbatim, therefore it must be a complete stack (quoted
 * family names plus a generic fallback). If a machine lacks the first
 * family the next one wins — a missing font degrades instead of breaking
 * the page.
 *
 * The list is curated rather than enumerated from queryLocalFonts(): a
 * Windows box reports several hundred faces, which turns the picker into an
 * unnavigable wall. Fonts outside this catalogue can still be added through
 * "Import local font" in Settings → Font.
 */
export interface SystemFont {
  /** CSS font-family stack, also the persisted config value. */
  value: string;
  /** Display name for Chinese UI. */
  label: string;
  /** Display name for non-Chinese UI. */
  labelEn: string;
}

export const SystemFonts: SystemFont[] = [
  {
    value:
      '"Microsoft YaHei", "微软雅黑", "PingFang SC", "Noto Sans SC", sans-serif',
    label: "微软雅黑",
    labelEn: "Microsoft YaHei",
  },
  {
    value: '"SimSun", "宋体", "Songti SC", "Noto Serif SC", serif',
    label: "宋体",
    labelEn: "SimSun",
  },
  {
    value: '"SimHei", "黑体", "Heiti SC", "Noto Sans SC", sans-serif',
    label: "黑体",
    labelEn: "SimHei",
  },
  {
    value: '"KaiTi", "楷体", "Kaiti SC", "STKaiti", serif',
    label: "楷体",
    labelEn: "KaiTi",
  },
  {
    value: '"FangSong", "仿宋", "STFangsong", serif',
    label: "仿宋",
    labelEn: "FangSong",
  },
  {
    value: '"DengXian", "等线", "Microsoft YaHei", sans-serif',
    label: "等线",
    labelEn: "DengXian",
  },
  {
    value: '"STKaiti", "华文楷体", "KaiTi", "Kaiti SC", serif',
    label: "华文楷体",
    labelEn: "STKaiti",
  },
  {
    value: '"STSong", "华文宋体", "SimSun", serif',
    label: "华文宋体",
    labelEn: "STSong",
  },
  {
    value: '"STFangsong", "华文仿宋", "FangSong", serif',
    label: "华文仿宋",
    labelEn: "STFangsong",
  },
  {
    value: '"STXihei", "华文细黑", "Microsoft YaHei", sans-serif',
    label: "华文细黑",
    labelEn: "STXihei",
  },
  {
    value: "serif",
    label: "系统衬线体",
    labelEn: "System serif",
  },
  {
    value: "sans-serif",
    label: "系统无衬线体",
    labelEn: "System sans-serif",
  },
];

export const isSystemFontValue = (value: string): boolean =>
  SystemFonts.some((font) => font.value === value);

export const getSystemFontLabel = (
  font: SystemFont,
  language: string
): string =>
  language && language.toLowerCase().startsWith("zh")
    ? font.label
    : font.labelEn;
