import { SettingsHeader } from "@refs/design-system";
import type { Route } from "./+types/namespace-agents";
import { HostedAgentsPage, agentsAction, editingFrom } from "../components/hosted-agents";
import { AppShell, useShowMembers } from "../components/shell";
import { found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Agents · refs" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const agents = await found(signedIn(context).namespaceAgents());
  const list = await agents.list();
  return { list, canEdit: agents.canEdit, editing: editingFrom(request, list, "namespace") };
}

export async function action({ request, context }: Route.ActionArgs) {
  return agentsAction(await found(signedIn(context).namespaceAgents()), request, "/settings/agents");
}

export default function NamespaceAgents({ loaderData, actionData }: Route.ComponentProps) {
  const showMembers = useShowMembers();
  return (
    <AppShell>
      <SettingsHeader current="agents" description="Agents that refs runs for every repository in this namespace. A repository can customize one for itself." showMembers={showMembers} showSecrets />
      <HostedAgentsPage list={loaderData.list} canEdit={loaderData.canEdit} level="namespace" editing={loaderData.editing} error={actionData?.error ?? null} />
    </AppShell>
  );
}
