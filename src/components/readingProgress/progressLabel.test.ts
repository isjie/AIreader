import { describe, expect, it } from "vitest";
import { formatProgressLabel } from "./progressLabel";

describe("formatProgressLabel", () => {
  it("renders an unread book as a plain percentage, not a 'New' label", () => {
    expect(formatProgressLabel("0")).toEqual({
      kind: "percent",
      value: "0.00",
    });
  });

  it.each([undefined, null, "", "abc", "NaN"])(
    "falls back to 0.00%% for missing or invalid input (%s)",
    (input) => {
      expect(formatProgressLabel(input as any)).toEqual({
        kind: "percent",
        value: "0.00",
      });
    }
  );

  it.each([
    ["0.009", "0.90"],
    ["0.0046", "0.46"],
    ["0.0005", "0.05"],
    ["0.0138", "1.38"],
    ["0.0175", "1.75"],
  ])("formats %s as %s%%", (input, expected) => {
    expect(formatProgressLabel(input as string)).toEqual({
      kind: "percent",
      value: expected,
    });
  });

  it("maps exactly '1' to the Done label", () => {
    expect(formatProgressLabel("1")).toEqual({ kind: "done" });
  });

  it("keeps '1.00' as a percentage (legacy exact-match behaviour)", () => {
    expect(formatProgressLabel("1.00")).toEqual({
      kind: "percent",
      value: "100.00",
    });
  });

  it("does not clamp out-of-range values (unchanged legacy behaviour)", () => {
    expect(formatProgressLabel("-0.5")).toEqual({
      kind: "percent",
      value: "-50.00",
    });
  });
});
