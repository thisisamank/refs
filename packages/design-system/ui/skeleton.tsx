import type { ReactNode } from "react";
import { cn } from "./cn";

/** A placeholder for one piece of content that is loading. A soft light sweeps across it. */
export function Shimmer({ className }: { className?: string }) {
  return <span aria-hidden className={cn("shimmer block h-3", className)} />;
}

/** The shapes a page can take while it loads. The skeleton shows the layout to come, never fake content. */
export type SkeletonKind = "overview" | "list" | "detail" | "code" | "form" | "section";

const WIDTHS = ["w-[62%]", "w-[48%]", "w-[71%]", "w-[55%]", "w-[66%]", "w-[43%]", "w-[58%]", "w-[51%]"];

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col overflow-hidden rounded-panel bg-panel shadow-card", className)}>{children}</div>;
}

function CardHeader() {
  return (
    <div className="flex h-10 items-center px-4 shadow-[inset_0_-1px_0_var(--hairline)]">
      <Shimmer className="w-32" />
    </div>
  );
}

function Rows({ count, icon = false }: { count: number; icon?: boolean }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex items-start gap-3 px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
      {icon && <Shimmer className="mt-0.5 size-4 shrink-0 rounded-full" />}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Shimmer className={WIDTHS[index % WIDTHS.length]} />
        <Shimmer className={cn("h-2.5", WIDTHS[(index + 3) % WIDTHS.length])} />
      </div>
    </div>
  ));
}

function Title({ meta = false }: { meta?: boolean }) {
  return (
    <div className="mb-6 flex flex-col gap-3">
      <Shimmer className="h-7 w-64 max-w-[70%] rounded-control" />
      {meta && <Shimmer className="w-80 max-w-[85%]" />}
    </div>
  );
}

function Toolbar() {
  return (
    <div className="flex items-center justify-between gap-3">
      <Shimmer className="h-8 w-40 rounded-control" />
      <Shimmer className="h-8 w-24 rounded-control" />
    </div>
  );
}

function Shape({ kind }: { kind: SkeletonKind }) {
  if (kind === "overview") {
    return (
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader />
            <Rows count={3} icon />
          </Card>
          <Card>
            <CardHeader />
            <Rows count={4} />
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader />
            <Rows count={2} />
          </Card>
          <Card>
            <CardHeader />
            <Rows count={3} />
          </Card>
        </div>
      </div>
    );
  }
  if (kind === "list") {
    return (
      <div className="flex flex-col gap-4">
        <Toolbar />
        <Card>
          <Rows count={6} icon />
        </Card>
      </div>
    );
  }
  if (kind === "detail") {
    return (
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <Card>
            <CardHeader />
            <Rows count={2} />
          </Card>
          <Card>
            <CardHeader />
            <Rows count={1} />
          </Card>
        </div>
        <div className="flex flex-col gap-6 max-lg:hidden">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-col gap-2.5">
              <Shimmer className="h-2.5 w-20" />
              <Shimmer className={WIDTHS[index + 1]} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (kind === "code") {
    return (
      <div className="flex flex-col gap-4">
        <Toolbar />
        <Card>
          <CardHeader />
          {Array.from({ length: 10 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-2.5 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
              <Shimmer className="size-4 shrink-0" />
              <Shimmer className={cn("max-w-56", WIDTHS[index % WIDTHS.length])} />
            </div>
          ))}
        </Card>
      </div>
    );
  }
  if (kind === "form") {
    return (
      <Card className="max-w-xl gap-5 p-5">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex flex-col gap-2">
            <Shimmer className="h-2.5 w-24" />
            <Shimmer className="h-8 w-full rounded-control" />
          </div>
        ))}
        <Shimmer className="h-8 w-28 rounded-control" />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Card>
        <CardHeader />
        <Rows count={2} />
      </Card>
      <Card>
        <CardHeader />
        <Rows count={3} />
      </Card>
    </div>
  );
}

/**
 * The shape of a page while it loads. `title` adds the page heading, for a whole page; leave it out when the
 * heading above stays on screen.
 */
export function PageSkeleton({ kind, title = false }: { kind: SkeletonKind; title?: boolean }) {
  return (
    <div role="status" aria-label="Loading" className="fade-in">
      {(title || kind === "detail") && <Title meta={kind === "detail"} />}
      <Shape kind={kind} />
    </div>
  );
}
