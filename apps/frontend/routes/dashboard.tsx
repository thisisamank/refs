import { Badge } from "@cloudflare/kumo/components/badge";
import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckSquareIcon, GitBranchIcon, GitPullRequestIcon, KeyIcon, RobotIcon } from "@phosphor-icons/react";
import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { AppShell, PageHeader } from "../components/shell";
import { formatAgo } from "@refs/design-system";
import { pullLink, taskLink, type OnlineAgent, type PullSummary, type RepoSummary, type TaskSummary } from "@refs/backend/contract";
import { data } from "react-router";
import { formText, refs as handle, signedIn } from "../lib/session";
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
    now: Math.floor(Date.now() / 1000),
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const repo = await signedIn(context).repo(formText(form, "repo"));
  const outcome = await repo.decidePermission(formText(form, "session"), formText(form, "request"), formText(form, "behavior") === "allow" ? "allow" : "deny");
  return outcome.ok ? { error: null } : { error: outcome.problem.message };
}

function OpenPulls({ pulls, now }: { pulls: PullSummary[]; now: number }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <GitPullRequestIcon size={16} />
        Open pull requests
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-0 p-0">
        {pulls.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-kumo-subtle">No open pull requests. When an agent opens one, it shows here for review.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {pulls.map((pull) => (
              <li key={`${pull.repo}#${pull.number}`} className="flex items-start gap-3 border-b border-kumo-hairline px-4 py-3 last:border-b-0">
                <GitPullRequestIcon size={16} className="mt-1 shrink-0 text-kumo-success" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link to={`${pullLink(pull.repo, pull.number)}/reasoning`} className="truncate font-medium hover:text-kumo-link">
                    {pull.title}
                  </Link>
                  <span className="text-sm text-kumo-subtle">
                    {pull.repo}#{pull.number} · {pull.author.name} opened {formatAgo(pull.createdAt, now)}
                    {pull.task && (
                      <>
                        {" · "}
                        <Link to={taskLink(pull.repo, pull.task.number)} className="hover:text-kumo-link">
                          task #{pull.task.number}
                        </Link>
                      </>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </LayerCard.Primary>
    </LayerCard>
  );
}

function Agents({ agents }: { agents: (OnlineAgent & { repo: string })[] }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <RobotIcon size={16} />
        Agents online <span className="font-normal text-kumo-subtle">{agents.length}</span>
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-0 p-0">
        {agents.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-kumo-subtle">No agents are connected. Agents appear here when a Claude Code, OpenCode or Codex session connects to one of these repositories.</p>
        ) : (
          <ul className="m-0 list-none p-0 text-sm">
            {agents.map((agent) => (
              <li key={agent.session} className="flex items-start gap-2.5 border-b border-kumo-hairline px-4 py-3 last:border-b-0">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-kumo-success" aria-hidden />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">
                    {agent.runtime} <span className="font-normal text-kumo-subtle">· {[agent.machine, agent.onBehalfOf.name].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="truncate text-kumo-subtle">
                    {agent.task ? (
                      <Link to={taskLink(agent.repo, agent.task.number)} className="hover:text-kumo-link" title={agent.task.title}>
                        {agent.repo}#{agent.task.number} {agent.task.title}
                      </Link>
                    ) : agent.branch ? (
                      <>
                        On <span className="font-mono">{agent.branch}</span> in {agent.repo}
                      </>
                    ) : (
                      <>Idle in {agent.repo}</>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </LayerCard.Primary>
    </LayerCard>
  );
}

function RepositoryList({ repos, now }: { repos: RepoSummary[]; now: number }) {
  if (repos.length === 0) {
    return (
      <Empty
        icon={<GitBranchIcon size={40} className="text-kumo-subtle" />}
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
    <LayerCard>
      <LayerCard.Secondary>
        {repos.length} {repos.length === 1 ? "repository" : "repositories"}
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-0 p-0">
        <ul className="m-0 list-none p-0">
          {repos.map((repo) => (
            <li key={repo.name} className="flex items-start justify-between gap-4 border-b border-kumo-hairline px-4 py-4 last:border-b-0">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/${repo.name}`} className="text-base font-semibold text-kumo-default hover:text-kumo-link">
                    {repo.name}
                  </Link>
                  <Badge variant={repo.visibility === "public" ? "outline" : "secondary"}>{repo.visibility === "public" ? "Public" : "Private"}</Badge>
                </div>
                {repo.description && <p className="m-0 truncate text-sm text-kumo-subtle">{repo.description}</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-sm text-kumo-subtle">
                <span>Created {formatAgo(repo.createdAt, now)}</span>
                {repo.openTasks > 0 && (
                  <Link to={`/${repo.name}/tasks`} className="hover:text-kumo-link">
                    {repo.openTasks} open {repo.openTasks === 1 ? "task" : "tasks"}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </LayerCard.Primary>
    </LayerCard>
  );
}

function AssignedTasks({ tasks }: { tasks: TaskSummary[] }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <CheckSquareIcon size={16} />
        Assigned to you
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-0 p-0">
        {tasks.length === 0 ? (
          <p className="m-0 px-4 py-4 text-sm text-kumo-subtle">No open tasks are assigned to you.</p>
        ) : (
          <ul className="m-0 list-none p-0">
            {tasks.map((task) => (
              <li key={`${task.repo}#${task.number}`} className="border-b border-kumo-hairline px-4 py-3 last:border-b-0">
                <Link to={taskLink(task.repo, task.number)} className="block truncate font-medium hover:text-kumo-link">
                  {task.title}
                </Link>
                <span className="text-sm text-kumo-subtle">
                  {task.repo}#{task.number}
                </span>
              </li>
            ))}
          </ul>
        )}
      </LayerCard.Primary>
    </LayerCard>
  );
}

function GitAccess() {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <KeyIcon size={16} />
        Clone and push
      </LayerCard.Secondary>
      <LayerCard.Primary>
        <p className="m-0 text-sm text-kumo-subtle">Git asks for a password the first time you clone or push. Use an access token, with any username.</p>
        <LinkButton variant="secondary" href="/settings/tokens" className="mt-1">
          Manage access tokens
        </LinkButton>
      </LayerCard.Primary>
    </LayerCard>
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
              <h2 id="waiting" className="m-0 text-lg font-semibold">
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
