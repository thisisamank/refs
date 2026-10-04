import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { FileCodeIcon, FileDashedIcon } from "@phosphor-icons/react";
import type { ChangeFile, ChangeSet, Choice, OnlineAgent } from "@refs/backend/contract";
import { Suspense, lazy, useEffect, useState } from "react";

export interface ReviewContext {
  readonly agents: readonly OnlineAgent[];
  readonly people: readonly Choice[];
  /** The linked task agents work through; agent mentions need one. */
  readonly task: number | null;
}

export type DiffStyle = "split" | "unified";

const STYLE_KEY = "refs.diffStyle";
const PierreFile = import.meta.env.SSR ? null : lazy(() => import("./pierre-file"));

function FileCard({ file, children }: { file: ChangeFile; children: React.ReactNode }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-3 font-normal">
        <span className="flex min-w-0 items-center gap-2">
          <FileCodeIcon className="shrink-0" />
          <span className="truncate font-mono text-sm font-semibold">{file.path}</span>
        </span>
        <span className="font-mono text-sm tabular-nums">
          <span className="text-kumo-success">+{file.additions}</span> <span className="text-kumo-danger">−{file.deletions}</span>
        </span>
      </LayerCard.Secondary>
      <LayerCard.Primary className="p-6">{children}</LayerCard.Primary>
    </LayerCard>
  );
}

function Unavailable({ file }: { file: ChangeFile }) {
  const title = file.kind === "too_large" ? "File too large to display" : file.kind === "missing" ? "File content unavailable" : "Binary file not shown";
  return (
    <FileCard file={file}>
      <Empty size="sm" icon={<FileDashedIcon size={32} className="text-kumo-subtle" />} title={title} />
    </FileCard>
  );
}

function Loading({ file }: { file: ChangeFile }) {
  return (
    <FileCard file={file}>
      <p className="m-0 text-sm text-kumo-subtle">Loading diff…</p>
    </FileCard>
  );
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

  if (!changes.files.length) return <Empty icon={<FileCodeIcon size={40} className="text-kumo-subtle" />} title="No file changes" description="These revisions have identical trees." />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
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
      {changes.files.map((file) =>
        file.kind !== "text" ? (
          <Unavailable key={file.path} file={file} />
        ) : mounted && PierreFile ? (
          <Suspense key={file.path} fallback={<Loading file={file} />}>
            <PierreFile file={file} revision={changes.head} diffStyle={style} review={review} />
          </Suspense>
        ) : (
          <Loading key={file.path} file={file} />
        ),
      )}
    </div>
  );
}
