import { getFiletypeFromFileName, parseDiffFromFile, type DiffLineAnnotation, type SelectedLineRange, type SelectionSide } from "@pierre/diffs";
import { FileDiff, WorkerPoolContextProvider } from "@pierre/diffs/react";
import DiffsWorker from "@pierre/diffs/worker/worker.js?worker";
import type { ChangeFile, ReviewThread } from "@refs/backend/contract";
import { useEffect, useMemo, useState } from "react";
import { FileFrame, type DiffStyle, type ReviewContext } from "./diff-view";
import type { LineSelection } from "./line-composer";
import { LineComposer } from "./line-composer";

/** Highlights in Web Workers, preloaded with every language `paths` need, so the page stays responsive and shows lines before their colors. */
export function DiffPool({ paths, children }: { paths: readonly string[]; children: React.ReactNode }) {
  const langs = useMemo(() => [...new Set(paths.map(getFiletypeFromFileName))], [paths]);
  return (
    <WorkerPoolContextProvider poolOptions={{ workerFactory: () => new DiffsWorker(), poolSize: Math.min(4, Math.max(1, navigator.hardwareConcurrency - 1)) }} highlighterOptions={{ langs, preferredHighlighter: "shiki-js" }}>
      {children}
    </WorkerPoolContextProvider>
  );
}

type Range = LineSelection;
type Note = { kind: "composer"; range: Range } | { kind: "thread"; thread: ReviewThread };

function normalize(range: SelectedLineRange): Range {
  const side = range.side ?? "additions";
  return { start: range.start, side, end: range.end, endSide: range.endSide ?? side };
}


const DIFF_THEME = [
  "[--diffs-font-family:var(--font-mono)] [--diffs-font-size:12px]",
  "[--diffs-bg-context-override:var(--panel)] [--diffs-bg-context-gutter-override:var(--panel)] [--diffs-bg-buffer-override:var(--sunken)] [--diffs-bg-separator-override:var(--sunken)]",
  "[--diffs-addition-color-override:var(--success)] [--diffs-deletion-color-override:var(--danger)]",
  "[--diffs-bg-hover-override:var(--hover)] [--diffs-bg-selection-override:var(--accent-tint)] [--diffs-bg-selection-number-override:var(--accent-tint)] [--diffs-fg-number-override:var(--faint)]",
].join(" ");

export default function PierreFile({ file, revision, diffStyle, review }: { file: ChangeFile; revision: string; diffStyle: DiffStyle; review: ReviewContext | null }) {
  const fileDiff = useMemo(
    () => parseDiffFromFile(file.before === null ? null : { name: file.path, contents: file.before }, file.after === null ? null : { name: file.path, contents: file.after }),
    [file.path, file.before, file.after],
  );
  const [selected, setSelected] = useState<SelectedLineRange | null>(null);
  const [composing, setComposing] = useState<Range | null>(null);
  const open = (range: SelectedLineRange | null) => {
    setSelected(range);
    setComposing(range && review ? normalize(range) : null);
  };
  const threads = useMemo(() => (review?.threads ?? []).filter((thread) => thread.path === file.path && !thread.outdated), [review?.threads, file.path]);
  const threadCount = review?.threads?.length ?? 0;
  useEffect(() => {
    setSelected(null);
    setComposing(null);
  }, [threadCount]);
  const annotations: DiffLineAnnotation<Note>[] = [
    ...threads.flatMap((thread) => (thread.range ? [{ side: thread.range.endSide, lineNumber: thread.range.end, metadata: { kind: "thread" as const, thread } }] : [])),
    ...(composing ? [{ side: composing.endSide, lineNumber: composing.end, metadata: { kind: "composer" as const, range: composing } }] : []),
  ];

  return (
    <FileFrame file={file} flush>
      <div className={DIFF_THEME}>
    <FileDiff<Note>
      fileDiff={fileDiff}
      selectedLines={selected}
      lineAnnotations={annotations}
      renderAnnotation={({ metadata }) =>
        review &&
        (metadata.kind === "thread" ? (
          <div className="p-3 font-sans shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">{review.renderThread?.(metadata.thread)}</div>
        ) : (
          <LineComposer path={file.path} range={metadata.range} revision={revision} review={review} onClose={() => open(null)} />
        ))
      }
      options={{
        diffStyle,
        themeType: "system",
        lineDiffType: "word",
        hunkSeparators: "line-info",
        overflow: "scroll",
        enableLineSelection: review !== null,
        enableGutterUtility: review !== null,
        onGutterUtilityClick: open,
        onLineSelectionEnd: open,
        disableFileHeader: true,
      }}
    />
      </div>
    </FileFrame>
  );
}
