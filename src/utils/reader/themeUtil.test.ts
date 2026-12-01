import { describe, expect, it } from "vitest";
import { generateThemeCSS } from "./themeUtil";

describe("generateThemeCSS", () => {
  it("publishes the accent as a CSS variable", () => {
    expect(generateThemeCSS("#ff8000")).toContain("--accent-rgb: 255, 128, 0");
  });

  it("does not style buttons directly; ui.css owns their appearance", () => {
    const css = generateThemeCSS("#ff8000");
    for (const selector of [
      ".add-dialog-confirm",
      ".change-location-button",
      ".ui-form-submit",
      ".single-control-switch",
    ]) {
      expect(css).not.toContain(selector);
    }
  });

  it("keeps neutral Fluent surfaces independent of the accent", () => {
    const css = generateThemeCSS("#ff8000");
    expect(css).toContain(
      "background-color: var(--fluent-control-fill) !important"
    );
    expect(css).toContain(
      "background-color: var(--fluent-control-hover) !important"
    );
    expect(css).not.toContain("rgba(255, 128, 0, 0.1)");
  });

  it("falls back to the product default color", () => {
    expect(generateThemeCSS("not-a-color")).toContain(
      "--accent-rgb: 0, 103, 192"
    );
  });
});
