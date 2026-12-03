import type { CiSecret } from "@refs/backend/contract";
import { Button, Empty, Input, InputArea, LayerCard, Select, Table, formatDate } from "@refs/design-system";
import { KeyIcon } from "@refs/design-system/icons";
import { useState } from "react";
import { Form, useNavigation } from "react-router";

/** The secrets of one owner, and a form to add one. Values are write-only: the table shows names and nothing else. */
export function SecretTable({ secrets, environments, empty }: { secrets: readonly CiSecret[]; environments?: readonly string[]; empty: string }) {
  const navigation = useNavigation();
  const saving = navigation.state === "submitting" && navigation.formData?.get("intent") === "secret-set";
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <LayerCard className="p-4">
        <Form key={navigation.state === "idle" ? secrets.length : "saving"} method="post" className="flex flex-col gap-4" autoComplete="off">
          <input type="hidden" name="intent" value="secret-set" />
          <div className="flex flex-wrap items-start gap-3">
            <Input label="Name" name="name" placeholder="NPM_TOKEN" value={name} onChange={(event) => setName(event.target.value.toUpperCase())} className="font-mono" required />
            {environments && <Select label="Scope" name="environment" defaultValue="" items={{ "": "Repository", ...Object.fromEntries(environments.map((environment) => [environment, `Environment: ${environment}`])) }} className="w-56" />}
          </div>
          <InputArea label="Value" name="value" rows={3} value={value} onValueChange={setValue} className="font-mono" description="refs stores it sealed. Nobody can read it back, and it is masked in logs." required />
          <div>
            <Button type="submit" variant="primary" loading={saving} disabled={!name || !value}>
              Save secret
            </Button>
          </div>
        </Form>
      </LayerCard>
      <LayerCard>
        {secrets.length === 0 ? (
          <Empty size="sm" icon={<KeyIcon size={32} />} title="No secrets" description={empty} />
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>Name</Table.Head>
                {environments && <Table.Head>Scope</Table.Head>}
                <Table.Head>Updated</Table.Head>
                <Table.Head />
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {secrets.map((secret) => (
                <Table.Row key={`${secret.environment ?? ""}/${secret.name}`}>
                  <Table.Cell className="font-mono text-xs">{secret.name}</Table.Cell>
                  {environments && <Table.Cell className="text-muted">{secret.environment ?? "Repository"}</Table.Cell>}
                  <Table.Cell className="text-muted">
                    {formatDate(secret.updatedAt)} by {secret.updatedBy}
                  </Table.Cell>
                  <Table.Cell className="text-right">
                    <Form method="post" className="inline-flex">
                      <input type="hidden" name="intent" value="secret-delete" />
                      <input type="hidden" name="name" value={secret.name} />
                      <input type="hidden" name="environment" value={secret.environment ?? ""} />
                      <Button type="submit" variant="secondary-destructive" size="sm">
                        Delete
                      </Button>
                    </Form>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </LayerCard>
    </div>
  );
}
