import { Badge } from "@cloudflare/kumo/components/badge";
import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckSquareIcon, GitBranchIcon, KeyIcon } from "@phosphor-icons/react";
import { Link } from "react-router";
import type { Route } from "./+types/dashboard";
import { AppShell, PageHeader } from "../components/shell";
import { formatAgo } from "@refs/design-system";
import { taskLink, type RepoSummary, type TaskSummary } from "@refs/backend/contract";
import { data } from "react-router";
import { refs as handle, signedIn } from "../lib/session";
import { Landing } from "../components/landing";

export const meta: Route.MetaFunction = () => [{ title: "Repositories · refs" }];

export async function loader({ params, context }: Route.LoaderArgs) {
  if (!params.ns && !handle(context).viewer.person) return { landing: true as const };
  const refs = signedIn(context);
  if (!refs.viewer.namespace) throw data(null, { status: 404 });
  const [repos, assigned] = await Promise.all([refs.repos(), refs.viewer.can.useTasks ? refs.tasks({ status: "open", assignee: "me", page: { limit: 8 } }) : null]);
  return { repos, tasks: assigned?.page.items ?? [], now: Math.floor(Date.now() / 1000) };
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
  const { repos, tasks, now } = loaderData;
  return (
    <AppShell>
      <PageHeader title="Repositories" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <RepositoryList repos={repos} now={now} />
        <aside className="flex flex-col gap-6">
          <AssignedTasks tasks={tasks} />
          <GitAccess />
        </aside>
      </div>
    </AppShell>
  );
}
