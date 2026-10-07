import { COMMITS_PER_PAGE, MAX_TITLE_LENGTH, repoLink, splatSegments, type CommitSummary } from "@refs/backend/contract";
import { Badge } from "@cloudflare/kumo/components/badge";
import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Pagination } from "@cloudflare/kumo/components/pagination";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { GitCommitIcon, PathIcon } from "@phosphor-icons/react";
import { parseDecisions } from "@refs/protocol";
import { data, redirect, useNavigate } from "react-router";
import type { Route } from "./+types/repo-commits";
import { Avatar } from "@refs/design-system";
import { BranchPicker } from "@refs/design-system";
import { formatAgo, formatDate } from "@refs/design-system";
import { failed, formText, found, refs, signedIn, fullName } from "../lib/session";
import { CommitReasoning } from "../components/commit-reasoning";
import { HistoryReasoning, decisionsOf } from "../components/history-reasoning";
import { AppLink } from "../components/link";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `History · ${fullName(params)} · refs` }];

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const segments = splatSegments(params["*"]);
  if (!segments) throw data(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const page = Math.max(1, Number(query.get("page")) || 1);
  const tab = query.get("tab") === "reasoning" ? "reasoning" : "commits";
  const viewer = refs(context);
  const repo = await found(viewer.repo(fullName(params)));
  const [history, refList, agents] = await found(Promise.all([repo.history(segments, { cursor: String(page) }), repo.refs(), tab === "reasoning" ? repo.agents() : []]));
  return {
    repo: repo.summary.name,
    refs: refList,
    ref: history.location.ref,
    page,
    tab,
    agents,
    canRevisit: viewer.viewer.agent === null && repo.summary.can.write,
    now: Math.floor(Date.now() / 1000),
    commits: history.page.items,
    hasOlder: history.page.next !== null,
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const form = await request.formData();
  if (formText(form, "intent") !== "revisit") throw data(null, { status: 400 });
  const name = fullName(params);
  const repo = await found(signedIn(context).repo(name));
  const ref = formText(form, "ref");
  const commit = await found(repo.commit(formText(form, "commit")));
  const record = parseDecisions(commit.message, commit.hash).decisions.find((candidate) => candidate.decisionId === formText(form, "decision"));
  if (!record) return { error: "This decision is no longer in that commit. Reload and try again." };
  const hash = commit.hash.slice(0, 7);
  const body = [
    `Revisit decision ${record.decisionId} from ${hash} "${commit.message.split("\n")[0]}" on ${ref}:`,
    `> ${record.decision}`,
    formText(form, "body").trim(),
    `Start from the head of ${ref}, not from ${hash}. Review every commit after ${hash} that builds on this decision, and change them so the new direction holds throughout. Record a decision that supersedes ${record.decisionId}.`,
  ].join("\n\n");
  const outcome = await signedIn(context).createTask({ title: `Revisit: ${record.decision}`.slice(0, MAX_TITLE_LENGTH), body, repo: name, assignee: null, labels: [], assign: formText(form, "assign") === "1" });
  return outcome.ok ? redirect(`/${name}/tasks/${outcome.value.number}`) : failed(outcome.problem, {});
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
  const { repo, refs: refList, ref, page, tab, agents, canRevisit, commits, hasOlder, now: current } = loaderData;
  const navigate = useNavigate();
  const base = repoLink(repo, "commits", ref);
  const href = (view: string, at = 1) => `${base}?${new URLSearchParams({ ...(view === "reasoning" && { tab: view }), ...(at > 1 && { page: String(at) }) })}`.replace(/\?$/, "");
  const decisions = decisionsOf(commits).length;
  const tabLink = (value: string, icon: React.ReactNode, label: string, count: number) => ({
    value,
    label: (
      <span className="flex items-center gap-2">
        {icon}
        {label}
        <Badge variant="secondary">{count}</Badge>
      </span>
    ),
    nativeButton: false,
    render: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <AppLink {...props} href={href(value, page)} />,
  });
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <BranchPicker repo={repo} refs={refList} current={ref} />
        <h1 className="m-0 text-lg font-semibold">History</h1>
      </div>
      <div className="overflow-x-auto border-b border-kumo-line">
        <Tabs
          variant="underline"
          listClassName="border-b-0 pb-0"
          value={tab}
          tabs={[tabLink("commits", <GitCommitIcon size={16} />, "Commits", commits.length), tabLink("reasoning", <PathIcon size={16} />, "Reasoning", decisions)]}
        />
      </div>
      {tab === "reasoning" ? (
        <HistoryReasoning commits={commits} refName={ref} repo={repo} now={current} agents={agents} canRevisit={canRevisit} />
      ) : commits.length === 0 ? (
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
        <Pagination page={page} perPage={COMMITS_PER_PAGE} hasNextPage={hasOlder} controls="simple" setPage={(next) => navigate(href(tab, next))} />
      )}
    </div>
  );
}
