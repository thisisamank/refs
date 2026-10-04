import type { Route } from "./+types/repo-pulls";
import type { TaskDetail } from "@refs/backend/contract";
import { TaskList } from "@refs/design-system";
import { found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Pull requests · ${params.repo} · refs` }];

const MAX_PULLS = 100;

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const search = new URL(request.url).searchParams;
  const status = search.get("state") === "closed" ? ("closed" as const) : ("open" as const);
  const label = search.get("label") || null;
  const refs = signedIn(context);
  const repo = await found(refs.repo(params.repo));
  const numbers = (await repo.refs()).branches.flatMap((branch) => /^tasks\/(\d+)$/.exec(branch)?.[1] ?? []).map(Number).sort((a, b) => b - a).slice(0, MAX_PULLS);
  const tasks = (await Promise.all(numbers.map((number) => refs.task(params.repo, number).then((task) => task.detail, () => null)))).filter((task): task is TaskDetail => task !== null && task.repo === params.repo);
  const counts = { open: tasks.filter((task) => task.status === "open").length, closed: tasks.filter((task) => task.status === "closed").length };
  const items = tasks.filter((task) => task.status === status && (!label || task.labels.some((item) => item.name === label)));
  return { repo: params.repo, status, label, counts, page: { items, next: null }, now: Math.floor(Date.now() / 1000) };
}

export default function RepoPulls({ loaderData }: Route.ComponentProps) {
  const { repo, ...list } = loaderData;
  return <TaskList {...list} base={`/${repo}/pulls`} showRepo={false} newHref={`/tasks/new?repo=${encodeURIComponent(repo)}`} />;
}
