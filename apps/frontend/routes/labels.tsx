import { LABEL_COLORS, MAX_LABEL_NAME_LENGTH } from "@refs/backend/contract";
import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Dialog } from "@cloudflare/kumo/components/dialog";
import { Empty } from "@cloudflare/kumo/components/empty";
import { Input } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Select } from "@cloudflare/kumo/components/select";
import { PencilSimpleIcon, TagIcon, TrashIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import type { Route } from "./+types/labels";
import type { Label, LabelColor, LabelWithUsage } from "@refs/backend/contract";
import { AppShell, PageHeader } from "../components/shell";
import { LabelBadge } from "@refs/design-system";
import { failed, formText, found, signedIn } from "../lib/session";

const COLOR_NAMES: Record<LabelColor, string> = { blue: "Blue", green: "Green", orange: "Orange", purple: "Purple", red: "Red", teal: "Teal", neutral: "Grey" };

export const meta: Route.MetaFunction = () => [{ title: "Labels · refs" }];

export async function loader({ context }: Route.LoaderArgs) {
  const labels = await signedIn(context).labels();
  return { labels: await labels.list() };
}

export async function action({ request, context }: Route.ActionArgs) {
  const labels = await signedIn(context).labels();
  const form = await request.formData();
  const intent = formText(form, "intent");

  if (intent === "delete") {
    await found(labels.delete(formText(form, "id")));
    return { intent, error: null };
  }

  const input = { name: formText(form, "name"), color: formText(form, "color") as LabelColor, description: formText(form, "description") };
  const outcome = await found(intent === "update" ? labels.update(formText(form, "id"), input) : labels.create(input));
  if (!outcome.ok) return failed(outcome.problem, { intent });
  return { intent, error: null };
}

function LabelFields({ label, intent, submit, onDone }: { label?: Label; intent: "create" | "update"; submit: string; onDone?: () => void }) {
  const fetcher = useFetcher<typeof action>();
  const [name, setName] = useState(label?.name ?? "");
  const [color, setColor] = useState<LabelColor>(label?.color ?? "blue");
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data || fetcher.data.error) return;
    if (intent === "create") {
      setName("");
      setRound((value) => value + 1);
    }
    onDone?.();
  }, [fetcher.state, fetcher.data]);

  return (
    <fetcher.Form key={round} method="post" className="flex flex-col gap-4">
      <input type="hidden" name="intent" value={intent} />
      {label && <input type="hidden" name="id" value={label.id} />}
      <div className="flex min-h-7 items-center gap-2 text-sm text-kumo-subtle">
        Preview <LabelBadge label={{ name: name || "Label preview", color }} />
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_10rem]">
        <Input label="Name" name="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_LABEL_NAME_LENGTH} required />
        <Input label="Description" name="description" defaultValue={label?.description} maxLength={200} />
        <Select label="Color" name="color" value={color} onValueChange={(value) => setColor(value as LabelColor)} items={Object.fromEntries(LABEL_COLORS.map((item) => [item, COLOR_NAMES[item]]))} />
      </div>
      {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
      <div className="flex justify-end gap-2">
        {onDone && (
          <Button type="button" variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" loading={fetcher.state !== "idle"}>
          {submit}
        </Button>
      </div>
    </fetcher.Form>
  );
}

function DeleteLabel({ label }: { label: Label }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={(props) => (
          <Button {...props} variant="ghost" size="sm" shape="square" aria-label={`Delete ${label.name}`}>
            <TrashIcon size={16} />
          </Button>
        )}
      />
      <Dialog size="sm" className="p-6">
        <Dialog.Title className="m-0 text-lg font-semibold">Delete {label.name}?</Dialog.Title>
        <Dialog.Description className="mt-2 mb-5 text-kumo-subtle">It's removed from every task. Past timeline entries keep its name.</Dialog.Description>
        <fetcher.Form method="post" className="flex justify-end gap-2">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="id" value={label.id} />
          <Dialog.Close render={(props) => <Button {...props} variant="secondary">Cancel</Button>} />
          <Button type="submit" variant="destructive" loading={fetcher.state !== "idle"}>
            Delete label
          </Button>
        </fetcher.Form>
      </Dialog>
    </Dialog.Root>
  );
}

function LabelRow({ label }: { label: LabelWithUsage }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li className="border-b border-kumo-hairline px-4 py-4 last:border-b-0">
        <LabelFields label={label} intent="update" submit="Save label" onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-kumo-hairline px-4 py-3 last:border-b-0 md:grid-cols-[14rem_minmax(0,1fr)_8rem_auto]">
      <span>
        <LabelBadge label={label} href={`/tasks?label=${encodeURIComponent(label.name)}`} />
      </span>
      <span className="hidden truncate text-sm text-kumo-subtle md:block">{label.description}</span>
      <Link to={`/tasks?label=${encodeURIComponent(label.name)}`} className="hidden text-sm text-kumo-subtle hover:text-kumo-link md:block">
        {label.openTasks} open {label.openTasks === 1 ? "task" : "tasks"}
      </Link>
      <span className="flex items-center gap-1">
        <Button variant="ghost" size="sm" shape="square" aria-label={`Edit ${label.name}`} onClick={() => setEditing(true)}>
          <PencilSimpleIcon size={16} />
        </Button>
        <DeleteLabel label={label} />
      </span>
    </li>
  );
}

export default function Labels({ loaderData }: Route.ComponentProps) {
  const { labels } = loaderData;
  return (
    <AppShell crumbs={[{ label: "Tasks", href: "/tasks" }]}>
      <PageHeader title="Labels" description="Group and filter tasks across every repository." />
      <div className="flex max-w-5xl flex-col gap-6">
        <LayerCard>
          <LayerCard.Secondary>New label</LayerCard.Secondary>
          <LayerCard.Primary className="p-4">
            <LabelFields intent="create" submit="Create label" />
          </LayerCard.Primary>
        </LayerCard>
        {labels.length === 0 ? (
          <Empty icon={<TagIcon size={40} className="text-kumo-subtle" />} title="No labels yet" description="Create labels like bug, feature or docs to organize tasks." />
        ) : (
          <LayerCard>
            <LayerCard.Secondary>
              {labels.length} {labels.length === 1 ? "label" : "labels"}
            </LayerCard.Secondary>
            <LayerCard.Primary className="gap-0 p-0">
              <ul className="m-0 list-none p-0">
                {labels.map((label) => (
                  <LabelRow key={label.id} label={label} />
                ))}
              </ul>
            </LayerCard.Primary>
          </LayerCard>
        )}
      </div>
    </AppShell>
  );
}
