import { LABEL_COLORS, MAX_LABEL_NAME_LENGTH } from "@refs/backend/contract";
import { Banner, Button, Dialog, Empty, Input, Select, Table } from "@refs/design-system";
import { LayerCard } from "@refs/design-system";
import { PencilSimpleIcon, TagIcon, TrashIcon } from "@refs/design-system/icons";
import { useState } from "react";
import { Link, useFetcher } from "react-router";
import type { Route } from "./+types/labels";
import type { Label, LabelColor, LabelInput, Labels, LabelWithUsage, Outcome } from "@refs/backend/contract";
import { AppShell, PageHeader } from "../components/shell";
import { LabelBadge } from "@refs/design-system";
import { failed, formText, found, signedIn } from "../lib/session";
import { useOnSuccess } from "../components/use-on-success";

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

  const input = { name: formText(form, "name"), color: formText(form, "color") as LabelColor, description: formText(form, "description") };
  const outcome = await found(labelAction(labels, intent, formText(form, "id"), input));
  if (!outcome.ok) return failed(outcome.problem, { intent });
  return { intent, error: null };
}

function labelAction(labels: Labels, intent: string, id: string, input: LabelInput): Promise<Outcome<unknown>> {
  switch (intent) {
    case "create":
      return labels.create(input);
    case "update":
      return labels.update(id, input);
    case "delete":
      return labels.delete(id);
    default:
      return Promise.resolve({ ok: false, problem: { code: "invalid", message: "Unknown label action." } });
  }
}

function LabelFields({ label, intent, submit, onDone }: { label?: Label; intent: "create" | "update"; submit: string; onDone?: () => void }) {
  const fetcher = useFetcher<typeof action>();
  const [name, setName] = useState(label?.name ?? "");
  const [color, setColor] = useState<LabelColor>(label?.color ?? "blue");
  const [round, setRound] = useState(0);
  useOnSuccess(fetcher, () => {
    if (intent === "create") {
      setName("");
      setRound((value) => value + 1);
    }
    onDone?.();
  });

  return (
    <fetcher.Form key={round} method="post" className="flex flex-col gap-4">
      <input type="hidden" name="intent" value={intent} />
      {label && <input type="hidden" name="id" value={label.id} />}
      <div className="flex min-h-7 items-center gap-2 text-compact text-muted">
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
          <Button {...props} variant="ghost" size="sm" shape="square" className="hit-area" aria-label={`Delete ${label.name}`}>
            <TrashIcon size={14} />
          </Button>
        )}
      />
      <Dialog size="sm" className="p-6">
        <Dialog.Title className="m-0 text-lg font-semibold">Delete {label.name}?</Dialog.Title>
        <Dialog.Description className="mt-2 mb-5 text-muted">It's removed from every task. Past timeline entries keep its name.</Dialog.Description>
        <fetcher.Form method="post" className="flex justify-end gap-2">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="id" value={label.id} />
          <Dialog.Close render={(props) => <Button {...props} variant="secondary">Cancel</Button>} />
          <Button type="submit" variant="primary" loading={fetcher.state !== "idle"}>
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
      <Table.Row>
        <Table.Cell colSpan={4} className="py-4">
          <LabelFields label={label} intent="update" submit="Save label" onDone={() => setEditing(false)} />
        </Table.Cell>
      </Table.Row>
    );
  }
  return (
    <Table.Row>
      <Table.Cell className="py-2">
        <LabelBadge label={label} href={`/tasks?label=${encodeURIComponent(label.name)}`} />
      </Table.Cell>
      <Table.Cell className="hidden max-w-0 truncate py-2 text-muted md:table-cell">{label.description}</Table.Cell>
      <Table.Cell className="py-2 whitespace-nowrap text-muted tabular-nums">
        <Link to={`/tasks?label=${encodeURIComponent(label.name)}`} className="hover:text-accent-text">
          {label.openTasks} open
        </Link>
      </Table.Cell>
      <Table.Cell className="py-2">
        <span className="flex items-center justify-end gap-3.5">
          <Button variant="ghost" size="sm" shape="square" className="hit-area" aria-label={`Edit ${label.name}`} onClick={() => setEditing(true)}>
            <PencilSimpleIcon size={14} />
          </Button>
          <DeleteLabel label={label} />
        </span>
      </Table.Cell>
    </Table.Row>
  );
}

export default function Labels({ loaderData }: Route.ComponentProps) {
  const { labels } = loaderData;
  return (
    <AppShell crumbs={[{ label: "Tasks", href: "/tasks" }]}>
      <PageHeader title="Labels" description="Group and filter tasks across every repository." />
      <div className="flex max-w-5xl flex-col gap-4">
        <LayerCard>
          <LayerCard.Secondary>New label</LayerCard.Secondary>
          <LayerCard.Primary className="p-4">
            <LabelFields intent="create" submit="Create label" />
          </LayerCard.Primary>
        </LayerCard>
        {labels.length === 0 ? (
          <Empty icon={<TagIcon size={40} />} title="No labels yet" description="Create labels like bug, feature or docs to organize tasks." />
        ) : (
          <LayerCard>
            <LayerCard.Secondary>
              <span className="tabular-nums">
                {labels.length} {labels.length === 1 ? "label" : "labels"}
              </span>
            </LayerCard.Secondary>
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="py-2">Label</Table.Head>
                  <Table.Head className="hidden py-2 md:table-cell">Description</Table.Head>
                  <Table.Head className="py-2">Tasks</Table.Head>
                  <Table.Head className="py-2">
                    <span className="sr-only">Actions</span>
                  </Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {labels.map((label) => (
                  <LabelRow key={label.id} label={label} />
                ))}
              </Table.Body>
            </Table>
          </LayerCard>
        )}
      </div>
    </AppShell>
  );
}
