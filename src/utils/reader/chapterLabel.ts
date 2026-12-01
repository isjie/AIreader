/**
 * 章节标题显示层规范化。
 *
 * 部分书籍在制作目录时，会用多个空格（半角、全角或不换行空格）把
 * 「第几回」与标题正文对齐。这些空白是目录数据的一部分，浏览器默认
 * 样式无法折叠，直接渲染会在界面上留下过宽间隙。
 *
 * 注意：本函数只用于「显示」。章节跳转依赖 flattenChapters 中 label 的
 * 精确匹配，原始数据必须保持不变，否则会导致定位失败。
 */
export const normalizeChapterLabel = (
  label: string | null | undefined
): string => {
  if (typeof label !== "string") {
    return "";
  }
  return label.replace(/[\s\u00a0\u3000]+/g, " ").trim();
};
