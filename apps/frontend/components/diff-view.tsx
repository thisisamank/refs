import { Empty, Shimmer, Tabs } from "@refs/design-system";
import { LayerCard } from "@refs/design-system";
import { FileCodeIcon, FileDashedIcon } from "@refs/design-system/icons";
import type { ChangeFile, ChangeSet, Choice, OnlineAgent, ReviewThread } from "@refs/backend/contract";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";

export interface ReviewContext {
  readonly agents: readonly OnlineAgent[];
  readonly people: readonly Choice[];
  /** The linked task agents work through; agent mentions need one. */
  readonly task: number | null;
  /** Threads to show beside their lines; outdated ones belong in the conversation only. */
  readonly threads?: readonly ReviewThread[];
  readonly renderThread?: (thread: ReviewThread) => React.ReactNode;
}

export type DiffStyle = "split" | "unified";

const STYLE_KEY = "refs.diffStyle";
const pierre = import.meta.env.SSR ? null : import("./pierre-file");
const PierreFile = pierre && lazy(() => pierre);
const PierrePool = pierre && lazy(() => pierre.then((module) => ({ default: module.DiffPool })));

/** A file's header (path, line counts) over its content: the chrome around a diff. */
export function FileFrame({ file, children, flush = false }: { file: ChangeFile; children: React.ReactNode; flush?: boolean }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 font-normal">
        <span className="flex min-w-0 items-center gap-2">
          <FileCodeIcon size={14} className="shrink-0" />
          <span className="truncate font-mono text-xs font-medium text-ink">{file.path}</span>
        </span>
        <span className="font-mono text-xs tabular-nums">
          <span className="text-success">+{file.additions}</span> <span className="text-danger">−{file.deletions}</span>
        </span>
      </LayerCard.Secondary>
      {flush ? children : <LayerCard.Primary className="px-4 py-4">{children}</LayerCard.Primary>}
    </LayerCard>
  );
}

function Unavailable({ file }: { file: ChangeFile }) {
  const title = file.kind === "too_large" ? "File too large to display" : file.kind === "missing" ? "File content unavailable" : "Binary file not shown";
  return (
    <FileFrame file={file}>
      <Empty size="sm" icon={<FileDashedIcon size={32} />} title={title} />
    </FileFrame>
  );
}

function Loading({ file }: { file: ChangeFile }) {
  return (
    <FileFrame file={file}>
      <div role="status" aria-label="Loading diff" className="flex flex-col gap-2.5">
        {["w-[46%]", "w-[62%]", "w-[38%]", "w-[54%]"].map((width) => (
          <Shimmer key={width} className={`h-2.5 ${width}`} />
        ))}
      </div>
    </FileFrame>
  );
}

/** Renders its children once the placeholder comes within about two screens of the viewport, and keeps them after. */
function NearViewport({ placeholder, children }: { placeholder: React.ReactNode; children: React.ReactNode }) {
  const marker = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = marker.current;
    if (!node || near) return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNear(true), { rootMargin: "1500px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [near]);
  return near ? children : <div ref={marker}>{placeholder}</div>;
}

/** Renders each file with @pierre/diffs in the browser. With `review`, lines can be selected and commented on, mentioning teammates and agents. */
export function DiffView({ changes, review = null }: { changes: ChangeSet; review?: ReviewContext | null }) {
  const [style, setStyle] = useState<DiffStyle>("split");
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    try {
      if (localStorage.getItem(STYLE_KEY) === "unified") setStyle("unified");
    } catch {}
  }, []);
  const choose = (value: DiffStyle) => {
    setStyle(value);
    try {
      localStorage.setItem(STYLE_KEY, value);
    } catch {}
  };

  const paths = useMemo(() => changes.files.filter((file) => file.kind === "text").map((file) => file.path), [changes.files]);
  const placeholders = changes.files.map((file) => (file.kind === "text" ? <Loading key={file.path} file={file} /> : <Unavailable key={file.path} file={file} />));
  const files = changes.files.map((file) =>
    file.kind !== "text" ? (
      <Unavailable key={file.path} file={file} />
    ) : (
      <NearViewport key={file.path} placeholder={<Loading file={file} />}>
        <Suspense fallback={<Loading file={file} />}>{PierreFile && <PierreFile file={file} revision={changes.head} diffStyle={style} review={review} />}</Suspense>
      </NearViewport>
    ),
  );
  if (!changes.files.length) return <Empty icon={<FileCodeIcon size={40} />} title="No file changes" description="These revisions have identical trees." />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-compact text-muted tabular-nums">
          {changes.files.length} {changes.files.length === 1 ? "file" : "files"} changed · <span className="font-mono text-xs text-success">+{changes.additions}</span> <span className="font-mono text-xs text-danger">−{changes.deletions}</span>
        </span>
        <Tabs
          variant="segmented"
          value={style}
          onValueChange={(value) => choose(value as DiffStyle)}
          tabs={[
            { value: "split", label: "Split" },
            { value: "unified", label: "Unified" },
          ]}
        />
      </div>
      {mounted && PierrePool ? (
        <Suspense fallback={placeholders}>
          <PierrePool paths={paths}>{files}</PierrePool>
        </Suspense>
      ) : (
        placeholders
      )}
    </div>
  );
}
