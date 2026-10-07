import { MAX_DESCRIPTION_LENGTH } from "@refs/backend/contract";
import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Dialog } from "@cloudflare/kumo/components/dialog";
import { Input } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Form, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/repo-settings";

import { VisibilityField } from "../components/repo-form";
import { failed, formText, found, refs, fullName } from "../lib/session";

async function settingsFor(context: Route.LoaderArgs["context"], name: string) {
  const repo = await found(refs(context).repo(name));
  return { name: repo.summary.name, settings: await found(repo.settings()) };
}

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Settings · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const { name, settings } = await settingsFor(context, fullName(params));
  return { name, description: settings.description, visibility: settings.visibility };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const { settings } = await settingsFor(context, fullName(params));
  const form = await request.formData();

  if (formText(form, "intent") === "delete") {
    const outcome = await settings.delete(formText(form, "confirm"));
    if (!outcome.ok) return failed(outcome.problem, { intent: "delete", saved: false });
    throw redirect("/");
  }

  const outcome = await settings.update({ description: formText(form, "description"), visibility: formText(form, "visibility") === "public" ? "public" : "private" });
  if (!outcome.ok) return failed(outcome.problem, { intent: "update", saved: false });
  return { intent: "update", error: undefined, saved: true };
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
            Delete repository
          </Button>
        )}
      />
      <Dialog size="lg" className="p-0">
        <div className="border-b border-kumo-line px-6 py-4">
          <Dialog.Title className="m-0 text-lg font-semibold">Delete {name}</Dialog.Title>
        </div>
        <Form method="post" className="flex flex-col gap-4 p-6">
          <input type="hidden" name="intent" value="delete" />
          <Dialog.Description className="m-0 text-kumo-subtle">
            This permanently deletes <span className="font-medium text-kumo-default">{name}</span>, its entire history and its tasks. It can't be undone.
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
  const submitting = useNavigation().state === "submitting";
  const updateError = actionData?.intent === "update" ? actionData.error : undefined;
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-xl font-semibold">General</h2>
        {updateError && <Banner variant="error" description={updateError} />}
        {actionData?.saved && <Banner description="Settings saved." />}
        <LayerCard className="p-6">
          <Form method="post" className="flex flex-col gap-5">
            <input type="hidden" name="intent" value="update" />
            <Input label="Description" name="description" defaultValue={loaderData.description} maxLength={MAX_DESCRIPTION_LENGTH} />
            <VisibilityField defaultValue={loaderData.visibility} />
            <div>
              <Button type="submit" variant="primary" loading={submitting}>
                Save changes
              </Button>
            </div>
          </Form>
        </LayerCard>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-xl font-semibold">Danger zone</h2>
        <LayerCard className="flex flex-wrap items-center justify-between gap-4 p-6 ring-kumo-danger/40">
          <div className="flex flex-col gap-1">
            <span className="font-semibold">Delete this repository</span>
            <span className="text-sm text-kumo-subtle">Removes the repository, its history and its tasks permanently.</span>
          </div>
          <DeleteRepository name={loaderData.name} error={actionData?.intent === "delete" ? actionData.error : undefined} />
        </LayerCard>
      </section>
    </div>
  );
}
