import type { Route } from "./+types/repo-home";
import { useRouteLoaderData } from "react-router";
import { useLastChanges } from "../components/last-changes";
import { About, Preparing, QuickSetup, RepoTitle, TreeView } from "@refs/design-system";
import type { loader as repoLoader } from "./repo";
import { found, refs } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `${params.repo} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(params.repo));
  const [home, agents] = await Promise.all([repo.home(), repo.agents()]);
  return { ...home, agents, repo: repo.summary.name, cloneUrl: repo.summary.cloneUrl, now: Math.floor(Date.now() / 1000) };
}

export default function RepoHome({ loaderData }: Route.ComponentProps) {
  const layout = useRouteLoaderData<typeof repoLoader>("routes/repo")!;
  const summary = layout.repo;
  const last = useLastChanges(loaderData.repo, loaderData.kind === "tree" ? loaderData.tree.location.ref : null, []);
  const main =
    loaderData.kind === "preparing" ? (
      <Preparing repo={loaderData.repo} />
    ) : loaderData.kind === "empty" ? (
      <QuickSetup repo={loaderData.repo} cloneUrl={loaderData.cloneUrl} />
    ) : (
      <TreeView repo={loaderData.repo} cloneUrl={loaderData.cloneUrl} refs={loaderData.refs} current={loaderData.tree.location.ref} path={[]} tree={loaderData.tree} now={loaderData.now} last={last} />
    );
  const refs = loaderData.kind === "tree" ? loaderData.refs : null;
  return (
    <>
      <RepoTitle repo={summary} signedIn={layout.signedIn} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_296px]">
        {main}
        <About repo={summary} branches={refs?.branches.length ?? 0} tags={refs?.tags.length ?? 0} hasReadme={loaderData.kind === "tree" && loaderData.tree.readme !== null} agents={loaderData.agents} />
      </div>
    </>
  );
}
