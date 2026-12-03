import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGraph } from "../code-index/graph.ts";
import type { ChangeSet } from "../contract/views.ts";
import { mentionedHandles } from "../agents.ts";
import { changedSymbols } from "../agent-runs.ts";

test("an agent mention counts only outside code and as a whole handle", () => {
  assert.deepEqual(mentionedHandles("@reviewer please look, and @security too"), ["reviewer", "security"]);
  assert.deepEqual(mentionedHandles("On pull request #3:\n\nthanks, @reviewer."), ["reviewer"]);
  assert.deepEqual(mentionedHandles("see `@reviewer` in the docs"), []);
  assert.deepEqual(mentionedHandles("```\n@reviewer\n```"), []);
  assert.deepEqual(mentionedHandles("mail ops@reviewer.dev"), []);
  assert.deepEqual(mentionedHandles("@reviewer/x and @agent/abc and @all"), []);
});

test("the changed declarations list each touched symbol with how often it is used", () => {
  const lib = ["export function total(items: number[]) {", "  return items.reduce((a, b) => a + b, 0);", "}", "", "export function unused() {", "  return 1;", "}"].join("\n");
  const app = ['import { total } from "./lib.ts";', "export function run() {", "  return total([1, 2]);", "}"].join("\n");
  const graph = buildGraph("abc", [{ path: "lib.ts", text: lib }, { path: "app.ts", text: app }], [], 0);
  const before = lib.replace("a + b", "b + a");
  const changes: ChangeSet = {
    base: "base",
    head: "abc",
    commits: [],
    files: [{ path: "lib.ts", status: "modified", kind: "text", additions: 1, deletions: 1, before, after: lib, truncated: false }],
    additions: 1,
    deletions: 1,
    truncated: false,
  };
  const found = changedSymbols(changes, graph);
  assert.equal(found.length, 1);
  assert.match(found[0], /^lib\.ts#total \(function, exported\) lib\.ts:1-3 · used 1 times$/);
});
