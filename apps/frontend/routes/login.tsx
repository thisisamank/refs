import { Button } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { Form, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { AuthPage } from "../components/shell";
import { failed, formText, gate, refs, sessionCookie } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Sign in · refs" }];

export function loader({ context }: Route.LoaderArgs) {
  const { viewer } = refs(context);
  if (viewer.person) throw redirect("/");
  return { org: viewer.org.name };
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const email = formText(form, "email");
  const outcome = await gate(context).signIn({ email, password: String(form.get("password") ?? ""), ip: request.headers.get("cf-connecting-ip") ?? "unknown" });
  if (!outcome.ok) return failed(outcome.problem, { email });
  throw redirect("/", { headers: { "Set-Cookie": sessionCookie(outcome.value) } });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  return (
    <AuthPage subtitle={`Sign in to ${loaderData.org}`} error={actionData?.error}>
      <Form key={JSON.stringify(actionData ?? null)} method="post" className="flex flex-col gap-5">
        <Input label="Email" name="email" type="email" defaultValue={actionData?.email} autoComplete="username" required autoFocus />
        <Input label="Password" name="password" type="password" autoComplete="current-password" required />
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={submitting}>
          Sign in
        </Button>
      </Form>
    </AuthPage>
  );
}
