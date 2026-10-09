interface AnalyticsConfig {
  readonly POSTHOG_ENABLED?: string;
  readonly POSTHOG_PROJECT_TOKEN?: string;
  readonly POSTHOG_HOST?: string;
}

type AccountEvent =
  | { readonly name: "account.signed_up"; readonly userId: string; readonly entryPath: "waitlist" | "admin" }
  | { readonly name: "account.approved"; readonly userId: string; readonly approvalPath: "waitlist" | "admin" }
  | { readonly name: "account.signed_in"; readonly userId: string };

const HOSTS = new Set(["https://us.i.posthog.com", "https://eu.i.posthog.com"]);

export function captureAccountEvent(config: AnalyticsConfig, ctx: Pick<ExecutionContext, "waitUntil">, event: AccountEvent): void {
  const host = config.POSTHOG_HOST;
  if (config.POSTHOG_ENABLED !== "true" || !config.POSTHOG_PROJECT_TOKEN || !host || !HOSTS.has(host) || !event.userId) return;

  const properties = {
    schema_version: 1,
    subject_kind: "human",
    is_user_activity: event.name !== "account.approved",
    $geoip_disable: true,
    ...(event.name === "account.signed_up" ? { entry_path: event.entryPath } : {}),
    ...(event.name === "account.approved" ? { approval_path: event.approvalPath } : {}),
  };
  const payload = {
    api_key: config.POSTHOG_PROJECT_TOKEN,
    distinct_id: `human:${event.userId}`,
    event: event.name,
    uuid: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    properties,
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
      redirect: "error",
    });
    if (!response.ok) console.warn("posthog_delivery_failed", { status: response.status });
    await response.body?.cancel();
  } catch {
    console.warn("posthog_delivery_failed", { reason: "transport" });
  }
}
