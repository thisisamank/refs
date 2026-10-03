import { MIN_PASSWORD_LENGTH } from "@refs/backend/contract";
import { Button } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { Form, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/setup";
import { AuthPage } from "../components/shell";
import { failed, formText, gate, sessionCookie } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Set up · refs" }];

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const values = { org: formText(form, "org"), name: formText(form, "name"), email: formText(form, "email").toLowerCase() };
  const outcome = await gate(context).setup({ ...values, password: String(form.get("password") ?? "") });
  if (!outcome.ok) {
    if (outcome.problem.code === "conflict") throw redirect("/login");
    return failed(outcome.problem, { values });
  }
  throw redirect("/", { headers: { "Set-Cookie": sessionCookie(outcome.value) } });
}

export default function Setup({ actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  const values = actionData?.values;
  return (
    <AuthPage subtitle="Create your organization and the owner account." error={actionData?.error}>
      <Form key={JSON.stringify(actionData ?? null)} method="post" className="flex flex-col gap-5">
        <Input label="Organization name" name="org" defaultValue={values?.org} maxLength={64} required autoFocus />
        <Input label="Your name" name="name" defaultValue={values?.name} maxLength={64} required />
        <Input label="Email" name="email" type="email" defaultValue={values?.email} autoComplete="username" required />
        <Input
          label="Password"
          name="password"
          type="password"
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          description={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          required
        />
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={submitting}>
          Create organization
        </Button>
      </Form>
    </AuthPage>
  );
}
