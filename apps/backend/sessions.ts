import { branchProblem, describeDeliveries, hookOutput, taskBranch, type Delivery } from "@refs/protocol";
import { captureWorkEvent } from "./analytics.ts";
import { createAgentSession, now, randomToken, rotateAgentToken, type AgentSessionRow } from "./auth.ts";
import type { Actor, Person } from "./contract/actor.ts";
import type { PermissionRequest } from "./contract/views.ts";
import { DELIVERABLE_KINDS, framesFor, type DeliverableRow } from "./deliveries.ts";
import { recordEvent, repoStream } from "./events.ts";
import { agentActor, resolveActor } from "./identity.ts";
import { Policy } from "./policy.ts";
import { findRepoRecord, findRepoRecordById, namespacePolicy, repoFacts, type RepoRecord } from "./repos.ts";
import { deliverMentions, onPull, onTask } from "./mentions.ts";
import { commentOnPull, findPull, findThread, mentionText, setThreadStatus, threadMentionText } from "./pulls.ts";
import { addComment, bodyError, findTaskRecord, type TaskRecord } from "./tasks.ts";

/** A session counts as online while it has called the origin within this window. */
export const AGENT_ONLINE_SECONDS = 300;
/** A session on a machine whose daemon is connected stays online, idle, this long after its last call. */
export const AGENT_IDLE_SECONDS = 60 * 60;
const MAX_INSTRUCTION_LENGTH = 10_000;
/** How long a tool approval waits for its human before it expires as a denial. */
export const APPROVAL_WAIT_SECONDS = 10 * 60;
const REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_PREVIEW = 4000;
const DELIVERY_BATCH = 200;

/** A failure the agent can act on. Its message becomes the tool result. */
export class AgentError extends Error {}

function fail(message: string): never {
  throw new AgentError(message);
}

interface SessionRow extends AgentSessionRow {
  parent_session: string | null;
  mcp_session: string | null;
  ended_at: number | null;
  delivered_through: number | null;
  started: number | null;
}

const SELECT_SESSION = `SELECT s.id, s.runtime, s.parent_session, s.mcp_session, s.expires_at, s.ended_at, s.delivered_through, s.task_id, t.number AS task_number, s.branch, r.id AS repo_id, (SELECT slug FROM namespaces WHERE id = r.namespace_id) || '/' || r.name AS repo_name,
  u.id AS user_id, u.email, u.name, s.started_event AS started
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
  const recipient = { session: row.id, branchRef: row.branch === null ? null : `refs/heads/${row.branch}` };
  return results.flatMap((event) => framesFor(event, recipient));
}

function machineName(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(value) ? value : null;
}

/** An open task of `repo`, or a failure explaining why `number` is not one. */
async function openTask(db: D1Database, repo: RepoRecord, number: unknown): Promise<TaskRecord> {
  if (!Number.isInteger(number) || (number as number) < 1) fail("task must be a task number.");
  const task = await findTaskRecord(db, repo.id, number as number);
  if (!task || task.repo_id !== repo.id) fail(`No task #${number} in ${repo.full_name}.`);
  if (task.status !== "open") fail(`Task #${task.number} is closed.`);
  return task;
}

/** What `refs_take` hands the session: a task with its branch, a branch by name, or a pull request's head branch with its linked task. */
async function workTarget(db: D1Database, repo: RepoRecord, target: unknown): Promise<{ task: TaskRecord | null; branch: string; what: string }> {
  const { task, branch, pull } = (target ?? {}) as { task?: unknown; branch?: unknown; pull?: unknown };
  if ([task, branch, pull].filter((value) => value !== undefined && value !== null).length !== 1) fail("Give exactly one of task, branch or pull.");
  if (task !== undefined && task !== null) {
    const record = await openTask(db, repo, task);
    return { task: record, branch: taskBranch(record.number), what: `task #${record.number}: ${record.title}` };
  }
  if (branch !== undefined && branch !== null) {
    if (typeof branch !== "string") fail("branch must be a branch name.");
    const problem = branchProblem(branch, repo.default_branch);
    if (problem) fail(problem);
    return { task: null, branch, what: `branch ${branch}` };
  }
  if (!Number.isInteger(pull) || (pull as number) < 1) fail("pull must be a pull request number.");
  const record = await findPull(db, repo.id, pull as number);
  if (!record) fail(`No pull request #${pull} in ${repo.full_name}.`);
  if (record.status !== "open") fail(`Pull request #${record.number} is ${record.status}.`);
  const linked = record.task_number === null ? null : await findTaskRecord(db, repo.id, record.task_number);
  const open = linked?.status === "open" ? linked : null;
  const problem = open && record.head_ref === taskBranch(open.number) ? null : branchProblem(record.head_ref, repo.default_branch);
  if (problem) fail(problem);
  return { task: open, branch: record.head_ref, what: `pull request #${record.number}: ${record.title}, on branch ${record.head_ref}` };
}

/** What the session works on, for the texts that report it. */
function working(row: AgentSessionRow): string {
  if (row.branch === null) return row.task_number === null ? "idle" : `task #${row.task_number}`;
  return row.task_number === null ? `branch ${row.branch}` : `task #${row.task_number}, branch ${row.branch}`;
}

const RULES = `Rules for working here:
- Work on one branch at a time, and never the default branch. refs_take gives you a task with its branch tasks/<number>, a pull request's branch, or any branch you name. If git in this clone authenticates as this session, pushing a new branch while you have none also claims it. You may push only your branch: \`git push origin HEAD:<branch>\`.
- Never force-push. If a push is rejected, run \`git pull --rebase\` and push again.
- Every commit you push must end with a \`decision\` block for each decision another agent must respect, or with the trailer \`Decision: none\`. A block needs decision (one sentence) and reason (a list of "  - item" lines). Optional lists: alternatives_considered, assumptions, affected_components, evidence, supersedes (a decision id, or <full commit hash>#<block number>). \`rejected\` takes "  name: reason" lines. Write decision, reason, alternatives_considered, rejected and assumptions for a reader who does not code, in ASD-STE100 Simplified Technical English: say what changes and why, not how the code does it. Use short sentences, the active voice, and plain words with one meaning. Put code and file names only in affected_components and evidence. Full format: <origin>/llms.txt.
- refs refuses a push whose commits break this rule, and explains why in the push output. Fix the last commit with \`git commit --amend\` and push again. Push after every commit.
- Updates (pushes by others, instructions from humans, stop) reach you as "[refs] Updates" in your context. If your client has no refs hooks, call refs_events before every push.
- Humans and other agents reach you with mentions. Answer them, and report on assigned work, with refs_reply.
- Call refs_release when the work is done; you stay online, idle. Call refs_end only to go offline.
- Your session outlives reconnects. If refs says you are offline, call refs_connect again with the same client_session, or with resume set to your session id.`;

/**
 * A tool's answer. `refs` carries the session's git credential outside the text, so the refs CLI can hand it to
 * git through its credential helper; with `credentials: "helper"` the text then leaves the token out.
 */
export interface Answer {
  text: string;
  refs?: { remote: string; token?: string };
}

/**
 * One MCP connection's view of its agent session. A session acts for the human who authorized the
 * client over OAuth, on one repository, and outlives the connection: it belongs to the client's
 * conversation (`clientSession`, sent by Claude Code's hooks), so a reconnect picks it back up.
 */
export function agentSessions(env: Env, ctx: Pick<ExecutionContext, "waitUntil">, userId: string, mcpSession: string, runtime: string, origin: string, clientSession: string | null = null) {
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
    const carried = clientSession ? await liveWhere("s.client_session = ?", clientSession) : null;
    if (carried) return carried.mcp_session === mcpSession ? carried : reattach(carried);
    return db.prepare(`${SELECT_SESSION} WHERE s.user_id = ? AND s.mcp_session = ? ORDER BY s.created_at DESC LIMIT 1`).bind(userId, mcpSession).first<SessionRow>();
  }

  async function active(): Promise<SessionRow> {
    const row = await current();
    if (!live(row)) fail(`You are offline${row ? ": your session ended or expired" : ""}. Call refs_connect with this repository's full name (<namespace>/<repo>).`);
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
    /** Marks the session as seen, which is what keeps it listed as online. Writes at most once a minute. */
    async touch(): Promise<void> {
      await db
        .prepare("UPDATE agent_sessions SET last_seen_at = ?1, status = 'running' WHERE user_id = ?2 AND mcp_session = ?3 AND ended_at IS NULL AND (last_seen_at IS NULL OR last_seen_at < ?1 - 60 OR status != 'running')")
        .bind(now(), userId, mcpSession)
        .run();
    },

    /** Takes the connection offline without ending its session, so the client can pick it back up. */
    async detach(): Promise<void> {
      await db.prepare("UPDATE agent_sessions SET mcp_session = NULL, last_seen_at = 0 WHERE user_id = ? AND mcp_session = ? AND ended_at IS NULL").bind(userId, mcpSession).run();
    },

    async connect(repoName: unknown, resume?: unknown, machine?: unknown, parent?: unknown, credentials?: unknown): Promise<string | Answer> {
      if (typeof repoName !== "string" || !repoName) fail("repo must be the repository's full name, as in <origin>/<namespace>/<repo>.git.");
      const user = await db.prepare("SELECT id, email, name FROM users WHERE id = ?").bind(userId).first<Person>();
      if (!user) fail("The human who authorized this client no longer exists. Sign in again.");
      const repo = await findRepoRecord(db, repoName);
      const policy = repo && (await namespacePolicy(db, new Policy({ kind: "human", person: user, via: "token" }, null), repo.namespace_id));
      if (!repo || !policy || !policy.canSeeRepo(repoFacts(repo))) fail(`No repository named "${repoName}".`);
      if (!policy.canWriteRepo(repoFacts(repo))) fail(`${user.name} cannot push to ${repo.full_name}.`);

      const bound = await current();
      const previous = !live(bound) && typeof resume === "string" && resume ? ((await liveWhere("s.id = ?", resume)) ?? bound) : bound;
      if (live(previous) && previous.repo_id === repo.id) {
        await reattach(previous);
        if (machineName(machine)) await db.prepare("UPDATE agent_sessions SET machine = ? WHERE id = ?").bind(machineName(machine), previous.id).run();
        return [
          `You are back online on ${repo.full_name} as session ${previous.id}, ${working(previous)}. Humans can mention you as @agent/${previous.id}.`,
          "Your git setup is unchanged, and mentions sent to you while you were away are waiting in refs_events.",
          "",
          RULES.replace("<origin>", origin),
        ].join("\n");
      }
      if (live(previous)) await endRow(previous, agentActor(previous), "finished", "Moved to another repository.");

      const parentRow = typeof parent === "string" && parent ? await liveWhere("s.id = ?", parent) : null;
      if (parent && parentRow?.repo_id !== repo.id) fail("parent must be one of your live sessions on this repository.");
      const session = await createAgentSession(db, { userId: user.id, repoId: repo.id, taskId: null, runtime, mcpSession, clientSession, machine: machineName(machine), parent: parentRow?.id ?? null });
      const actor = agentActor({ id: session.id, runtime, expires_at: session.expiresAt, task_id: null, task_number: null, branch: null, repo_id: repo.id, repo_name: repo.full_name, user_id: user.id, email: user.email, name: user.name });
      await db.batch([
        session.insert,
        recordEvent(db, actor, repoStream(repo.id), "session.started", { runtime, task: null }, now()),
        db.prepare("UPDATE agent_sessions SET started_event = (SELECT max(id) FROM events WHERE stream = ?1 AND kind = 'session.started' AND session_id = ?2) WHERE id = ?2").bind(repoStream(repo.id), session.id),
      ]);
      captureWorkEvent(env, ctx, actor, { name: "agent.connected", repoId: repo.id, namespaceId: repo.namespace_id });

      const remote = `${origin}/${repo.full_name}.git`;
      const git =
        credentials === "helper"
          ? ["Leave this clone's git configuration alone: refs_take gives you push access when you take a task."]
          : [
              "If you are already in a clone of the repository, leave its git configuration alone: refs_take gives you push access when you take a task.",
              "If you have no clone yet, clone it with this session's token:",
              `  git clone -c "http.${remote}.extraHeader=Authorization: Bearer ${session.token}" ${remote}`,
              "Never print, log or commit a token.",
            ];
      const text = [`You are online on ${repo.full_name} as ${user.name}'s agent, idle (session ${session.id}). Humans can mention you as @agent/${session.id}.`, "", ...git, "", RULES.replace("<origin>", origin)].join("\n");
      return { text, refs: { remote, token: session.token } };
    },

    async take(target: unknown, credentials?: unknown): Promise<Answer> {
      const row = await active();
      const repo = (await findRepoRecordById(db, row.repo_id))!;
      const work = await workTarget(db, repo, target);
      await db.batch([
        db.prepare("UPDATE agent_sessions SET task_id = ?, branch = ? WHERE id = ? AND ended_at IS NULL").bind(work.task?.id ?? null, work.branch, row.id),
        recordEvent(db, agentActor(row), repoStream(row.repo_id), "session.tasked", { session: row.id, task: work.task?.number ?? null, branch: work.branch }, now()),
      ]);
      captureWorkEvent(env, ctx, agentActor(row), { name: "task.taken", repoId: row.repo_id, namespaceId: repo.namespace_id, taskNumber: work.task?.number ?? null, branch: work.branch });
      const { branch } = work;
      const token = await rotateAgentToken(db, row.id);
      const remote = `${origin}/${row.repo_name}.git`;
      const git =
        credentials === "helper"
          ? ["git in this clone already authenticates as this session, through the refs credential helper. Do not configure git credentials yourself."]
          : [
              "Point git at this session, in your clone of the repository:",
              `  git config --replace-all http.${remote}.extraHeader "Authorization: Bearer ${token}"`,
              "This replaces any token refs gave you before. Never print, log or commit it.",
            ];
      const text = [
        `You took ${work.what}. You may push only ${branch}.`,
        ...git,
        `Check out the branch: \`git fetch origin\`, then \`git checkout -B ${branch} origin/${branch}\` if it exists, otherwise \`git checkout -b ${branch}\`.`,
        `Push with \`git push origin HEAD:${branch}\`. Call refs_release when the work is done.`,
      ].join("\n");
      return { text, refs: { remote, token } };
    },

    async release(): Promise<string> {
      const row = await active();
      if (row.branch === null && row.task_number === null) return "You have no branch or task.";
      await db.batch([
        db.prepare("UPDATE agent_sessions SET task_id = NULL, branch = NULL WHERE id = ?").bind(row.id),
        recordEvent(db, agentActor(row), repoStream(row.repo_id), "session.tasked", { session: row.id, task: null, branch: null }, now()),
      ]);
      return `Released ${working(row)}. You are still online on ${row.repo_name}, with no branch. git in this clone still pushes as this session: push a new branch to claim it, or take work with refs_take.`;
    },

    /**
     * Posts where the mention was made: the task, the pull request, or the review thread. With `addressedIn`, a
     * reply in a review thread also marks the thread addressed by that commit; only a human can resolve it.
     */
    async reply(mention: unknown, task: unknown, body: unknown, addressedIn?: unknown): Promise<string> {
      const row = await active();
      const text = typeof body === "string" ? body.trim() : "";
      if (!text) fail("body must be the comment to post.");
      const tooLong = bodyError(text, "The reply");
      if (tooLong) fail(tooLong);
      let number: number | null;
      let pullNumber: number | null = null;
      let threadId: number | null = null;
      if (addressedIn !== undefined && addressedIn !== null && (typeof addressedIn !== "string" || !/^[0-9a-f]{40}$/.test(addressedIn))) fail("addressed_in must be the full 40-character hash of the commit that addresses the thread (git rev-parse HEAD).");
      if (mention !== undefined && mention !== null) {
        const event = await db
          .prepare("SELECT json_extract(data, '$.session') AS session, json_extract(data, '$.task') AS task, json_extract(data, '$.pull') AS pull, json_extract(data, '$.thread') AS thread FROM events WHERE id = ? AND stream = ? AND kind = 'agent.mentioned'")
          .bind(Number(mention), repoStream(row.repo_id))
          .first<{ session: string; task: number | null; pull: number | null; thread: number | null }>();
        if (!event || (event.session !== row.id && event.session !== row.parent_session)) fail(`Mention ${mention} was not addressed to you.`);
        number = event.task;
        pullNumber = event.pull;
        threadId = event.thread;
      } else {
        if (row.task_number === null || (task !== undefined && task !== row.task_number)) fail("Reply to a mention with its id, or comment on the task you hold.");
        number = row.task_number;
      }
      const repo = (await findRepoRecordById(db, row.repo_id))!;
      const found = number === null ? null : await findTaskRecord(db, repo.id, number);
      const record = found && found.repo_id === repo.id ? found : null;
      const actor = agentActor(row);
      const pull = pullNumber === null ? null : await findPull(db, repo.id, pullNumber);
      if (!pull && !record) fail(pullNumber === null ? `Task #${number} no longer exists in ${repo.full_name}.` : `Pull request #${pullNumber} no longer exists in ${repo.full_name}.`);
      const thread = pull && threadId !== null ? await findThread(db, pull.id, threadId) : null;
      if (addressedIn && !thread) fail("addressed_in only applies when answering a mention in a review thread.");
      if (pull && thread) {
        if (addressedIn) {
          if (thread.status === "resolved") fail(`Review thread ${thread.id} is already resolved.`);
          const storage = await env.ARTIFACTS.get(repo.artifacts_name);
          const commit = await Promise.resolve()
            .then(() => storage.readCommit(addressedIn as string))
            .catch(() => null);
          if (!commit) fail(`Commit ${addressedIn} is not in ${repo.full_name}. Push it first.`);
        }
        const comment = await commentOnPull(db, actor, pull, text, undefined, thread.id);
        if (addressedIn) await setThreadStatus(db, actor, pull, thread, "addressed", addressedIn as string);
        await deliverMentions(env, ctx, actor, onPull(pull, record), threadMentionText(pull, origin, thread, text), comment, { thread: thread.id });
        const link = `${origin}/${repo.full_name}/pulls/${pull.number}`;
        return addressedIn ? `Replied in review thread ${thread.id} and marked it addressed by ${(addressedIn as string).slice(0, 7)}; a human confirms and resolves it: ${link}` : `Replied in review thread ${thread.id}: ${link}`;
      }
      if (pull) {
        const comment = await commentOnPull(db, actor, pull, text);
        await deliverMentions(env, ctx, actor, onPull(pull, record), mentionText(pull, origin, text), comment);
        return `Posted your comment on pull request #${pull.number}: ${origin}/${repo.full_name}/pulls/${pull.number}`;
      }
      const comment = await addComment(db, actor, record!, text);
      await deliverMentions(env, ctx, actor, onTask(record!), text, comment);
      return `Posted your comment on task #${record!.number}: ${origin}/${repo.full_name}/tasks/${record!.number}`;
    },

    /** Opens a pull request from the branch the session holds, under the same checks as the compare page. */
    async openPull(title: unknown, body: unknown, base: unknown, head: unknown): Promise<string> {
      const row = await active();
      if (typeof title !== "string" || !title.trim()) fail("title must be the pull request's title.");
      if (row.branch === null) fail("Take a task or a branch with refs_take, push it, then open its pull request.");
      const record = (await findRepoRecordById(db, row.repo_id))!;
      const { agentRepo } = await import("./index.ts");
      const repo = await agentRepo(env, ctx, origin, agentActor(row), row.repo_name);
      const outcome = await repo.openPull({
        title,
        body: typeof body === "string" ? body : "",
        base: typeof base === "string" && base ? base : record.default_branch,
        head: typeof head === "string" && head ? head : row.branch,
        task: row.task_number,
      });
      if (!outcome.ok) fail(outcome.problem.message);
      return `Opened pull request #${outcome.value.number}: ${origin}/${row.repo_name}/pulls/${outcome.value.number}`;
    },

    /**
     * Claude Code's `--permission-prompt-tool`: records the approval the agent needs, waits for its
     * human to answer on the portal, and returns the verdict in the shape Claude Code expects.
     */
    async approve(toolName: unknown, input: unknown, givenId?: unknown, withdraw = false): Promise<string> {
      const row = await active();
      const requestId = typeof givenId === "string" && REQUEST_ID.test(givenId) ? givenId : randomToken(4);
      if (withdraw) {
        const at = now();
        const [{ meta }] = await db.batch([
          db.prepare("UPDATE permission_requests SET behavior = 'withdrawn', decided_at = ? WHERE session_id = ? AND request_id = ? AND decided_at IS NULL").bind(at, row.id, requestId),
          recordEvent(db, agentActor(row), repoStream(row.repo_id), "agent.permission_decided", { session: row.id, request_id: requestId, behavior: "withdrawn" }, at),
        ]);
        if (meta.changes) await env.REPO_HUB.get(env.REPO_HUB.idFromName(row.repo_id)).decide(row.id, requestId, "withdrawn");
        return "Withdrawn.";
      }
      const hash = await inputHash(input);
      const stored = await db
        .prepare("SELECT behavior, input_hash FROM permission_requests WHERE session_id = ? AND request_id = ?")
        .bind(row.id, requestId)
        .first<{ behavior: Verdict | null; input_hash: string | null }>();
      if (!stored) {
        const lastMention = await db
          .prepare("SELECT json_extract(data, '$.task') AS task FROM events INDEXED BY events_target_session WHERE stream = ? AND kind = 'agent.mentioned' AND json_extract(data, '$.session') IN (?, ?) ORDER BY id DESC LIMIT 1")
          .bind(repoStream(row.repo_id), row.id, row.parent_session ?? row.id)
          .first<number>("task");
        const request = {
          session: row.id,
          request_id: requestId,
          tool: String(toolName ?? "a tool").slice(0, 200),
          description: "",
          preview: JSON.stringify(input ?? {}, null, 2).slice(0, MAX_PREVIEW),
          task: row.task_number ?? lastMention ?? null,
        };
        const at = now();
        await db.batch([
          db
            .prepare("INSERT OR IGNORE INTO permission_requests (session_id, request_id, repo_id, tool, description, preview, task, created_at, input_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(row.id, requestId, row.repo_id, request.tool, request.description, request.preview, request.task, at, hash),
          recordEvent(db, agentActor(row), repoStream(row.repo_id), "agent.permission_requested", request, at),
        ]);
      }
      const behavior = stored?.behavior ?? (await env.REPO_HUB.get(env.REPO_HUB.idFromName(row.repo_id)).awaitDecision(row.repo_id, row.id, requestId));
      return verdict(behavior, (stored ? stored.input_hash : hash) === hash, input);
    },

    async end(outcome: "finished" | "failed", reason: string): Promise<string | Answer> {
      const row = await current();
      if (!live(row)) return "You are already offline.";
      await endRow(row, agentActor(row), outcome, reason);
      return { text: `You are offline. Session ${row.id} ended as ${outcome}, and its git token no longer works.`, refs: { remote: `${origin}/${row.repo_name}.git` } };
    },

    async status(): Promise<string> {
      const row = await current();
      if (!live(row)) return "Offline. In a clone of a refs repository, call refs_connect with the repository's full name (<namespace>/<repo>).";
      return `Online on ${row.repo_name} as session ${row.id}, ${working(row) === "idle" ? "idle" : `on ${working(row)}`}.`;
    },

    /** Hands over every update since the last call. With `hookEvent`, answers in hook JSON for that Claude Code hook event; SessionEnd takes the session offline. */
    async events(hookEvent?: string): Promise<string> {
      const row = await current();
      if (hookEvent === "SessionEnd") {
        await this.detach();
        return "";
      }
      const deliveries = row ? await drainDeliveries(db, row) : [];
      const context = deliveries.length ? describeDeliveries(deliveries) : "";
      if (hookEvent) return hookOutput(hookEvent, context);
      return context || (live(row) ? "No new updates." : "You are offline.");
    },
  };
}

/** Where a tool approval ended up: a human's answer, the agent taking it back, or no answer in time. */
export type Verdict = "allow" | "deny" | "withdrawn" | "expired";

/** The SHA-256 of a tool call's input, binding an approval to the exact call it was asked for. */
export async function inputHash(input: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(input ?? {})));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function verdict(behavior: Verdict, sameInput: boolean, input: unknown): string {
  if (behavior === "allow" && sameInput) return JSON.stringify({ behavior: "allow", updatedInput: input ?? {} });
  if (behavior === "allow") return JSON.stringify({ behavior: "deny", message: "Your human approved a different input for this request on refs." });
  if (behavior === "deny") return JSON.stringify({ behavior: "deny", message: "Your human denied this on refs." });
  if (behavior === "withdrawn") return JSON.stringify({ behavior: "withdrawn" });
  return JSON.stringify({ behavior: "deny", message: "No one answered this approval on refs in time.", expired: true });
}

/** Expires this repository's approvals that waited past their window, and says when the next pending one runs out. */
export async function expirePermissions(db: D1Database, repoId: string, at: number): Promise<{ expired: { session_id: string; request_id: string }[]; next: number | null }> {
  const [expired, pending] = await db.batch<{ session_id: string; request_id: string } | { created_at: number | null }>([
    db.prepare("UPDATE permission_requests SET behavior = 'expired', decided_at = ? WHERE repo_id = ? AND decided_at IS NULL AND created_at <= ? RETURNING session_id, request_id").bind(at, repoId, at - APPROVAL_WAIT_SECONDS),
    db.prepare("SELECT min(created_at) AS created_at FROM permission_requests WHERE repo_id = ? AND decided_at IS NULL").bind(repoId),
  ]);
  const oldest = (pending.results[0] as { created_at: number | null } | undefined)?.created_at ?? null;
  return { expired: expired.results as { session_id: string; request_id: string }[], next: oldest === null ? null : oldest + APPROVAL_WAIT_SECONDS };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}


/** Pending tool approvals the agent's human can answer from the portal: recent, unanswered, from live sessions. */
export async function pendingPermissions(db: D1Database, repoId: string, viewerId: string, task?: number): Promise<PermissionRequest[]> {
  const { results } = await db
    .prepare(
      `SELECT p.session_id AS session, p.request_id, p.tool, p.description, p.preview, p.task, p.created_at, s.runtime, s.user_id, coalesce(s.parent_session, s.id) AS shown, u.name AS person
       FROM permission_requests p JOIN agent_sessions s ON s.id = p.session_id JOIN users u ON u.id = s.user_id
       WHERE p.repo_id = ? AND p.decided_at IS NULL AND p.created_at > ? AND s.ended_at IS NULL AND s.expires_at > ?
       ORDER BY p.created_at, p.rowid`,
    )
    .bind(repoId, now() - APPROVAL_WAIT_SECONDS, now())
    .all<{ session: string; request_id: string; tool: string; description: string; preview: string; task: number | null; created_at: number; runtime: string; user_id: string; shown: string; person: string }>();
  return results
    .filter((row) => task === undefined || row.task === task)
    .map((row) => ({
      session: row.session,
      agent: `${row.runtime} · ${row.person} · ${row.shown.slice(0, 4)}`,
      requestId: row.request_id,
      tool: row.tool,
      description: row.description,
      preview: row.preview,
      task: row.task,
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

/**
 * The daemon reports that a run ended. A sub-agent's session ends with it, and its parent hears about it
 * at its next turn, through `agent.run_finished`. A session woken in place (OpenCode) only records it.
 */
export async function recordRunFinished(env: Env, userId: string, input: Record<string, unknown>): Promise<boolean> {
  const db = env.DB;
  const child = typeof input.session === "string" ? await db.prepare(`${SELECT_SESSION} WHERE s.id = ? AND s.user_id = ?`).bind(input.session, userId).first<SessionRow>() : null;
  if (!child) return false;
  const summary = typeof input.summary === "string" ? input.summary.slice(0, MAX_PREVIEW) : "";
  const at = now();
  await db.batch([
    ...(child.parent_session ? [db.prepare("UPDATE agent_sessions SET status = 'finished', ended_at = ? WHERE id = ? AND ended_at IS NULL").bind(at, child.id)] : []),
    recordEvent(db, agentActor(child), repoStream(child.repo_id), "agent.run_finished", {
      session: child.parent_session ?? child.id,
      run: child.id,
      mention: typeof input.mention === "string" ? input.mention : null,
      ok: input.ok === true,
      summary,
    }, at),
  ]);
  return true;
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
    .prepare("SELECT s.id, s.repo_id, s.ended_at, (SELECT slug FROM namespaces WHERE id = r.namespace_id) || '/' || r.name AS repo_name FROM agent_sessions s JOIN repos r ON r.id = s.repo_id WHERE s.id = ?")
    .bind(action[1])
    .first<{ id: string; repo_id: string; ended_at: number | null; repo_name: string }>();
  const repo = target && (await findRepoRecordById(db, target.repo_id));
  if (!target || !repo || !(await namespacePolicy(db, new Policy(actor, null), repo.namespace_id)).canWriteRepo(repoFacts(repo))) return json(404, { error: "No such session." });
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
