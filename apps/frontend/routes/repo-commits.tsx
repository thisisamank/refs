import { COMMITS_PER_PAGE, repoLink, splatSegments, type CommitSummary } from "@refs/backend/contract";
import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Pagination } from "@cloudflare/kumo/components/pagination";
import { GitCommitIcon } from "@phosphor-icons/react";
import { data, useNavigate } from "react-router";
import type { Route } from "./+types/repo-commits";
import { Avatar } from "@refs/design-system";
import { BranchPicker } from "@refs/design-system";
import { formatAgo, formatDate } from "@refs/design-system";
import { found, refs, fullName } from "../lib/session";
import { CommitReasoning } from "../components/commit-reasoning";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `History · ${fullName(params)} · refs` }];

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const segments = splatSegments(params["*"]);
  if (!segments) throw data(null, { status: 404 });
  const page = Math.max(1, Number(new URL(request.url).searchParams.get("page")) || 1);
  const repo = await found(refs(context).repo(fullName(params)));
  const [history, refList] = await found(Promise.all([repo.history(segments, { cursor: String(page) }), repo.refs()]));
  return { repo: repo.summary.name, refs: refList, ref: history.location.ref, page, now: Math.floor(Date.now() / 1000), commits: history.page.items, hasOlder: history.page.next !== null };
}

function groupByDay(commits: readonly CommitSummary[]): [string, CommitSummary[]][] {
  const days = new Map<string, CommitSummary[]>();
  for (const commit of commits) {
    const day = formatDate(commit.committedAt);
    days.set(day, [...(days.get(day) ?? []), commit]);
  }
  return [...days];
}

export default function RepoCommits({ loaderData }: Route.ComponentProps) {
  const { repo, refs: refList, ref, page, commits, hasOlder, now: current } = loaderData;
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <BranchPicker repo={repo} refs={refList} current={ref} />
        <h1 className="m-0 text-lg font-semibold">History</h1>
      </div>
      {commits.length === 0 ? (
        <Empty icon={<GitCommitIcon size={40} className="text-kumo-subtle" />} title="No commits" description="There are no commits on this ref." />
      ) : (
        groupByDay(commits).map(([day, dayCommits]) => (
          <section key={day} className="flex flex-col gap-2">
            <h2 className="m-0 flex items-center gap-2 text-sm font-medium text-kumo-subtle">
              <GitCommitIcon size={16} /> Commits on {day}
            </h2>
            <LayerCard>
              <LayerCard.Primary className="gap-0 p-0">
                <ul className="m-0 list-none p-0">
                  {dayCommits.map((commit) => (
                    <li key={commit.hash} className="flex items-start justify-between gap-4 border-b border-kumo-hairline px-4 py-3 last:border-b-0">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="shrink-0"><Avatar name={commit.author} size="base" /></span>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-medium">{commit.title}</span>
                          <span className="text-sm text-kumo-subtle">
                            <span className="font-medium text-kumo-default">{commit.author}</span> committed {formatAgo(commit.committedAt, current)}
                          </span>
                          <CommitReasoning message={commit.message ?? ""} hash={commit.hash} />
                        </div>
                      </div>
                      <LinkButton variant="secondary" size="sm" href={`/${repo}/commit/${commit.hash}`} className="shrink-0 font-mono">
                        {commit.hash.slice(0, 7)}
                      </LinkButton>
                    </li>
                  ))}
                </ul>
              </LayerCard.Primary>
            </LayerCard>
          </section>
        ))
      )}
      {(page > 1 || hasOlder) && (
        <Pagination page={page} perPage={COMMITS_PER_PAGE} hasNextPage={hasOlder} controls="simple" setPage={(next) => navigate(`${repoLink(repo, "commits", ref)}?page=${next}`)} />
      )}
    </div>
  );
}
