import { COMMITS_PER_PAGE, MAX_TITLE_LENGTH, repoLink, splatSegments, type CommitSummary } from "@refs/backend/contract";
import { AgentAvatar, Ago, Avatar, Empty, LayerCard, Pagination, TabCount, Tabs } from "@refs/design-system";
import { GitCommitIcon, PathIcon } from "@refs/design-system/icons";
import { parseDecisions } from "@refs/protocol";
import { Link, data, redirect, useNavigate } from "react-router";
import type { Route } from "./+types/repo-commits";
import { BranchPicker } from "@refs/design-system";
import { formatDate } from "@refs/design-system";
import { failed, formText, found, refs, signedIn, fullName, nowSeconds } from "../lib/session";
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
    now: nowSeconds(),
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
        <TabCount>{count}</TabCount>
      </span>
    ),
    nativeButton: false,
    render: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <AppLink {...props} href={href(value, page)} />,
  });
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-heading leading-tight font-semibold">History</h1>
        <BranchPicker repo={repo} refs={refList} current={ref} />
      </div>
      <Tabs variant="underline" value={tab} tabs={[tabLink("commits", <GitCommitIcon size={16} />, "Commits", commits.length), tabLink("reasoning", <PathIcon size={16} />, "Reasoning", decisions)]} />
      {tab === "reasoning" ? (
        <HistoryReasoning commits={commits} refName={ref} repo={repo} now={current} agents={agents} canRevisit={canRevisit} />
      ) : commits.length === 0 ? (
        <Empty icon={<GitCommitIcon size={40} />} title="No commits" description="There are no commits on this ref." />
      ) : (
        groupByDay(commits).map(([day, dayCommits]) => (
          <section key={day} className="flex flex-col gap-2">
            <h2 className="caption m-0 text-faint">{day}</h2>
            <LayerCard>
              <ul className="m-0 list-none p-0">
                {dayCommits.map((commit) => {
                  const count = parseDecisions(commit.message ?? "", commit.hash).decisions.length;
                  const agent = commit.pushedBy?.actor.kind === "agent";
                  return (
                    <li key={commit.hash} className="group/commit relative flex items-center justify-between gap-4 py-2.5 pr-4 pl-12 transition-colors duration-150 hover:bg-hover">
                      <span aria-hidden className="absolute top-0 bottom-0 left-[22px] w-0.5 bg-porcelain/45 group-first/commit:top-1/2 group-last/commit:bottom-1/2" />
                      <span
                        aria-hidden
                        className={`absolute top-1/2 left-[23px] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-semibold tabular-nums size-5 text-[0.7143rem] ${agent ? "bg-panel text-ink shadow-[inset_0_0_0_2px_var(--porcelain)]" : "bg-accent text-on-accent"}`}
                      >
                        {count > 0 ? count : null}
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <Link to={`/${repo}/commit/${commit.hash}`} className="truncate font-medium text-ink hover:text-accent-text">
                          {commit.title}
                        </Link>
                        <span className="flex items-center gap-1.5 text-compact text-muted">
                          <span className="text-ink">{commit.author}</span> committed <Ago at={commit.committedAt} now={current} />
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 text-compact text-muted">
                        {count > 0 && (
                          <Link to={`${base}?tab=reasoning`} className="hidden items-center gap-1 tabular-nums hover:text-accent-text sm:flex">
                            <PathIcon size={14} /> {count} {count === 1 ? "decision" : "decisions"}
                          </Link>
                        )}
                        <Link to={`/${repo}/commit/${commit.hash}`} className="rounded-chip bg-sunken px-1.5 py-0.5 shadow-[inset_0_0_0_1px_var(--hairline)] font-mono text-xs text-ink hover:text-accent-text">
                          {commit.hash.slice(0, 7)}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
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
