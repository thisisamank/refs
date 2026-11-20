import { createAccessToken, now, sha256 } from "../auth.ts";
import type { Person } from "../contract/actor.ts";
import type { Me, Waitlist } from "../contract/handles.ts";
import type { WaitlistEntry } from "../contract/views.ts";
import * as mail from "../mail.ts";
import { captureAccountEvent } from "../analytics.ts";
import { conflict, invalid, ok, problem } from "../outcomes.ts";
import { activateUser } from "../repos.ts";
import { agentGrants, revokeAgentGrant } from "../oauth.ts";

export function openMe(env: Env, person: Person): Me {
  const db = env.DB;
  return {
    person,

    async tokens() {
      const { results } = await db
        .prepare("SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt FROM access_tokens WHERE user_id = ? ORDER BY created_at DESC")
        .bind(person.id)
        .all<{ id: string; name: string; createdAt: number; lastUsedAt: number | null }>();
      return results;
    },

    async createToken(name) {
      const text = name.trim();
      if (!text || text.length > 64) return invalid("Token name must be 1–64 characters.", "name");
      const secret = await createAccessToken(db, person.id, text);
      const token = (await db.prepare("SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt FROM access_tokens WHERE token_hash = ?").bind(await sha256(secret)).first<{ id: string; name: string; createdAt: number; lastUsedAt: number | null }>())!;
      return ok({ token, secret });
    },

    async revokeToken(id) {
      await db.prepare("DELETE FROM access_tokens WHERE id = ? AND user_id = ?").bind(id, person.id).run();
      return ok();
    },

    agentGrants: () => agentGrants(env, person.id),

    async revokeAgentGrant(id) {
      await revokeAgentGrant(env, person.id, id);
      await endGrantSessions(env.DB, person.id, id, now());
      return ok();
    },
  };
}

export function openWaitlist(env: Env, ctx: ExecutionContext): Waitlist {
  const db = env.DB;
  return {
    async list() {
      const { results } = await db
        .prepare("SELECT id, name, email, handle, created_at AS joinedAt FROM users WHERE status = 'waitlisted' ORDER BY created_at")
        .all<WaitlistEntry>();
      return results;
    },

    async approve(id) {
      try {
        const results = await db.batch(activateUser(db, id, now()));
        if (!results.at(-1)!.meta.changes) return problem("conflict", "This person is no longer on the waitlist.");
      } catch {
        return problem("conflict", "Someone already has this person's handle. Ask them to sign up again with another one.");
      }
      captureAccountEvent(env, ctx, { name: "account.approved", userId: id, approvalPath: "waitlist" });
      const person = await db.prepare("SELECT email, handle FROM users WHERE id = ?").bind(id).first<{ email: string; handle: string }>();
      if (person) mail.send(env, ctx, mail.approved(env.PUBLIC_ORIGIN, person.email, person.handle));
      return ok();
    },
  };
}

/**
 * Ends the live sessions an OAuth grant started, once the human revokes it, so their git tokens stop working too.
 * Sessions from before grants were recorded have no grant, and end with any revocation.
 */
export async function endGrantSessions(db: D1Database, userId: string, grantId: string, at: number): Promise<void> {
  await db.prepare("UPDATE agent_sessions SET status = 'finished', ended_at = ? WHERE user_id = ? AND (grant_id = ? OR grant_id IS NULL) AND ended_at IS NULL").bind(at, userId, grantId).run();
}
