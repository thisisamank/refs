import assert from "node:assert/strict";
import { test } from "node:test";
import { now } from "../auth.ts";
import type { Actor } from "../contract/actor.ts";
import { APPROVAL_WAIT_SECONDS, decidePermission, expirePermissions, pendingPermissions } from "../permissions.ts";
import { agentSessions } from "../sessions.ts";
import { d1, migrated, migration } from "./d1.ts";

const human: Actor = { kind: "human", person: { id: "u1", email: "a@x", name: "Aman", role: "owner" }, via: "token" } as Actor;

function seeded() {
  const sqlite = migrated();
  sqlite.exec(`INSERT INTO namespaces (id, slug, name, kind, created_at) VALUES ('ns', 'refs', 'refs', 'org', 0); INSERT INTO users (id, email, name, password_hash, created_at) VALUES ('u1', 'a@x', 'Aman', '', 0), ('u2', 'b@x', 'Bea', '', 0); INSERT INTO memberships (namespace_id, user_id, role, created_at) VALUES ('ns', 'u1', 'owner', 0), ('ns', 'u2', 'member', 0);
    INSERT INTO repos (id, namespace_id, name, visibility, artifacts_name, creator_id, created_at) VALUES ('r1', 'ns', 'refs', 'private', 'refs', 'u1', 0)`);
  sqlite.prepare("INSERT INTO agent_sessions (id, token_hash, user_id, repo_id, runtime, created_at, expires_at, mcp_session) VALUES ('s1', 'h', 'u1', 'r1', 'claude-code', 0, ?, 'm1')").run(now() + 3600);
  return sqlite;
}

function request(sqlite: ReturnType<typeof migrated>, requestId: string) {
  sqlite.prepare("INSERT INTO permission_requests (session_id, request_id, repo_id, tool, preview, created_at) VALUES ('s1', ?, 'r1', 'Bash', '{}', ?)").run(requestId, now());
}

test("pendingPermissions hides a decided request, and deciding twice is a no-op", async () => {
  const sqlite = seeded();
  const db = d1(sqlite);
  request(sqlite, "q1");
  request(sqlite, "q2");

  assert.deepEqual((await pendingPermissions(db, "r1", "u1")).map((p) => [p.requestId, p.canDecide]), [["q1", true], ["q2", true]]);
  assert.equal(await decidePermission(db, { ...human, person: { ...(human as { person: object }).person, id: "u2" } } as Actor, "r1", "s1", "q1", "allow"), false);
  assert.equal(await decidePermission(db, human, "r1", "s1", "q1", "allow"), true);
  assert.equal(await decidePermission(db, human, "r1", "s1", "q1", "deny"), false);

  assert.deepEqual((await pendingPermissions(db, "r1", "u1")).map((p) => p.requestId), ["q2"]);
  assert.equal(sqlite.prepare("SELECT behavior FROM permission_requests WHERE request_id = 'q1'").get()?.behavior, "allow");
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM events WHERE kind = 'agent.permission_decided'").get()?.n, 1);
});

test("refs_approve returns the decision recorded in permission_requests", async () => {
  const sqlite = seeded();
  request(sqlite, "q1");
  sqlite.exec("UPDATE permission_requests SET behavior = 'deny', decided_at = 1");
  const agent = agentSessions({ DB: d1(sqlite) } as Env, { waitUntil() {} }, "u1", "m1", "claude-code", "https://x");
  assert.equal(JSON.parse(await agent.approve("Bash", {}, "q1")).behavior, "deny");
  assert.equal(await agent.approve("Bash", {}, "q2", true), "Withdrawn.");
  assert.equal(sqlite.prepare("SELECT behavior FROM permission_requests WHERE request_id = 'q2'").get(), undefined);
});

test("a verdict given while the waiter was gone reaches the retry, and only for the input it was asked about", async () => {
  const sqlite = seeded();
  const db = d1(sqlite);
  const evicted = { idFromName: () => "r1", get: () => ({ awaitDecision: () => Promise.reject(new Error("evicted")) }) };
  const agent = agentSessions({ DB: db, REPO_HUB: evicted } as unknown as Env, { waitUntil() {} }, "u1", "m1", "claude-code", "https://x");
  await assert.rejects(agent.approve("Bash", { command: "ls" }, "q1"));
  assert.equal(await decidePermission(db, human, "r1", "s1", "q1", "allow"), true);

  assert.deepEqual(JSON.parse(await agent.approve("Bash", { command: "ls" }, "q1")), { behavior: "allow", updatedInput: { command: "ls" } });
  assert.equal(JSON.parse(await agent.approve("Bash", { command: "rm -rf /" }, "q1")).behavior, "deny");
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM events WHERE kind = 'agent.permission_requested'").get()?.n, 1);
});

test("expiry denies approvals past their window once, drops them from the portal, and names the next deadline", async () => {
  const sqlite = seeded();
  const db = d1(sqlite);
  const at = now();
  sqlite.prepare("INSERT INTO permission_requests (session_id, request_id, repo_id, tool, preview, created_at) VALUES ('s1', 'old', 'r1', 'Bash', '{}', ?), ('s1', 'new', 'r1', 'Bash', '{}', ?)").run(at - APPROVAL_WAIT_SECONDS, at - 60);

  const expire = async () => {
    const { expired, next } = await expirePermissions(db, "r1", at);
    return { expired: expired.map((row) => ({ ...row })), next };
  };
  assert.deepEqual(await expire(), { expired: [{ session_id: "s1", request_id: "old" }], next: at - 60 + APPROVAL_WAIT_SECONDS });
  assert.deepEqual(await expire(), { expired: [], next: at - 60 + APPROVAL_WAIT_SECONDS });
  assert.deepEqual((await pendingPermissions(db, "r1", "u1")).map((p) => p.requestId), ["new"]);
  assert.equal(await decidePermission(db, human, "r1", "s1", "old", "allow"), false);

  const agent = agentSessions({ DB: db } as Env, { waitUntil() {} }, "u1", "m1", "claude-code", "https://x");
  assert.deepEqual(JSON.parse(await agent.approve("Bash", {}, "old")), { behavior: "deny", message: "No one answered this approval on refs in time.", expired: true });
});

test("connect records the session's start event on the session", async () => {
  const sqlite = seeded();
  const agent = agentSessions({ DB: d1(sqlite) } as Env, { waitUntil() {} }, "u1", "m2", "claude-code", "https://x");
  await agent.connect({ repo: "refs/refs" });
  const row = sqlite.prepare("SELECT s.started_event, e.kind FROM agent_sessions s JOIN events e ON e.id = s.started_event WHERE s.mcp_session = 'm2'").get();
  assert.equal(row?.kind, "session.started");
});

test("no hot session or approval query scans a table", async () => {
  const sqlite = seeded();
  const seen: string[] = [];
  const db = d1(sqlite, seen);
  request(sqlite, "q1");
  sqlite.exec("UPDATE permission_requests SET behavior = 'allow', decided_at = 1");
  const agent = agentSessions({ DB: db } as Env, { waitUntil() {} }, "u1", "m1", "claude-code", "https://x");
  await agent.status();
  await agent.events("UserPromptSubmit");
  await agent.approve("Bash", {}, "q1");
  await pendingPermissions(db, "r1", "u1");
  await decidePermission(db, human, "r1", "s1", "q1", "allow");
  await expirePermissions(db, "r1", now());

  for (const sql of new Set(seen.filter((statement) => /^\s*(SELECT|UPDATE)/.test(statement)))) {
    const params = Array.from(sql.matchAll(/\?/g), () => null);
    const plan = sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params).map((row) => String(row.detail));
    assert.ok(!plan.some((step) => step.startsWith("SCAN")), `${sql}\n${plan.join("\n")}`);
  }
});

test("the migration backfills start events and permission requests, and can run again", () => {
  const sqlite = migrated("0019");
  sqlite.exec(`INSERT INTO repos (id, name, visibility, artifacts_name, creator_id, created_at) VALUES ('r1', 'refs', 'private', 'refs', 'u1', 0);
    INSERT INTO agent_sessions (id, token_hash, user_id, repo_id, runtime, created_at, expires_at) VALUES ('s1', 'h', 'u1', 'r1', 'claude-code', 0, 9);
    INSERT INTO events (stream, kind, data, actor_kind, actor_id, session_id, created_at) VALUES
      ('repo:r1', 'session.started', '{}', 'agent', 's1', 's1', 1),
      ('repo:r1', 'agent.permission_requested', '{"session":"s1","request_id":"q1","tool":"Bash","description":"","preview":"{}","task":3}', 'agent', 's1', 's1', 2),
      ('repo:r1', 'agent.permission_requested', '{"session":"s1","request_id":"q2","tool":"Edit","description":"","preview":"{}","task":null}', 'agent', 's1', 's1', 3),
      ('repo:r1', 'agent.permission_decided', '{"session":"s1","request_id":"q1","behavior":"allow"}', 'human', 'u1', NULL, 4),
      ('repo:r1', 'agent.permission_decided', '{"session":"s1","request_id":"q1","behavior":"deny"}', 'human', 'u1', NULL, 5)`);
  const sql = migration("0019_permission_requests.sql");
  sqlite.exec(sql);
  const backfill = sql.split(/;\n/).filter((statement) => /^\s*(INSERT|UPDATE)/.test(statement)).join(";\n");
  sqlite.exec(backfill);

  assert.equal(sqlite.prepare("SELECT started_event FROM agent_sessions").get()?.started_event, 1);
  assert.deepEqual(
    sqlite.prepare("SELECT request_id, tool, task, created_at, behavior, decided_at FROM permission_requests ORDER BY request_id").all().map((row) => ({ ...row })),
    [
      { request_id: "q1", tool: "Bash", task: 3, created_at: 2, behavior: "allow", decided_at: 4 },
      { request_id: "q2", tool: "Edit", task: null, created_at: 3, behavior: null, decided_at: null },
    ],
  );
});
