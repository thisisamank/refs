import { now } from "./auth.ts";
import type { Actor } from "./contract/actor.ts";
import type { PermissionRequest } from "./contract/views.ts";
import { recordEvent, repoStream } from "./events.ts";

/** How long a tool approval waits for its human before it expires as a denial. */
export const APPROVAL_WAIT_SECONDS = 10 * 60;

/** Where a tool approval ended up: a human's answer, the agent taking it back, or no answer in time. */
export type Verdict = "allow" | "deny" | "withdrawn" | "expired";

/** Expires this repository's approvals that waited past their window, and says when the next pending one runs out. */
export async function expirePermissions(db: D1Database, repoId: string, at: number): Promise<{ expired: { session_id: string; request_id: string }[]; next: number | null }> {
  const [expired, pending] = await db.batch<{ session_id: string; request_id: string } | { created_at: number | null }>([
    db.prepare("UPDATE permission_requests SET behavior = 'expired', decided_at = ? WHERE repo_id = ? AND decided_at IS NULL AND created_at <= ? RETURNING session_id, request_id").bind(at, repoId, at - APPROVAL_WAIT_SECONDS),
    db.prepare("SELECT min(created_at) AS created_at FROM permission_requests WHERE repo_id = ? AND decided_at IS NULL").bind(repoId),
  ]);
  const oldest = (pending.results[0] as { created_at: number | null } | undefined)?.created_at ?? null;
  return { expired: expired.results as { session_id: string; request_id: string }[], next: oldest === null ? null : oldest + APPROVAL_WAIT_SECONDS };
}

/** Pending tool approvals the agent's human can answer from the portal: recent, unanswered, from live sessions. With `branch`, only those from sessions on that branch. */
export async function pendingPermissions(db: D1Database, repoId: string, viewerId: string, branch?: string): Promise<PermissionRequest[]> {
  const { results } = await db
    .prepare(
      `SELECT p.session_id AS session, p.request_id, p.tool, p.description, p.preview, p.created_at, s.runtime, s.user_id, coalesce(s.parent_session, s.id) AS shown, coalesce(s.branch, (SELECT g.branch FROM agent_sessions g WHERE g.id = s.parent_session)) AS branch, u.name AS person
       FROM permission_requests p JOIN agent_sessions s ON s.id = p.session_id JOIN users u ON u.id = s.user_id
       WHERE p.repo_id = ? AND p.decided_at IS NULL AND p.created_at > ? AND s.ended_at IS NULL AND s.expires_at > ?
       ORDER BY p.created_at, p.rowid`,
    )
    .bind(repoId, now() - APPROVAL_WAIT_SECONDS, now())
    .all<{ session: string; request_id: string; tool: string; description: string; preview: string; created_at: number; branch: string | null; runtime: string; user_id: string; shown: string; person: string }>();
  return results
    .filter((row) => branch === undefined || row.branch === branch)
    .map((row) => ({
      session: row.session,
      agent: `${row.runtime} · ${row.person} · ${row.shown.slice(0, 4)}`,
      requestId: row.request_id,
      tool: row.tool,
      description: row.description,
      preview: row.preview,
      at: row.created_at,
      canDecide: row.user_id === viewerId,
    }));
}

/** The agent's own human answers a pending tool approval; `refs_approve`, waiting on it, hands the verdict back to Claude Code. */
export async function decidePermission(db: D1Database, actor: Actor, repoId: string, session: string, requestId: string, behavior: "allow" | "deny"): Promise<boolean> {
  if (actor.kind !== "human") return false;
  const at = now();
  const { meta } = await db
    .prepare(
      `UPDATE permission_requests SET behavior = ?, decided_at = ? WHERE session_id = ? AND request_id = ? AND repo_id = ? AND decided_at IS NULL AND created_at > ?
         AND EXISTS (SELECT 1 FROM agent_sessions s WHERE s.id = permission_requests.session_id AND s.user_id = ? AND s.ended_at IS NULL AND s.expires_at > ?)`,
    )
    .bind(behavior, at, session, requestId, repoId, at - APPROVAL_WAIT_SECONDS, actor.person.id, at)
    .run();
  if (!meta.changes) return false;
  await recordEvent(db, actor, repoStream(repoId), "agent.permission_decided", { session, request_id: requestId, behavior }, at).run();
  return true;
}
