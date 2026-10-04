import type { Actor, Attribution } from "./contract/actor.ts";
import type { EventKind, EventOf, RefsEvent, Stream } from "./contract/events.ts";
import { renderMarkdown } from "./markdown.ts";
import { principal } from "./policy.ts";

type StoredData<K extends EventKind> = K extends "task.commented" ? { body: string } : K extends "pull.commented" ? { body: string; thread?: number } : EventOf<K>["data"];

interface EventRow {
  id: number;
  stream: Stream;
  kind: EventKind;
  data: string;
  actor_kind: "human" | "agent";
  actor_id: string;
  actor_name: string | null;
  agent_runtime: string | null;
  on_behalf_of: string | null;
  behalf_name: string | null;
  session_id: string | null;
  parent: number | null;
  created_at: number;
  edited_at: number | null;
}

export function taskStream(taskId: number): Stream {
  return `task:${taskId}`;
}

export function pullStream(pullId: number): Stream {
  return `pull:${pullId}`;
}

export function repoStream(repoId: string): Stream {
  return `repo:${repoId}`;
}

/** Builds the statement that records one attributed event, to run in the same batch as the change it describes. */
export function recordEvent<K extends EventKind>(db: D1Database, actor: Actor, stream: Stream, kind: K, data: StoredData<K>, at: number, parent: number | null = null): D1PreparedStatement {
  const person = principal(actor);
  if (!person) throw new Error("refs:sign_in_required Only signed-in actors can make changes.");
  const agent = actor.kind === "agent" ? actor : null;
  return db
    .prepare("INSERT INTO events (stream, kind, data, actor_kind, actor_id, on_behalf_of, session_id, parent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(stream, kind, JSON.stringify(data), agent ? "agent" : "human", agent ? agent.agent.id : person.id, agent ? person.id : null, agent ? agent.sessionId : null, parent, at);
}

function attribution(row: EventRow): Attribution {
  const actor: Attribution["actor"] =
    row.actor_kind === "agent" ? { kind: "agent", id: row.actor_id, name: row.agent_runtime ?? "agent", runtime: row.agent_runtime ?? "unknown" } : { kind: "human", id: row.actor_id, name: row.actor_name ?? "Former member" };
  return {
    actor,
    ...(row.on_behalf_of ? { onBehalfOf: { id: row.on_behalf_of, name: row.behalf_name ?? "Former member" } } : {}),
    ...(row.session_id ? { sessionId: row.session_id } : {}),
  };
}

function toEvent(row: EventRow): RefsEvent {
  const stored = JSON.parse(row.data);
  const data = row.kind === "task.commented" || row.kind === "pull.commented" ? { body: stored.body, html: renderMarkdown(stored.body ?? ""), editedAt: row.edited_at, ...(stored.thread ? { thread: stored.thread } : {}) } : stored;
  return { id: String(row.id), stream: row.stream, kind: row.kind, data, by: attribution(row), at: row.created_at, parent: row.parent === null ? null : String(row.parent) } as RefsEvent;
}

export async function readStream(db: D1Database, stream: Stream): Promise<RefsEvent[]> {
  const { results } = await db
    .prepare(
      "SELECT e.*, a.name AS actor_name, g.runtime AS agent_runtime, b.name AS behalf_name FROM events e LEFT JOIN users a ON a.id = e.actor_id LEFT JOIN agent_sessions g ON g.id = e.actor_id AND e.actor_kind = 'agent' LEFT JOIN users b ON b.id = e.on_behalf_of WHERE e.stream = ? ORDER BY e.id",
    )
    .bind(stream)
    .all<EventRow>();
  return results.map(toEvent);
}
