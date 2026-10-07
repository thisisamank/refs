import { MIN_PASSWORD_LENGTH } from "@refs/backend/contract";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { refsErrorCode, type PendingInvitation } from "@refs/backend/contract";
import { Form, data, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/invite";
import { AuthPage } from "../components/shell";
import { failed, formText, found, gate, namespaceCookie, refs, sessionCookie } from "../lib/session";

async function pending(context: Route.LoaderArgs["context"], token: string): Promise<PendingInvitation | null> {
  return gate(context)
    .invitation(token)
    .catch((error) => {
      if (refsErrorCode(error) === "not_found") return null;
      throw error;
    });
}

export const meta: Route.MetaFunction = () => [{ title: "Join · refs" }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const invite = await pending(context, params.token);
  const viewer = refs(context).viewer.person;
  return data(
    { org: invite?.org.name ?? "refs", email: invite?.email ?? null, existingAccount: invite?.existingAccount ?? false, viewer: viewer && { name: viewer.name, email: viewer.email }, token: params.token },
    { status: invite ? 200 : 404 },
  );
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const invite = await pending(context, params.token);
  if (!invite) return data({ error: "This invitation is no longer valid.", name: "", handle: "" }, { status: 404 });

  const form = await request.formData();
  if (formText(form, "intent") === "join") {
    const joined = await found(refs(context).acceptInvitation(params.token));
    if (!joined.ok) return failed(joined.problem, { name: "", handle: "" });
    throw redirect(`/${joined.value.slug}`, { headers: { "Set-Cookie": namespaceCookie(joined.value.slug) } });
  }
  const name = formText(form, "name");
  const handle = formText(form, "handle").toLowerCase();
  const outcome = await invite.accept({ name, handle, password: String(form.get("password") ?? "") });
  if (!outcome.ok) return failed(outcome.problem, { name, handle });
  throw redirect("/", { headers: { "Set-Cookie": sessionCookie(outcome.value) } });
}

export default function Invite({ loaderData, actionData }: Route.ComponentProps) {
  const submitting = useNavigation().state === "submitting";
  if (!loaderData.email) {
    return (
      <AuthPage subtitle={`Join ${loaderData.org}`} error="This invitation is invalid, has expired, or was already used. Ask an admin for a new one.">
        <LinkButton href="/login" variant="primary" size="lg" className="w-full justify-center">
          Go to sign in
        </LinkButton>
      </AuthPage>
    );
  }
  if (loaderData.viewer) {
    const matches = loaderData.viewer.email.toLowerCase() === loaderData.email.toLowerCase();
    return (
      <AuthPage subtitle={`You've been invited to join ${loaderData.org}.`} error={actionData?.error}>
        {matches ? (
          <Form method="post" className="flex flex-col gap-5">
            <input type="hidden" name="intent" value="join" />
            <p className="m-0">
              Join as <strong>{loaderData.viewer.name}</strong> ({loaderData.viewer.email}).
            </p>
            <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={submitting}>
              Join {loaderData.org}
            </Button>
          </Form>
        ) : (
          <p className="m-0 text-pretty">
            This invitation is for {loaderData.email}, and you're signed in as {loaderData.viewer.email}. Sign out, then sign in as {loaderData.email} to accept it.
          </p>
        )}
      </AuthPage>
    );
  }
  if (loaderData.existingAccount) {
    return (
      <AuthPage subtitle={`You've been invited to join ${loaderData.org}.`}>
        <p className="m-0 text-pretty">{loaderData.email} already has an account. Sign in to accept the invitation.</p>
        <LinkButton href={`/login?next=${encodeURIComponent(`/invite/${loaderData.token}`)}`} variant="primary" size="lg" className="mt-5 w-full justify-center">
          Sign in to accept
        </LinkButton>
      </AuthPage>
    );
  }
  return (
    <AuthPage subtitle={`You've been invited to join ${loaderData.org}.`} error={actionData?.error}>
      <Form key={JSON.stringify(actionData ?? null)} method="post" className="flex flex-col gap-5">
        <Input label="Email" name="email" type="email" value={loaderData.email} readOnly disabled />
        <Input label="Your name" name="name" defaultValue={actionData?.name} maxLength={64} required autoFocus />
        <Input
          label="Username"
          name="handle"
          defaultValue={actionData?.handle}
          maxLength={39}
          pattern="[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?"
          autoComplete="username"
          description="Your personal namespace: your own repositories live at /username/repo."
          required
        />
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
          Join {loaderData.org}
        </Button>
      </Form>
    </AuthPage>
  );
}
