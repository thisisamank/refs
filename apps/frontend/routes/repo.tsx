import { Outlet, useLocation } from "react-router";
import type { Route } from "./+types/repo";
import { RepoTabs, type RepoTab } from "@refs/design-system";
import { AppShell } from "../components/shell";
import { PendingView, under, useIntendedPath } from "../components/pending";
import { found, refs, fullName } from "../lib/session";

export async function loader({ params, context }: Route.LoaderArgs) {
  const handle = refs(context);
  const repo = await found(handle.repo(fullName(params)));
  return { repo: repo.summary, signedIn: handle.viewer.person !== null };
}

export default function RepoLayout({ loaderData }: Route.ComponentProps) {
  const { repo, signedIn } = loaderData;
  const { pathname } = useLocation();
  const intended = useIntendedPath();
  const current: RepoTab = intended === `/${repo.name}/map` ? "map" : intended.startsWith(`/${repo.name}/tasks`) ? "tasks" : intended.startsWith(`/${repo.name}/pulls`) || intended === `/${repo.name}/compare` ? "pulls" : intended.startsWith(`/${repo.name}/agents`) ? "agents" : intended.startsWith(`/${repo.name}/runs`) ? "runs" : intended.startsWith(`/${repo.name}/settings`) ? "settings" : "code";
  const crumbs = [{ label: repo.name.slice(repo.name.indexOf("/") + 1), href: `/${repo.name}` }];
  const pull = pathname.match(/\/pulls\/(\d+)/)?.[1];
  return (
    <AppShell crumbs={pull ? [...crumbs, { label: "Pull requests", href: `/${repo.name}/pulls` }, { label: `#${pull}`, href: `/${repo.name}/pulls/${pull}` }] : crumbs} subnav={pull ? undefined : <RepoTabs repo={repo} current={current} signedIn={signedIn} />} keeps={`/${repo.name}`} full={pathname === `/${repo.name}/map` || /\/pulls\/\d+\/map$/.test(pathname)}>
      <PendingView covers={(to) => under(to, `/${repo.name}`) && !(pull !== undefined && under(to, `/${repo.name}/pulls/${pull}`))}>
        <Outlet />
      </PendingView>
    </AppShell>
  );
}
