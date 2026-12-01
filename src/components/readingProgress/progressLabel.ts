/**
 * Pure rules behind the reading-progress badge, shared by every book item
 * variant. `percentage` is a fraction string in the 0..1 range, e.g.
 * "0.009" renders as "0.90%".
 *
 * Kept free of React and i18n on purpose: the formatting rules are plain
 * data, so they can be unit-tested without a renderer. The component only
 * maps the result to translated text / JSX.
 */
export type ProgressLabel =
  | { kind: "done" }
  | { kind: "percent"; value: string };

export const formatProgressLabel = (percentage?: string): ProgressLabel => {
  const value =
    percentage && !isNaN(parseFloat(percentage)) ? percentage : "0";

  // "1" means a finished book. The exact string match is intentional: it
  // preserves the historical behaviour where "1.00" renders as a percentage
  // instead of the "Done" label.
  if (value === "1") return { kind: "done" };

  return { kind: "percent", value: (parseFloat(value) * 100).toFixed(2) };
};
