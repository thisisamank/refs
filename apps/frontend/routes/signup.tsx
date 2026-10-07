import { MIN_PASSWORD_LENGTH } from "@refs/backend/contract";
import { Button } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { Form, Link, redirect, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/signup";
import { AuthPage } from "../components/shell";
import { failed, formText, gate, refs, sessionCookie } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Join the waitlist · refs" }];

export function loader({ context }: Route.LoaderArgs) {
  if (refs(context).viewer.person) throw redirect("/");
  return null;
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const values = { name: formText(form, "name"), handle: formText(form, "handle").toLowerCase(), email: formText(form, "email").toLowerCase() };
  const outcome = await gate(context).signUp({ ...values, password: String(form.get("password") ?? ""), ip: request.headers.get("cf-connecting-ip") ?? "unknown" });
  if (!outcome.ok) return failed(outcome.problem, { values, waitlisted: false });
  if (outcome.value.session) throw redirect(`/${values.handle}`, { headers: { "Set-Cookie": sessionCookie(outcome.value.session) } });
  return { values, waitlisted: true, error: undefined };
}

export default function Signup({ actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  const [search] = useSearchParams();
  if (actionData?.waitlisted) {
    return (
      <AuthPage subtitle="You're on the waitlist.">
        <p className="m-0 text-pretty">
          We saved <strong>{actionData.values.handle}</strong> for {actionData.values.email}. You can sign in once your account is approved.
        </p>
      </AuthPage>
    );
  }
  const values = actionData?.values;
  return (
    <AuthPage subtitle="Join the waitlist" error={actionData?.error}>
      <Form key={JSON.stringify(actionData ?? null)} method="post" className="flex flex-col gap-5">
        <Input label="Your name" name="name" defaultValue={values?.name} maxLength={64} autoComplete="name" required autoFocus />
        <Input
          label="Username"
          name="handle"
          defaultValue={values?.handle}
          maxLength={39}
          pattern="[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?"
          autoComplete="username"
          description="Your personal namespace: your repositories live at /username/repo."
          required
        />
        <Input label="Email" name="email" type="email" defaultValue={values?.email ?? search.get("email") ?? undefined} autoComplete="email" required />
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
          Join the waitlist
        </Button>
        <p className="m-0 text-center text-sm text-kumo-subtle">
          Already approved?{" "}
          <Link to="/login" className="text-kumo-link">
            Sign in
          </Link>
        </p>
      </Form>
    </AuthPage>
  );
}
