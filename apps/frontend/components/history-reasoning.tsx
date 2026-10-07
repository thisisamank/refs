import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ArrowsClockwiseIcon, PathIcon } from "@phosphor-icons/react";
import { MAX_BODY_LENGTH, type CommitSummary, type OnlineAgent } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { parseDecisions, type DecisionRecord } from "@refs/protocol";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { DecisionView } from "./decision-view";
import { MentionTools } from "./mentions";

interface Entry {
  readonly key: string;
  readonly record: DecisionRecord;
  readonly commit: CommitSummary;
}

export function decisionsOf(commits: readonly CommitSummary[]): Entry[] {
  return commits.flatMap((commit) => parseDecisions(commit.message ?? "", commit.hash).decisions.map((record, index) => ({ key: `${commit.hash}-${index}`, record, commit })));
}

interface Shared {
  readonly refName: string;
  readonly repo: string;
  readonly now: number;
  readonly agents: readonly OnlineAgent[];
  readonly canRevisit: boolean;
}

function Revisit({ entry, refName, agents, draft, onDraft }: { entry: Entry; refName: string; agents: readonly OnlineAgent[]; draft: string; onDraft: (draft: string | null) => void }) {
  const fetcher = useFetcher<{ error: string | null }>();
  const [body, setBody] = useState(draft);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setBody(draft);
    area.current?.querySelector("textarea")?.focus();
  }, [draft]);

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
          description={`An agent reworks every later commit on ${refName} that builds on this, then supersedes it.`}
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

function Detail({ entry, supersededBy, onSelect, shared }: { entry: Entry; supersededBy: Entry | undefined; onSelect: (key: string) => void; shared: Shared }) {
  const { record, commit } = entry;
  const [draft, setDraft] = useState<string | null>(null);
  const live = supersededBy === undefined;
  const editable = live && shared.canRevisit;

  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2 font-normal text-kumo-subtle">
        <a href={`/${shared.repo}/commit/${commit.hash}`} className="shrink-0 rounded bg-kumo-recessed px-1.5 py-0.5 font-mono text-xs text-kumo-default hover:text-kumo-link">
          {commit.hash.slice(0, 7)}
        </a>
        <span className="min-w-0 truncate text-sm">
          {commit.title} · {commit.author} · {formatAgo(commit.committedAt, shared.now)}
        </span>
      </LayerCard.Secondary>
      <LayerCard.Primary className="flex flex-col gap-6 p-5">
        {supersededBy && (
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-sm text-kumo-subtle">
            Reconsidered later.
            <button type="button" onClick={() => onSelect(supersededBy.key)} className="cursor-pointer rounded text-kumo-link focus-visible:outline-2 focus-visible:outline-kumo-brand">
              See the decision that replaced it
            </button>
          </p>
        )}
        <DecisionView record={record} muted={!live} picks={editable ? { challenge: (assumption) => setDraft(`This assumption doesn't hold: "${assumption}". `), takePath: (name) => setDraft(`Go with ${name} instead. `) } : undefined} />
        {editable &&
          (draft === null ? (
            <div className="border-t border-kumo-hairline pt-4">
              <Button type="button" variant="secondary" icon={<ArrowsClockwiseIcon size={16} />} onClick={() => setDraft("")}>
                Revisit this decision
              </Button>
            </div>
          ) : (
            <Revisit entry={entry} refName={shared.refName} agents={shared.agents} draft={draft} onDraft={setDraft} />
          ))}
      </LayerCard.Primary>
    </LayerCard>
  );
}

export function HistoryReasoning({ commits, ...shared }: Shared & { commits: readonly CommitSummary[] }) {
  const entries = decisionsOf(commits);
  const supersededBy = new Map<string, Entry>();
  for (const entry of entries) for (const id of entry.record.supersedes) supersededBy.set(id, entry);
  const replaced = (entry: Entry) => supersededBy.get(entry.record.decisionId);
  const [selected, setSelected] = useState<string | null>(null);
  if (entries.length === 0) {
    return <Empty icon={<PathIcon size={40} className="text-kumo-subtle" />} title="No decisions recorded" description={`No commit on this page of ${shared.refName} carries a decision record.`} />;
  }

  const current = entries.find((entry) => entry.key === selected) ?? entries.find((entry) => !replaced(entry)) ?? entries[0];
  const reconsidered = entries.filter(replaced).length;
  const assumptions = entries.filter((entry) => !replaced(entry)).reduce((total, entry) => total + entry.record.assumptions.length, 0);
  const detail = (entry: Entry) => <Detail key={entry.key} entry={entry} supersededBy={replaced(entry)} onSelect={setSelected} shared={shared} />;

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-kumo-subtle">
        {entries.length} {entries.length === 1 ? "decision" : "decisions"}
        {reconsidered > 0 && ` · ${reconsidered} reconsidered`}
        {assumptions > 0 && ` · ${assumptions} ${assumptions === 1 ? "assumption" : "assumptions"} to check`}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <ul aria-label="Decisions" className="m-0 flex list-none flex-col gap-0.5 p-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          {entries.map((entry) => {
            const active = entry.key === current.key;
            const live = !replaced(entry);
            return (
              <li key={entry.key} className="flex min-w-0 flex-col gap-3">
                <button
                  type="button"
                  aria-current={active || undefined}
                  onClick={() => setSelected(entry.key)}
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-kumo-brand motion-reduce:transition-none ${active ? "bg-kumo-tint" : "hover:bg-kumo-tint/60"}`}
                >
                  <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${live ? "bg-kumo-brand" : "border border-kumo-line"}`} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className={`line-clamp-2 text-sm leading-snug ${active ? "font-medium text-kumo-default" : live ? "text-kumo-default" : "text-kumo-subtle line-through decoration-1"}`}>{entry.record.decision}</span>
                    <span className="text-xs text-kumo-subtle">
                      <span className="font-mono">{entry.commit.hash.slice(0, 7)}</span> · {formatAgo(entry.commit.committedAt, shared.now)}
                    </span>
                  </span>
                </button>
                {active && <div className="mb-3 lg:hidden">{detail(entry)}</div>}
              </li>
            );
          })}
        </ul>
        <div className="max-lg:hidden">{detail(current)}</div>
      </div>
    </div>
  );
}
