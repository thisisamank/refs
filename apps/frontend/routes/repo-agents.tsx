import type { Route } from "./+types/repo-agents";
import { HostedAgentsPage, agentsAction, editingFrom } from "../components/hosted-agents";
import { found, fullName, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Agents · ${fullName(params)} · refs` }];

async function hostedAgents(context: Route.LoaderArgs["context"], name: string) {
  const repo = await found(signedIn(context).repo(name));
  return found(repo.hostedAgents());
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const agents = await hostedAgents(context, fullName(params));
  const list = await agents.list();
  return { list, canEdit: agents.canEdit, editing: editingFrom(request, list, "repo") };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const name = fullName(params);
  return agentsAction(await hostedAgents(context, name), request, `/${name}/agents`);
}

export default function RepoAgents({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <>
      <p className="mt-0 mb-5 max-w-3xl text-muted">Agents that refs runs for this repository. Mention one as @handle on a pull request. Shared agents come from the namespace settings; customize one to change it here only.</p>
      <HostedAgentsPage list={loaderData.list} canEdit={loaderData.canEdit} level="repo" editing={loaderData.editing} error={actionData?.error ?? null} />
    </>
  );
}
