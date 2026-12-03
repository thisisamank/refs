import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { CaretLeftIcon, CaretRightIcon } from "../icons";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "../provider";
import { Button } from "./button";
import { cn } from "./cn";

export interface TabItem {
  value: string;
  label: ReactNode;
  /** Renders the tab as another element, such as a link, so a view tab can be opened in a new tab. */
  render?: ComponentProps<typeof BaseTabs.Tab>["render"];
  nativeButton?: boolean;
}

/**
 * A row of views. `underline` marks the active view with an ink line; `segmented` is a compact switch
 * between two or three filters, with segments of equal width.
 */
export function Tabs({ tabs, value, onValueChange, variant = "underline", className, listClassName }: { tabs: readonly TabItem[]; value: string; onValueChange?: (value: string) => void; variant?: "underline" | "segmented"; size?: string; className?: string; listClassName?: string }) {
  const underline = variant === "underline";
  return (
    <BaseTabs.Root value={value} onValueChange={(next) => onValueChange?.(next as string)} className={className}>
      <BaseTabs.List className={cn(underline ? "scroll-fade flex gap-5 overflow-x-auto pr-6 shadow-[inset_0_-1px_0_var(--hairline)] [scrollbar-width:none]" : "inline-grid auto-cols-fr grid-flow-col rounded-control bg-sunken p-0.5 shadow-[inset_0_0_0_1px_var(--hairline)]", listClassName)}>
        {tabs.map((tab) => (
          <BaseTabs.Tab
            key={tab.value}
            value={tab.value}
            render={tab.render}
            nativeButton={tab.nativeButton}
            className={cn(
              "group/tab inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-muted outline-none transition-colors duration-150 hover:text-ink focus-visible:text-ink data-[active]:text-ink",
              underline
                ? "relative pt-1.5 pb-2.5 text-base font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-t-full after:bg-transparent data-[active]:after:bg-ink"
                : "h-7 justify-center rounded-chip px-3 text-compact font-medium data-[active]:bg-control data-[active]:shadow-control pointer-coarse:h-9",
            )}
          >
            {tab.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
    </BaseTabs.Root>
  );
}

/** A count beside a tab label. */
export function TabCount({ children }: { children: ReactNode }) {
  return <span className="text-xs font-normal text-faint tabular-nums group-data-[active]/tab:text-muted">{children}</span>;
}

function BreadcrumbsRoot({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <nav aria-label="Location" className={cn("flex min-w-0 items-center gap-1.5 text-compact", className)}>
      {children}
    </nav>
  );
}

/** Where a page sits: each part links up, the last part is the current page. */
export const Breadcrumbs = Object.assign(BreadcrumbsRoot, {
  Link: ({ href, className, ...props }: ComponentProps<"a"> & { href: string }) => <Link href={href} className={cn("truncate text-muted hover:text-ink", className)} {...props} />,
  Current: ({ className, ...props }: ComponentProps<"span">) => <span aria-current="page" className={cn("truncate font-medium text-ink", className)} {...props} />,
  Separator: () => (
    <span aria-hidden className="text-faint">
      /
    </span>
  ),
});

/** Newer and older pages of a list. */
export function Pagination({ page, hasNextPage, setPage }: { page: number; perPage?: number; hasNextPage: boolean; controls?: string; setPage: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className="flex items-center justify-center gap-2">
      <Button size="sm" icon={<CaretLeftIcon />} disabled={page <= 1} onClick={() => setPage(page - 1)}>
        Newer
      </Button>
      <span className="px-2 text-xs text-muted tabular-nums">Page {page}</span>
      <Button size="sm" disabled={!hasNextPage} onClick={() => setPage(page + 1)}>
        Older <CaretRightIcon />
      </Button>
    </nav>
  );
}

function TableRoot({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn("w-full border-collapse text-left text-compact", className)} {...props} />;
}

/** A dense data table: hairline rows, quiet headers, tabular numerals. */
export const Table = Object.assign(TableRoot, {
  Header: (props: ComponentProps<"thead">) => <thead {...props} />,
  Body: (props: ComponentProps<"tbody">) => <tbody {...props} />,
  Row: ({ className, ...props }: ComponentProps<"tr">) => <tr className={cn("shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none", className)} {...props} />,
  Head: ({ className, ...props }: ComponentProps<"th">) => <th className={cn("caption px-4 py-2.5 text-faint", className)} {...props} />,
  Cell: ({ className, ...props }: ComponentProps<"td">) => <td className={cn("px-4 py-3 align-middle", className)} {...props} />,
});
