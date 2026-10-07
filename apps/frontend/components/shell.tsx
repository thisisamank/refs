import { AppShell as ShellLayout, type Crumb } from "@refs/design-system";
import { useLocation, useNavigation, useRouteLoaderData, useSubmit } from "react-router";
import type { loader as rootLoader } from "../root";

export { AuthPage, PageHeader } from "@refs/design-system";

export function AppShell({ crumbs, subnav, children }: { crumbs?: Crumb[]; subnav?: React.ReactNode; children: React.ReactNode }) {
  const root = useRouteLoaderData<typeof rootLoader>("root");
  const { pathname } = useLocation();
  const busy = useNavigation().state !== "idle";
  const submit = useSubmit();
  const state = {
    org: root?.org ?? "",
    namespace: root?.namespace ?? null,
    namespaces: root?.namespaces ?? [],
    showWaitlist: root?.can.reviewWaitlist ?? false,
    user: root?.user ?? null,
    showMembers: root?.can.manageMembers ?? false,
    showLabels: root?.can.manageLabels ?? false,
    pathname,
    busy,
    onSignOut: () => submit(null, { method: "post", action: "/logout" }),
    onSwitchNamespace: (namespace: string) => submit({ namespace }, { method: "post", action: "/switch" }),
  };
  return (
    <ShellLayout state={state} crumbs={crumbs} subnav={subnav}>
      {children}
    </ShellLayout>
  );
}

export function useShowMembers(): boolean {
  return useRouteLoaderData<typeof rootLoader>("root")?.can.manageMembers ?? false;
}
