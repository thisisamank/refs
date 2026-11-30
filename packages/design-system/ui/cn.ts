import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: {
    theme: {
      color: ["ground", "rail", "panel", "raised", "sunken", "hover", "control", "control-hover", "field", "hairline", "line", "ink", "muted", "faint", "primary", "primary-hover", "on-primary", "accent", "accent-hover", "accent-text", "accent-tint", "on-accent", "needs", "needs-text", "needs-tint", "success", "success-tint", "danger", "danger-tint", "caution", "porcelain", "ochre", "sage"],
      radius: ["chip", "control", "panel", "sheet"],
      shadow: ["card", "control", "surface"],
      font: ["sans", "mono"],
      text: ["title", "heading", "headline", "callout", "compact"],
    },
  },
});

/** Joins class names, letting a later Tailwind class override an earlier one of the same kind. */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return merge(classes.filter(Boolean).join(" "));
}
