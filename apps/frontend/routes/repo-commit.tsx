import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { WarningIcon } from "@phosphor-icons/react";
import { Avatar, formatDate } from "@refs/design-system";
import { narrative, parseDecisions } from "@refs/protocol";
import type { Route } from "./+types/repo-commit";
import { DecisionView } from "../components/decision-view";
import { DiffView } from "../components/diff-view";
import { found, refs, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ loaderData, params }) => [{ title: loaderData ? `${loaderData.commit.message.split("\n")[0]} · ${fullName(params)} · refs` : `Commit · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const commit = await found(repo.commit(params.hash));
  return { repo: repo.summary.name, commit };
}

export default function RepoCommit({ loaderData }: Route.ComponentProps) {
  const { repo, commit } = loaderData;
  const title = commit.message.split("\n")[0];
  const story = narrative(commit.message);
  const { decisions, problems } = parseDecisions(commit.message, commit.hash);
  const parentLink = (hash: string) => (
    <a key={hash} href={`/${repo}/commit/${hash}`} className="rounded bg-kumo-recessed px-1.5 py-0.5 font-mono text-xs text-kumo-default hover:text-kumo-link">
      {hash.slice(0, 7)}
    </a>
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="m-0 max-w-[60ch] text-2xl leading-tight font-semibold text-balance">{title}</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm text-kumo-subtle">
          <Avatar name={commit.author.name} />
          <span className="font-medium text-kumo-default">{commit.author.name}</span>
          <span>committed {formatDate(commit.committedAt)}</span>
          <span aria-hidden="true">·</span>
          <span className="rounded bg-kumo-recessed px-1.5 py-0.5 font-mono text-xs text-kumo-default">{commit.hash.slice(0, 7)}</span>
          <span aria-hidden="true">·</span>
          {commit.parents.length ? (
            <span className="flex items-center gap-1.5">
              {commit.parents.length === 1 ? "parent" : "parents"} {commit.parents.map(parentLink)}
            </span>
          ) : (
            <span>root commit</span>
          )}
        </div>
        {story && <p className="m-0 mt-2 max-w-[72ch] leading-relaxed whitespace-pre-line text-kumo-strong">{story}</p>}
      </header>

      {(decisions.length > 0 || problems.length > 0) && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-base font-semibold">
            {decisions.length} {decisions.length === 1 ? "decision" : "decisions"}
          </h2>
          {problems.map((problem, index) => (
            <p key={index} className="m-0 flex items-start gap-1.5 text-sm text-kumo-warning">
              <WarningIcon className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>A decision record here could not be read. {problem.message}</span>
            </p>
          ))}
          {decisions.map((record, index) => (
            <LayerCard key={`${record.decisionId}-${index}`}>
              <LayerCard.Primary className="p-5">
                <DecisionView record={record} />
              </LayerCard.Primary>
            </LayerCard>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="m-0 text-base font-semibold">
            {commit.changes.files.length} {commit.changes.files.length === 1 ? "file" : "files"} changed
          </h2>
          <span className="font-mono text-sm tabular-nums">
            <span className="text-kumo-success">+{commit.changes.additions}</span> <span className="text-kumo-danger">−{commit.changes.deletions}</span>
          </span>
        </div>
        <DiffView changes={commit.changes} />
      </section>
    </div>
  );
}
