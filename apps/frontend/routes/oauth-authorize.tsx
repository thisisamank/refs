import { AgentAvatar, Avatar, Button } from "@refs/design-system";
import { data, Form, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/oauth-authorize";
import { refsErrorCode } from "@refs/backend/contract";
import { AuthPage } from "../components/shell";
import { requestContext } from "../context";
import { formText } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Connect an agent · refs" }];

export function headers({ loaderHeaders, actionHeaders }: Route.HeadersArgs) {
  return actionHeaders.has("set-cookie") ? actionHeaders : loaderHeaders;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const url = new URL(request.url);
  let step;
  try {
    step = await context.get(requestContext).backend.agentConsent(request).begin();
  } catch (error) {
    if (refsErrorCode(error) === "sign_in_required") throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
    throw error;
  }
  if (!step.ok) return data({ view: null, error: step.problem.message }, { status: 400 });
  if ("redirectTo" in step.value) throw redirect(step.value.redirectTo, { headers: step.value.headers });
  return data({ view: step.value.view, error: null }, { headers: step.value.headers });
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const consent = context.get(requestContext).backend.agentConsent(request);
  const handle = formText(form, "handle");
  const step = formText(form, "intent") === "allow" ? await consent.approve(handle) : await consent.deny(handle);
  if (!step.ok) return { error: step.problem.message };
  throw redirect(step.value.redirectTo, { headers: step.value.headers });
}

export default function Authorize({ loaderData, actionData }: Route.ComponentProps) {
  const navigation = useNavigation();
  const intent = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  const view = loaderData.view;
  const error = actionData?.error ?? loaderData.error ?? undefined;
  if (!view) return <AuthPage subtitle="Connect an agent" error={error ?? "This sign-in link is not valid. Start again from your agent."}>{null}</AuthPage>;
  return (
    <AuthPage subtitle="Connect an agent" error={error}>
      <Form method="post" className="flex flex-col gap-5">
        <input type="hidden" name="handle" value={view.handle} />
        <div className="flex items-center gap-3">
          <AgentAvatar name={view.client} size="base" />
          <p className="m-0 leading-snug">
            <span className="font-semibold">{view.client}</span> wants to act as{" "}
            <span className="inline-flex items-center gap-1 align-middle font-semibold"><Avatar name={view.person.name} />{view.person.name}</span> on refs.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <span className="caption text-faint">It will be able to</span>
          <ul className="m-0 flex list-none flex-col divide-y divide-hairline rounded-control bg-sunken p-0 text-compact shadow-[inset_0_0_0_1px_var(--hairline)]">
            <li className="px-3 py-2">Come online on repositories you can push to</li>
            <li className="px-3 py-2">Clone and read those repositories</li>
            <li className="px-3 py-2">Take a branch and push to it</li>
            {view.git ? <li className="px-3 py-2">Use Git as you on every repository you can reach</li> : null}
          </ul>
        </div>
        <p className="m-0 text-sm text-muted">
          You'll be sent back to <span className="font-mono">{view.redirectHost}</span>
          {view.loopback ? ", an app on this computer" : ""}. You can disconnect it any time under Access tokens.
        </p>
        <div className="flex gap-3">
          <Button type="submit" name="intent" value="allow" variant="primary" size="lg" className="flex-1 justify-center" loading={intent === "allow"}>
            Allow
          </Button>
          <Button type="submit" name="intent" value="deny" variant="secondary" size="lg" className="flex-1 justify-center" loading={intent === "deny"}>
            Deny
          </Button>
        </div>
      </Form>
    </AuthPage>
  );
}
