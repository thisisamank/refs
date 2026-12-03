import { Banner, SettingsHeader } from "@refs/design-system";
import { data } from "react-router";
import type { Route } from "./+types/namespace-secrets";
import { SecretTable } from "../components/secret-table";
import { AppShell, useShowMembers } from "../components/shell";
import { failed, formText, found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "CI secrets · refs" }];

export async function loader({ context }: Route.LoaderArgs) {
  const secrets = await found(signedIn(context).namespaceSecrets());
  return { namespace: secrets.namespace, secrets: await secrets.list() };
}

export async function action({ request, context }: Route.ActionArgs) {
  const secrets = await found(signedIn(context).namespaceSecrets());
  const form = await request.formData();
  const intent = formText(form, "intent");
  const outcome = intent === "secret-set" ? await secrets.setSecret({ name: formText(form, "name"), value: String(form.get("value") ?? "") }) : intent === "secret-delete" ? await secrets.deleteSecret(formText(form, "name")) : null;
  if (!outcome) return data({ error: "Unknown action." }, { status: 400 });
  return outcome.ok ? { error: null } : failed(outcome.problem, {});
}

export default function NamespaceSecrets({ loaderData, actionData }: Route.ComponentProps) {
  const showMembers = useShowMembers();
  return (
    <AppShell>
      <SettingsHeader current="secrets" description={`Secrets every repository in ${loaderData.namespace} can use in CI. A repository secret of the same name wins.`} showMembers={showMembers} showSecrets />
      <div className="flex max-w-3xl flex-col gap-4">
        {actionData?.error && <Banner variant="error" description={actionData.error} />}
        <SecretTable secrets={loaderData.secrets} empty="Add a token that many repositories share, such as a registry token." />
      </div>
    </AppShell>
  );
}
