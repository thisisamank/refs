import { CONFIG_PATH } from "../config/parse-pipeline.ts";
import type { CiEnv } from "./ci-env.ts";
import { RunNotFound } from "./run-hub.ts";
import { approvalEvent } from "./run-pipeline.ts";
import { startRun, stopRun } from "./start-run.ts";

const RUN_PATH = /^\/runs\/([a-z0-9_-]{1,100})(\/logs|\/events|\/approve|\/cancel)?$/;

/**
 * The CI API, for operators until the push hook calls the ci Worker (D1). Every route needs the admin token, as a
 * Bearer header or a `token` query parameter so that `curl -N` and a browser can follow the event stream.
 */
export async function serveCi(request: Request, env: CiEnv): Promise<Response> {
  const url = new URL(request.url);
  if (!(await authorized(request, url, env.CI_ADMIN_TOKEN))) return json({ error: "Send the CI admin token." }, 401);
  try {
    if (url.pathname === "/runs" && request.method === "POST") return await manualRun(request, env);
    const match = RUN_PATH.exec(url.pathname);
    if (!match) return json({ error: "Not found." }, 404);
    const [, runId, action] = match;
    const hub = env.RUN_HUB.getByName(runId);
    if (!action && request.method === "GET") return json(await hub.status());
    if (action === "/logs" && request.method === "GET") return new Response(await hub.logs(url.searchParams.get("job")), { headers: { "content-type": "text/plain; charset=utf-8" } });
    if (action === "/events" && request.method === "GET") {
      await hub.status();
      return hub.fetch(new Request("https://run-hub/events"));
    }
    if (action === "/approve" && request.method === "POST") return await decide(request, env, runId);
    if (action === "/cancel" && request.method === "POST") return await cancel(env, runId);
    return json({ error: "Not found." }, 404);
  } catch (error) {
    if (error instanceof RunNotFound || (error instanceof Error && error.message === new RunNotFound().message)) return json({ error: "This run does not exist." }, 404);
    console.error("ci request failed", error);
    return json({ error: "The request failed. See the Worker logs." }, 500);
  }
}

async function manualRun(request: Request, env: CiEnv): Promise<Response> {
  const body = await readBody(request);
  const repo = typeof body.repo === "string" ? body.repo : null;
  const ref = typeof body.ref === "string" ? body.ref : null;
  if (!repo || !ref) return json({ error: "Send repo (the Artifacts repository name) and ref." }, 400);
  const sha = await resolveRef(env, repo, ref);
  if (!sha) return json({ error: `The ref ${ref} does not exist in ${repo}.` }, 404);
  const repoId = await env.DB.prepare("SELECT id FROM repos WHERE artifacts_name = ?").bind(repo).first<string>("id");
  const result = await startRun(env, { repoId, repo, sha, ref, source: { kind: "manual", canWrite: true }, actorId: null });
  switch (result.kind) {
    case "no_config":
      return json({ error: `The commit has no ${CONFIG_PATH}.` }, 404);
    case "invalid":
      return json({ error: `${CONFIG_PATH} has problems.`, problems: result.problems }, 422);
    case "not_triggered":
      return json({ error: result.reason }, 409);
    default:
      return json({ runId: result.runId, created: result.kind === "started", status: await env.RUN_HUB.getByName(result.runId).status(), links: runLinks(result.runId) }, result.kind === "started" ? 201 : 200);
  }
}

async function resolveRef(env: CiEnv, repo: string, ref: string): Promise<string | null> {
  using handle = await env.ARTIFACTS.get(repo);
  const [commit] = await handle.log({ ref, limit: 1 });
  return commit?.hash ?? null;
}

async function decide(request: Request, env: CiEnv, runId: string): Promise<Response> {
  const body = await readBody(request);
  const job = typeof body.job === "string" ? body.job : null;
  const decision = body.decision === "rejected" ? "rejected" : body.decision === "approved" ? "approved" : null;
  if (!job || !decision) return json({ error: "Send job and decision (approved or rejected)." }, 400);
  const hub = env.RUN_HUB.getByName(runId);
  if (!(await hub.awaitingApproval()).includes(job)) return json({ error: `${job} is not waiting for approval.` }, 409);
  await hub.decide(job, decision, "operator");
  const instance = await env.RUNS.get(runId);
  await instance.sendEvent({ type: approvalEvent(job), payload: { decision } });
  return json(await hub.status());
}

async function cancel(env: CiEnv, runId: string): Promise<Response> {
  const hub = env.RUN_HUB.getByName(runId);
  const live = await hub.cancel("An operator cancelled the run.");
  await stopRun(env, runId, live);
  return json(await hub.status());
}

function runLinks(runId: string) {
  return { status: `/runs/${runId}`, logs: `/runs/${runId}/logs`, events: `/runs/${runId}/events`, approve: `/runs/${runId}/approve`, cancel: `/runs/${runId}/cancel` };
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body) ? Object.fromEntries(Object.entries(body)) : {};
}

async function authorized(request: Request, url: URL, expected: string): Promise<boolean> {
  if (!expected) return false;
  const header = request.headers.get("authorization");
  const given = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : url.searchParams.get("token");
  if (!given) return false;
  const [a, b] = await Promise.all([given, expected].map((value) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
  return equalBytes(new Uint8Array(a), new Uint8Array(b));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
