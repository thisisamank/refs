import { taskBranch } from "@refs/protocol";
import { AGENT_TOKEN_PREFIX, SESSION_COOKIE, accessTokenUser, agentSession, now, sessionUser, type AgentSessionRow, type User } from "./auth.ts";
import type { Actor, Person } from "./contract/actor.ts";

export function toPerson(user: User): Person {
  return { id: user.id, name: user.name, email: user.email };
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}

export function bearerSecret(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;
  if (!header?.startsWith("Basic ")) return null;
  try {
    const decoded = atob(header.slice(6));
    return decoded.slice(decoded.indexOf(":") + 1) || null;
  } catch {
    return null;
  }
}

/** A session token reads its repository as its human, and writes only its current task's branch. An idle session writes nothing. */
export function agentActor(session: AgentSessionRow): Actor {
  return {
    kind: "agent",
    agent: { id: session.id, name: session.runtime, runtime: session.runtime },
    onBehalfOf: { id: session.user_id, name: session.name, email: session.email },
    sessionId: session.id,
    grant: {
      repos: [{ name: session.repo_name, access: "write", branches: session.task_number === null ? [] : [taskBranch(session.task_number)] }],
      tasks: session.task_number === null ? [] : [{ repo: session.repo_name, number: session.task_number }],
      org: "none",
      expiresAt: session.expires_at,
    },
  };
}

export type Resolved = { actor: Actor; badCredentials: boolean };

/** Session cookies identify browsers; access tokens identify Git clients and API callers. */
export async function resolveActor(db: D1Database, ctx: ExecutionContext, request: Request): Promise<Resolved> {
  const secret = bearerSecret(request);
  if (secret?.startsWith(AGENT_TOKEN_PREFIX)) {
    const session = await agentSession(db, secret);
    return session ? { actor: agentActor(session), badCredentials: false } : { actor: { kind: "anonymous" }, badCredentials: true };
  }
  if (secret) {
    const user = await accessTokenUser(db, secret);
    if (!user) return { actor: { kind: "anonymous" }, badCredentials: true };
    ctx.waitUntil(db.prepare("UPDATE access_tokens SET last_used_at = ?1 WHERE id = ?2 AND (last_used_at IS NULL OR last_used_at < ?1 - 60)").bind(now(), user.token_id).run());
    return { actor: { kind: "human", person: toPerson(user), via: "token" }, badCredentials: false };
  }
  const session = readCookie(request, SESSION_COOKIE);
  const user = session ? await sessionUser(db, session) : null;
  return { actor: user ? { kind: "human", person: toPerson(user), via: "session" } : { kind: "anonymous" }, badCredentials: false };
}
