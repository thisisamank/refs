import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Table } from "@cloudflare/kumo/components/table";
import { Form, useNavigation } from "react-router";
import type { Route } from "./+types/admin-waitlist";
import { Avatar, formatDate } from "@refs/design-system";
import { AppShell, PageHeader } from "../components/shell";
import { failed, formText, found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Waitlist · refs" }];

export async function loader({ context }: Route.LoaderArgs) {
  const waitlist = await found(signedIn(context).waitlist());
  return { people: await waitlist.list() };
}

export async function action({ request, context }: Route.ActionArgs) {
  const waitlist = await found(signedIn(context).waitlist());
  const outcome = await waitlist.approve(formText(await request.formData(), "id"));
  return outcome.ok ? { error: null } : failed(outcome.problem, {});
}

export default function AdminWaitlist({ loaderData, actionData }: Route.ComponentProps) {
  const navigation = useNavigation();
  const approving = navigation.state === "submitting" ? navigation.formData?.get("id") : null;
  const { people } = loaderData;
  return (
    <AppShell crumbs={[{ label: "Waitlist", href: "/admin/waitlist" }]}>
      <PageHeader title="Waitlist" />
      <div className="flex max-w-4xl flex-col gap-6">
        {actionData?.error && <Banner variant="error" description={actionData.error} />}
        {people.length === 0 ? (
          <p className="m-0 text-kumo-subtle">Nobody is waiting.</p>
        ) : (
          <LayerCard className="p-0">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>Person</Table.Head>
                  <Table.Head>Handle</Table.Head>
                  <Table.Head>Joined</Table.Head>
                  <Table.Head />
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {people.map((person) => (
                  <Table.Row key={person.id}>
                    <Table.Cell>
                      <span className="flex items-center gap-3">
                        <Avatar name={person.name} size="base" />
                        <span className="flex flex-col">
                          <span className="font-medium">{person.name}</span>
                          <span className="text-sm text-kumo-subtle">{person.email}</span>
                        </span>
                      </span>
                    </Table.Cell>
                    <Table.Cell className="font-mono">{person.handle}</Table.Cell>
                    <Table.Cell className="text-kumo-subtle">{formatDate(person.joinedAt)}</Table.Cell>
                    <Table.Cell className="text-right">
                      <Form method="post" className="inline-flex">
                        <input type="hidden" name="id" value={person.id} />
                        <Button type="submit" variant="primary" size="sm" loading={approving === person.id}>
                          Approve
                        </Button>
                      </Form>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </LayerCard>
        )}
      </div>
    </AppShell>
  );
}
