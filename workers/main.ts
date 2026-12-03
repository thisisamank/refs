import { RouterContextProvider, createRequestHandler } from "react-router";
import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { agentProgressForCi, cliApi, consumePushes, consumeAgentRuns, consumeDeadAgentRuns, startAgentForCi, createBackend, mcpApi, reconcilePushes, withHints, type PushMessage, type AgentRunMessage } from "@refs/backend";

export { RepoHub, UserHub } from "@refs/backend";
export { JobRunner, JobSlots, RunHub } from "@refs/ci/runtime";
import { RunPipeline as CiRunPipeline, type JobSpec } from "@refs/ci/runtime";

/** The CI pipeline, with agent jobs wired to the hosted agents of the backend. */
export class RunPipeline extends CiRunPipeline {
  protected override startAgent(spec: JobSpec) {
    return startAgentForCi(this.env as unknown as Env, spec);
  }

  protected override agentProgress(session: string) {
    return agentProgressForCi(this.env as unknown as Env, session);
  }
}
import { requestContext } from "../apps/frontend/context";

const requestHandler = createRequestHandler(() => import("virtual:react-router/server-build"), import.meta.env.MODE);

function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
}

function nonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const app = {
  async fetch(request, env, ctx) {
    const backend = createBackend(env, ctx);
    const git = await backend.git(request);
    if (git) return git;
    const api = await backend.api(request);
    if (api) return api;
    const live = await backend.live(request);
    if (live) return live;

    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      const origin = request.headers.get("origin");
      if (origin && origin !== url.origin) return new Response("Cross-origin request blocked\n", { status: 403 });
    }

    const scriptNonce = nonce();
    const context = new RouterContextProvider();
    context.set(requestContext, { backend, nonce: scriptNonce });
    const response = await requestHandler(request, context);

    if (!response.headers.get("content-type")?.startsWith("text/html") || import.meta.env.DEV) return response;
    const secured = new Response(response.body, response);
    secured.headers.set("content-security-policy", contentSecurityPolicy(scriptNonce));
    secured.headers.set("x-content-type-options", "nosniff");
    return secured;
  },
} satisfies ExportedHandler<Env>;

const providers = new Map<string, OAuthProvider<Env>>();

function provider(origin: string): OAuthProvider<Env> {
  let found = providers.get(origin);
  if (!found) {
    found = new OAuthProvider<Env>({
      apiHandlers: { "/mcp": mcpApi, "/api/cli/": cliApi },
      defaultHandler: app,
      authorizeEndpoint: "/oauth/authorize",
      tokenEndpoint: "/oauth/token",
      clientRegistrationEndpoint: "/oauth/register",
      scopesSupported: ["agents", "git"],
      resourceMetadata: { resource: origin, resource_name: "refs" },
    });
    providers.set(origin, found);
  }
  return found;
}

export default {
  fetch: (request, env, ctx) => provider(new URL(request.url).origin).fetch(request, withHints(env, ctx), ctx),
  queue: (batch, env, ctx) =>
    batch.queue === "refs-agent-runs"
      ? consumeAgentRuns(batch as MessageBatch<AgentRunMessage>, withHints(env, ctx))
      : batch.queue === "refs-agent-runs-dlq"
        ? consumeDeadAgentRuns(batch as MessageBatch<AgentRunMessage>, withHints(env, ctx))
        : consumePushes(batch as MessageBatch<PushMessage>, withHints(env, ctx), ctx),
  scheduled: (_controller, env, ctx) => reconcilePushes(withHints(env, ctx)),
} satisfies ExportedHandler<Env, PushMessage | AgentRunMessage>;
