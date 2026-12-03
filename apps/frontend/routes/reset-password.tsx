import { Button, Input } from "@refs/design-system";
import { MIN_PASSWORD_LENGTH } from "@refs/backend/contract";
import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/reset-password";
import { AuthPage } from "../components/shell";
import { failed, gate, sessionCookie } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Choose a new password · refs" }, { name: "referrer", content: "no-referrer" }];

export async function action({ request, params, context }: Route.ActionArgs) {
  const form = await request.formData();
  const outcome = await gate(context).resetPassword({ token: params.token, password: String(form.get("password") ?? "") });
  if (!outcome.ok) return failed(outcome.problem, {});
  throw redirect("/", { headers: { "Set-Cookie": sessionCookie(outcome.value) } });
}

export default function ResetPassword({ actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  return (
    <AuthPage subtitle="Choose a new password" error={actionData?.error}>
      <Form method="post" className="flex flex-col gap-4">
        <Input
          label="New password"
          name="password"
          type="password"
          size="lg"
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          description={`At least ${MIN_PASSWORD_LENGTH} characters. Your other sessions end.`}
          required
          autoFocus
        />
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={submitting}>
          Set password
        </Button>
        <p className="m-0 text-center text-sm text-muted">
          Link expired?{" "}
          <Link to="/forgot-password" className="text-accent-text">
            Send a new one
          </Link>
        </p>
      </Form>
    </AuthPage>
  );
}
