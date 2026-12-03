import type { CiEnvironment } from "@refs/backend/contract";
import { Banner, Button, Checkbox, Empty, Input, InputArea, LayerCard } from "@refs/design-system";
import { ShieldCheckIcon, TrashIcon } from "@refs/design-system/icons";
import { useState } from "react";
import { Form, data, useNavigation } from "react-router";
import type { Route } from "./+types/repo-settings-ci";
import { SecretTable } from "../components/secret-table";
import { RepoSettingsTabs } from "../components/settings-tabs";
import { failed, formText, found, fullName, refs } from "../lib/session";

async function ciSettings(context: Route.LoaderArgs["context"], name: string) {
  const repo = await found(refs(context).repo(name));
  const settings = await found(repo.settings());
  return { name: repo.summary.name, ci: settings.ci };
}

export const meta: Route.MetaFunction = ({ params }) => [{ title: `CI settings · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const { name, ci } = await ciSettings(context, fullName(params));
  const [secrets, environments, protectedBranches] = await Promise.all([ci.secrets(), ci.environments(), ci.protectedBranches()]);
  return { name, secrets, environments, protectedBranches };
}

function lines(text: string): string[] {
  return text.split(/[\n,]/).map((line) => line.trim()).filter(Boolean);
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { ci } = await ciSettings(context, fullName(params));
  const form = await request.formData();
  const intent = formText(form, "intent");
  const environment = formText(form, "environment") || null;
  const outcome =
    intent === "secret-set"
      ? await ci.setSecret({ name: formText(form, "name"), value: String(form.get("value") ?? ""), environment })
      : intent === "secret-delete"
        ? await ci.deleteSecret(formText(form, "name"), environment)
        : intent === "environment-save"
          ? await ci.saveEnvironment({ name: formText(form, "name"), requiresApproval: form.get("approval") === "on", waitSeconds: Math.round(Number(formText(form, "wait") || 0) * 60), branches: lines(formText(form, "branches")) })
          : intent === "environment-delete"
            ? await ci.deleteEnvironment(formText(form, "name"))
            : intent === "protected-save"
              ? await ci.setProtectedBranches(lines(formText(form, "patterns")))
              : null;
  if (!outcome) return data({ intent, error: "Unknown action.", saved: false }, { status: 400 });
  return outcome.ok ? { intent, error: null, saved: true } : failed(outcome.problem, { intent, saved: false });
}

function EnvironmentForm({ environment }: { environment: CiEnvironment | null }) {
  const navigation = useNavigation();
  const saving = navigation.state === "submitting" && navigation.formData?.get("intent") === "environment-save" && (environment === null || navigation.formData.get("name") === environment.name);
  const [name, setName] = useState(environment?.name ?? "");
  return (
    <Form key={environment ? environment.name : navigation.state} method="post" className="flex flex-col gap-4 p-4">
      <input type="hidden" name="intent" value="environment-save" />
      {environment ? <input type="hidden" name="name" value={environment.name} /> : <Input label="Name" name="name" placeholder="production" value={name} onChange={(event) => setName(event.target.value)} required />}
      <div className="flex flex-wrap items-start gap-4">
        <Input label="Wait before a deploy (minutes)" name="wait" type="number" min={0} max={43200} defaultValue={environment ? Math.round(environment.waitSeconds / 60) : 0} className="w-40" />
        <Input label="Branches that may deploy" name="branches" placeholder="main, release/**" defaultValue={environment?.branches.join(", ") ?? ""} description="Leave empty to allow every branch." className="min-w-60 flex-1" />
      </div>
      <Checkbox name="approval" defaultChecked={environment?.requiresApproval ?? true} label="A person approves each deploy" />
      <div className="flex gap-2">
        <Button type="submit" variant={environment ? "secondary" : "primary"} loading={saving} disabled={!environment && !name}>
          {environment ? "Save environment" : "Create environment"}
        </Button>
      </div>
    </Form>
  );
}

export default function RepoCiSettings({ loaderData, actionData }: Route.ComponentProps) {
  const { name, secrets, environments, protectedBranches } = loaderData;
  const navigation = useNavigation();
  const savingPatterns = navigation.state === "submitting" && navigation.formData?.get("intent") === "protected-save";
  const [patterns, setPatterns] = useState(protectedBranches.join("\n"));
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <RepoSettingsTabs repo={name} current="ci" />
      {actionData?.error && <Banner variant="error" description={actionData.error} />}

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold">Secrets</h2>
          <p className="m-0 text-compact text-muted">
            A job gets a secret only when it names it under <code className="font-mono">secrets</code> in <code className="font-mono">.refs/ci.yml</code>. An environment secret wins over a repository secret, and a repository secret wins over an organization secret.
          </p>
        </div>
        <SecretTable secrets={secrets} environments={environments.map((environment) => environment.name)} empty="Add a token or key above. Runs that agents start never get secrets." />
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold">Environments</h2>
          <p className="m-0 text-compact text-muted">A job that names an environment runs only when its rules allow it. Its environment secrets need a person's approval or a push by a person to a protected branch.</p>
        </div>
        {environments.map((environment) => (
          <LayerCard key={environment.name}>
            <LayerCard.Secondary className="justify-between">
              <span className="font-mono">{environment.name}</span>
              <Form method="post">
                <input type="hidden" name="intent" value="environment-delete" />
                <input type="hidden" name="name" value={environment.name} />
                <Button type="submit" variant="ghost" size="sm" icon={<TrashIcon />}>
                  Delete
                </Button>
              </Form>
            </LayerCard.Secondary>
            <EnvironmentForm environment={environment} />
          </LayerCard>
        ))}
        <LayerCard>
          <LayerCard.Secondary>New environment</LayerCard.Secondary>
          {environments.length === 0 && <Empty size="sm" title="No environments" description="Create one, such as production, to hold deploys for approval." />}
          <EnvironmentForm environment={null} />
        </LayerCard>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-base font-semibold">Protected branches</h2>
          <p className="m-0 text-compact text-muted">A push by a person to one of these branches gets every secret, environment secrets too. Use * for one path segment and ** for many.</p>
        </div>
        <LayerCard className="p-4">
          <Form method="post" className="flex flex-col gap-4">
            <input type="hidden" name="intent" value="protected-save" />
            <InputArea label="Branch patterns, one per line" name="patterns" rows={3} value={patterns} onValueChange={setPatterns} className="font-mono" placeholder={"main\nrelease/**"} />
            <div>
              <Button type="submit" variant="secondary" icon={<ShieldCheckIcon />} disabled={patterns === protectedBranches.join("\n")} loading={savingPatterns}>
                Save protected branches
              </Button>
            </div>
          </Form>
        </LayerCard>
      </section>
    </div>
  );
}
