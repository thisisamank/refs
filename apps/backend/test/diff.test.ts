import assert from "node:assert/strict";
import { test } from "node:test";
import { compareCommits, lineDiff, mergeBase, taskChanges } from "../diff.ts";

function fakeRepo() {
  const commits: Record<string, { treeHash: string; parents: string[] }> = {
    a: { treeHash: "ta", parents: [] },
    b: { treeHash: "tb", parents: ["a"] },
    c: { treeHash: "tc", parents: ["b"] },
    d: { treeHash: "td", parents: ["b"] },
    m: { treeHash: "tm", parents: ["d", "c"] },
  };
  const trees: Record<string, ArtifactsTreeEntry[]> = {
    ta: [{ name: "file.txt", hash: "one", type: "blob", mode: "100644" }],
    tb: [{ name: "file.txt", hash: "two", type: "blob", mode: "100644" }],
    tc: [
      { name: "file.txt", hash: "three", type: "blob", mode: "100644" },
      { name: "new.txt", hash: "new", type: "blob", mode: "100644" },
    ],
    td: [{ name: "file.txt", hash: "four", type: "blob", mode: "100644" }],
    tm: [
      { name: "file.txt", hash: "four", type: "blob", mode: "100644" },
      { name: "new.txt", hash: "new", type: "blob", mode: "100644" },
    ],
  };
  const blobs: Record<string, string> = { one: "one\n", two: "one\ntwo\n", three: "one\nchanged\n", four: "branch\n", new: "new\n" };
  return {
    readCommit: async (hash: string) => {
      const commit = commits[hash];
      return commit ? { hash, ...commit, message: `commit ${hash}`, author: { name: "A", email: "a@example.com" }, committer: { name: "A", email: "a@example.com" }, authoredAt: 1, committedAt: 1 } : null;
    },
    readTree: async (hash: string) => trees[hash] ?? null,
    readBlob: async (hash: string) => (hash in blobs ? new Blob([blobs[hash]]) : null),
  } as unknown as ArtifactsRepo;
}

test("line diff preserves coordinates on both sides", () => {
  const diff = lineDiff("same\nold\nlast\n", "same\nnew\nlast\n");
  assert.deepEqual(diff.lines, [
    { kind: "context", text: "same", oldLine: 1, newLine: 1 },
    { kind: "add", text: "new", oldLine: null, newLine: 2 },
    { kind: "delete", text: "old", oldLine: 2, newLine: null },
    { kind: "context", text: "last", oldLine: 3, newLine: 3 },
  ]);
  assert.equal(diff.additions, 1);
  assert.equal(diff.deletions, 1);
});

test("finds the nearest common ancestor", async () => {
  assert.equal(await mergeBase(fakeRepo(), "c", "d"), "b");
});

test("compares trees and blobs with file totals", async () => {
  const changes = await compareCommits(fakeRepo(), "b", "c");
  assert.equal(changes.files.length, 2);
  assert.equal(changes.files[0].path, "file.txt");
  assert.equal(changes.files[0].additions, 1);
  assert.equal(changes.files[0].deletions, 1);
  assert.equal(changes.files[1].status, "added");
  assert.equal(changes.additions, 2);
  assert.equal(changes.deletions, 1);
});

test("a task that merged the default branch lists only its own commits", async () => {
  const changes = await taskChanges(fakeRepo(), "c", "m");
  assert.equal(changes.base, "c");
  assert.deepEqual(changes.commits.map((commit) => commit.hash).sort(), ["d", "m"]);
  assert.deepEqual(changes.files.map((file) => file.path), ["file.txt"]);
});
