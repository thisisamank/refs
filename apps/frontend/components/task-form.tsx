import { Banner } from "@cloudflare/kumo/components/banner";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { Input, InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Select } from "@cloudflare/kumo/components/select";
import { TagIcon } from "@phosphor-icons/react";
import { LabelBadge, LabelPicker } from "@refs/design-system";
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, NONE, type Choice, type Label } from "@refs/backend/contract";
import { useState } from "react";
import { Form, useNavigation } from "react-router";

export interface TaskFormValues {
  title: string;
  body: string;
  repo: string;
  assignee: string;
}

function optionItems(options: readonly Choice[], empty?: string): Record<string, string> {
  return Object.fromEntries([...(empty ? [[NONE, empty]] : []), ...options.map((option) => [option.id, option.name])]);
}

export function TaskForm({
  values,
  repos,
  people,
  labels,
  initialLabels = [],
  error,
  cancelHref,
}: {
  values: TaskFormValues;
  repos: readonly Choice[];
  people: readonly Choice[];
  labels: readonly Label[];
  initialLabels?: string[];
  error?: string;
  cancelHref: string;
}) {
  const submitting = useNavigation().state === "submitting";
  const [selected, setSelected] = useState(initialLabels);
  const chosen = labels.filter((label) => selected.includes(label.id));
  return (
    <Form key={JSON.stringify({ values, error })} method="post" className="flex max-w-3xl flex-col gap-6">
      {error && <Banner variant="error" description={error} />}
      <LayerCard className="flex flex-col gap-5 p-6">
        <Input label="Title" name="title" defaultValue={values.title} maxLength={MAX_TITLE_LENGTH} required autoFocus />
        <InputArea label="Description" name="body" defaultValue={values.body} maxLength={MAX_BODY_LENGTH} rows={10} description="Markdown is supported." />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Repository" name="repo" defaultValue={values.repo || repos[0]?.id} items={optionItems(repos)} />
          <Select label="Assignee" name="assignee" defaultValue={values.assignee || NONE} items={optionItems(people, "Unassigned")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-base font-medium">Labels</span>
          <div className="flex flex-wrap items-center gap-2">
            {chosen.map((label) => (
              <LabelBadge key={label.id} label={label} />
            ))}
            <LabelPicker
              labels={labels}
              selected={selected}
              onToggle={(id, checked) => setSelected((previous) => (checked ? [...new Set([...previous, id])] : previous.filter((value) => value !== id)))}
              trigger={
                <Button type="button" variant="secondary" size="sm" icon={<TagIcon />}>
                  {chosen.length ? "Edit labels" : "Add labels"}
                </Button>
              }
            />
          </div>
          {selected.map((id) => (
            <input key={id} type="hidden" name="label" value={id} />
          ))}
        </div>
      </LayerCard>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" loading={submitting}>
          Create task
        </Button>
        <LinkButton variant="secondary" href={cancelHref}>
          Cancel
        </LinkButton>
      </div>
    </Form>
  );
}
