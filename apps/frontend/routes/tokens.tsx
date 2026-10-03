import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { ClipboardText } from "@cloudflare/kumo/components/clipboard-text";
import { Empty } from "@cloudflare/kumo/components/empty";
import { Input } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Table } from "@cloudflare/kumo/components/table";
import { KeyIcon } from "@phosphor-icons/react";
import { Form, useNavigation } from "react-router";
import type { Route } from "./+types/tokens";
import { AppShell, useShowMembers } from "../components/shell";
import { SettingsHeader } from "@refs/design-system";
import { formatDate } from "@refs/design-system";
import { failed, formText, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Access tokens · refs" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const me = await signedIn(context).me();
  const [tokens, grants] = await Promise.all([me.tokens(), me.agentGrants()]);
  return { tokens, grants, origin: new URL(request.url).origin };
}

export async function action({ request, context }: Route.ActionArgs) {
  const me = await signedIn(context).me();
  const form = await request.formData();

  if (formText(form, "intent") === "revoke") {
    await me.revokeToken(formText(form, "id"));
    return { created: null, error: null };
  }
  if (formText(form, "intent") === "disconnect") {
    await me.revokeAgentGrant(formText(form, "id"));
    return { created: null, error: null };
  }

  const outcome = await me.createToken(formText(form, "name"));
  if (!outcome.ok) return failed(outcome.problem, { created: null });
  return { created: { name: outcome.value.token.name, token: outcome.value.secret }, error: null };
}

export default function Tokens({ loaderData, actionData }: Route.ComponentProps) {
  const showMembers = useShowMembers();
  const navigation = useNavigation();
  const creating = navigation.state === "submitting" && navigation.formData?.get("intent") === "create";
  return (
    <AppShell>
      <SettingsHeader current="tokens" description="Access tokens let Git clone and push on your behalf." showMembers={showMembers} />
      <div className="flex max-w-4xl flex-col gap-6">
        <p className="m-0 text-kumo-subtle">
          Use a token as the password when Git asks for credentials, with any username. For example{" "}
          <code className="rounded bg-kumo-recessed px-1.5 py-0.5 font-mono text-sm">git clone {loaderData.origin}/&lt;repo&gt;.git</code>
        </p>
        {actionData?.error && <Banner variant="error" description={actionData.error} />}
        {actionData?.created && (
          <Banner
            title={`Copy your new "${actionData.created.name}" token now`}
            description={
              <>
                You won't be able to see it again.
                <span className="mt-2 block">
                  <ClipboardText text={actionData.created.token} size="base" />
                </span>
              </>
            }
          />
        )}
        <LayerCard className="p-5">
          <Form key={actionData?.created?.token ?? "form"} method="post" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="intent" value="create" />
            <div className="min-w-60 flex-1">
              <Input label="Token name" name="name" placeholder="For example, laptop" maxLength={64} required />
            </div>
            <Button type="submit" variant="primary" loading={creating}>
              Generate token
            </Button>
          </Form>
        </LayerCard>
        {loaderData.tokens.length === 0 ? (
          <Empty icon={<KeyIcon size={40} className="text-kumo-subtle" />} title="No access tokens" description="Generate one to clone and push over HTTPS." />
        ) : (
          <LayerCard className="p-0">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Name</Table.Head>
                  <Table.Head>Created</Table.Head>
                  <Table.Head>Last used</Table.Head>
                  <Table.Head />
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {loaderData.tokens.map((token) => (
                  <Table.Row key={token.id}>
                    <Table.Cell className="font-medium">{token.name}</Table.Cell>
                    <Table.Cell className="text-kumo-subtle">{formatDate(token.createdAt)}</Table.Cell>
                    <Table.Cell className="text-kumo-subtle">{formatDate(token.lastUsedAt)}</Table.Cell>
                    <Table.Cell className="text-right">
                      <Form method="post" className="inline-flex">
                        <input type="hidden" name="intent" value="revoke" />
                        <input type="hidden" name="id" value={token.id} />
                        <Button type="submit" variant="secondary-destructive" size="sm">
                          Revoke
                        </Button>
                      </Form>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </LayerCard>
        )}
        <ConnectedAgents grants={loaderData.grants} />
      </div>
    </AppShell>
  );
}

function ConnectedAgents({ grants }: { grants: Route.ComponentProps["loaderData"]["grants"] }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-lg font-semibold">Connected agents</h2>
      <p className="m-0 text-kumo-subtle">Agent clients you signed in with OAuth, such as Claude Code or Codex. Disconnecting one signs it out and takes your agents offline.</p>
      {grants.length === 0 ? (
        <p className="m-0 text-sm text-kumo-subtle">No agents are connected.</p>
      ) : (
        <LayerCard className="p-0">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>Client</Table.Head>
                <Table.Head>Connected</Table.Head>
                <Table.Head />
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {grants.map((grant) => (
                <Table.Row key={grant.id}>
                  <Table.Cell className="font-medium">{grant.client}</Table.Cell>
                  <Table.Cell className="text-kumo-subtle">{formatDate(grant.createdAt)}</Table.Cell>
                  <Table.Cell className="text-right">
                    <Form method="post" className="inline-flex">
                      <input type="hidden" name="intent" value="disconnect" />
                      <input type="hidden" name="id" value={grant.id} />
                      <Button type="submit" variant="secondary-destructive" size="sm">
                        Disconnect
                      </Button>
                    </Form>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </LayerCard>
      )}
    </section>
  );
}
