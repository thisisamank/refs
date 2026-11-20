import { Banner, Button, Input, LayerCard, LinkButton } from "@refs/design-system";
import { Form, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/organization-new";
import { AppShell, PageHeader } from "../components/shell";
import { failed, formText, namespaceCookie, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "New organization · refs" }];

export function loader({ context }: Route.LoaderArgs) {
  signedIn(context);
  return null;
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const values = { slug: formText(form, "slug").toLowerCase(), name: formText(form, "name") };
  const outcome = await signedIn(context).createOrganization(values);
  if (!outcome.ok) return failed(outcome.problem, { values });
  throw redirect(`/${outcome.value.slug}`, { headers: { "Set-Cookie": namespaceCookie(outcome.value.slug) } });
}

export default function NewOrganization({ actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  const values = actionData?.values;
  return (
    <AppShell>
      <PageHeader title="New organization" description="An organization owns repositories that its members share. You become its owner." />
      <Form key={JSON.stringify(actionData ?? null)} method="post" className="flex max-w-xl flex-col gap-5">
        {actionData?.error && <Banner variant="error" description={actionData.error} />}
        <LayerCard className="flex flex-col gap-4 p-5">
          <Input
            label="Organization name"
            name="slug"
            defaultValue={values?.slug}
            maxLength={39}
            pattern="[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?"
            description="Its URL: repositories live at /name/repo. Usernames and organizations share these names."
            required
            autoFocus
          />
          <Input label="Display name" name="name" defaultValue={values?.name} maxLength={64} description="Optional. Shown in the header instead of the URL name." />
        </LayerCard>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" loading={submitting}>
            Create organization
          </Button>
          <LinkButton href="/" variant="secondary">
            Cancel
          </LinkButton>
        </div>
      </Form>
    </AppShell>
  );
}
