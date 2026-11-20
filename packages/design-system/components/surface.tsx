import type { ComponentProps } from "react";
import { cn } from "../ui/cn";

function Root({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col overflow-hidden rounded-panel bg-panel", className)} {...props} />;
}

function Secondary({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex items-center gap-2 px-4 py-2.5 text-[13px] font-medium text-muted shadow-[inset_0_-1px_0_var(--hairline)] [&_svg]:size-4 [&_svg]:text-faint", className)} {...props} />;
}

function Primary({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-2 p-4", className)} {...props} />;
}

/**
 * A tonal panel: a step lighter than the ground, no border. `Secondary` is its header row, divided by a hairline;
 * `Primary` holds the content.
 */
export const LayerCard = Object.assign(Root, { Primary, Secondary });
