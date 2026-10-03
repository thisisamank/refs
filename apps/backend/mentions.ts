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
 * Statements that deliver `text` to every live session it newly mentions on the task's repository,
 * skipping sessions `before` already mentioned. With `assign`, each of them also takes the task.
 */
export async function mentionStatements(db: D1Database, actor: Actor, task: TaskRecord, text: string, comment: number | null, options: { before?: string; assign?: boolean } = {}): Promise<D1PreparedStatement[]> {
  const already = new Set(mentionedSessions(options.before ?? ""));
  if (actor.kind === "agent") already.add(actor.sessionId);
  const fresh = mentionedSessions(text).filter((session) => !already.has(session));
  if (!fresh.length) return [];
  const { results } = await db
    .prepare("SELECT id FROM agent_sessions WHERE id IN (SELECT value FROM json_each(?)) AND repo_id = ? AND ended_at IS NULL AND expires_at > ?")
    .bind(JSON.stringify(fresh), task.repo_id, now())
    .all<{ id: string }>();
  const at = now();
  const stream = repoStream(task.repo_id);
  const assign = Boolean(options.assign) && task.status === "open";
  return results.flatMap(({ id }) => [
    ...(assign
      ? [db.prepare("UPDATE agent_sessions SET task_id = ? WHERE id = ? AND ended_at IS NULL").bind(task.id, id), recordEvent(db, actor, stream, "session.tasked", { session: id, task: task.number }, at)]
      : []),
    recordEvent(db, actor, stream, "agent.mentioned", { session: id, task: task.number, title: task.title, comment, body: text.slice(0, MAX_MENTION_BODY), assigned: assign }, at),
  ]);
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
