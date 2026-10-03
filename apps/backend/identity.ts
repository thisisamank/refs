import { SESSION_COOKIE, accessTokenUser, now, sessionUser, type User } from "./auth.ts";
import type { Actor, Person } from "./contract/actor.ts";

export function toPerson(user: User): Person {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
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

export type Resolved = { actor: Actor; badCredentials: boolean };

/** Session cookies identify browsers; access tokens identify Git clients and API callers. */
export async function resolveActor(db: D1Database, ctx: ExecutionContext, request: Request): Promise<Resolved> {
  const secret = bearerSecret(request);
  if (secret) {
    const user = await accessTokenUser(db, secret);
    if (!user) return { actor: { kind: "anonymous" }, badCredentials: true };
    ctx.waitUntil(db.prepare("UPDATE access_tokens SET last_used_at = ? WHERE id = ?").bind(now(), user.token_id).run());
    return { actor: { kind: "human", person: toPerson(user), via: "token" }, badCredentials: false };
  }
  const session = readCookie(request, SESSION_COOKIE);
  const user = session ? await sessionUser(db, session) : null;
  return { actor: user ? { kind: "human", person: toPerson(user), via: "session" } : { kind: "anonymous" }, badCredentials: false };
}
