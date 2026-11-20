import { EMAIL_PATTERN, now, randomToken, sha256 } from "../auth.ts";
import type { Role } from "../contract/actor.ts";
import type { Labels, LabelInput, Members } from "../contract/handles.ts";
import type { Invitation, Label, Member } from "../contract/views.ts";
import * as mail from "../mail.ts";
import { recordEvent } from "../events.ts";
import { refsErrorCode } from "../contract/errors.ts";
import { conflict, invalid, ok, problem, raise } from "../outcomes.ts";
import { Policy } from "../policy.ts";
import { type Namespace } from "../repos.ts";
import * as tasks from "../tasks.ts";
import type { Deps } from "./context.ts";

const INVITE_TTL_SECONDS = 60 * 60 * 24 * 7;

const ROLE_ORDER = "CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END";

export function openLabels(db: D1Database, policy: Policy, namespaceId: string): Labels {
  const manage = () => {
    if (!policy.canManageLabels()) raise("not_found", "You can't manage labels.");
  };
  const values = (input: LabelInput) => ({ name: input.name.trim(), color: input.color, description: input.description.trim() });
  const byId = (id: string) => db.prepare("SELECT id, name, color, description FROM labels WHERE id = ? AND namespace_id = ?").bind(id, namespaceId).first<Label>();

  return {
    list: () => tasks.listLabels(db, namespaceId),

    async create(input) {
      manage();
      const label = values(input);
      const labelProblem = tasks.labelError(label);
      if (labelProblem) return invalid(labelProblem);
      const id = crypto.randomUUID();
      try {
        await db.prepare("INSERT INTO labels (id, namespace_id, name, color, description, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, namespaceId, label.name, label.color, label.description, now()).run();
      } catch {
        return problem("conflict", `A label named "${label.name}" already exists.`, "name");
      }
      return ok({ id, ...label });
    },

    async update(id, input) {
      manage();
      const label = values(input);
      const labelProblem = tasks.labelError(label);
      if (labelProblem) return invalid(labelProblem);
      try {
        const result = await db.prepare("UPDATE labels SET name = ?, color = ?, description = ? WHERE id = ? AND namespace_id = ?").bind(label.name, label.color, label.description, id, namespaceId).run();
        if (!result.meta.changes) raise("not_found", "No such label.");
      } catch (error) {
        if (refsErrorCode(error)) throw error;
        return problem("conflict", `A label named "${label.name}" already exists.`, "name");
      }
      return ok((await byId(id))!);
    },

    async delete(id) {
      manage();
      await db.prepare("DELETE FROM labels WHERE id = ? AND namespace_id = ?").bind(id, namespaceId).run();
      return ok();
    },
  };
}

export function openMembers(deps: Deps, policy: Policy, namespace: Namespace): Members {
  const db = deps.env.DB;
  const roles = policy.invitableRoles();

  return {
    invitableRoles: roles,

    async list() {
      const { results } = await db
        .prepare(`SELECT u.id, u.name, u.email, m.role, m.created_at AS joinedAt FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.namespace_id = ? ORDER BY ${ROLE_ORDER}, u.name COLLATE NOCASE`)
        .bind(namespace.id)
        .all<Member>();
      return results;
    },

    async invitations() {
      const at = now();
      const { results } = await db
        .prepare(
          "SELECT i.id, i.email, i.role, i.expires_at AS expiresAt, i.inviter_id AS inviterId, u.name AS inviterName FROM invitations i JOIN users u ON u.id = i.inviter_id WHERE i.namespace_id = ? AND i.status = 'pending' ORDER BY i.created_at DESC",
        )
        .bind(namespace.id)
        .all<{ id: string; email: string; role: Role; expiresAt: number; inviterId: string; inviterName: string }>();
      return results.map(({ inviterId, inviterName, ...row }): Invitation => ({ ...row, invitedBy: { id: inviterId, name: inviterName }, expired: row.expiresAt <= at }));
    },

    async invite(input) {
      const invitee = input.invitee.trim().toLowerCase();
      const email = invitee.includes("@") ? invitee : await db.prepare("SELECT email FROM users WHERE handle = ? AND status = 'active'").bind(invitee).first<string>("email");
      if (!email) return invalid(`No one has the username "${invitee}".`, "invitee");
      if (!EMAIL_PATTERN.test(email)) return invalid("Enter a valid email address or username.", "invitee");
      if (!roles.includes(input.role)) return invalid("You can't invite someone with that role.", "role");

      const at = now();
      const existing = await db
        .prepare(
          "SELECT EXISTS (SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE u.email = ?1 AND m.namespace_id = ?3) AS member, EXISTS (SELECT 1 FROM invitations WHERE email = ?1 AND namespace_id = ?3 AND status = 'pending' AND expires_at > ?2) AS invited",
        )
        .bind(email, at, namespace.id)
        .first<{ member: number; invited: number }>();
      if (existing?.member) return problem("conflict", `${email} is already a member.`, "email");
      if (existing?.invited) return problem("conflict", `${email} already has a pending invitation. Revoke it to send a new one.`, "email");

      const token = randomToken();
      const id = crypto.randomUUID();
      const inviter = policy.person!;
      await db.batch([
        db.prepare("INSERT INTO invitations (id, namespace_id, email, role, token_hash, expires_at, inviter_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, namespace.id, email, input.role, await sha256(token), at + INVITE_TTL_SECONDS, inviter.id, at),
        recordEvent(db, policy.actor, "org", "member.invited", { email, role: input.role }, at),
      ]);
      const invitation: Invitation = { id, email, role: input.role, invitedBy: { id: inviter.id, name: inviter.name }, expiresAt: at + INVITE_TTL_SECONDS, expired: false };
      const link = `${deps.origin}/invite/${token}`;
      mail.send(deps.env, deps.ctx, mail.invited(email, namespace.name, inviter.name, link));
      return ok({ invitation, link });
    },

    async revokeInvitation(id) {
      const revoked = await db
        .prepare("UPDATE invitations SET status = 'revoked' WHERE id = ? AND namespace_id = ? AND status = 'pending' AND role IN (SELECT value FROM json_each(?)) RETURNING email")
        .bind(id, namespace.id, JSON.stringify(roles))
        .first<string>("email");
      if (revoked) await recordEvent(db, policy.actor, "org", "invitation.revoked", { email: revoked }, now()).run();
      return ok();
    },
  };
}
