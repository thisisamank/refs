import type { ComponentProps } from "react";
import { cn } from "../ui/cn";

function Root({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col overflow-hidden rounded-panel bg-panel shadow-card", className)} {...props} />;
}

function Secondary({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex min-h-10 items-center gap-2 px-4 py-2 text-compact font-medium text-ink shadow-[inset_0_-1px_0_var(--hairline)] [&_svg]:size-4 [&_svg]:text-faint", className)} {...props} />;
}

function Primary({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-2 p-4", className)} {...props} />;
}

/**
 * A card: a panel on a soft shadow ring. It gives a page its structure: every list, table, file and form sits
 * in one. `Secondary` is its header row, divided by a hairline; `Primary` holds padded content.
 */
export const LayerCard = Object.assign(Root, { Primary, Secondary });
