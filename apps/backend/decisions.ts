import { reviewCommits, type ReviewedCommit } from "@refs/protocol";
import { now } from "./auth.ts";
import type { Actor } from "./contract/actor.ts";
import { recordEvent, repoStream } from "./events.ts";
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

/** Indexes the decision records in an agent's push and reports every invalid one to the session as a `session.problem` event. */
export async function indexAgentPush(env: Env, actor: Extract<Actor, { kind: "agent" }>, repo: RepoRecord, updates: readonly RefUpdate[]): Promise<void> {
  const db = env.DB;
  const task = actor.grant.tasks === "all" ? null : actor.grant.tasks[0];
  const taskId = await db.prepare("SELECT task_id FROM agent_sessions WHERE id = ?").bind(actor.sessionId).first<number | null>("task_id");
  if (!task || taskId === null) return;

  using artifacts = await env.ARTIFACTS.get(repo.artifacts_name);
  const commits = (await Promise.all(updates.map((update) => addedCommits(artifacts, update, repo.default_branch)))).flat();
  if (!commits.length) return;

  const referenced = commits.flatMap((commit) => [...commit.message.matchAll(/DEC-[0-9A-HJKMNP-TV-Z]{26}/g)].map((match) => match[0]));
  const { results } = await db.prepare("SELECT id FROM decisions WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(referenced)).all<{ id: string }>();
  const review = reviewCommits(commits, { task: task.number, known: new Set(results.map((row) => row.id)) });

  const at = now();
  const statements = [
    ...review.records.flatMap(({ commit, record }) => [
      db.prepare("INSERT OR IGNORE INTO decisions (id, task_id, session_id, commit_sha, data, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(record.decisionId, taskId, actor.sessionId, commit, JSON.stringify(record), at),
      db.prepare("UPDATE decisions SET superseded_by = ? WHERE id IN (SELECT value FROM json_each(?)) AND superseded_by IS NULL").bind(record.decisionId, JSON.stringify(record.supersedes)),
    ]),
    ...review.problems.map((problem) => recordEvent(db, actor, repoStream(repo.id), "session.problem", problem, at)),
  ];
  if (statements.length) await db.batch(statements);
}
