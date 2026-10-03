import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeFrame, parseClientFrame, parseServerFrame, refProblem } from "../wire.ts";

test("round-trips client and server frames", () => {
  const hello = { v: 1, type: "hello", id: "1", after: null } as const;
  assert.deepEqual(parseClientFrame(encodeFrame(hello)), hello);

  const event = { v: 1, type: "event", id: "42", event: "repo.pushed", ref: "refs/heads/tasks/52", from: "a", to: "b", by: { session: "s", actor: "claude-code" } } as const;
  assert.deepEqual(parseServerFrame(encodeFrame(event)), event);

  const problem = { v: 1, type: "problem", id: "43", commit: "c3", message: "decision block 1: reason is required." } as const;
  assert.deepEqual(parseServerFrame(encodeFrame(problem)), problem);
});

test("rejects malformed frames", () => {
  assert.equal(parseClientFrame("not json"), null);
  assert.equal(parseClientFrame(JSON.stringify({ v: 2, type: "ping", id: "1" })), null);
  assert.equal(parseClientFrame(JSON.stringify({ v: 1, type: "ack", id: "1" })), null);
  assert.equal(parseClientFrame(JSON.stringify({ v: 1, type: "instruction", id: "1", body: "x" })), null);
  assert.equal(parseServerFrame(JSON.stringify({ v: 1, type: "instruction", id: "1", body: "x", by: {} })), null);
});

test("sessions may only update their own task branch", () => {
  assert.equal(refProblem(52, { ref: "refs/heads/tasks/52", from: "a", to: "b" }), null);
  assert.match(refProblem(52, { ref: "refs/heads/main", from: "a", to: "b" })!, /only push to refs\/heads\/tasks\/52/);
  assert.match(refProblem(52, { ref: "refs/heads/tasks/52", from: "a", to: null })!, /cannot delete/);
  assert.match(refProblem(null, { ref: "refs/heads/tasks/52", from: "a", to: "b" })!, /no task/);
});
