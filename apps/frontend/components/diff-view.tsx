import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { FileCodeIcon, FileDashedIcon, UserIcon, XIcon } from "@phosphor-icons/react";
import type { ChangeFile, ChangeSet, Choice, DiffLine, OnlineAgent } from "@refs/backend/contract";
import { useEffect, useRef, useState } from "react";
import { Form } from "react-router";
import { MentionTools } from "./mentions";

function fileId(path: string): string {
  return `diff-${path.replace(/[^A-Za-z0-9_-]/g, "-")}`;
}

type Selection = { anchor: number; from: number; to: number };

export interface ReviewContext {
  readonly agents: readonly OnlineAgent[];
  readonly people: readonly Choice[];
  /** The linked task agents work through; agent mentions need one. */
  readonly task: number | null;
}

function lineLabel(line: DiffLine): string {
  return line.kind === "delete" ? `L${line.oldLine}` : `R${line.newLine}`;
}

function LineComposer({ file, selection, revision, review, onClose }: { file: ChangeFile; selection: Selection; revision: string; review: ReviewContext; onClose: () => void }) {
  const [body, setBody] = useState("");
  const rows = file.lines.slice(selection.from, selection.to + 1).filter((line) => line.kind !== "hunk");
  const range = rows.length === 1 ? `line ${lineLabel(rows[0])}` : `lines ${lineLabel(rows[0])}–${lineLabel(rows[rows.length - 1])}`;
  const insert = (text: string) => setBody(`${body}${body && !/\s$/.test(body) ? " " : ""}${text} `);
  return (
    <tr className="bg-kumo-tint">
      <td colSpan={4} className="p-4">
        <Form method="post" className="mx-auto flex max-w-3xl flex-col gap-3 font-sans">
          <input type="hidden" name="intent" value="inline-comment" />
          <input type="hidden" name="revision" value={revision} />
          <input type="hidden" name="path" value={file.path} />
          <input type="hidden" name="from" value={selection.from} />
          <input type="hidden" name="to" value={selection.to} />
          <input type="hidden" name="code" value={rows.map((line) => line.text).join("\n")} />
          <div className="flex items-center justify-between gap-3">
            <strong className="text-sm">
              Comment on {range} <span className="font-normal text-kumo-subtle">· drag, shift-click or highlight code to change the lines</span>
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
      </td>
    </tr>
  );
}

function FileDiff({ file, revision, review }: { file: ChangeFile; revision: string; review: ReviewContext | null }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const dragFrom = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const span = (anchor: number, index: number): Selection => ({ anchor, from: Math.min(anchor, index), to: Math.max(anchor, index) });
  const select = (index: number, extend: boolean) => {
    const anchor = extend && selection ? selection.anchor : index;
    setSelection(span(anchor, index));
    return anchor;
  };
  useEffect(() => {
    const stop = () => {
      dragFrom.current = null;
      setDragging(false);
    };
    window.addEventListener("mouseup", stop);
    return () => window.removeEventListener("mouseup", stop);
  }, []);
  const selectText = (table: HTMLElement) => {
    const text = window.getSelection();
    if (dragFrom.current !== null || !text || text.isCollapsed || !text.anchorNode || !text.focusNode) return;
    const row = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("tr[data-index]");
    const start = row(text.anchorNode);
    const end = row(text.focusNode);
    if (start && end && table.contains(start) && table.contains(end)) setSelection(span(Number(start.dataset.index), Number(end.dataset.index)));
  };
  return (
    <LayerCard id={fileId(file.path)}>
      <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-3 font-normal">
        <div className="flex min-w-0 items-center gap-2">
          <FileCodeIcon className="shrink-0" />
          <span className="truncate font-mono text-sm font-semibold">{file.path}</span>
          <span className="rounded-md bg-kumo-recessed px-2 py-0.5 text-xs uppercase text-kumo-subtle">{file.status.replace("_", " ")}</span>
        </div>
        <span className="font-mono text-sm tabular-nums"><span className="text-kumo-success">+{file.additions}</span> <span className="text-kumo-danger">−{file.deletions}</span></span>
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-0 p-0">
        {file.kind !== "text" ? (
          <div className="p-6">
            <Empty size="sm" icon={<FileDashedIcon size={32} className="text-kumo-subtle" />} title={file.kind === "too_large" ? "File too large to display" : file.kind === "missing" ? "File content unavailable" : "Binary file not shown"} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="diff-view w-full border-collapse font-mono text-xs" onMouseUp={review ? (event) => selectText(event.currentTarget) : undefined}>
              <tbody>
                {file.lines.map((line, index) => {
                  if (line.kind === "hunk") {
                    return (
                      <tr key={`hunk-${index}`} className="bg-kumo-recessed text-kumo-subtle">
                        <td colSpan={3} className="select-none border-r border-kumo-hairline px-2 py-1" />
                        <td className="whitespace-pre px-2 py-1">{line.text}</td>
                      </tr>
                    );
                  }
                  const anchor = `${fileId(file.path)}-${lineLabel(line)}`;
                  const selected = selection !== null && index >= selection.from && index <= selection.to;
                  const press = review
                    ? (event: React.MouseEvent) => {
                        event.preventDefault();
                        dragFrom.current = select(index, event.shiftKey);
                        setDragging(true);
                      }
                    : undefined;
                  const keyboard = review ? (event: React.MouseEvent) => event.detail === 0 && select(index, event.shiftKey) : undefined;
                  const drag = review ? () => dragFrom.current !== null && setSelection(span(dragFrom.current, index)) : undefined;
                  const numberCell = `w-12 select-none border-r border-kumo-hairline px-2 py-0.5 text-right text-kumo-subtle tabular-nums${review ? " cursor-pointer hover:text-kumo-link" : ""}`;
                  return [
                    <tr key={anchor} id={anchor} data-index={index} onMouseEnter={drag} className={selected ? "bg-kumo-brand/15" : line.kind === "add" ? "bg-kumo-success/10" : line.kind === "delete" ? "bg-kumo-danger/10" : undefined}>
                      <td className={numberCell} onMouseDown={press}>{line.oldLine}</td>
                      <td className={numberCell} onMouseDown={press}>{line.newLine}</td>
                      <td className="w-7 select-none px-2 py-0.5 text-center text-kumo-subtle">{line.kind === "add" ? "+" : line.kind === "delete" ? "−" : " "}</td>
                      <td className="group relative min-w-max whitespace-pre px-2 py-0.5">
                        {review && (
                          <button type="button" className="absolute -left-7 top-0 hidden size-6 rounded bg-kumo-brand text-white group-hover:block focus:block" aria-label={`Comment on ${lineLabel(line)}`} title="Comment on this line; drag or shift-click to select a range" onMouseDown={press} onClick={keyboard}>
                            +
                          </button>
                        )}
                        {line.text || " "}
                      </td>
                    </tr>,
                    review && !dragging && selection?.to === index ? <LineComposer key={`${anchor}-composer`} file={file} selection={selection} revision={revision} review={review} onClose={() => setSelection(null)} /> : null,
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
        {file.truncated && <p className="m-0 border-t border-kumo-hairline px-4 py-3 text-sm text-kumo-warning">{file.lines.length ? "This diff was cut short to stay within review limits." : "This diff is too large to display."}</p>}
      </LayerCard.Primary>
    </LayerCard>
  );
}

/** With `review`, lines can be selected (shift-click extends the range) and commented on, mentioning teammates and agents. */
export function DiffView({ changes, review = null }: { changes: ChangeSet; review?: ReviewContext | null }) {
  if (!changes.files.length) return <Empty icon={<FileCodeIcon size={40} className="text-kumo-subtle" />} title="No file changes" description="These revisions have identical trees." />;
  return <div className="flex flex-col gap-4">{changes.files.map((file) => <FileDiff key={file.path} file={file} revision={changes.head} review={review} />)}</div>;
}
