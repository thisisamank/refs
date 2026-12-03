import { AgentAvatar, Banner, Button, ClipboardText, Empty, Input, Table } from "@refs/design-system";
import { LayerCard } from "@refs/design-system";
import { KeyIcon, PlugsConnectedIcon } from "@refs/design-system/icons";
import { Form, useNavigation } from "react-router";
import type { Route } from "./+types/tokens";
import { AppShell, useShowMembers, useShowSecrets } from "../components/shell";
import { SettingsHeader } from "@refs/design-system";
import { formatDate } from "@refs/design-system";
import { failed, formText, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Access tokens · refs" }];

export async function loader({ context }: Route.LoaderArgs) {
  const me = await signedIn(context).me();
  const [tokens, grants] = await Promise.all([me.tokens(), me.agentGrants()]);
  return { tokens, grants };
}

export async function action({ request, context }: Route.ActionArgs) {
  const me = await signedIn(context).me();
  const form = await request.formData();

  switch (formText(form, "intent")) {
    case "revoke":
    case "disconnect": {
      const id = formText(form, "id");
      const outcome = formText(form, "intent") === "revoke" ? await me.revokeToken(id) : await me.revokeAgentGrant(id);
      return outcome.ok ? { created: null, error: null } : failed(outcome.problem, { created: null });
    }
    case "create": {
      const outcome = await me.createToken(formText(form, "name"));
      if (!outcome.ok) return failed(outcome.problem, { created: null });
      return { created: { name: outcome.value.token.name, token: outcome.value.secret }, error: null };
    }
    default:
      return failed({ code: "invalid", message: "Unknown token action." }, { created: null });
  }
}

export default function Tokens({ loaderData, actionData }: Route.ComponentProps) {
  const showMembers = useShowMembers();
  const showSecrets = useShowSecrets();
  const navigation = useNavigation();
  const creating = navigation.state === "submitting" && navigation.formData?.get("intent") === "create";
  return (
    <AppShell>
      <SettingsHeader current="tokens" description="When Git asks for a password, paste a token. Any username works." showMembers={showMembers} showSecrets={showSecrets} />
      <div className="flex max-w-4xl flex-col gap-5">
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
        <LayerCard className="p-4">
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
          <LayerCard>
            <Empty size="sm" icon={<KeyIcon size={24} />} title="No access tokens" description="Generate one to clone and push over HTTPS." />
          </LayerCard>
        ) : (
          <LayerCard>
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
                    <Table.Cell className="text-muted">{formatDate(token.createdAt)}</Table.Cell>
                    <Table.Cell className="text-muted">{formatDate(token.lastUsedAt)}</Table.Cell>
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
      <h2 className="m-0 text-base font-semibold">Connected agents</h2>
      <p className="m-0 text-muted">Agent clients you signed in with OAuth, such as Claude Code or Codex. Disconnecting one signs it out and takes your agents offline.</p>
      {grants.length === 0 ? (
        <LayerCard>
          <Empty size="sm" icon={<PlugsConnectedIcon size={24} />} title="No agents connected" description="Sign in from Claude Code or Codex to connect one." />
        </LayerCard>
      ) : (
        <LayerCard>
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
                  <Table.Cell>
                    <span className="flex items-center gap-2.5 font-medium">
                      <AgentAvatar name={grant.client} size="base" />
                      {grant.client}
                    </span>
                  </Table.Cell>
                  <Table.Cell className="text-muted">{formatDate(grant.createdAt)}</Table.Cell>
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
