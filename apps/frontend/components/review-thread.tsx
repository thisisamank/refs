import { Ago, Badge, Banner, Button, InputArea, LayerCard } from "@refs/design-system";
import { ArrowCounterClockwiseIcon, CheckCircleIcon } from "@refs/design-system/icons";
import type { Attribution, LineRange, MentionState, OnlineAgent, ReviewThread, TimelineItem } from "@refs/backend/contract";
import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import { MentionStates, MentionTools } from "./mentions";
import { useOnSuccess } from "./use-on-success";
import { actorName } from "./attribution";
import { ActorMark, ActorName } from "./timeline";

export type ThreadComment = Extract<TimelineItem, { kind: "pull.commented" }>;

export function rangeLabel(range: LineRange): string {
  const label = (side: LineRange["side"], line: number) => `${side === "deletions" ? "L" : "R"}${line}`;
  return range.start === range.end && range.side === range.endSide ? label(range.side, range.start) : `${label(range.side, range.start)}–${label(range.endSide, range.end)}`;
}

function StatusBadge({ thread, now }: { thread: ReviewThread; now: number }) {
  if (thread.status === "resolved") return <Badge variant="success">Resolved{thread.resolved && <> by {actorName(thread.resolved.by)} <Ago at={thread.resolved.at} now={now} /></>}</Badge>;
  if (thread.status === "addressed")
    return (
      <Badge variant="primary">
        {thread.addressed ? `${actorName(thread.addressed.by)} says ${thread.addressed.commit.slice(0, 7)} addresses this` : "Addressed"} · awaiting confirmation
      </Badge>
    );
  return <Badge variant="secondary">Open</Badge>;
}

/**
 * A review thread: the lines or decision it is about, its comments, a reply box, and, for people with write access,
 * Resolve or Reopen. Posts `thread-reply`, `thread-resolve` and `thread-reopen` to the current route.
 */
export function ReviewThreadCard({
  thread,
  comments,
  pullBase,
  agents,
  task,
  canResolve,
  mentionsOf,
  now,
}: {
  thread: ReviewThread;
  comments: readonly ThreadComment[];
  pullBase: string;
  agents: readonly OnlineAgent[];
  task: number | null;
  canResolve: boolean;
  mentionsOf: (comment: string) => readonly MentionState[];
  now: number;
}) {
  const fetcher = useFetcher<{ intent: string; error: string | null }>();
  const [body, setBody] = useState("");
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(thread.status !== "resolved");
  const busy = fetcher.state !== "idle";
  useOnSuccess(fetcher, (answer) => {
    if (answer.intent !== "thread-reply") return;
    setBody("");
    setRound((value) => value + 1);
  });
  useEffect(() => setOpen(thread.status !== "resolved"), [thread.status]);

  return (
    <LayerCard className="min-w-0 flex-1">
      <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-2 py-2 font-normal">
        <Link to={thread.range ? `${pullBase}/files` : `${pullBase}/reasoning#${thread.decision}`} className="min-w-0 truncate font-mono text-xs text-accent-text hover:underline">
          {thread.range ? `${thread.path}:${rangeLabel(thread.range)}` : `Decision ${thread.decision}`}
        </Link>
        <span className="flex items-center gap-2">
          {thread.outdated && <Badge variant="outline">Outdated</Badge>}
          <StatusBadge thread={thread} now={now} />
          {thread.status === "resolved" && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? "Hide" : "Show"}
            </Button>
          )}
        </span>
      </LayerCard.Secondary>
      {open && (
        <LayerCard.Primary className="gap-0 p-0">
          {thread.range ? (
            <pre className="m-0 overflow-x-auto bg-sunken px-4 py-2.5 font-mono text-xs shadow-[inset_0_-1px_0_var(--hairline)]">{thread.code}</pre>
          ) : (
            <p className="m-0 bg-sunken px-4 py-2.5 text-compact font-medium shadow-[inset_0_-1px_0_var(--hairline)]">{thread.code}</p>
          )}
          {comments.map((comment) => (
            <div key={comment.id} className="px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)]">
              <p className="m-0 mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-muted">
                <ActorMark by={comment.by} />
                <ActorName by={comment.by} />
                <Ago at={comment.at} now={now} />
              </p>
              <article className="markdown" dangerouslySetInnerHTML={{ __html: comment.data.html }} />
              <MentionStates mentions={mentionsOf(comment.id)} />
            </div>
          ))}
          <fetcher.Form key={round} method="post" className="flex flex-col gap-3 p-4">
            <input type="hidden" name="thread" value={thread.id} />
            <InputArea aria-label="Reply" name="body" value={body} onValueChange={setBody} rows={2} placeholder="Reply…" />
            {task !== null && body && <MentionTools agents={agents} body={body} onBody={setBody} canAssign />}
            {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
            <div className="flex flex-wrap justify-end gap-2">
              {canResolve && thread.status !== "resolved" && (
                <Button type="submit" name="intent" value="thread-resolve" variant="secondary" icon={<CheckCircleIcon size={16} />} loading={busy && fetcher.formData?.get("intent") === "thread-resolve"}>
                  {thread.status === "addressed" ? "Confirm and resolve" : "Resolve"}
                </Button>
              )}
              {canResolve && thread.status !== "open" && (
                <Button type="submit" name="intent" value="thread-reopen" variant="secondary" icon={<ArrowCounterClockwiseIcon size={16} />} loading={busy && fetcher.formData?.get("intent") === "thread-reopen"}>
                  Reopen
                </Button>
              )}
              <Button type="submit" name="intent" value="thread-reply" variant="primary" disabled={!body.trim()} loading={busy && fetcher.formData?.get("intent") === "thread-reply"}>
                Reply
              </Button>
            </div>
          </fetcher.Form>
        </LayerCard.Primary>
      )}
    </LayerCard>
  );
}
