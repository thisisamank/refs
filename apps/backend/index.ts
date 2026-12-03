export { cliApi } from "./cli.ts";
export { RepoHub, UserHub, withHints } from "./hub.ts";
export { mcpApi } from "./mcp.ts";
export { consumePushes, processPush, reconcilePushes, type PushMessage } from "./pushes.ts";
export { agentProgressForCi, consumeAgentRuns, consumeDeadAgentRuns, startAgentForCi, type AgentRunMessage } from "./agent-runs.ts";
export { agentRepo } from "./handles/refs.ts";
import type { Backend } from "./contract/handles.ts";
import { readCookie, resolveActor } from "./identity.ts";
import { NAMESPACE_COOKIE } from "./contract/limits.ts";
import { Policy } from "./policy.ts";
import { memberNamespaces, namespaceBySlug, namespacePolicy } from "./repos.ts";
import { openAgentConsent } from "./oauth.ts";
import { serveApi } from "./sessions.ts";
import { openGate } from "./handles/gate.ts";
import { openRefs } from "./handles/refs.ts";
import { serveGit } from "./serve-git.ts";
import { serveLive } from "./serve-live.ts";

export function createBackend(env: Env, ctx: ExecutionContext): Backend {
  return {
    async refs(request, namespace) {
      const { actor } = await resolveActor(env.DB, ctx, request);
      const base = new Policy(actor, null);
      const mine = await memberNamespaces(env.DB, actor);
      const preferred = readCookie(request, NAMESPACE_COOKIE);
      const home = namespace ? await namespaceBySlug(env.DB, namespace) : (mine.find((candidate) => candidate.slug === preferred) ?? mine[0] ?? null);
      const policy = home ? await namespacePolicy(env.DB, base, home.id) : base;
      return openRefs({ env, ctx, origin: new URL(request.url).origin }, policy, home, mine);
    },
    gate: () => openGate(env, ctx),
    git: (request) => serveGit(env, ctx, request),
    api: (request) => serveApi(env, ctx, request),
    live: (request) => serveLive(env, ctx, request),
    agentConsent: (request) => openAgentConsent(env, ctx, request),
  };
}
