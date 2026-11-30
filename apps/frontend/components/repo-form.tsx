import { Banner, Button, Checkbox, Input, LayerCard, LinkButton, Radio, Select } from "@refs/design-system";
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

export function VisibilityField({ defaultValue, onChange }: { defaultValue: Visibility; onChange?: (value: Visibility) => void }) {
  return (
    <Radio.Group legend="Visibility" name="visibility" defaultValue={defaultValue} onValueChange={(value) => onChange?.(value === "public" ? "public" : "private")} appearance="card">
      <Radio.Item value="private" label="Private" description="Only members of this namespace can see and clone it." />
      <Radio.Item value="public" label="Public" description="Anyone with the link can see and clone it. Only members can push." />
    </Radio.Group>
  );
}

export function RepoForm({ submit, error, values, owners, allowImport }: { submit: string; error?: string; values?: RepoFormValues; owners: readonly NamespaceRef[]; allowImport?: boolean }) {
  const [setUp, setSetUp] = useState(values?.setUp ?? true);
  const submitting = useNavigation().state === "submitting";
  return (
    <Form key={JSON.stringify({ error, values })} method="post" className="flex max-w-xl flex-col gap-5">
      {error && <Banner variant="error" description={error} />}
      <LayerCard className="flex flex-col gap-4 p-5">
        <div className="grid grid-cols-[minmax(0,10rem)_auto_minmax(0,1fr)] items-start gap-2">
          <Select label="Owner" name="owner" defaultValue={values?.owner ?? owners[0]?.slug} items={Object.fromEntries(owners.map((owner) => [owner.slug, owner.slug]))} />
          <span aria-hidden className="mt-8 text-lg text-faint">/</span>
          <Input label="Repository name" name="name" defaultValue={values?.name} maxLength={100} pattern="[A-Za-z0-9][A-Za-z0-9._\-]*" description="Letters, numbers, '.', '-' and '_'." required autoFocus />
        </div>
        <Input label="Description" name="description" defaultValue={values?.description} maxLength={350} description="Optional." />
        <VisibilityField defaultValue={values?.visibility ?? "private"} />
        {allowImport && (
          <>
            <Checkbox checked={setUp} onCheckedChange={(checked) => setSetUp(checked === true)} label="Add AGENTS.md, CLAUDE.md and README.md so agents can start" />
            <input type="hidden" name="set_up" value={setUp ? "1" : ""} />
            <details open={Boolean(values?.importUrl)} className="group text-compact">
              <summary className="w-fit cursor-pointer text-muted select-none hover:text-ink">Import an existing repository instead</summary>
              <div className="mt-3">
                <Input label="Git URL" name="import_url" type="url" defaultValue={values?.importUrl} placeholder="https://github.com/owner/repo.git" description="A public repository over HTTPS. Its files replace the starter files." />
              </div>
            </details>
          </>
        )}
      </LayerCard>
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" loading={submitting}>
          {submit}
        </Button>
        <LinkButton href="/" variant="secondary">
          Cancel
        </LinkButton>
      </div>
    </Form>
  );
}
