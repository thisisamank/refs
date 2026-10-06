import { Badge } from "@cloudflare/kumo/components/badge";
import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ArrowBendDownRightIcon, CheckCircleIcon, GitDiffIcon, LightbulbIcon, WarningIcon, XCircleIcon } from "@phosphor-icons/react";
import type { CommitSummary } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { narrative, parseDecisions, type DecisionRecord } from "@refs/protocol";
import { useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull-reasoning";
import type { loader as pullLoader } from "./pull-layout";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Reasoning · Pull request #${params.number} · ${params.repo} · refs` }];

interface Step {
  readonly commit: CommitSummary;
  readonly story: string;
  readonly decisions: readonly DecisionRecord[];
}

function Section({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-kumo-subtle uppercase">
        {icon}
        {label}
      </span>
      {children}
    </div>
  );
}

function Decision({ record, supersededIn }: { record: DecisionRecord; supersededIn: number | undefined }) {
  const notTaken = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];
  const superseded = supersededIn !== undefined;
  return (
    <div id={record.decisionId} className={`flex flex-col gap-3 rounded-lg border border-kumo-line p-4 ${superseded ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className={`m-0 font-medium ${superseded ? "line-through" : ""}`}>
          <CheckCircleIcon className="mr-1.5 inline align-[-2px] text-kumo-success" />
          {record.decision}
        </p>
        {superseded && (
          <a href={`#step-${supersededIn}`}>
            <Badge variant="secondary">Reconsidered in step {supersededIn}</Badge>
          </a>
        )}
      </div>
      <Section icon={<LightbulbIcon />} label="Because">
        <ul className="m-0 list-disc pl-5 text-sm">
          {record.reason.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </Section>
      {record.assumptions.length > 0 && (
        <Section icon={<WarningIcon className="text-kumo-warning" />} label="Assumes">
          <ul className="m-0 list-disc pl-5 text-sm">
            {record.assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </Section>
      )}
      {notTaken.length > 0 && (
        <Section icon={<XCircleIcon />} label="Not taken">
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {notTaken.map((name) => (
              <li key={name} className="flex gap-2 border-l-2 border-dashed border-kumo-line pl-3 text-kumo-subtle">
                <span className="font-medium text-kumo-default">{name}</span>
                {record.rejected[name] && <span>{record.rejected[name]}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {(record.affectedComponents.length > 0 || record.evidence.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {record.affectedComponents.map((component) => (
            <Badge key={component} variant="secondary">
              {component}
            </Badge>
          ))}
          {record.evidence.map((item) => (
            <code key={item} className="rounded bg-kumo-recessed px-1.5 py-0.5 text-xs">
              {item}
            </code>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PullReasoning() {
  const { pull, changes, now } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  if (!changes?.commits.length) return <Empty icon={<ArrowBendDownRightIcon size={40} className="text-kumo-subtle" />} title="No reasoning yet" description={changes ? `${pull.base} already contains every commit on ${pull.head}.` : `The ${pull.head} branch no longer exists.`} />;

  const steps: Step[] = changes.commits.map((commit) => ({ commit, story: narrative(commit.message ?? ""), decisions: parseDecisions(commit.message ?? "").decisions }));
  const supersededIn = new Map<string, number>();
  steps.forEach((step, index) => step.decisions.forEach((record) => record.supersedes.forEach((id) => supersededIn.set(id, index + 1))));

  return (
    <ol className="relative m-0 flex list-none flex-col gap-6 p-0 before:absolute before:top-4 before:bottom-4 before:left-4 before:w-0.5 before:bg-kumo-line">
      {steps.map(({ commit, story, decisions }, index) => (
        <li key={commit.hash} id={`step-${index + 1}`} className="relative flex gap-3">
          <span className="relative z-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-kumo-recessed text-sm font-semibold tabular-nums ring-4 ring-kumo-canvas">{index + 1}</span>
          <LayerCard className="min-w-0 flex-1">
            <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-2 font-normal">
              <span className="min-w-0">
                <span className="font-semibold text-kumo-default">{commit.title}</span>
                <span className="text-kumo-subtle">
                  {" "}
                  · {commit.author} {formatAgo(commit.committedAt, now)}
                </span>
              </span>
              <LinkButton variant="ghost" size="sm" icon={<GitDiffIcon />} href={`/${pull.repo}/commit/${commit.hash}`} className="font-mono">
                {commit.hash.slice(0, 7)}
              </LinkButton>
            </LayerCard.Secondary>
            {(story || decisions.length > 0) && (
              <LayerCard.Primary className="flex flex-col gap-4 px-5 py-4">
                {story && <p className="m-0 whitespace-pre-line text-kumo-default">{story}</p>}
                {decisions.map((record) => (
                  <Decision key={record.decisionId} record={record} supersededIn={supersededIn.get(record.decisionId)} />
                ))}
              </LayerCard.Primary>
            )}
          </LayerCard>
        </li>
      ))}
    </ol>
  );
}
