// Dynamic coloring follows the Windows 11 model: neutral surfaces (inputs,
// hover, dividers, secondary text) always come from the Fluent palette in
// ui.css, while the user's accent is reserved for selection, active state
// and focus. Buttons are handled by the ui-btn primitives in ui.css, so
// they are deliberately absent here.
const BG_SOLID_SELECTORS = [
  ".book-item-config",
  ".book-cover-item-config",
  ".previous-chapter-single-container",
  ".next-chapter-single-container",
  ".book-bookmark-link",
  ".message-box-container",
  ".pin-dot.pin-dot-filled",
];

// WinUI NavigationView selection: a subtle accent wash plus a 3px accent
// indicator, never a solid accent block. Declared here so the accent also
// follows a user-chosen color; the indicator itself lives in the
// component stylesheets via --fluent-accent.
const BG_SUBTLE_SELECTORS = [
  ".side-menu-selector-container",
  ".setting-dialog-sidebar-item.active",
];

const TEXT_080_SELECTORS = [
  ".header-search-box",
  ".header-search-box::placeholder",
  ".header-search-text",
  ".card-list-item-show-more",
];

const TEXT_SOLID_SELECTORS = [".single-control-container", ".book-list-view"];

const BG_010_SELECTORS = [
  ".header-search-box",
  "#jumpPage",
  "#jumpChapter",
  "#newTag",
  ".pin-key",
];

const BG_HOVER_SELECTORS = [
  ".nav-close-icon:hover",
  ".setting-close-container:hover",
  ".side-menu-hover-container",
  ".setting-dialog-location-title",
  ".header-search-text:hover",
  ".setting-icon-container:hover",
  ".animation-mask",
  ".copy-option:hover",
];

const BORDER_SELECTORS = [
  ".book-content-name",
  ".book-subcontent-name",
  ".book-bookmark-list",
  ".nav-search-list-item",
  ".sort-dialog-seperator",
];

const BORDER_TOP_SELECTORS = [".background-loading-spinner"];

const STYLE_ELEMENT_ID = "dynamic-theme-color";

/**
 * Parse color string (hex or rgba) to RGB components
 */
function parseColor(color: string): { r: number; g: number; b: number } {
  // Handle hex format: #RRGGBB or #RGB
  if (color.startsWith("#")) {
    let hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  }

  // Handle rgba/rgb format: rgba(R,G,B,A) or rgb(R,G,B)
  const match = color.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)/
  );
  if (match) {
    return {
      r: parseInt(match[1], 10),
      g: parseInt(match[2], 10),
      b: parseInt(match[3], 10),
    };
  }

  // Fallback must match the product default (#0067C0) declared in ui.css
  // and appearanceSetting, otherwise the two color systems disagree.
  return { r: 0, g: 103, b: 192 };
}

/**
 * Generate complete theme CSS string from a color value
 */
export function generateThemeCSS(color: string): string {
  const { r, g, b } = parseColor(color);
  const accent = `${r}, ${g}, ${b}`;

  return [
    `:root {\n  --accent-rgb: ${accent};\n}`,
    `${BG_SOLID_SELECTORS.join(",\n")} {\n  background-color: rgba(${accent}, 1) !important;\n}`,
    `${BG_SUBTLE_SELECTORS.join(",\n")} {\n  background-color: var(--fluent-accent-subtle) !important;\n}`,
    `${TEXT_SOLID_SELECTORS.join(",\n")} {\n  color: rgba(${accent}, 1) !important;\n}`,
    `${BORDER_TOP_SELECTORS.join(",\n")} {\n  border-top-color: rgba(${accent}, 1) !important;\n}`,
    `${TEXT_080_SELECTORS.join(",\n")} {\n  color: var(--fluent-text-secondary) !important;\n}`,
    `${BG_010_SELECTORS.join(",\n")} {\n  background-color: var(--fluent-control-fill) !important;\n}`,
    `${BG_HOVER_SELECTORS.join(",\n")} {\n  background-color: var(--fluent-control-hover) !important;\n}`,
    `${BORDER_SELECTORS.join(",\n")} {\n  border-bottom: 1px solid var(--fluent-divider) !important;\n}`,
  ].join("\n\n");
}

/**
 * Read the active accent from the cascade. Consumers that produce non-CSS
 * values (canvas, SVG chart props) must use this instead of hardcoding a
 * palette, otherwise they silently stop following the user's theme.
 */
export function getAccentRgb(): string {
  return getThemeVariable("--accent-rgb", "0, 103, 192");
}

export function getThemeVariable(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

/**
 * Apply theme color by injecting dynamic CSS into document head
 */
export function applyThemeColor(color: string): void {
  const css = generateThemeCSS(color);
  let styleEl = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement;

  if (styleEl) {
    styleEl.textContent = css;
  } else {
    styleEl = document.createElement("style");
    styleEl.id = STYLE_ELEMENT_ID;
    styleEl.textContent = css;
    document.head.appendChild(styleEl);
  }
}

/**
 * Remove dynamic theme color style element
 */
export function removeThemeColor(): void {
  const styleEl = document.getElementById(STYLE_ELEMENT_ID);
  if (styleEl) {
    styleEl.remove();
  }
}
