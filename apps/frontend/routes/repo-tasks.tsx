import type { Route } from "./+types/repo-tasks";
import { TaskList } from "@refs/design-system";
import { found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Tasks · ${fullName(params)} · refs` }];

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const search = new URL(request.url).searchParams;
  const status = search.get("state") === "closed" ? ("closed" as const) : ("open" as const);
  const label = search.get("label") || null;
  const list = await found(signedIn(context).tasks({ status, repo: fullName(params), label: label ?? undefined }));
  return { repo: fullName(params), status, label, now: Math.floor(Date.now() / 1000), ...list };
}

export default function RepoTasks({ loaderData }: Route.ComponentProps) {
  const { repo, ...list } = loaderData;
  return <TaskList {...list} base={`/${repo}/tasks`} showRepo={false} newHref={`/tasks/new?repo=${encodeURIComponent(repo)}`} />;
}
