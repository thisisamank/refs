import { Button } from "@cloudflare/kumo/components/button";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { InputArea } from "@cloudflare/kumo/components/input";
import { getFiletypeFromFileName, parseDiffFromFile, type DiffLineAnnotation, type SelectedLineRange, type SelectionSide } from "@pierre/diffs";
import { FileDiff, WorkerPoolContextProvider } from "@pierre/diffs/react";
import DiffsWorker from "@pierre/diffs/worker/worker.js?worker";
import { UserIcon, XIcon } from "@phosphor-icons/react";
import type { ChangeFile, ReviewThread } from "@refs/backend/contract";
import { useEffect, useMemo, useState } from "react";
import { Form } from "react-router";
import type { DiffStyle, ReviewContext } from "./diff-view";
import { MentionTools } from "./mentions";

/** Highlights in Web Workers, preloaded with every language `paths` need, so the page stays responsive and shows lines before their colors. */
export function DiffPool({ paths, children }: { paths: readonly string[]; children: React.ReactNode }) {
  const langs = useMemo(() => [...new Set(paths.map(getFiletypeFromFileName))], [paths]);
  return (
    <WorkerPoolContextProvider poolOptions={{ workerFactory: () => new DiffsWorker(), poolSize: Math.min(4, Math.max(1, navigator.hardwareConcurrency - 1)) }} highlighterOptions={{ langs, preferredHighlighter: "shiki-js" }}>
      {children}
    </WorkerPoolContextProvider>
  );
}

type Range = { start: number; side: SelectionSide; end: number; endSide: SelectionSide };
type Note = { kind: "composer"; range: Range } | { kind: "thread"; thread: ReviewThread };

function normalize(range: SelectedLineRange): Range {
  const side = range.side ?? "additions";
  return { start: range.start, side, end: range.end, endSide: range.endSide ?? side };
}

function label(side: SelectionSide, line: number): string {
  return `${side === "deletions" ? "L" : "R"}${line}`;
}

function LineComposer({ file, range, revision, review, onClose }: { file: ChangeFile; range: Range; revision: string; review: ReviewContext; onClose: () => void }) {
  const [body, setBody] = useState("");
  const single = range.start === range.end && range.side === range.endSide;
  const insert = (text: string) => setBody(`${body}${body && !/\s$/.test(body) ? " " : ""}${text} `);
  return (
    <div className="border-y border-kumo-line bg-kumo-tint p-4 font-sans">
      <Form method="post" className="mx-auto flex max-w-3xl flex-col gap-3">
        <input type="hidden" name="intent" value="inline-comment" />
        <input type="hidden" name="revision" value={revision} />
        <input type="hidden" name="path" value={file.path} />
        <input type="hidden" name="start" value={range.start} />
        <input type="hidden" name="side" value={range.side} />
        <input type="hidden" name="end" value={range.end} />
        <input type="hidden" name="endSide" value={range.endSide} />
        <div className="flex items-center justify-between gap-3">
          <strong className="text-sm">
            Comment on {single ? `line ${label(range.side, range.start)}` : `lines ${label(range.side, range.start)}–${label(range.endSide, range.end)}`}
          </strong>
          <Button type="button" variant="ghost" size="sm" shape="square" aria-label="Cancel line comment" onClick={onClose}>
            <XIcon />
          </Button>
        </div>
        <InputArea label="Review comment" name="body" value={body} onValueChange={setBody} rows={4} required autoFocus description={review.task === null ? "Markdown is supported. Link a task to mention agents." : "Markdown is supported."} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <DropdownMenu>
              <DropdownMenu.Trigger
                render={
                  <Button type="button" variant="secondary" size="sm" icon={<UserIcon size={16} />} disabled={review.people.length === 0}>
                    Mention teammate
                  </Button>
                }
              />
              <DropdownMenu.Content align="start">
                {review.people.map((person) => (
                  <DropdownMenu.Item key={person.id} onClick={() => insert(`@${person.name}`)}>
                    {person.name}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu>
            {review.task !== null && <MentionTools agents={review.agents} body={body} onBody={setBody} canAssign />}
          </div>
          <Button type="submit" variant="primary" disabled={!body.trim()}>
            Add review comment
          </Button>
        </div>
      </Form>
    </div>
  );
}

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
    <FileDiff<Note>
      fileDiff={fileDiff}
      selectedLines={selected}
      lineAnnotations={annotations}
      renderAnnotation={({ metadata }) =>
        review &&
        (metadata.kind === "thread" ? (
          <div className="border-y border-kumo-line p-3 font-sans">{review.renderThread?.(metadata.thread)}</div>
        ) : (
          <LineComposer file={file} range={metadata.range} revision={revision} review={review} onClose={() => open(null)} />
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
      }}
    />
  );
}
