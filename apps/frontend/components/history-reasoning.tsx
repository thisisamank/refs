import { Badge } from "@cloudflare/kumo/components/badge";
import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ArrowsClockwiseIcon, CaretRightIcon, PathIcon } from "@phosphor-icons/react";
import { MAX_BODY_LENGTH, type CommitSummary, type OnlineAgent } from "@refs/backend/contract";
import { Avatar, formatAgo } from "@refs/design-system";
import { parseDecisions, type DecisionRecord } from "@refs/protocol";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { MentionTools } from "./mentions";

interface Entry {
  readonly record: DecisionRecord;
  readonly commit: CommitSummary;
}

export function decisionsOf(commits: readonly CommitSummary[]): Entry[] {
  return commits.flatMap((commit) => parseDecisions(commit.message ?? "", commit.hash).decisions.map((record) => ({ record, commit })));
}

function Pick({ label, onPick }: { label: string; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="shrink-0 cursor-pointer text-sm text-kumo-link opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100">
      {label}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-kumo-subtle max-sm:-mb-2">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </>
  );
}

function Revisit({ entry, refName, agents, draft, onDraft }: { entry: Entry; refName: string; agents: readonly OnlineAgent[]; draft: string; onDraft: (draft: string | null) => void }) {
  const fetcher = useFetcher<{ error: string | null }>();
  const [body, setBody] = useState(draft);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setBody(draft);
    area.current?.querySelector("textarea")?.focus();
  }, [draft]);
  const hash = entry.commit.hash.slice(0, 7);

  return (
    <fetcher.Form method="post" className="flex flex-col gap-3 rounded-lg border border-kumo-brand bg-kumo-elevated p-4">
      <input type="hidden" name="intent" value="revisit" />
      <input type="hidden" name="ref" value={refName} />
      <input type="hidden" name="commit" value={entry.commit.hash} />
      <input type="hidden" name="decision" value={entry.record.decisionId} />
      <div ref={area}>
        <InputArea
          label="What should change?"
          name="body"
          value={body}
          onValueChange={setBody}
          maxLength={MAX_BODY_LENGTH}
          rows={3}
          description={`A new task asks an agent to start from the head of ${refName}, review every commit after ${hash} that builds on this decision, and carry the change through them. Its new decision supersedes this one.`}
        />
      </div>
      <MentionTools agents={agents} body={body} onBody={setBody} canAssign />
      {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => onDraft(null)}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" icon={<ArrowsClockwiseIcon size={16} />} disabled={!body.trim()} loading={fetcher.state !== "idle"}>
          Start revisit
        </Button>
      </div>
    </fetcher.Form>
  );
}

function Decision({ entry, supersededBy, refName, repo, now, agents, canRevisit }: { entry: Entry; supersededBy: CommitSummary | undefined; refName: string; repo: string; now: number; agents: readonly OnlineAgent[]; canRevisit: boolean }) {
  const { record, commit } = entry;
  const [draft, setDraft] = useState<string | null>(null);
  const notTaken = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];
  const touches = [...record.affectedComponents, ...record.evidence];
  const live = supersededBy === undefined;
  const revise = (text: string) => setDraft(text);

  return (
    <li id={record.decisionId} className="scroll-mt-20 border-b border-kumo-hairline last:border-b-0">
      <details className="group/row" open={draft !== null || undefined}>
        <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 hover:bg-kumo-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kumo-brand [&::-webkit-details-marker]:hidden">
          <CaretRightIcon size={14} className="mt-1 shrink-0 text-kumo-subtle transition-transform duration-150 group-open/row:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className={`font-medium wrap-anywhere ${live ? "text-kumo-default" : "text-kumo-subtle line-through"}`}>{record.decision}</span>
            <span className="flex min-w-0 items-center gap-2 text-sm text-kumo-subtle">
              <span className="shrink-0"><Avatar name={commit.author} size="sm" /></span>
              <span className="truncate">
                <span className="font-medium text-kumo-default">{commit.author}</span> in <span className="font-mono">{commit.hash.slice(0, 7)}</span> {commit.title} · {formatAgo(commit.committedAt, now)}
              </span>
            </span>
          </span>
          {!live && (
            <a href={`/${repo}/commit/${supersededBy.hash}`} onClick={(event) => event.stopPropagation()} className="shrink-0">
              <Badge variant="secondary">Reconsidered in {supersededBy.hash.slice(0, 7)}</Badge>
            </a>
          )}
        </summary>
        <div className="flex flex-col gap-4 pr-4 pb-4 pl-11">
          <dl className="m-0 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[6.5rem_minmax(0,1fr)]">
            <Field label="Why">
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {record.reason.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            </Field>
            {record.assumptions.length > 0 && (
              <Field label="Assumes">
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {record.assumptions.map((assumption) => (
                    <li key={assumption} className="group flex items-baseline justify-between gap-3">
                      <span>{assumption}</span>
                      {live && canRevisit && <Pick label="Challenge" onPick={() => revise(`This assumption doesn't hold: "${assumption}". `)} />}
                    </li>
                  ))}
                </ul>
              </Field>
            )}
            {notTaken.length > 0 && (
              <Field label="Not taken">
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {notTaken.map((name) => (
                    <li key={name} className="group flex items-baseline justify-between gap-3">
                      <span>
                        <span className="font-medium">{name}</span>
                        {record.rejected[name] && <span className="text-kumo-subtle"> — {record.rejected[name]}</span>}
                      </span>
                      {live && canRevisit && <Pick label="Take this path" onPick={() => revise(`Go with ${name} instead. `)} />}
                    </li>
                  ))}
                </ul>
              </Field>
            )}
            {touches.length > 0 && (
              <Field label="Touches">
                <span className="flex flex-wrap gap-1.5">
                  {touches.map((item) => <code key={item} className="rounded bg-kumo-recessed px-1.5 py-0.5 text-xs">{item}</code>)}
                </span>
              </Field>
            )}
          </dl>
          {draft !== null ? (
            <Revisit entry={entry} refName={refName} agents={agents} draft={draft} onDraft={setDraft} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {live && canRevisit && (
                <Button type="button" variant="secondary" size="sm" icon={<ArrowsClockwiseIcon size={16} />} onClick={() => revise("")}>
                  Revisit this decision
                </Button>
              )}
              <a href={`/${repo}/commit/${commit.hash}`} className="text-sm text-kumo-link">
                View commit
              </a>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

export function HistoryReasoning({ commits, refName, repo, now, agents, canRevisit }: { commits: readonly CommitSummary[]; refName: string; repo: string; now: number; agents: readonly OnlineAgent[]; canRevisit: boolean }) {
  const entries = decisionsOf(commits);
  if (entries.length === 0) {
    return <Empty icon={<PathIcon size={40} className="text-kumo-subtle" />} title="No decisions recorded" description={`No commit on this page of ${refName} carries a decision record.`} />;
  }
  const supersededBy = new Map<string, CommitSummary>();
  for (const { record, commit } of entries) for (const id of record.supersedes) supersededBy.set(id, commit);
  const live = entries.filter(({ record }) => !supersededBy.has(record.decisionId)).length;

  return (
    <section className="flex flex-col gap-2">
      <p className="m-0 text-sm text-kumo-subtle">
        {entries.length} {entries.length === 1 ? "decision" : "decisions"}, newest first
        {live < entries.length && ` · ${entries.length - live} reconsidered`}
      </p>
      <LayerCard>
        <LayerCard.Primary className="gap-0 p-0">
          <ul className="m-0 list-none p-0">
            {entries.map((entry, index) => (
              <Decision key={`${entry.record.decisionId}-${index}`} entry={entry} supersededBy={supersededBy.get(entry.record.decisionId)} refName={refName} repo={repo} now={now} agents={agents} canRevisit={canRevisit} />
            ))}
          </ul>
        </LayerCard.Primary>
      </LayerCard>
    </section>
  );
}
