import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { DecisionRecord } from "@refs/protocol";
import type { Actor } from "../contract/actor.ts";
import { addressSteers } from "../decisions.ts";
import { createPull, findPull, listBranches, toPullDetail } from "../pulls.ts";
import type { RepoRecord } from "../repos.ts";

const migrations = new URL("../../../migrations/", import.meta.url);

function d1(sqlite: DatabaseSync): D1Database {
  const prepare = (sql: string, params: unknown[] = []): D1PreparedStatement =>
    ({
      bind: (...values: unknown[]) => prepare(sql, values),
      all: async () => ({ results: sqlite.prepare(sql).all(...(params as never[])) }),
      first: async () => sqlite.prepare(sql).get(...(params as never[])) ?? null,
      run: async () => ({ meta: { last_row_id: Number(sqlite.prepare(sql).run(...(params as never[])).lastInsertRowid) } }),
    }) as unknown as D1PreparedStatement;
  return { prepare, batch: async (statements: D1PreparedStatement[]) => Promise.all(statements.map((statement) => statement.run())) } as unknown as D1Database;
}

function migrated(): DatabaseSync {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(migrations).sort()) sqlite.exec(readFileSync(new URL(file, migrations), "utf8"));
  sqlite.exec("PRAGMA foreign_keys = OFF");
  return sqlite;
}

const agent: Actor = {
  kind: "agent",
  agent: { id: "claude", name: "Claude Code", runtime: "claude-code" } as never,
  onBehalfOf: { id: "u1", name: "Aman" } as never,
  sessionId: "s1",
  grant: { repos: "all", tasks: [{ number: 7 }] } as never,
};
const record = (id: string, supersedes: string[]): DecisionRecord => ({ decisionId: id, task: 7, decision: "x", reason: ["y"], alternativesConsidered: [], rejected: {}, assumptions: [], affectedComponents: [], evidence: [], supersedes });

test("a thread anchors to lines or to a decision, never both or neither", () => {
  const sqlite = migrated();
  const insert = sqlite.prepare("INSERT INTO review_threads (pull_id, path, side, start_line, end_side, end_line, decision_id, revision, code, created_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, 'r', 'c', 0, 0)");
  insert.run("a.ts", "additions", 1, "additions", 2, null);
  insert.run(null, null, null, null, null, "DEC-A");
  assert.throws(() => insert.run("a.ts", "additions", 1, "additions", 2, "DEC-A"));
  assert.throws(() => insert.run(null, null, null, null, null, null));
});

test("a pushed decision that supersedes a steered one marks its open threads addressed", async () => {
  const sqlite = migrated();
  sqlite.exec("INSERT INTO pulls (id, repo_id, number, title, author_id, base_ref, head_ref, created_at, updated_at) VALUES (1, 'repo', 1, 't', 'u1', 'main', 'tasks/7', 0, 0), (2, 'other', 1, 't', 'u1', 'main', 'tasks/7', 0, 0)");
  const insert = sqlite.prepare("INSERT INTO review_threads (pull_id, decision_id, status, revision, code, created_at, updated_at) VALUES (?, ?, ?, 'r', 'c', 0, 0)");
  insert.run(1, "DEC-A", "open");
  insert.run(1, "DEC-A", "resolved");
  insert.run(1, "DEC-B", "open");
  insert.run(2, "DEC-A", "open");

  await addressSteers(d1(sqlite), agent, { id: "repo" } as RepoRecord, [{ commit: "c0ffee", record: record("DEC-C", ["DEC-A"]) }]);

  const rows = sqlite.prepare("SELECT id, status, addressed_commit FROM review_threads ORDER BY id").all();
  assert.deepEqual(
    rows.map((row) => ({ ...row })),
    [
      { id: 1, status: "addressed", addressed_commit: "c0ffee" },
      { id: 2, status: "resolved", addressed_commit: null },
      { id: 3, status: "open", addressed_commit: null },
      { id: 4, status: "open", addressed_commit: null },
    ],
  );
  const events = sqlite.prepare("SELECT kind, data FROM events").all();
  assert.deepEqual(
    events.map((event) => ({ ...event })),
    [{ kind: "pull.thread_addressed", data: JSON.stringify({ thread: 1, commit: "c0ffee" }) }],
  );
});

test("a branched pull request knows where it started, and its source lists it", async () => {
  const sqlite = migrated();
  sqlite.exec("INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES ('u1', 'a@example.com', 'Aman', 'x', 'owner', 0)");
  sqlite.exec("INSERT INTO namespaces (id, slug, name, created_at) VALUES ('ns', 'refs', 'refs', 0)");
  sqlite.exec("INSERT INTO repos (id, namespace_id, name, visibility, artifacts_name, creator_id, created_at) VALUES ('repo', 'ns', 'source', 'private', 'source', 'u1', 0)");
  const db = d1(sqlite);
  const human: Actor = { kind: "human", person: { id: "u1", name: "Aman" } as never, via: "session" };
  const pull = { repoId: "repo", title: "Sessions in DOs", body: "", authorId: "u1", taskId: null, base: "main" };
  const source = (await findPull(db, "repo", await createPull(db, human, { ...pull, head: "tasks/7" })))!;
  const branched = await createPull(db, human, { ...pull, title: "Sessions in D1", head: "tasks/8", branchedFrom: { pull: source.id, commit: "c0ffee" } });

  assert.deepEqual(toPullDetail((await findPull(db, "repo", branched))!).branchedFrom, { number: source.number, title: "Sessions in DOs", commit: "c0ffee" });
  assert.equal(toPullDetail(source).branchedFrom, null);
  assert.deepEqual((await listBranches(db, source)).map((row) => [row.number, row.branched_at]), [[branched, "c0ffee"]]);
});
