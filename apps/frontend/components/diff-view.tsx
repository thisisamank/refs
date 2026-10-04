import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { FileCodeIcon, FileDashedIcon, XIcon } from "@phosphor-icons/react";
import type { ChangeFile, ChangeSet, Choice, OnlineAgent } from "@refs/backend/contract";
import { useState } from "react";
import { Form } from "react-router";

function fileId(path: string): string {
  return `diff-${path.replace(/[^A-Za-z0-9_-]/g, "-")}`;
}

function LineComposer({ file, line, side, revision, agents, people, onClose }: { file: ChangeFile; line: number; side: "LEFT" | "RIGHT"; revision: string; agents: readonly OnlineAgent[]; people: readonly Choice[]; onClose: () => void }) {
  const selected = file.lines.find((candidate) => side === "LEFT" ? candidate.oldLine === line && candidate.kind === "delete" : candidate.newLine === line && candidate.kind !== "delete")!;
  return (
    <tr className="bg-kumo-tint">
      <td colSpan={4} className="p-4">
        <Form method="post" className="mx-auto flex max-w-3xl flex-col gap-3">
          <input type="hidden" name="intent" value="inline-comment" />
          <input type="hidden" name="revision" value={revision} />
          <input type="hidden" name="path" value={file.path} />
          <input type="hidden" name="line" value={line} />
          <input type="hidden" name="side" value={side} />
          <input type="hidden" name="code" value={selected.text} />
          <div className="flex items-center justify-between gap-3">
            <strong className="text-sm">Comment on {file.path}:{line}</strong>
            <Button type="button" variant="ghost" size="sm" shape="square" aria-label="Cancel line comment" onClick={onClose}>
              <XIcon />
            </Button>
          </div>
          <InputArea label="Review comment" name="body" rows={4} required autoFocus description="Markdown and @mentions are supported." />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-3">
              <label className="flex min-w-56 flex-col gap-1.5 text-sm font-medium">
                Mention teammate
                <select name="person" defaultValue="" className="h-9 rounded-lg border border-kumo-line bg-kumo-control px-3 font-normal text-kumo-default">
                  <option value="">No teammate</option>
                  {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
              </label>
              <label className="flex min-w-64 flex-col gap-1.5 text-sm font-medium">
                Mention an agent
                <select name="agent" defaultValue="" className="h-9 rounded-lg border border-kumo-line bg-kumo-control px-3 font-normal text-kumo-default">
                  <option value="">No agent</option>
                  {agents.map((agent) => (
                    <option key={agent.session} value={agent.session}>
                      {agent.runtime} · {agent.onBehalfOf.name} · {agent.task ? `task #${agent.task.number}` : "idle"}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="assign" value="1" /> Assign selected agent this task
              </label>
              <Button type="submit" variant="primary">Add review comment</Button>
            </div>
          </div>
        </Form>
      </td>
    </tr>
  );
}

function FileDiff({ file, revision, agents, people, commentable }: { file: ChangeFile; revision: string; agents: readonly OnlineAgent[]; people: readonly Choice[]; commentable: boolean }) {
  const [commentLine, setCommentLine] = useState<{ line: number; side: "LEFT" | "RIGHT" } | null>(null);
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
            <table className="diff-view w-full border-collapse font-mono text-xs">
              <tbody>
                {file.lines.map((line) => {
                  const number = line.newLine ?? line.oldLine!;
                  const side = line.kind === "delete" ? "LEFT" : "RIGHT";
                  const anchor = `${fileId(file.path)}-${side === "LEFT" ? "L" : "R"}${number}`;
                  return [
                    <tr key={anchor} id={anchor} className={line.kind === "add" ? "bg-kumo-success/10" : line.kind === "delete" ? "bg-kumo-danger/10" : undefined}>
                      <td className="w-12 select-none border-r border-kumo-hairline px-2 py-0.5 text-right text-kumo-subtle tabular-nums">{line.oldLine}</td>
                      <td className="w-12 select-none border-r border-kumo-hairline px-2 py-0.5 text-right text-kumo-subtle tabular-nums">{line.newLine}</td>
                      <td className="w-7 select-none px-2 py-0.5 text-center text-kumo-subtle">{line.kind === "add" ? "+" : line.kind === "delete" ? "−" : " "}</td>
                      <td className="group relative min-w-max whitespace-pre px-2 py-0.5">
                        {commentable && (
                          <button type="button" className="absolute -left-7 top-0 hidden size-6 rounded bg-kumo-brand text-white group-hover:block focus:block" aria-label={`Comment on line ${number}`} onClick={() => setCommentLine({ line: number, side })}>+</button>
                        )}
                        {line.text || " "}
                      </td>
                    </tr>,
                    commentLine?.line === number && commentLine.side === side ? <LineComposer key={`${anchor}-composer`} file={file} line={number} side={side} revision={revision} agents={agents} people={people} onClose={() => setCommentLine(null)} /> : null,
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
        {file.truncated && <p className="m-0 border-t border-kumo-hairline px-4 py-3 text-sm text-kumo-warning">This diff was truncated to stay within review limits.</p>}
      </LayerCard.Primary>
    </LayerCard>
  );
}

export function DiffView({ changes, agents = [], people = [], commentable = false }: { changes: ChangeSet; agents?: readonly OnlineAgent[]; people?: readonly Choice[]; commentable?: boolean }) {
  if (!changes.files.length) return <Empty icon={<FileCodeIcon size={40} className="text-kumo-subtle" />} title="No file changes" description="These revisions have identical trees." />;
  return <div className="flex flex-col gap-4">{changes.files.map((file) => <FileDiff key={file.path} file={file} revision={changes.head} agents={agents} people={people} commentable={commentable} />)}</div>;
}
