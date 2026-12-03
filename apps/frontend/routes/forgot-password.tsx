import { Button, Input } from "@refs/design-system";
import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/forgot-password";
import { AuthPage } from "../components/shell";
import { failed, formText, gate, refs } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Reset your password · refs" }];

export function loader({ context }: Route.LoaderArgs) {
  if (refs(context).viewer.person) throw redirect("/");
  return null;
}

export async function action({ request, context }: Route.ActionArgs) {
  const email = formText(await request.formData(), "email").toLowerCase();
  const outcome = await gate(context).requestPasswordReset({ email, ip: request.headers.get("cf-connecting-ip") ?? "unknown" });
  if (!outcome.ok) return failed(outcome.problem, { email, sent: false });
  return { email, sent: true, error: undefined };
}

export default function ForgotPassword({ actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  if (actionData?.sent) {
    return (
      <AuthPage subtitle="Check your email">
        <p className="m-0 text-pretty">
          If <strong>{actionData.email}</strong> has a refs account, a reset link is on its way. The link expires in 1 hour.
        </p>
        <Link to="/login" className="text-sm text-accent-text">
          Back to sign in
        </Link>
      </AuthPage>
    );
  }
  return (
    <AuthPage subtitle="Reset your password" error={actionData?.error}>
      <Form method="post" className="flex flex-col gap-4">
        <Input label="Email" name="email" type="email" size="lg" defaultValue={actionData?.email} autoComplete="username" description="Enter the email of your account. A reset link goes to it." required autoFocus />
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={submitting}>
          Send reset link
        </Button>
        <p className="m-0 text-center text-sm text-muted">
          Remember it?{" "}
          <Link to="/login" className="text-accent-text">
            Sign in
          </Link>
        </p>
      </Form>
    </AuthPage>
  );
}
