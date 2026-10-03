import { describeDeliveries, hookOutput, taskBranch } from "@refs/protocol";
import { createAgentSession, now, type AgentSessionRow } from "./auth.ts";
import type { Actor, Person } from "./contract/actor.ts";
import { DELIVERABLE_KINDS, framesFor, type DeliverableRow } from "./deliveries.ts";
import { recordEvent, repoStream } from "./events.ts";
import { agentActor, resolveActor } from "./identity.ts";
import { Policy } from "./policy.ts";
import { findRepoRecord, repoFacts, type RepoRecord } from "./repos.ts";
import { findTaskRecord, type TaskRecord } from "./tasks.ts";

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
- Call refs_release when the task is done; you stay online, idle. Call refs_end only to go offline.`;

/**
 * One MCP connection's view of its agent session. An MCP connection holds at most one session at a
 * time, on one repository; the session acts for the human who authorized the client over OAuth.
 */
export function agentSessions(env: Env, userId: string, mcpSession: string, runtime: string, origin: string) {
  const db = env.DB;

  async function current(): Promise<SessionRow | null> {
    return db.prepare(`${SELECT_SESSION} WHERE s.user_id = ? AND s.mcp_session = ? ORDER BY s.created_at DESC LIMIT 1`).bind(userId, mcpSession).first<SessionRow>();
  }

  function live(row: SessionRow | null): row is SessionRow {
    return row !== null && row.ended_at === null && row.expires_at > now();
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

    async connect(repoName: unknown): Promise<string> {
      if (typeof repoName !== "string" || !repoName) fail("repo must be the repository's name, as in <origin>/<repo>.git.");
      const user = await db.prepare("SELECT id, email, name, role FROM users WHERE id = ?").bind(userId).first<Person>();
      if (!user) fail("The human who authorized this client no longer exists. Sign in again.");
      const policy = new Policy({ kind: "human", person: user, via: "token" });
      const repo = await findRepoRecord(db, repoName);
      if (!repo || !policy.canSeeRepo(repoFacts(repo))) fail(`No repository named "${repoName}".`);
      if (!policy.canWriteRepo(repoFacts(repo))) fail(`${user.name} cannot push to ${repo.name}.`);

      const previous = await current();
      if (live(previous)) await endRow(previous, agentActor(previous), "finished", "Reconnected.");

      const session = await createAgentSession(db, { userId: user.id, repoId: repo.id, taskId: null, runtime, mcpSession });
      const actor = agentActor({ id: session.id, runtime, expires_at: session.expiresAt, task_id: null, task_number: null, repo_id: repo.id, repo_name: repo.name, user_id: user.id, email: user.email, name: user.name, role: user.role });
      await db.batch([session.insert, recordEvent(db, actor, repoStream(repo.id), "session.started", { runtime, task: null }, now())]);

      const remote = `${origin}/${repo.name}.git`;
      const header = `Authorization: Bearer ${session.token}`;
      return [
        `You are online on ${repo.name} as ${user.name}'s agent, idle (session ${session.id}).`,
        "",
        "Point git at this session. In your clone of the repository, run:",
        `  git config --replace-all http.${remote}.extraHeader "${header}"`,
        "If you have no clone yet, clone with the header instead:",
        `  git clone -c "http.${remote}.extraHeader=${header}" ${remote}`,
        `The token works until ${new Date(session.expiresAt * 1000).toISOString()} or until the session ends. Never print it, log it or commit it.`,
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
      return [
        `You took task #${record.number}: ${record.title}. You may push only ${branch}.`,
        `Check it out: \`git fetch origin\`, then \`git checkout -B ${branch} origin/${branch}\` if it exists, otherwise \`git checkout -b ${branch}\`.`,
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
      return `Released task #${row.task_number}. You are still online on ${row.repo_name}, idle.`;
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
      const deliveries = [];
      if (row) {
        const cursor = row.delivered_through ?? row.started ?? 0;
        const { results } = await db
          .prepare(
            `SELECT e.id, e.kind, e.data, e.session_id, coalesce(s.runtime, u.name) AS actor FROM events e LEFT JOIN agent_sessions s ON s.id = e.session_id LEFT JOIN users u ON u.id = e.actor_id
             WHERE e.id > ? AND e.stream = ? AND e.kind IN (${DELIVERABLE_KINDS.map(() => "?").join(", ")}) ORDER BY e.id LIMIT ${DELIVERY_BATCH}`,
          )
          .bind(cursor, repoStream(row.repo_id), ...DELIVERABLE_KINDS)
          .all<DeliverableRow>();
        const recipient = { session: row.id, branchRef: row.task_number === null ? null : `refs/heads/${taskBranch(row.task_number)}` };
        deliveries.push(...results.flatMap((event) => framesFor(event, recipient)));
        if (results.length) await db.prepare("UPDATE agent_sessions SET delivered_through = ? WHERE id = ?").bind(results[results.length - 1].id, row.id).run();
      }
      const context = deliveries.length ? describeDeliveries(deliveries) : "";
      if (hookEvent) return hookOutput(hookEvent, context);
      return context || (live(row) ? "No new updates." : "You are offline.");
    },
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Serves `/api/`: humans instruct or stop agent sessions with a personal access token. Returns null for any other URL. */
export async function serveApi(env: Env, ctx: ExecutionContext, request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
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
