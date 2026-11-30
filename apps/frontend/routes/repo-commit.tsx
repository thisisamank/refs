import { LayerCard } from "@refs/design-system";
import { WarningIcon } from "@refs/design-system/icons";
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
    <a key={hash} href={`/${repo}/commit/${hash}`} className="rounded-chip bg-sunken px-1.5 py-0.5 shadow-[inset_0_0_0_1px_var(--hairline)] font-mono text-xs text-ink hover:text-accent-text">
      {hash.slice(0, 7)}
    </a>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="m-0 max-w-[60ch] text-heading leading-tight font-semibold">{title}</h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-compact text-muted">
          <Avatar name={commit.author.name} />
          <span className="font-medium text-ink">{commit.author.name}</span>
          <span>committed {formatDate(commit.committedAt)}</span>
          <span aria-hidden="true">·</span>
          <span className="rounded-chip bg-sunken px-1.5 py-0.5 shadow-[inset_0_0_0_1px_var(--hairline)] font-mono text-xs text-ink">{commit.hash.slice(0, 7)}</span>
          <span aria-hidden="true">·</span>
          {commit.parents.length ? (
            <span className="flex items-center gap-1.5">
              {commit.parents.length === 1 ? "parent" : "parents"} {commit.parents.map(parentLink)}
            </span>
          ) : (
            <span>root commit</span>
          )}
        </div>
        {story && <p className="m-0 mt-2 max-w-[72ch] text-base leading-relaxed whitespace-pre-line text-ink">{story}</p>}
      </header>

      {(decisions.length > 0 || problems.length > 0) && (
        <section className="flex flex-col gap-3">
          {decisions.length > 0 && (
            <h2 className="m-0 text-callout font-semibold">
              {decisions.length} {decisions.length === 1 ? "decision" : "decisions"}
            </h2>
          )}
          {problems.map((problem, index) => (
            <p key={index} className="m-0 flex items-start gap-1.5 text-compact text-caution">
              <WarningIcon className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>A decision record here could not be read. {problem.message}</span>
            </p>
          ))}
          {decisions.map((record, index) => (
            <LayerCard key={`${record.decisionId}-${index}`}>
              <LayerCard.Primary className="p-4">
                <DecisionView record={record} />
              </LayerCard.Primary>
            </LayerCard>
          ))}
        </section>
      )}

      <DiffView changes={commit.changes} />
    </div>
  );
}
