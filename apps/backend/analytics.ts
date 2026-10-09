import type { Actor } from "./contract/actor.ts";
import type { Visibility } from "./contract/views.ts";

interface AnalyticsConfig {
  readonly POSTHOG_ENABLED?: string;
  readonly POSTHOG_PROJECT_TOKEN?: string;
  readonly POSTHOG_HOST?: string;
}

type AccountEvent =
  | { readonly name: "account.signed_up"; readonly userId: string; readonly entryPath: "waitlist" | "admin" }
  | { readonly name: "account.approved"; readonly userId: string; readonly approvalPath: "waitlist" | "admin" }
  | { readonly name: "account.signed_in"; readonly userId: string };

type RepositoryEvent = {
  readonly namespaceId: string;
  readonly namespaceKind: "user" | "org";
  readonly visibility: Visibility;
  readonly entryPath: "new_project" | "import" | "fork";
  readonly importUrl?: string;
} & (
  | { readonly name: "repo.created" | "repo.imported" | "repo.forked"; readonly repoId: string }
  | { readonly name: "repo.provision_failed"; readonly reason: "conflict" | "storage_unavailable" }
);

const HOSTS = new Set(["https://us.i.posthog.com", "https://eu.i.posthog.com"]);

export function captureAccountEvent(config: AnalyticsConfig, ctx: Pick<ExecutionContext, "waitUntil">, event: AccountEvent): void {
  const properties = {
    subject_kind: "human",
    is_user_activity: event.name !== "account.approved",
    ...(event.name === "account.signed_up" ? { entry_path: event.entryPath } : {}),
    ...(event.name === "account.approved" ? { approval_path: event.approvalPath } : {}),
  };
  if (!event.userId) return;
  capture(config, ctx, `human:${event.userId}`, event.name, properties);
}

export function captureRepositoryEvent(config: AnalyticsConfig, ctx: Pick<ExecutionContext, "waitUntil">, actor: Actor, event: RepositoryEvent): void {
  if (actor.kind === "anonymous") return;
  const properties = {
    actor_kind: actor.kind,
    subject_kind: actor.kind,
    is_user_activity: actor.kind === "human",
    auth_method: actor.kind === "human" ? actor.via : "agent",
    namespace_id: event.namespaceId,
    namespace_kind: event.namespaceKind,
    visibility: event.visibility,
    entry_path: event.entryPath,
    ...(event.entryPath === "import" ? { import_provider: importProvider(event.importUrl) } : {}),
    ...(event.name === "repo.provision_failed" ? { failure_reason: event.reason } : { repo_id: event.repoId }),
    ...(actor.kind === "agent" ? { owner_id: `human:${actor.onBehalfOf.id}`, $process_person_profile: false } : {}),
  };
  const identity = actor.kind === "human" ? `human:${actor.person.id}` : `agent:${actor.sessionId}`;
  capture(config, ctx, identity, event.name, properties);
}

function importProvider(url: string | undefined): "github" | "gitlab" | "bitbucket" | "other" {
  try {
    const hostname = new URL(url ?? "").hostname;
    if (hostname === "github.com") return "github";
    if (hostname === "gitlab.com") return "gitlab";
    if (hostname === "bitbucket.org") return "bitbucket";
  } catch {}
  return "other";
}

function capture(config: AnalyticsConfig, ctx: Pick<ExecutionContext, "waitUntil">, identity: string, name: AccountEvent["name"] | RepositoryEvent["name"], properties: object): void {
  const host = config.POSTHOG_HOST;
  if (config.POSTHOG_ENABLED !== "true" || !config.POSTHOG_PROJECT_TOKEN || !host || !HOSTS.has(host)) return;
  const payload = {
    api_key: config.POSTHOG_PROJECT_TOKEN,
    distinct_id: identity,
    event: name,
    uuid: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    properties: { schema_version: 1, $geoip_disable: true, ...properties },
  };

  ctx.waitUntil(deliver(`${host}/i/v0/e/`, payload));
}

async function deliver(url: string, payload: object): Promise<void> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
      redirect: "manual",
    });
    if (!response.ok) console.warn("posthog_delivery_failed", { status: response.status });
    await response.body?.cancel();
  } catch {
    console.warn("posthog_delivery_failed", { reason: "transport" });
  }
}
