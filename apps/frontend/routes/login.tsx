import { Button, Input } from "@refs/design-system";
import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { AuthPage } from "../components/shell";
import { failed, formText, gate, refs, sessionCookie } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Sign in · refs" }];

function nextPath(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

export function loader({ request, context }: Route.LoaderArgs) {
  const { viewer } = refs(context);
  const next = nextPath(new URL(request.url).searchParams.get("next"));
  if (viewer.person) throw redirect(next);
  return { org: "refs", next };
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const email = formText(form, "email");
  const outcome = await gate(context).signIn({ email, password: String(form.get("password") ?? ""), ip: request.headers.get("cf-connecting-ip") ?? "unknown" });
  if (!outcome.ok) return failed(outcome.problem, { email });
  throw redirect(nextPath(formText(form, "next")), { headers: { "Set-Cookie": sessionCookie(outcome.value) } });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  return (
    <AuthPage subtitle={`Sign in to ${loaderData.org}`} error={actionData?.error}>
      <Form key={JSON.stringify(actionData ?? null)} method="post" className="flex flex-col gap-4">
        <input type="hidden" name="next" value={loaderData.next} />
        <Input label="Email" name="email" type="email" size="lg" defaultValue={actionData?.email} autoComplete="username" required autoFocus />
        <Input label="Password" name="password" type="password" size="lg" autoComplete="current-password" required />
        <Link to="/forgot-password" className="-mt-2 self-end text-sm text-accent-text">
          Forgot password?
        </Link>
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={submitting}>
          Sign in
        </Button>
        <p className="m-0 text-center text-sm text-muted">
          No account?{" "}
          <Link to="/signup" className="text-accent-text">
            Create one
          </Link>
        </p>
      </Form>
    </AuthPage>
  );
}
