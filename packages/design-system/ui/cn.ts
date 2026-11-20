import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: {
    theme: {
      color: ["ground", "rail", "panel", "raised", "sunken", "hover", "hairline", "line", "ink", "muted", "faint", "accent", "accent-hover", "accent-text", "accent-tint", "on-accent", "needs", "needs-text", "needs-tint", "success", "success-tint", "danger", "danger-tint", "caution", "porcelain", "ochre", "sage"],
      radius: ["control", "panel"],
      font: ["sans", "sign", "mono"],
    },
  },
});

/** Joins class names, letting a later Tailwind class override an earlier one of the same kind. */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return merge(classes.filter(Boolean).join(" "));
}
