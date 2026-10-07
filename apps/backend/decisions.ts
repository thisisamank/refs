import { reviewCommits, type CommitReview, type ReviewedCommit } from "@refs/protocol";
import { setThreadStatus, type ThreadRecord } from "./pulls.ts";
import { now } from "./auth.ts";
import { recordEvent, repoStream, type Recorder } from "./events.ts";
import type { RefUpdate } from "./git.ts";
import type { RepoRecord } from "./repos.ts";

const MAX_COMMITS_PER_UPDATE = 200;

/** Commits an update added to its branch, oldest first: back to `from`, or for a new branch, back to the default branch. */
async function addedCommits(repo: ArtifactsRepo, update: RefUpdate, defaultBranch: string): Promise<ReviewedCommit[]> {
  if (!update.to) return [];
  const base = update.from ? new Set([update.from]) : new Set((await repo.log({ ref: defaultBranch, limit: 1000 })).map((commit) => commit.hash));
  const added: ReviewedCommit[] = [];
  for (const commit of await repo.log({ ref: update.to, limit: MAX_COMMITS_PER_UPDATE })) {
    if (base.has(commit.hash)) break;
    added.push({ hash: commit.hash, message: commit.message });
  }
  return added.reverse();
}

/**
 * Indexes the decision records a push added under `task` and reports every invalid one as a `session.problem` event.
 * Records belong to the pushing agent's session, or to no session when refs found the push itself.
 * Safe to repeat for the same push: a record is not a duplicate of itself from the same commit.
 */
export async function indexPush(env: Env, actor: Recorder, task: number, repo: RepoRecord, updates: readonly RefUpdate[]): Promise<void> {
  const db = env.DB;
  const taskId = await db.prepare("SELECT id FROM tasks WHERE repo_id = ? AND number = ?").bind(repo.id, task).first<number>("id");
  if (taskId === null) return;

  using artifacts = await env.ARTIFACTS.get(repo.artifacts_name);
  const commits = (await Promise.all(updates.map((update) => addedCommits(artifacts, update, repo.default_branch)))).flat();
  if (!commits.length) return;

  const referenced = commits.flatMap((commit) => [...commit.message.matchAll(/DEC-[0-9A-HJKMNP-TV-Z]{26}/g)].map((match) => match[0]));
  const { results } = await db
    .prepare("SELECT id FROM decisions WHERE id IN (SELECT value FROM json_each(?)) AND commit_sha NOT IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(referenced), JSON.stringify(commits.map((commit) => commit.hash)))
    .all<{ id: string }>();
  const review = reviewCommits(commits, { task, known: new Set(results.map((row) => row.id)) });

  const at = now();
  const statements = [
    ...review.records.flatMap(({ commit, record }) => [
      db.prepare("INSERT OR IGNORE INTO decisions (id, task_id, session_id, commit_sha, data, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(record.decisionId, taskId, actor.kind === "agent" ? actor.sessionId : null, commit, JSON.stringify(record), at),
      db.prepare("UPDATE decisions SET superseded_by = ? WHERE id IN (SELECT value FROM json_each(?)) AND superseded_by IS NULL").bind(record.decisionId, JSON.stringify(record.supersedes)),
    ]),
    ...review.problems.map((problem) => recordEvent(db, actor, repoStream(repo.id), "session.problem", problem, at, null, `${problem.commit}:${problem.message}`)),
  ];
  if (statements.length) await db.batch(statements);
  await addressSteers(db, actor, repo, review.records);
}

/** Marks open threads on the decisions these records supersede as addressed by the commit that carries each record. */
export async function addressSteers(db: D1Database, actor: Recorder, repo: RepoRecord, records: CommitReview["records"]): Promise<void> {
  const superseding = new Map(records.flatMap(({ commit, record }) => record.supersedes.map((id) => [id, commit] as const)));
  if (!superseding.size) return;
  const { results } = await db
    .prepare("SELECT t.* FROM review_threads t JOIN pulls p ON p.id = t.pull_id WHERE p.repo_id = ? AND t.status = 'open' AND t.decision_id IN (SELECT value FROM json_each(?))")
    .bind(repo.id, JSON.stringify([...superseding.keys()]))
    .all<ThreadRecord>();
  for (const thread of results) await setThreadStatus(db, actor, { id: thread.pull_id }, thread, "addressed", superseding.get(thread.decision_id!)!);
}
