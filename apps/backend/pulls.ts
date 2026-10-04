import { now } from "./auth.ts";
import type { Actor } from "./contract/actor.ts";
import type { PullCounts, PullDetail, PullStatus, PullSummary } from "./contract/views.ts";
import { pullStream, recordEvent } from "./events.ts";
import { renderMarkdown } from "./markdown.ts";

export interface PullRecord {
  id: number;
  repo_id: string;
  repo_name: string;
  number: number;
  title: string;
  body: string;
  status: PullStatus;
  author_id: string;
  author: string;
  task_id: number | null;
  task_number: number | null;
  task_title: string | null;
  base_ref: string;
  head_ref: string;
  base_sha: string | null;
  head_sha: string | null;
  created_at: number;
  updated_at: number;
  closed_at: number | null;
  comments: number;
}

const SELECT_PULL = `SELECT p.*, r.name AS repo_name, a.name AS author, t.number AS task_number, t.title AS task_title,
  (SELECT count(*) FROM events e WHERE e.stream = 'pull:' || p.id AND e.kind = 'pull.commented') AS comments
  FROM pulls p JOIN repos r ON r.id = p.repo_id JOIN users a ON a.id = p.author_id LEFT JOIN tasks t ON t.id = p.task_id`;

const NEXT_NUMBER = "(SELECT coalesce(max(number), 0) + 1 FROM pulls WHERE repo_id = ?1)";

export function toPullSummary(row: PullRecord): PullSummary {
  return {
    number: row.number,
    repo: row.repo_name,
    title: row.title,
    status: row.status,
    author: { id: row.author_id, name: row.author },
    base: row.base_ref,
    head: row.head_ref,
    task: row.task_number !== null ? { number: row.task_number, title: row.task_title! } : null,
    comments: row.comments,
    createdAt: row.created_at,
    closedAt: row.closed_at,
  };
}

export function toPullDetail(row: PullRecord): PullDetail {
  return { ...toPullSummary(row), body: row.body, bodyHtml: row.body ? renderMarkdown(row.body) : null, updatedAt: row.updated_at };
}

export async function listPulls(db: D1Database, repoId: string, status: "open" | "closed"): Promise<{ items: PullRecord[]; counts: PullCounts }> {
  const [counts, rows] = await db.batch([
    db.prepare("SELECT sum(status = 'open') AS open, sum(status != 'open') AS closed FROM pulls WHERE repo_id = ?").bind(repoId),
    db.prepare(`${SELECT_PULL} WHERE p.repo_id = ? AND ${status === "open" ? "p.status = 'open'" : "p.status != 'open'"} ORDER BY p.number DESC LIMIT 100`).bind(repoId),
  ]);
  const totals = counts.results[0] as { open: number | null; closed: number | null };
  return { items: rows.results as PullRecord[], counts: { open: totals.open ?? 0, closed: totals.closed ?? 0 } };
}

export async function findPull(db: D1Database, repoId: string, number: number): Promise<PullRecord | null> {
  if (!Number.isInteger(number) || number < 1) return null;
  return db.prepare(`${SELECT_PULL} WHERE p.repo_id = ? AND p.number = ?`).bind(repoId, number).first<PullRecord>();
}

export async function openPulls(db: D1Database, repoId: string): Promise<PullRecord[]> {
  return (await db.prepare(`${SELECT_PULL} WHERE p.repo_id = ? AND p.status = 'open'`).bind(repoId).all<PullRecord>()).results;
}

export async function createPull(
  db: D1Database,
  actor: Actor,
  input: { repoId: string; title: string; body: string; authorId: string; taskId: number | null; base: string; head: string },
): Promise<number> {
  const at = now();
  const created = await db
    .prepare(`INSERT INTO pulls (repo_id, number, title, body, author_id, task_id, base_ref, head_ref, created_at, updated_at) VALUES (?1, ${NEXT_NUMBER}, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8) RETURNING id, number`)
    .bind(input.repoId, input.title, input.body, input.authorId, input.taskId, input.base, input.head, at)
    .first<{ id: number; number: number }>();
  await recordEvent(db, actor, pullStream(created!.id), "pull.opened", { title: input.title }, at).run();
  return created!.number;
}

function statusChange(db: D1Database, actor: Actor, pull: PullRecord, status: "open" | "closed", at: number, tips: { base: string; head: string } | null): D1PreparedStatement[] {
  return [
    db
      .prepare("UPDATE pulls SET status = ?, closed_at = ?, base_sha = ?, head_sha = ?, updated_at = ? WHERE id = ?")
      .bind(status, status === "closed" ? at : null, tips?.base ?? null, tips?.head ?? null, at, pull.id),
    recordEvent(db, actor, pullStream(pull.id), status === "closed" ? "pull.closed" : "pull.reopened", {}, at),
  ];
}

/** Closing freezes the branch tips, so the pull request keeps its diff after the branches move or go away. */
export async function setPullStatus(db: D1Database, actor: Actor, pull: PullRecord, status: "open" | "closed", tips: { base: string; head: string } | null): Promise<void> {
  if (status !== pull.status) await db.batch(statusChange(db, actor, pull, status, now(), tips));
}

export async function commentOnPull(db: D1Database, actor: Actor, pull: PullRecord, body: string, then?: { status: "open" | "closed"; tips: { base: string; head: string } | null }): Promise<number> {
  const at = now();
  const [inserted] = await db.batch([
    recordEvent(db, actor, pullStream(pull.id), "pull.commented", { body }, at),
    db.prepare("UPDATE pulls SET updated_at = ? WHERE id = ?").bind(at, pull.id),
    ...(then && then.status !== pull.status ? statusChange(db, actor, pull, then.status, at, then.tips) : []),
  ]);
  return inserted.meta.last_row_id;
}

export async function renamePull(db: D1Database, actor: Actor, pull: PullRecord, title: string): Promise<void> {
  if (title === pull.title) return;
  const at = now();
  await db.batch([
    db.prepare("UPDATE pulls SET title = ?, updated_at = ? WHERE id = ?").bind(title, at, pull.id),
    recordEvent(db, actor, pullStream(pull.id), "pull.renamed", { from: pull.title, to: title }, at),
  ]);
}

export function markMerged(db: D1Database, actor: Actor, pull: PullRecord, tips: { base: string; head: string }, at: number): D1PreparedStatement[] {
  return [
    db.prepare("UPDATE pulls SET status = 'merged', closed_at = ?, base_sha = ?, head_sha = ?, updated_at = ? WHERE id = ? AND status = 'open'").bind(at, tips.base, tips.head, at, pull.id),
    recordEvent(db, actor, pullStream(pull.id), "pull.merged", { head: tips.head }, at),
  ];
}

/** What an agent mentioned on a pull request receives: the comment, with where it was made. */
export function mentionText(pull: Pick<PullRecord, "number" | "head_ref" | "base_ref" | "repo_name">, origin: string, text: string): string {
  return `On pull request #${pull.number} (${pull.head_ref} → ${pull.base_ref}), ${origin}/${pull.repo_name}/pulls/${pull.number}:\n\n${text}`;
}
