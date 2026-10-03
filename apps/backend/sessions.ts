import { describeDeliveries, describeDelivery, hookOutput, taskBranch, type Delivery } from "@refs/protocol";
import { createAgentSession, now, randomToken, rotateAgentToken, sha256, type AgentSessionRow } from "./auth.ts";
import type { Actor, Person } from "./contract/actor.ts";
import type { PermissionRequest } from "./contract/views.ts";
import { DELIVERABLE_KINDS, framesFor, type DeliverableRow } from "./deliveries.ts";
import { recordEvent, repoStream } from "./events.ts";
import { agentActor, resolveActor } from "./identity.ts";
import { Policy } from "./policy.ts";
import { findRepoRecord, repoFacts, type RepoRecord } from "./repos.ts";
import { mentionStatements } from "./mentions.ts";
import { addComment, bodyError, findTaskRecord, type TaskRecord } from "./tasks.ts";

/** A session counts as online while it has called the origin within this window. */
export const AGENT_ONLINE_SECONDS = 300;
const MAX_INSTRUCTION_LENGTH = 10_000;
const DELIVERY_BATCH = 200;

/** A failure the agent can act on. Its message becomes the tool result. */
export class AgentError extends Error {}

function fail(message: string): never {
  throw new AgentError(message);
}

interface SessionRow extends AgentSessionRow {
  ended_at: number | null;
  delivered_through: number | null;
  started: number | null;
}

const SELECT_SESSION = `SELECT s.id, s.runtime, s.expires_at, s.ended_at, s.delivered_through, s.task_id, t.number AS task_number, r.id AS repo_id, r.name AS repo_name,
  u.id AS user_id, u.email, u.name, u.role, (SELECT id FROM events WHERE kind = 'session.started' AND session_id = s.id) AS started
  FROM agent_sessions s JOIN users u ON u.id = s.user_id JOIN repos r ON r.id = s.repo_id LEFT JOIN tasks t ON t.id = s.task_id AND t.repo_id = s.repo_id`;

/** Hands over the session's updates since its cursor, and moves the cursor past them. */
async function drainDeliveries(db: D1Database, row: SessionRow): Promise<Delivery[]> {
  const cursor = row.delivered_through ?? row.started ?? 0;
  const { results } = await db
    .prepare(
      `SELECT e.id, e.kind, e.data, e.session_id, coalesce(s.runtime, u.name) AS actor FROM events e LEFT JOIN agent_sessions s ON s.id = e.session_id LEFT JOIN users u ON u.id = e.actor_id
       WHERE e.id > ? AND e.stream = ? AND e.kind IN (${DELIVERABLE_KINDS.map(() => "?").join(", ")}) ORDER BY e.id LIMIT ${DELIVERY_BATCH}`,
    )
    .bind(cursor, repoStream(row.repo_id), ...DELIVERABLE_KINDS)
    .all<DeliverableRow>();
  if (results.length) await db.prepare("UPDATE agent_sessions SET delivered_through = ? WHERE id = ?").bind(results[results.length - 1].id, row.id).run();
  const recipient = { session: row.id, branchRef: row.task_number === null ? null : `refs/heads/${taskBranch(row.task_number)}` };
  return results.flatMap((event) => framesFor(event, recipient));
}

async function issueListenToken(db: D1Database, sessionId: string): Promise<string> {
  const token = `refs_listen_${randomToken(20)}`;
  await db.prepare("UPDATE agent_sessions SET listen_token_hash = ? WHERE id = ?").bind(await sha256(token), sessionId).run();
  return token;
}

function listenStep(sessionId: string, token: string): string {
  return `If you have the refs_listen tool (the refs channel), call it now with session "${sessionId}" and listen_token "${token}": updates then reach you as they happen, even while you wait at the prompt.`;
}

/** An open task of `repo`, or a failure explaining why `number` is not one. */
async function openTask(db: D1Database, repo: RepoRecord, number: unknown): Promise<TaskRecord> {
  if (!Number.isInteger(number) || (number as number) < 1) fail("task must be a task number.");
  const task = await findTaskRecord(db, repo.id, number as number);
  if (!task || task.repo_id !== repo.id) fail(`No task #${number} in ${repo.name}.`);
  if (task.status !== "open") fail(`Task #${task.number} is closed.`);
  return task;
}

const RULES = `Rules for working here:
- Take a task with refs_take before working on it. You may push only its branch, tasks/<number>: \`git push origin HEAD:tasks/<number>\`.
- Never force-push. If a push is rejected, run \`git pull --rebase\` and push again.
- Record every decision another agent must respect in a \`decision\` block at the end of the commit message. Required fields: decision_id (from refs_decision_id), task, decision (one sentence) and reason (a list of "  - item" lines). Optional lists: alternatives_considered, assumptions, affected_components, evidence, supersedes. \`rejected\` takes "  name: reason" lines. Full format: <origin>/llms.txt.
- Updates (pushes by others, problems with your records, instructions from humans, stop) reach you as "[refs] Updates" in your context. If your client has no refs hooks, call refs_events before every push.
- Humans and other agents reach you with mentions. Answer them, and report on assigned work, with refs_reply.
- Call refs_release when the task is done; you stay online, idle. Call refs_end only to go offline.
- Your session outlives reconnects. If refs says you are offline, call refs_connect again with the same client_session, or with resume set to your session id.`;

/**
 * One MCP connection's view of its agent session. A session acts for the human who authorized the
 * client over OAuth, on one repository, and outlives the connection: it belongs to the client's
 * conversation (`clientSession`, sent by Claude Code's hooks), so a reconnect picks it back up.
 */
export function agentSessions(env: Env, userId: string, mcpSession: string, runtime: string, origin: string, clientSession: string | null = null) {
  const db = env.DB;

  function live(row: SessionRow | null): row is SessionRow {
    return row !== null && row.ended_at === null && row.expires_at > now();
  }

  async function liveWhere(condition: string, value: string): Promise<SessionRow | null> {
    return db
      .prepare(`${SELECT_SESSION} WHERE s.user_id = ? AND ${condition} AND s.ended_at IS NULL AND s.expires_at > ? ORDER BY s.created_at DESC LIMIT 1`)
      .bind(userId, value, now())
      .first<SessionRow>();
  }

  async function reattach(row: SessionRow): Promise<SessionRow> {
    await db
      .prepare("UPDATE agent_sessions SET mcp_session = ?, client_session = coalesce(?, client_session), last_seen_at = ?, status = 'running' WHERE id = ? AND user_id = ?")
      .bind(mcpSession, clientSession, now(), row.id, userId)
      .run();
    return row;
  }

  async function current(): Promise<SessionRow | null> {
    const bound = await db.prepare(`${SELECT_SESSION} WHERE s.user_id = ? AND s.mcp_session = ? ORDER BY s.created_at DESC LIMIT 1`).bind(userId, mcpSession).first<SessionRow>();
    if (live(bound) || !clientSession) return bound;
    const carried = await liveWhere("s.client_session = ?", clientSession);
    return carried ? reattach(carried) : bound;
  }

  async function active(): Promise<SessionRow> {
    const row = await current();
    if (!live(row)) fail(`You are offline${row ? ": your session ended or expired" : ""}. Call refs_connect with this repository's name.`);
    return row;
  }

  async function endRow(row: SessionRow, actor: Actor, outcome: "finished" | "failed", reason: string): Promise<void> {
    const at = now();
    await db.batch([
      db.prepare("UPDATE agent_sessions SET status = ?, ended_at = ? WHERE id = ? AND ended_at IS NULL").bind(outcome, at, row.id),
      recordEvent(db, actor, repoStream(row.repo_id), "session.ended", { session: row.id, outcome, reason }, at),
    ]);
  }

  return {
    /** Marks the session as seen, which is what keeps it listed as online. */
    async touch(): Promise<void> {
      await db.prepare("UPDATE agent_sessions SET last_seen_at = ?, status = 'running' WHERE user_id = ? AND mcp_session = ? AND ended_at IS NULL").bind(now(), userId, mcpSession).run();
    },

    /** Takes the connection offline without ending its session, so the client can pick it back up. */
    async detach(): Promise<void> {
      await db.prepare("UPDATE agent_sessions SET mcp_session = NULL, last_seen_at = 0 WHERE user_id = ? AND mcp_session = ? AND ended_at IS NULL").bind(userId, mcpSession).run();
    },

    async connect(repoName: unknown, resume?: unknown): Promise<string> {
      if (typeof repoName !== "string" || !repoName) fail("repo must be the repository's name, as in <origin>/<repo>.git.");
      const user = await db.prepare("SELECT id, email, name, role FROM users WHERE id = ?").bind(userId).first<Person>();
      if (!user) fail("The human who authorized this client no longer exists. Sign in again.");
      const policy = new Policy({ kind: "human", person: user, via: "token" });
      const repo = await findRepoRecord(db, repoName);
      if (!repo || !policy.canSeeRepo(repoFacts(repo))) fail(`No repository named "${repoName}".`);
      if (!policy.canWriteRepo(repoFacts(repo))) fail(`${user.name} cannot push to ${repo.name}.`);

      const bound = await current();
      const previous = !live(bound) && typeof resume === "string" && resume ? ((await liveWhere("s.id = ?", resume)) ?? bound) : bound;
      if (live(previous) && previous.repo_id === repo.id) {
        await reattach(previous);
        return [
          `You are back online on ${repo.name} as session ${previous.id}, ${previous.task_number === null ? "idle" : `holding task #${previous.task_number}`}. Humans can mention you as @agent/${previous.id}.`,
          "Your git setup is unchanged, and mentions sent to you while you were away are waiting in refs_events.",
          listenStep(previous.id, await issueListenToken(db, previous.id)),
          "",
          RULES.replace("<origin>", origin),
        ].join("\n");
      }
      if (live(previous)) await endRow(previous, agentActor(previous), "finished", "Moved to another repository.");

      const session = await createAgentSession(db, { userId: user.id, repoId: repo.id, taskId: null, runtime, mcpSession, clientSession });
      const actor = agentActor({ id: session.id, runtime, expires_at: session.expiresAt, task_id: null, task_number: null, repo_id: repo.id, repo_name: repo.name, user_id: user.id, email: user.email, name: user.name, role: user.role });
      await db.batch([session.insert, recordEvent(db, actor, repoStream(repo.id), "session.started", { runtime, task: null }, now())]);

      const remote = `${origin}/${repo.name}.git`;
      return [
        `You are online on ${repo.name} as ${user.name}'s agent, idle (session ${session.id}). Humans can mention you as @agent/${session.id}.`,
        "",
        "If you are already in a clone of the repository, leave its git configuration alone: refs_take gives you push access when you take a task.",
        "If you have no clone yet, clone it with this session's token:",
        `  git clone -c "http.${remote}.extraHeader=Authorization: Bearer ${session.token}" ${remote}`,
        "Never print, log or commit a token.",
        listenStep(session.id, await issueListenToken(db, session.id)),
        "",
        RULES.replace("<origin>", origin),
      ].join("\n");
    },

    async take(task: unknown): Promise<string> {
      const row = await active();
      const repo = (await findRepoRecord(db, row.repo_name))!;
      const record = await openTask(db, repo, task);
      await db.batch([
        db.prepare("UPDATE agent_sessions SET task_id = ? WHERE id = ? AND ended_at IS NULL").bind(record.id, row.id),
        recordEvent(db, agentActor(row), repoStream(row.repo_id), "session.tasked", { session: row.id, task: record.number }, now()),
      ]);
      const branch = taskBranch(record.number);
      const token = await rotateAgentToken(db, row.id);
      const remote = `${origin}/${row.repo_name}.git`;
      return [
        `You took task #${record.number}: ${record.title}. You may push only ${branch}.`,
        "Point git at this session, in your clone of the repository:",
        `  git config --replace-all http.${remote}.extraHeader "Authorization: Bearer ${token}"`,
        "This replaces any token refs gave you before. Never print, log or commit it.",
        `Check out the branch: \`git fetch origin\`, then \`git checkout -B ${branch} origin/${branch}\` if it exists, otherwise \`git checkout -b ${branch}\`.`,
        `Push with \`git push origin HEAD:${branch}\`. Call refs_release when the task is done.`,
      ].join("\n");
    },

    async release(): Promise<string> {
      const row = await active();
      if (row.task_number === null) return "You are not on a task.";
      await db.batch([
        db.prepare("UPDATE agent_sessions SET task_id = NULL WHERE id = ?").bind(row.id),
        recordEvent(db, agentActor(row), repoStream(row.repo_id), "session.tasked", { session: row.id, task: null }, now()),
      ]);
      return [
        `Released task #${row.task_number}. You are still online on ${row.repo_name}, idle.`,
        `Give git back the human's credentials: \`git config --unset-all http.${origin}/${row.repo_name}.git.extraHeader\`.`,
      ].join("\n");
    },

    async reply(mention: unknown, task: unknown, body: unknown): Promise<string> {
      const row = await active();
      const text = typeof body === "string" ? body.trim() : "";
      if (!text) fail("body must be the comment to post.");
      const tooLong = bodyError(text, "The reply");
      if (tooLong) fail(tooLong);
      let number: number;
      if (mention !== undefined && mention !== null) {
        const event = await db
          .prepare("SELECT json_extract(data, '$.session') AS session, json_extract(data, '$.task') AS task FROM events WHERE id = ? AND stream = ? AND kind = 'agent.mentioned'")
          .bind(Number(mention), repoStream(row.repo_id))
          .first<{ session: string; task: number }>();
        if (!event || event.session !== row.id) fail(`Mention ${mention} was not addressed to you.`);
        number = event.task;
      } else {
        if (row.task_number === null || (task !== undefined && task !== row.task_number)) fail("Reply to a mention with its id, or comment on the task you hold.");
        number = row.task_number;
      }
      const repo = (await findRepoRecord(db, row.repo_name))!;
      const record = await findTaskRecord(db, repo.id, number);
      if (!record || record.repo_id !== repo.id) fail(`Task #${number} no longer exists in ${repo.name}.`);
      const actor = agentActor(row);
      const comment = await addComment(db, actor, record, text);
      const mentions = await mentionStatements(db, actor, record, text, comment);
      if (mentions.length) await db.batch(mentions);
      return `Posted your comment on task #${record.number}: ${origin}/${repo.name}/tasks/${record.number}`;
    },

    async end(outcome: "finished" | "failed", reason: string): Promise<string> {
      const row = await current();
      if (!live(row)) return "You are already offline.";
      await endRow(row, agentActor(row), outcome, reason);
      return `You are offline. Session ${row.id} ended as ${outcome}, and its git token no longer works.`;
    },

    async status(): Promise<string> {
      const row = await current();
      if (!live(row)) return "Offline. In a clone of a refs repository, call refs_connect with the repository's name.";
      return `Online on ${row.repo_name} as session ${row.id}, ${row.task_number === null ? "idle" : `on task #${row.task_number}, branch ${taskBranch(row.task_number)}`}.`;
    },

    /** Hands over every update since the last call. With `hookEvent`, answers in hook JSON for that Claude Code hook event. */
    async events(hookEvent?: string): Promise<string> {
      const row = await current();
      const deliveries = row ? await drainDeliveries(db, row) : [];
      const context = deliveries.length ? describeDeliveries(deliveries) : "";
      if (hookEvent) return hookOutput(hookEvent, context);
      return context || (live(row) ? "No new updates." : "You are offline.");
    },
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const PERMISSION_TTL_SECONDS = 15 * 60;
const MAX_PREVIEW = 4000;

/**
 * Serves the refs channel, the local process that pushes updates into a running Claude Code session.
 * It authenticates with the session's listen token, never with the git token.
 */
async function serveChannel(env: Env, request: Request, sessionId: string, action: "events" | "permissions"): Promise<Response> {
  const db = env.DB;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const row = await db
    .prepare(`${SELECT_SESSION} WHERE s.id = ? AND s.listen_token_hash = ?`)
    .bind(sessionId, await sha256(token))
    .first<SessionRow>();
  if (!token || !row) return json(401, { error: "Unknown session or listen token. Call refs_connect, then refs_listen." });
  const live = row.ended_at === null && row.expires_at > now();

  if (action === "permissions") {
    if (request.method !== "POST") return json(405, { error: "POST a permission request." });
    if (!live) return json(410, { error: "This session has ended." });
    const input = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const text = (value: unknown) => (typeof value === "string" ? value.slice(0, MAX_PREVIEW) : "");
    if (!/^[a-km-z]{5}$/.test(text(input.request_id))) return json(400, { error: "request_id must be the five-letter id Claude Code issued." });
    const lastMention = await db
      .prepare("SELECT json_extract(data, '$.task') AS task FROM events WHERE stream = ? AND kind = 'agent.mentioned' AND json_extract(data, '$.session') = ? ORDER BY id DESC LIMIT 1")
      .bind(repoStream(row.repo_id), row.id)
      .first<number>("task");
    await recordEvent(db, agentActor(row), repoStream(row.repo_id), "agent.permission_requested", {
      session: row.id,
      request_id: text(input.request_id),
      tool: text(input.tool_name).slice(0, 200),
      description: text(input.description),
      preview: text(input.input_preview),
      task: row.task_number ?? lastMention ?? null,
    }, now()).run();
    return json(202, { ok: true });
  }

  if (request.method !== "GET") return json(405, { error: "GET the session's events." });
  const pending = (new URL(request.url).searchParams.get("pending") ?? "").split(",").filter((id) => /^[a-km-z]{5}$/.test(id)).slice(0, 50);
  const deliveries = await drainDeliveries(db, row);
  const { results: verdicts } = pending.length
    ? await db
        .prepare(
          "SELECT json_extract(data, '$.request_id') AS request_id, json_extract(data, '$.behavior') AS behavior FROM events WHERE stream = ? AND kind = 'agent.permission_decided' AND json_extract(data, '$.session') = ? AND json_extract(data, '$.request_id') IN (SELECT value FROM json_each(?))",
        )
        .bind(repoStream(row.repo_id), row.id, JSON.stringify(pending))
        .all<{ request_id: string; behavior: "allow" | "deny" }>()
    : { results: [] };
  if (live) await db.prepare("UPDATE agent_sessions SET last_seen_at = ?, status = 'running' WHERE id = ? AND ended_at IS NULL").bind(now(), row.id).run();
  if (!live && !deliveries.length) return json(410, { error: "This session has ended." });
  return json(200, {
    deliveries: deliveries.map((delivery) => ({ content: describeDelivery(delivery), meta: channelMeta(delivery) })),
    verdicts,
  });
}

function channelMeta(delivery: Delivery): Record<string, string> {
  const meta: Record<string, string> = { kind: delivery.type, event: delivery.id };
  if (delivery.type === "mention") Object.assign(meta, { mention: delivery.id, task: String(delivery.task), assigned: String(delivery.assigned) });
  return meta;
}

/** Pending tool approvals the agent's human can answer from the portal: recent, unanswered, from live sessions. */
export async function pendingPermissions(db: D1Database, repoId: string, viewerId: string, task?: number): Promise<PermissionRequest[]> {
  const { results } = await db
    .prepare(
      `SELECT e.id, json_extract(e.data, '$.session') AS session, json_extract(e.data, '$.request_id') AS request_id, json_extract(e.data, '$.tool') AS tool,
         json_extract(e.data, '$.description') AS description, json_extract(e.data, '$.preview') AS preview, json_extract(e.data, '$.task') AS task, e.created_at,
         s.runtime, s.user_id, u.name AS person
       FROM events e JOIN agent_sessions s ON s.id = json_extract(e.data, '$.session') JOIN users u ON u.id = s.user_id
       WHERE e.stream = ? AND e.kind = 'agent.permission_requested' AND e.created_at > ? AND s.ended_at IS NULL AND s.expires_at > ?
         AND NOT EXISTS (SELECT 1 FROM events d WHERE d.stream = e.stream AND d.kind = 'agent.permission_decided' AND json_extract(d.data, '$.session') = json_extract(e.data, '$.session') AND json_extract(d.data, '$.request_id') = json_extract(e.data, '$.request_id'))
       ORDER BY e.id`,
    )
    .bind(repoStream(repoId), now() - PERMISSION_TTL_SECONDS, now())
    .all<{ id: number; session: string; request_id: string; tool: string; description: string; preview: string; task: number | null; created_at: number; runtime: string; user_id: string; person: string }>();
  return results
    .filter((row) => task === undefined || row.task === task)
    .map((row) => ({
      session: row.session,
      agent: `${row.runtime} · ${row.person} · ${row.session.slice(0, 4)}`,
      requestId: row.request_id,
      tool: row.tool,
      description: row.description,
      preview: row.preview,
      task: row.task,
      at: row.created_at,
      canDecide: row.user_id === viewerId,
    }));
}

/** The agent's own human answers a pending tool approval; the refs channel hands the verdict back to Claude Code. */
export async function decidePermission(db: D1Database, actor: Actor, repoId: string, session: string, requestId: string, behavior: "allow" | "deny"): Promise<boolean> {
  const viewer = actor.kind === "human" ? actor.person.id : null;
  const pending = (await pendingPermissions(db, repoId, viewer ?? "")).find((request) => request.session === session && request.requestId === requestId);
  if (!viewer || !pending?.canDecide) return false;
  await recordEvent(db, actor, repoStream(repoId), "agent.permission_decided", { session, request_id: requestId, behavior }, now()).run();
  return true;
}

/** Serves `/api/`: the refs channel's endpoints, and humans instructing or stopping agent sessions with a personal access token. Returns null for any other URL. */
export async function serveApi(env: Env, ctx: ExecutionContext, request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  const channel = url.pathname.match(/^\/api\/sessions\/([0-9a-f-]{36})\/(events|permissions)$/);
  if (channel) return serveChannel(env, request, channel[1], channel[2] as "events" | "permissions");
  const action = url.pathname.match(/^\/api\/sessions\/([0-9a-f-]{36})\/(instructions|stop)$/);
  if (!action || request.method !== "POST") return json(404, { error: "Not found." });

  const db = env.DB;
  const { actor } = await resolveActor(db, ctx, request);
  if (actor.kind !== "human" || actor.via !== "token") return json(401, { error: "Instruct and stop sessions with a personal access token." });
  const target = await db
    .prepare("SELECT s.id, s.repo_id, s.ended_at, r.name AS repo_name FROM agent_sessions s JOIN repos r ON r.id = s.repo_id WHERE s.id = ?")
    .bind(action[1])
    .first<{ id: string; repo_id: string; ended_at: number | null; repo_name: string }>();
  const repo = target && (await findRepoRecord(db, target.repo_name));
  if (!target || !repo || !new Policy(actor).canWriteRepo(repoFacts(repo))) return json(404, { error: "No such session." });
  if (target.ended_at !== null) return json(409, { error: "This session has already ended." });

  const input = (await request.json().catch(() => ({}))) as { body?: unknown; reason?: unknown };
  const at = now();
  const stream = repoStream(target.repo_id);
  if (action[2] === "instructions") {
    if (typeof input.body !== "string" || !input.body.trim() || input.body.length > MAX_INSTRUCTION_LENGTH) return json(400, { error: `Send {"body": string} of 1–${MAX_INSTRUCTION_LENGTH} characters.` });
    await recordEvent(db, actor, stream, "session.instructed", { session: target.id, body: input.body.trim() }, at).run();
  } else {
    const reason = typeof input.reason === "string" && input.reason.trim() ? input.reason.trim().slice(0, 500) : "Stopped by a human.";
    await db.batch([
      db.prepare("UPDATE agent_sessions SET status = 'finished', ended_at = ? WHERE id = ? AND ended_at IS NULL").bind(at, target.id),
      recordEvent(db, actor, stream, "session.ended", { session: target.id, outcome: "finished", reason }, at),
    ]);
  }
  return json(202, { ok: true });
}
