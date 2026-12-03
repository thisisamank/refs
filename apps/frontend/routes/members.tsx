import { Badge, Banner, Button, ClipboardText, Empty, Input, LayerCard, Select, Table } from "@refs/design-system";
import { Form, useNavigation } from "react-router";
import type { Route } from "./+types/members";
import type { Role } from "@refs/backend/contract";
import { Avatar } from "@refs/design-system";
import { SettingsHeader } from "@refs/design-system";
import { AppShell, useShowMembers, useShowSecrets } from "../components/shell";
import { formatDate } from "@refs/design-system";
import { failed, formText, found, signedIn } from "../lib/session";

const ROLE_LABELS: Record<Role, string> = { owner: "Owner", admin: "Admin", member: "Member" };

export const meta: Route.MetaFunction = () => [{ title: "Members · refs" }];

export async function loader({ context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const members = await found(refs.members());
  const [list, invitations] = await Promise.all([members.list(), members.invitations()]);
  return { userId: refs.viewer.person!.id, roles: [...members.invitableRoles], members: list, invitations };
}

export async function action({ request, context }: Route.ActionArgs) {
  const members = await found(signedIn(context).members());
  const form = await request.formData();

  switch (formText(form, "intent")) {
    case "revoke": {
      const outcome = await members.revokeInvitation(formText(form, "id"));
      return outcome.ok ? { error: null, invite: null } : failed(outcome.problem, { invite: null });
    }
    case "invite": {
      const outcome = await members.invite({ invitee: formText(form, "invitee"), role: formText(form, "role") as Role });
      if (!outcome.ok) return failed(outcome.problem, { invite: null });
      return { error: null, invite: { email: outcome.value.invitation.email, link: outcome.value.link } };
    }
    default:
      return failed({ code: "invalid", message: "Unknown member action." }, { invite: null });
  }
}

export default function Members({ loaderData, actionData }: Route.ComponentProps) {
  const showMembers = useShowMembers();
  const showSecrets = useShowSecrets();
  const navigation = useNavigation();
  const inviting = navigation.state === "submitting" && navigation.formData?.get("intent") === "invite";
  const { roles, members, invitations, userId } = loaderData;
  return (
    <AppShell>
      <SettingsHeader current="members" description="Invite people and see who belongs to this namespace." showMembers={showMembers} showSecrets={showSecrets} />
      <div className="flex max-w-4xl flex-col gap-6">
        {actionData?.error && <Banner variant="error" description={actionData.error} />}
        {actionData?.invite && (
          <Banner
            title={`Send this invitation link to ${actionData.invite.email}`}
            description={
              <>
                It works once, expires in 7 days, and won't be shown again.
                <span className="mt-2 block">
                  <ClipboardText text={actionData.invite.link} size="base" />
                </span>
              </>
            }
          />
        )}
        <LayerCard className="p-4">
          <Form key={actionData?.invite?.link ?? "invite"} method="post" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="intent" value="invite" />
            <div className="min-w-60 flex-1">
              <Input label="Email or username" name="invitee" placeholder="name@example.com or username" required />
            </div>
            <div className="w-40">
              <Select label="Role" name="role" defaultValue="member" items={Object.fromEntries(roles.map((role) => [role, ROLE_LABELS[role]]))} />
            </div>
            <Button type="submit" variant="primary" loading={inviting}>
              Send invitation
            </Button>
          </Form>
        </LayerCard>

        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-base font-semibold">Members</h2>
          <LayerCard>
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Person</Table.Head>
                  <Table.Head>Role</Table.Head>
                  <Table.Head className="text-right">Joined</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {members.map((member) => (
                  <Table.Row key={member.id}>
                    <Table.Cell>
                      <span className="flex items-center gap-3">
                        <Avatar name={member.name} size="base" />
                        <span className="flex flex-col">
                          <span className="font-medium">
                            {member.name} {member.id === userId && <span className="font-normal text-muted">(you)</span>}
                          </span>
                          <span className="text-xs text-muted">{member.email}</span>
                        </span>
                      </span>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant={member.role === "owner" ? "primary" : "secondary"}>{ROLE_LABELS[member.role]}</Badge>
                    </Table.Cell>
                    <Table.Cell className="text-right text-muted">{formatDate(member.joinedAt)}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </LayerCard>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-base font-semibold">Pending invitations</h2>
          {invitations.length === 0 ? (
            <LayerCard>
              <Empty size="sm" title="No pending invitations" description="Invite someone above. Their link shows here until they join." />
            </LayerCard>
          ) : (
            <LayerCard>
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>Email</Table.Head>
                    <Table.Head>Role</Table.Head>
                    <Table.Head>Invited by</Table.Head>
                    <Table.Head>Expires</Table.Head>
                    <Table.Head />
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {invitations.map((invite) => (
                    <Table.Row key={invite.id}>
                      <Table.Cell className="font-medium">{invite.email}</Table.Cell>
                      <Table.Cell>
                        <Badge variant="secondary">{ROLE_LABELS[invite.role]}</Badge>
                      </Table.Cell>
                      <Table.Cell className="text-muted">{invite.invitedBy.name}</Table.Cell>
                      <Table.Cell>{invite.expired ? <Badge variant="warning">Expired</Badge> : <span className="text-muted">{formatDate(invite.expiresAt)}</span>}</Table.Cell>
                      <Table.Cell className="text-right">
                        {roles.includes(invite.role) && (
                          <Form method="post" className="inline-flex">
                            <input type="hidden" name="intent" value="revoke" />
                            <input type="hidden" name="id" value={invite.id} />
                            <Button type="submit" variant="secondary-destructive" size="sm">
                              Revoke
                            </Button>
                          </Form>
                        )}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </LayerCard>
          )}
        </section>
      </div>
    </AppShell>
  );
}
