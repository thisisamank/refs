import assert from "node:assert/strict";
import { test } from "node:test";
import type { CiRunSummary } from "@refs/backend/contract";
import { commitCheck } from "../lib/commit-check.ts";

const run = (id: string, state: CiRunSummary["state"], pull: number | null = null): CiRunSummary => ({ id, sha: "e2b38f8", branch: "main", trigger: pull ? "pull_request" : "push", pull, state, trusted: true, trustReason: "", actor: { kind: "human", name: null }, supersededBy: null, createdAt: 0, endedAt: null });

test("a newer run of the branch replaces an older failure, and a cancelled run does not count", () => {
  assert.equal(commitCheck("a/b", [run("new", "succeeded"), run("old", "failed")])?.state, "succeeded");
  assert.equal(commitCheck("a/b", [run("stop", "cancelled"), run("old", "failed")])?.state, "failed");
  assert.equal(commitCheck("a/b", [run("pr", "running", 3), run("push", "succeeded")])?.state, "running");
  assert.equal(commitCheck("a/b", [run("pr", "failed", 3), run("push", "succeeded")])?.href, "/a/b/runs/pr");
  assert.equal(commitCheck("a/b", []), null);
});
