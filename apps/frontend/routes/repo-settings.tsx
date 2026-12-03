import { MAX_DESCRIPTION_LENGTH, type CiEnvironment } from "@refs/backend/contract";
import { Banner, Button, Checkbox, Dialog, Empty, Input, InputArea, LayerCard, Tabs } from "@refs/design-system";
import { ShieldCheckIcon, TrashIcon } from "@refs/design-system/icons";
import { useState } from "react";
import { Form, data, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/repo-settings";

import { VisibilityField } from "../components/repo-form";
import { SecretTable } from "../components/secret-table";
import { failed, formText, found, refs, fullName } from "../lib/session";

async function settingsFor(context: Route.LoaderArgs["context"], name: string) {
  const repo = await found(refs(context).repo(name));
  return { name: repo.summary.name, settings: await found(repo.settings()) };
}

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Settings · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const { name, settings } = await settingsFor(context, fullName(params));
  const [secrets, environments, protectedBranches] = await Promise.all([settings.ci.secrets(), settings.ci.environments(), settings.ci.protectedBranches()]);
  return { name, description: settings.description, visibility: settings.visibility, secrets, environments, protectedBranches };
}

function lines(text: string): string[] {
  return text.split(/[\n,]/).map((line) => line.trim()).filter(Boolean);
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { settings } = await settingsFor(context, fullName(params));
  const { ci } = settings;
  const form = await request.formData();
  const intent = formText(form, "intent");

  if (intent === "delete") {
    const outcome = await settings.delete(formText(form, "confirm"));
    if (!outcome.ok) return failed(outcome.problem, { intent, saved: false });
    throw redirect("/");
  }

  const environment = formText(form, "environment") || null;
  const outcome =
    intent === "update"
      ? await settings.update({ description: formText(form, "description"), visibility: formText(form, "visibility") === "public" ? "public" : "private" })
      : intent === "secret-set"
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
  return outcome.ok ? { intent, error: undefined, saved: true } : failed(outcome.problem, { intent, saved: false });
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
        <div className="min-w-60 flex-1">
          <Input label="Branches that may deploy" name="branches" placeholder="main, release/**" defaultValue={environment?.branches.join(", ") ?? ""} description="Leave empty to allow every branch." />
        </div>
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

function DeleteRepository({ name, error }: { name: string; error?: string }) {
  const [open, setOpen] = useState(Boolean(error));
  const [confirm, setConfirm] = useState("");
  const submitting = useNavigation().state === "submitting";
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={(props) => (
          <Button {...props} variant="secondary-destructive" icon={<TrashIcon />}>
            Delete repository…
          </Button>
        )}
      />
      <Dialog size="lg" className="p-0">
        <div className="px-6 py-4 shadow-[inset_0_-1px_0_var(--hairline)]">
          <Dialog.Title className="m-0 text-lg font-semibold">Delete {name}</Dialog.Title>
        </div>
        <Form method="post" className="flex flex-col gap-4 p-6">
          <input type="hidden" name="intent" value="delete" />
          <Dialog.Description className="m-0 text-muted">
            This permanently deletes <span className="font-medium text-ink">{name}</span>, its entire history and its tasks. It can't be undone.
          </Dialog.Description>
          {error && <Banner variant="error" description={error} />}
          <Input label={`Type "${name}" to confirm`} name="confirm" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" />
          <div className="flex justify-end gap-2">
            <Dialog.Close render={(props) => <Button {...props} variant="secondary">Cancel</Button>} />
            <Button type="submit" variant="destructive" disabled={confirm !== name} loading={submitting}>
              Delete repository
            </Button>
          </div>
        </Form>
      </Dialog>
    </Dialog.Root>
  );
}

export default function RepoSettings({ loaderData, actionData }: Route.ComponentProps) {
  const { name, secrets, environments, protectedBranches } = loaderData;
  const navigation = useNavigation();
  const submitting = navigation.state === "submitting";
  const savingUpdate = submitting && navigation.formData?.get("intent") === "update";
  const savingPatterns = submitting && navigation.formData?.get("intent") === "protected-save";
  const updateError = actionData?.intent === "update" ? actionData.error : undefined;
  const ciError = actionData?.intent !== "update" && actionData?.intent !== "delete" ? actionData?.error : undefined;
  const [description, setDescription] = useState(loaderData.description);
  const [visibility, setVisibility] = useState(loaderData.visibility);
  const [patterns, setPatterns] = useState(protectedBranches.join("\n"));
  const [ciTab, setCiTab] = useState<"secrets" | "environments">("secrets");
  const changed = description !== loaderData.description || visibility !== loaderData.visibility;
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-base font-semibold">General</h2>
        {updateError && <Banner variant="error" description={updateError} />}
        {actionData?.intent === "update" && actionData.saved && <Banner variant="success" description="Settings saved." />}
        <LayerCard className="p-5">
          <Form method="post" className="flex flex-col gap-5">
            <input type="hidden" name="intent" value="update" />
            <Input label="Description" name="description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={MAX_DESCRIPTION_LENGTH} />
            <VisibilityField defaultValue={loaderData.visibility} onChange={setVisibility} />
            <div>
              <Button type="submit" variant="primary" disabled={!changed} loading={savingUpdate}>
                Save changes
              </Button>
            </div>
          </Form>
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

      <section className="flex flex-col gap-3">
        <Tabs variant="segmented" className="self-start" value={ciTab} onValueChange={(value) => setCiTab(value as typeof ciTab)} tabs={[{ value: "secrets", label: "Secrets" }, { value: "environments", label: "Environments" }]} />
        {ciError && <Banner variant="error" description={ciError} />}
        {ciTab === "secrets" ? (
          <>
            <p className="m-0 text-compact text-muted">
              A job gets a secret only when it names it under <code className="font-mono">secrets</code> in <code className="font-mono">.refs/ci.yml</code>. An environment secret wins over a repository secret, and a repository secret wins over an organization secret.
            </p>
            <SecretTable secrets={secrets} environments={environments.map((environment) => environment.name)} empty="Add a token or key above. Runs that agents start never get secrets." />
          </>
        ) : (
          <>
            <p className="m-0 text-compact text-muted">A job that names an environment runs only when its rules allow it. Its environment secrets need a person's approval or a push by a person to a protected branch.</p>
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
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-base font-semibold text-danger">Danger zone</h2>
        <LayerCard className="flex-row flex-wrap items-center justify-between gap-4 p-5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--danger)_40%,transparent)]">
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Delete this repository</span>
            <span className="text-compact text-muted">Removes the repository, its history and its tasks permanently.</span>
          </div>
          <DeleteRepository name={name} error={actionData?.intent === "delete" ? actionData.error : undefined} />
        </LayerCard>
      </section>
    </div>
  );
}
