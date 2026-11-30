import { AgentAvatar, Ago, Badge, cn, Empty, LayerCard, LineBadge, LinkButton } from "@refs/design-system";
import { ChatCircleIcon, CheckSquareIcon, GitBranchIcon, GitPullRequestIcon, KeyIcon, RobotIcon } from "@refs/design-system/icons";
import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { AppShell, PageHeader } from "../components/shell";

import { pullLink, taskLink, type OnlineAgent, type PullSummary, type RepoSummary, type TaskSummary } from "@refs/backend/contract";
import { data } from "react-router";
import { formText, found, refs as handle, signedIn, nowSeconds } from "../lib/session";
import { decidePermission } from "../lib/permissions";
import { Opener, openerOf } from "../components/timeline";
import { PermissionRequests } from "../components/permission-requests";
import { Landing } from "../components/landing";

export const meta: Route.MetaFunction = ({ loaderData }) => loaderData && "landing" in loaderData
  ? [{ title: "refs: you architect, agents build" }, { name: "description", content: "The Git forge where coding agents show their reasoning, and you steer every decision." }]
  : [{ title: "Overview · refs" }];

export async function loader({ params, context }: Route.LoaderArgs) {
  if (!params.ns && !handle(context).viewer.person) return { landing: true as const };
  const refs = signedIn(context);
  if (!refs.viewer.namespace) throw data(null, { status: 404 });
  const useTasks = refs.viewer.can.useTasks;
  const [repos, assigned] = await Promise.all([refs.repos(), useTasks ? refs.tasks({ status: "open", assignee: "me", page: { limit: 8 } }) : null]);
  // ponytail: three queries per repository; add a namespace-wide query when namespaces hold many repositories
  const activity = await Promise.all(
    repos.map(async (summary) => {
      const repo = await refs.repo(summary.name);
      const [permissions, agents, pulls] = await Promise.all([repo.permissions(), repo.agents(), useTasks ? repo.pulls({ status: "open" }) : null]);
      return { repo: summary.name, permissions, agents, pulls: pulls?.items ?? [] };
    }),
  );
  return {
    repos,
    tasks: assigned?.page.items ?? [],
    waiting: activity.flatMap(({ repo, permissions }) => permissions.filter((request) => request.canDecide).map((request) => ({ ...request, repo }))),
    agents: activity.flatMap(({ repo, agents }) => agents.map((agent) => ({ ...agent, repo }))),
    pulls: activity.flatMap(({ pulls }) => pulls).sort((a, b) => b.createdAt - a.createdAt).slice(0, 10),
    now: nowSeconds(),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const repo = await found(signedIn(context).repo(formText(form, "repo")));
  const outcome = await decidePermission(repo, form);
  return outcome.ok ? { error: null } : { error: outcome.problem.message };
}

const ROW = "flex items-start gap-3 px-4 py-2.5 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none";

function Section({ icon, title, count, children }: { icon: React.ReactNode; title: string; count?: number; children: React.ReactNode }) {
  return (
    <LayerCard>
      <LayerCard.Secondary>
        {icon}
        {title}
        {count !== undefined && <span className="font-normal text-faint tabular-nums">{count}</span>}
      </LayerCard.Secondary>
      {children}
    </LayerCard>
  );
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="m-0 px-4 py-4 text-compact text-muted">{children}</p>;
}

function OpenPulls({ pulls, now }: { pulls: PullSummary[]; now: number }) {
  return (
    <Section icon={<GitPullRequestIcon />} title="Open pull requests" count={pulls.length}>
      {pulls.length === 0 ? (
        <Quiet>No open pull requests. When an agent opens one, it shows here for review.</Quiet>
      ) : (
        <ul className="m-0 list-none p-0">
          {pulls.map((pull) => (
            <li key={`${pull.repo}#${pull.number}`} className={ROW}>
              <GitPullRequestIcon size={16} className="mt-0.5 shrink-0 text-success" aria-label="Open" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link to={`${pullLink(pull.repo, pull.number)}/reasoning`} className="truncate font-medium text-ink hover:text-accent-text">
                  {pull.title}
                </Link>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-muted">
                  <span className="tabular-nums">
                    {pull.repo}#{pull.number}
                  </span>
                  <LineBadge name={pull.head} className="max-w-48" />
                  <Opener by={openerOf(pull)} />
                  <Ago at={pull.createdAt} now={now} />
                  {pull.task && (
                    <Link to={taskLink(pull.repo, pull.task.number)} className="hover:text-accent-text">
                      task #{pull.task.number}
                    </Link>
                  )}
                </span>
              </div>
              {pull.comments > 0 && (
                <span className="flex shrink-0 items-center gap-1 text-compact text-muted tabular-nums" aria-label={`${pull.comments} comments`}>
                  <ChatCircleIcon size={14} /> {pull.comments}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Agents({ agents }: { agents: (OnlineAgent & { repo: string })[] }) {
  return (
    <Section icon={<RobotIcon />} title="Agents online" count={agents.length}>
      {agents.length === 0 ? (
        <Quiet>No agents are connected. They appear here when a Claude Code, OpenCode or Codex session connects to one of these repositories.</Quiet>
      ) : (
        <ul className="m-0 list-none p-0 text-compact">
          {agents.map((agent) => (
            <li key={agent.session} className={cn(ROW, "items-center")}>
              <AgentAvatar name={agent.runtime} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate">
                  <span className="font-medium">{agent.runtime}</span> <span className="text-muted">for {agent.onBehalfOf.name}</span>
                </span>
                <span className="truncate text-muted">
                  {agent.task ? (
                    <Link to={taskLink(agent.repo, agent.task.number)} className="hover:text-accent-text" title={agent.task.title}>
                      {agent.repo}#{agent.task.number} {agent.task.title}
                    </Link>
                  ) : (
                    <>Idle in {agent.repo}</>
                  )}
                  {agent.branch && <LineBadge name={agent.branch} className="ml-2" />}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function RepositoryList({ repos, now }: { repos: RepoSummary[]; now: number }) {
  if (repos.length === 0) {
    return (
      <Empty
        icon={<GitBranchIcon size={40} />}
        title="No repositories yet"
        description="Create a repository, then push to it with any Git client."
        contents={
          <LinkButton variant="primary" href="/new">
            New repository
          </LinkButton>
        }
      />
    );
  }
  return (
    <Section icon={<GitBranchIcon />} title="Repositories" count={repos.length}>
      <ul className="m-0 list-none p-0">
        {repos.map((repo) => (
          <li key={repo.name} className={cn(ROW, "items-center justify-between gap-4")}>
            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-2">
                <Link to={`/${repo.name}`} className="truncate font-semibold text-ink hover:text-accent-text">
                  {repo.name}
                </Link>
                <Badge variant="outline">{repo.visibility === "public" ? "Public" : "Private"}</Badge>
              </div>
              {repo.description && <p className="m-0 truncate text-compact text-muted">{repo.description}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-4 text-compact text-muted tabular-nums">
              {repo.openPulls > 0 && (
                <Link to={`/${repo.name}/pulls`} className="hidden items-center gap-1 hover:text-accent-text sm:flex" aria-label={`${repo.openPulls} open pull requests`}>
                  <GitPullRequestIcon size={14} /> {repo.openPulls}
                </Link>
              )}
              {repo.openTasks > 0 && (
                <Link to={`/${repo.name}/tasks`} className="flex items-center gap-1 hover:text-accent-text" aria-label={`${repo.openTasks} open tasks`}>
                  <CheckSquareIcon size={14} /> {repo.openTasks}
                </Link>
              )}
              <span className="hidden w-24 text-right md:block">
                <Ago at={repo.createdAt} now={now} />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function AssignedTasks({ tasks }: { tasks: TaskSummary[] }) {
  return (
    <Section icon={<CheckSquareIcon />} title="Assigned to you" count={tasks.length}>
      {tasks.length === 0 ? (
        <Quiet>No open tasks are assigned to you.</Quiet>
      ) : (
        <ul className="m-0 list-none p-0">
          {tasks.map((task) => (
            <li key={`${task.repo}#${task.number}`} className={cn(ROW, "flex-col gap-0 py-2")}>
              <Link to={taskLink(task.repo, task.number)} className="block w-full truncate font-medium text-ink hover:text-accent-text">
                {task.title}
              </Link>
              <span className="text-compact text-muted tabular-nums">
                {task.repo}#{task.number}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function GitAccess() {
  return (
    <Section icon={<KeyIcon />} title="Clone and push">
      <div className="flex flex-col items-start gap-3 p-4">
        <p className="m-0 text-compact text-muted">Git asks for a password the first time you clone or push. Use an access token, with any username.</p>
        <LinkButton variant="secondary" href="/settings/tokens">
          Manage access tokens
        </LinkButton>
      </div>
    </Section>
  );
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  if ("landing" in loaderData) return <Landing />;
  const { repos, tasks, waiting, agents, pulls, now } = loaderData;
  return (
    <AppShell>
      <PageHeader title="Overview" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          {waiting.length > 0 && (
            <section className="flex flex-col gap-3" aria-labelledby="waiting">
              <h2 id="waiting" className="m-0 text-base font-semibold">
                Waiting for you
              </h2>
              <PermissionRequests requests={waiting} now={now} />
            </section>
          )}
          {repos.length > 0 && <OpenPulls pulls={pulls} now={now} />}
          <RepositoryList repos={repos} now={now} />
        </div>
        <aside className="flex flex-col gap-6">
          {repos.length > 0 && <Agents agents={agents} />}
          <AssignedTasks tasks={tasks} />
          <GitAccess />
        </aside>
      </div>
    </AppShell>
  );
}
