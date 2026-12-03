import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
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

/** A session token reads its repository as its human, and writes only its current branch. A session without one may claim a new branch by pushing it. */
export function agentActor(session: AgentSessionRow): Actor {
  return {
    kind: "agent",
    agent: { id: session.id, name: session.runtime, runtime: session.runtime },
    onBehalfOf: { id: session.user_id, name: session.name, email: session.email },
    sessionId: session.id,
    grant: {
      repos: [{ name: session.repo_name, access: "write", branches: session.branch === null ? [] : [session.branch] }],
      org: "none",
      expiresAt: session.expires_at,
    },
  };
}

export type Resolved = { actor: Actor; badCredentials: boolean };

/** The refs CLI's sign-in token, when its grant includes the `git` scope: the human, for Git only. */
async function cliUser(db: D1Database, oauth: OAuthHelpers, secret: string): Promise<User | null> {
  const token = await oauth.unwrapToken<{ userId?: string }>(secret).catch(() => null);
  if (!token?.grant.scope.includes("git") || !token.grant.props?.userId) return null;
  return db.prepare("SELECT id, name, email FROM users WHERE id = ?1 AND status = 'active'").bind(token.grant.props.userId).first<User>();
}

function markSeen(db: D1Database, ctx: ExecutionContext, userId: string): void {
  ctx.waitUntil(db.prepare("UPDATE users SET last_seen_at = ?1 WHERE id = ?2 AND (last_seen_at IS NULL OR last_seen_at < ?1 - 300)").bind(now(), userId).run());
}

/** Session cookies identify browsers; access tokens identify Git clients and API callers. With `oauth`, the refs CLI's sign-in token works too. */
export async function resolveActor(db: D1Database, ctx: ExecutionContext, request: Request, oauth?: OAuthHelpers): Promise<Resolved> {
  const secret = bearerSecret(request);
  if (oauth && secret?.split(":").length === 3) {
    const user = await cliUser(db, oauth, secret);
    return user ? { actor: { kind: "human", person: toPerson(user), via: "cli" }, badCredentials: false } : { actor: { kind: "anonymous" }, badCredentials: true };
  }
  if (secret?.startsWith(AGENT_TOKEN_PREFIX)) {
    const session = await agentSession(db, secret);
    return session ? { actor: agentActor(session), badCredentials: false } : { actor: { kind: "anonymous" }, badCredentials: true };
  }
  if (secret) {
    const user = await accessTokenUser(db, secret);
    if (!user) return { actor: { kind: "anonymous" }, badCredentials: true };
    ctx.waitUntil(db.prepare("UPDATE access_tokens SET last_used_at = ?1 WHERE id = ?2 AND (last_used_at IS NULL OR last_used_at < ?1 - 60)").bind(now(), user.token_id).run());
    markSeen(db, ctx, user.id);
    return { actor: { kind: "human", person: toPerson(user), via: "token" }, badCredentials: false };
  }
  const session = readCookie(request, SESSION_COOKIE);
  const user = session ? await sessionUser(db, session) : null;
  if (user) markSeen(db, ctx, user.id);
  return { actor: user ? { kind: "human", person: toPerson(user), via: "session" } : { kind: "anonymous" }, badCredentials: false };
}
