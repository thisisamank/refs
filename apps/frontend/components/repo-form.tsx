import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Checkbox } from "@cloudflare/kumo/components/checkbox";
import { Input } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Radio } from "@cloudflare/kumo/components/radio";
import { Select } from "@cloudflare/kumo/components/select";
import { useState } from "react";
import { Form, useNavigation } from "react-router";
import type { NamespaceRef, Visibility } from "@refs/backend/contract";

export interface RepoFormValues {
  owner?: string;
  name?: string;
  description?: string;
  visibility?: Visibility;
  importUrl?: string;
  setUp?: boolean;
}

export function readRepoForm(form: FormData): { owner: string; name: string; description: string; visibility: Visibility } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  return { owner: text("owner"), name: text("name"), description: text("description"), visibility: text("visibility") === "public" ? "public" : "private" };
}

export function VisibilityField({ defaultValue }: { defaultValue: Visibility }) {
  return (
    <Radio.Group legend="Visibility" name="visibility" defaultValue={defaultValue} appearance="card">
      <Radio.Item value="private" label="Private" description="Only members of this namespace can see and clone it." />
      <Radio.Item value="public" label="Public" description="Anyone with the link can see and clone it. Only members can push." />
    </Radio.Group>
  );
}

export function RepoForm({ submit, error, values, owners, allowImport }: { submit: string; error?: string; values?: RepoFormValues; owners: readonly NamespaceRef[]; allowImport?: boolean }) {
  const [setUp, setSetUp] = useState(values?.setUp ?? true);
  const submitting = useNavigation().state === "submitting";
  return (
    <Form key={JSON.stringify({ error, values })} method="post" className="flex max-w-2xl flex-col gap-6">
      {error && <Banner variant="error" description={error} />}
      <LayerCard className="flex flex-col gap-5 p-6">
        <Select label="Owner" name="owner" defaultValue={values?.owner ?? owners[0]?.slug} items={Object.fromEntries(owners.map((owner) => [owner.slug, owner.slug]))} />
        <Input
          label="Repository name"
          name="name"
          defaultValue={values?.name}
          maxLength={100}
          pattern="[A-Za-z0-9][A-Za-z0-9._\-]*"
          description="Letters, numbers, '.', '-' and '_'."
          required
          autoFocus
        />
        <Input label="Description" name="description" defaultValue={values?.description} maxLength={350} />
        {allowImport && (
          <Input
            label="Import from URL"
            name="import_url"
            type="url"
            defaultValue={values?.importUrl}
            placeholder="https://github.com/owner/repo.git"
            description="Optional. Copies an existing public Git repository over HTTPS instead of starting empty."
          />
        )}
        <VisibilityField defaultValue={values?.visibility ?? "private"} />
        {allowImport && (
          <>
            <Checkbox checked={setUp} onCheckedChange={(checked) => setSetUp(checked === true)} label="Set up for agents: start with AGENTS.md, CLAUDE.md and README.md. Clear this to push an existing project. Ignored for imports." />
            <input type="hidden" name="set_up" value={setUp ? "1" : ""} />
          </>
        )}
      </LayerCard>
      <div>
        <Button type="submit" variant="primary" loading={submitting}>
          {submit}
        </Button>
      </div>
    </Form>
  );
}
