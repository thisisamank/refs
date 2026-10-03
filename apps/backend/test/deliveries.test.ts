import assert from "node:assert/strict";
import { test } from "node:test";
import { framesFor, type DeliverableRow } from "../deliveries.ts";

const me = { session: "s1", taskStream: "task:7", repoStream: "repo:r", branchRef: "refs/heads/tasks/52" };
const push = (session: string | null, ref = "refs/heads/tasks/52"): DeliverableRow => ({
  id: 10,
  stream: "repo:r",
  kind: "repo.pushed",
  data: JSON.stringify({ updates: [{ ref, from: "a", to: "b" }] }),
  session_id: session,
  actor: session ? "codex" : "Aman",
});

test("delivers pushes to the task branch by others, never the session's own", () => {
  assert.deepEqual(framesFor(push("s2"), me), [{ v: 1, type: "event", id: "10", event: "repo.pushed", ref: "refs/heads/tasks/52", from: "a", to: "b", by: { session: "s2", actor: "codex" } }]);
  assert.deepEqual(framesFor(push(null), me)[0].type === "event" && framesFor(push(null), me)[0].by, { session: null, actor: "Aman" });
  assert.deepEqual(framesFor(push("s1"), me), []);
  assert.deepEqual(framesFor(push("s2", "refs/heads/main"), me), []);
});

test("delivers problems only to the session that pushed the commit", () => {
  const problem: DeliverableRow = { id: 11, stream: "task:7", kind: "session.problem", data: JSON.stringify({ commit: "c3", message: "reason is required." }), session_id: "s1", actor: "claude-code" };
  assert.deepEqual(framesFor(problem, me), [{ v: 1, type: "problem", id: "11", commit: "c3", message: "reason is required." }]);
  assert.deepEqual(framesFor({ ...problem, session_id: "s2" }, me), []);
});

test("delivers instructions and stop only to the session they address", () => {
  const instructed: DeliverableRow = { id: 12, stream: "task:7", kind: "session.instructed", data: JSON.stringify({ session: "s1", body: "Use KV" }), session_id: null, actor: "Aman" };
  assert.deepEqual(framesFor(instructed, me), [{ v: 1, type: "instruction", id: "12", body: "Use KV", by: { person: "Aman" } }]);
  assert.deepEqual(framesFor(instructed, { ...me, session: "s2" }), []);

  const ended: DeliverableRow = { id: 13, stream: "task:7", kind: "session.ended", data: JSON.stringify({ session: "s1", outcome: "finished", reason: "Stopped by a human." }), session_id: null, actor: "Aman" };
  assert.deepEqual(framesFor(ended, me), [{ v: 1, type: "stop", id: "13", reason: "Stopped by a human." }]);
  assert.deepEqual(framesFor(ended, { ...me, session: "s2" }), []);
});
