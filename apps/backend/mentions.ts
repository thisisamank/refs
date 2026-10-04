import { now } from "./auth.ts";
import type { Actor } from "./contract/actor.ts";
import type { MentionState } from "./contract/views.ts";
import { recordEvent, repoStream } from "./events.ts";
import { escapeHtml } from "./markdown.ts";
import type { TaskRecord } from "./tasks.ts";

const MENTION = /@agent\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/g;
const MAX_MENTION_BODY = 4000;

export function mentionedSessions(text: string): string[] {
  return [...new Set([...text.matchAll(MENTION)].map((match) => match[1]))];
}

/**
 * Delivers `text` to every live session it newly mentions on the task's repository, skipping sessions
 * `before` already mentioned. With `assign`, each of them also takes the task. When a human mentions
 * their own agent and that agent's machine is connected, the mention becomes a run: the machine's
 * refs daemon starts a sub-agent for it at once.
 */
export async function deliverMentions(env: Env, actor: Actor, task: TaskRecord, text: string, comment: number | null, options: { before?: string; assign?: boolean } = {}): Promise<void> {
  const db = env.DB;
  const already = new Set(mentionedSessions(options.before ?? ""));
  if (actor.kind === "agent") already.add(actor.sessionId);
  const fresh = mentionedSessions(text).filter((session) => !already.has(session));
  if (!fresh.length) return;
  const { results } = await db
    .prepare(
      `SELECT s.id, s.user_id, s.machine, (s.parent_session IS NULL AND m.connected = 1) AS runnable
       FROM agent_sessions s LEFT JOIN machines m ON m.user_id = s.user_id AND m.name = s.machine
       WHERE s.id IN (SELECT value FROM json_each(?)) AND s.repo_id = ? AND s.ended_at IS NULL AND s.expires_at > ?`,
    )
    .bind(JSON.stringify(fresh), task.repo_id, now())
    .all<{ id: string; user_id: string; machine: string | null; runnable: number | null }>();
  const at = now();
  const stream = repoStream(task.repo_id);
  const assign = Boolean(options.assign) && task.status === "open";
  const owner = actor.kind === "human" ? actor.person.id : null;
  const statements: D1PreparedStatement[] = [];
  const runs: { userId: string; machine: string; index: number; session: string }[] = [];
  for (const session of results) {
    const run = session.user_id === owner && Boolean(session.runnable) && session.machine !== null;
    if (assign) statements.push(db.prepare("UPDATE agent_sessions SET task_id = ? WHERE id = ? AND ended_at IS NULL").bind(task.id, session.id), recordEvent(db, actor, stream, "session.tasked", { session: session.id, task: task.number }, at));
    if (run) runs.push({ userId: session.user_id, machine: session.machine!, index: statements.length, session: session.id });
    statements.push(recordEvent(db, actor, stream, "agent.mentioned", { session: session.id, task: task.number, title: task.title, comment, body: text.slice(0, MAX_MENTION_BODY), assigned: assign, run }, at));
  }
  if (!statements.length) return;
  const written = await db.batch(statements);
  const repo = await db.prepare("SELECT name FROM repos WHERE id = ?").bind(task.repo_id).first<string>("name");
  await Promise.all(
    runs.map(async ({ userId, machine, index, session }) => {
      const mention = written[index].meta.last_row_id;
      const dispatched = await env.USER_HUB.get(env.USER_HUB.idFromName(userId)).dispatch(machine, {
        type: "run",
        parent: session,
        mention: String(mention),
        repo: repo!,
        task: task.number,
        title: task.title,
        body: text.slice(0, MAX_MENTION_BODY),
        assigned: assign,
      });
      if (!dispatched) await db.prepare("UPDATE events SET data = json_set(data, '$.run', json('false')) WHERE id = ?").bind(mention).run();
    }),
  );
}

interface AgentName {
  id: string;
  runtime: string;
  person: string;
  live: number;
}

/** Turns every `@agent/<session>` in rendered HTML into a chip naming the agent and its human. */
export async function decorateMentions(db: D1Database, html: string): Promise<string> {
  const sessions = mentionedSessions(html);
  if (!sessions.length) return html;
  const { results } = await db
    .prepare("SELECT s.id, s.runtime, u.name AS person, (s.ended_at IS NULL AND s.expires_at > ?) AS live FROM agent_sessions s JOIN users u ON u.id = s.user_id WHERE s.id IN (SELECT value FROM json_each(?))")
    .bind(now(), JSON.stringify(sessions))
    .all<AgentName>();
  const names = new Map(results.map((row) => [row.id, row]));
  return html.replace(MENTION, (token, id: string) => {
    const agent = names.get(id);
    if (!agent) return token;
    return `<span class="agent-mention" data-live="${agent.live ? "true" : "false"}" title="Agent session ${id}">@${escapeHtml(agent.runtime)} · ${escapeHtml(agent.person)} · ${id.slice(0, 4)}</span>`;
  });
}

/** Whether each agent mentioned on the task has picked up its mention yet. `comment` is null for the description. */
export async function mentionStates(db: D1Database, task: TaskRecord): Promise<MentionState[]> {
  const { results } = await db
    .prepare(
      `SELECT e.id, json_extract(e.data, '$.comment') AS comment, s.id AS session, s.runtime, u.name AS person, s.delivered_through, (s.ended_at IS NULL AND s.expires_at > ?) AS live
       FROM events e JOIN agent_sessions s ON s.id = json_extract(e.data, '$.session') JOIN users u ON u.id = s.user_id
       WHERE e.stream = ? AND e.kind = 'agent.mentioned' AND json_extract(e.data, '$.task') = ? ORDER BY e.id`,
    )
    .bind(now(), repoStream(task.repo_id), task.number)
    .all<{ id: number; comment: number | null; session: string; runtime: string; person: string; delivered_through: number | null; live: number }>();
  return results.map((row) => ({
    comment: row.comment === null ? null : String(row.comment),
    agent: `${row.runtime} · ${row.person} · ${row.session.slice(0, 4)}`,
    state: row.delivered_through !== null && row.delivered_through >= row.id ? "delivered" : row.live ? "waiting" : "offline",
  }));
}
