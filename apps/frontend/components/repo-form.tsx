import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Radio } from "@cloudflare/kumo/components/radio";
import { Form, useNavigation } from "react-router";
import type { Visibility } from "@refs/backend/contract";

export interface RepoFormValues {
  name?: string;
  description?: string;
  visibility?: Visibility;
  importUrl?: string;
}

export function readRepoForm(form: FormData): { name: string; description: string; visibility: Visibility } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  return { name: text("name"), description: text("description"), visibility: text("visibility") === "public" ? "public" : "private" };
}

export function VisibilityField({ defaultValue }: { defaultValue: Visibility }) {
  return (
    <Radio.Group legend="Visibility" name="visibility" defaultValue={defaultValue} appearance="card">
      <Radio.Item value="private" label="Private" description="Only members of this organization can see and clone it." />
      <Radio.Item value="public" label="Public" description="Anyone with the link can see and clone it. Only members can push." />
    </Radio.Group>
  );
}

export function RepoForm({ submit, error, values, allowImport }: { submit: string; error?: string; values?: RepoFormValues; allowImport?: boolean }) {
  const submitting = useNavigation().state === "submitting";
  return (
    <Form key={JSON.stringify({ error, values })} method="post" className="flex max-w-2xl flex-col gap-6">
      {error && <Banner variant="error" description={error} />}
      <LayerCard className="flex flex-col gap-5 p-6">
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
      </LayerCard>
      <div>
        <Button type="submit" variant="primary" loading={submitting}>
          {submit}
        </Button>
      </div>
    </Form>
  );
}
