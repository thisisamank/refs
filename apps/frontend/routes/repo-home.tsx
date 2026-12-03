import type { Route } from "./+types/repo-home";
import { useRouteLoaderData } from "react-router";
import { useLastChanges } from "../components/last-changes";
import { About, Preparing, QuickSetup, RepoTitle, TreeView } from "@refs/design-system";
import type { loader as repoLoader } from "./repo";
import { useLive } from "../components/live";
import { PermissionRequests } from "../components/permission-requests";
import { commitCheck } from "../components/ci-status";
import { found, refs, signedIn, fullName, nowSeconds } from "../lib/session";
import { decidePermission } from "../lib/permissions";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const [home, agents, permissions] = await Promise.all([repo.home(), repo.agents(), repo.permissions()]);
  const check = home.kind === "tree" ? commitCheck(repo.summary.name, await repo.ci().runs({ sha: home.tree.commit.hash, limit: 10 })) : null;
  return { ...home, agents, permissions, check, repo: repo.summary.name, cloneUrl: repo.summary.cloneUrl, now: nowSeconds() };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const form = await request.formData();
  const outcome = await decidePermission(repo, form);
  return outcome.ok ? { error: null } : { error: outcome.problem.message };
}

export default function RepoHome({ loaderData }: Route.ComponentProps) {
  const layout = useRouteLoaderData<typeof repoLoader>("routes/repo")!;
  const summary = layout.repo;
  useLive(loaderData.repo);
  const last = useLastChanges(loaderData.repo, loaderData.kind === "tree" ? loaderData.tree.location.ref : null, []);
  const main =
    loaderData.kind === "preparing" ? (
      <Preparing repo={loaderData.repo} />
    ) : loaderData.kind === "empty" ? (
      <QuickSetup repo={loaderData.repo} cloneUrl={loaderData.cloneUrl} />
    ) : (
      <TreeView repo={loaderData.repo} cloneUrl={loaderData.cloneUrl} refs={loaderData.refs} current={loaderData.tree.location.ref} path={[]} tree={loaderData.tree} now={loaderData.now} last={last} check={loaderData.check} />
    );
  return (
    <>
      <RepoTitle repo={summary} signedIn={layout.signedIn} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_296px]">
        <div className="flex min-w-0 flex-col gap-6">
          <PermissionRequests requests={loaderData.permissions} now={loaderData.now} />
          {main}
        </div>
        <About repo={summary} agents={loaderData.agents} />
      </div>
    </>
  );
}
