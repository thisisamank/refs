import { LinkButton } from "@cloudflare/kumo/components/button";
import { GitCommitIcon } from "@phosphor-icons/react";
import { formatDate } from "@refs/design-system";
import type { Route } from "./+types/repo-commit";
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
  const [title, ...body] = commit.message.split("\n");
  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-kumo-line pb-5">
        <div className="mb-2 flex items-center gap-2 text-sm text-kumo-subtle"><GitCommitIcon /> Commit <span className="font-mono">{commit.hash.slice(0, 12)}</span></div>
        <h1 className="m-0 text-2xl font-semibold">{title}</h1>
        {body.join("\n").trim() && <pre className="mt-4 mb-0 max-w-3xl whitespace-pre-wrap font-sans text-sm text-kumo-subtle">{body.join("\n").trim()}</pre>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-kumo-subtle">
          <span><strong className="text-kumo-default">{commit.author.name}</strong> authored {formatDate(commit.authoredAt)}</span>
          <span className="font-mono">{commit.parents.length ? `${commit.parents.length} parent${commit.parents.length === 1 ? "" : "s"}` : "Root commit"}</span>
          {commit.parents[0] && <LinkButton variant="secondary" size="sm" href={`/${repo}/commit/${commit.parents[0]}`}>View parent</LinkButton>}
        </div>
      </header>
      <div className="flex items-center justify-between gap-4">
        <h2 className="m-0 text-lg font-semibold">Files changed</h2>
        <span className="font-mono text-sm"><span className="text-kumo-success">+{commit.changes.additions}</span> <span className="text-kumo-danger">−{commit.changes.deletions}</span></span>
      </div>
      <DiffView changes={commit.changes} />
    </div>
  );
}
