import { data } from "react-router";
import type { Route } from "./+types/repo-tree";
import { splatSegments } from "@refs/backend/contract";
import { TreeView } from "@refs/design-system";
import { useLastChanges } from "../components/last-changes";
import { found, refs, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `${params["*"]} · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const segments = splatSegments(params["*"]);
  if (!segments) throw data(null, { status: 404 });
  const repo = await found(refs(context).repo(fullName(params)));
  const [tree, refList] = await found(Promise.all([repo.tree(segments), repo.refs()]));
  return { repo: repo.summary.name, cloneUrl: repo.summary.cloneUrl, refs: refList, tree, now: Math.floor(Date.now() / 1000) };
}

export default function RepoTree({ loaderData }: Route.ComponentProps) {
  const { repo, cloneUrl, refs: refList, tree, now } = loaderData;
  const last = useLastChanges(repo, tree.location.ref, tree.location.path);
  return <TreeView repo={repo} cloneUrl={cloneUrl} refs={refList} current={tree.location.ref} path={tree.location.path} tree={tree} now={now} last={last} />;
}
