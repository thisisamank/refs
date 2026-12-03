import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { decisionIdFor } from "@refs/protocol";
import { admitAgentPush } from "../decisions.ts";
import type { ReceiveCommands } from "../git.ts";
import type { RepoRecord } from "../repos.ts";
import { d1, migrated } from "./d1.ts";

const base = "b".repeat(40);
const head = "1".repeat(40);
const zero = "0".repeat(40);
const branch = "refs/heads/tasks/7";

function pkt(line: string): string {
  return (line.length + 4).toString(16).padStart(4, "0") + line;
}

type Commit = { hash: string; parents: string[]; message: string };

function firstParents(history: ReadonlyMap<string, Commit>, ref: string): Commit[] {
  const seen: Commit[] = [];
  for (let commit = history.get(ref); commit; commit = history.get(commit.parents[0])) seen.push(commit);
  return seen;
}

function setup(message: string, refuseBranch: string | null = null, history = new Map<string, Commit>([[head, { hash: head, parents: [base], message }], [base, { hash: base, parents: [], message: "Start" }]]), update = { from: base, to: head }) {
  const requests: string[] = [];
  mock.method(globalThis, "fetch", async (_url: string, init: { body: ReadableStream<Uint8Array> }) => {
    const body = Buffer.from(await new Response(init.body).arrayBuffer()).toString("latin1");
    requests.push(body);
    const refs = [...body.matchAll(/[0-9a-f]{40} [0-9a-f]{40} (refs\/[^\s\0]+)/g)].map((match) => match[1]);
    return new Response(pkt("unpack ok\n") + refs.map((ref) => pkt(ref === branch && refuseBranch ? `ng ${ref} ${refuseBranch}\n` : `ok ${ref}\n`)).join("") + "0000");
  });
  const handle = {
    info: async () => ({ remote: "https://artifacts.test/refs-art" }),
    createToken: async () => ({ plaintext: "t" }),
    log: async ({ ref }: { ref: string }) => firstParents(history, ref),
    [Symbol.dispose]() {},
  };
  const env = { DB: d1(migrated()), ARTIFACTS: { get: async () => handle } } as unknown as Env;
  const repo = { id: "repo", artifacts_name: "refs-art", default_branch: "main" } as RepoRecord;
  const commands: ReceiveCommands = { updates: [{ ref: branch, ...update }], capabilities: ["report-status", "side-band-64k", "agent=git/2"], length: 10 };
  const body = new Response("COMMANDS..PACKDATA").body!;
  return { requests, admit: () => admitAgentPush(env, repo, commands, body) };
}

const commandsOf = (request: string) => [...request.matchAll(/([0-9a-f]{40}) ([0-9a-f]{40}) (refs\/[^\s\0]+)/g)].map((match) => `${match[1].slice(0, 1)} ${match[2].slice(0, 1)} ${match[3].replace(/[0-9a-f-]{36}$/, "<id>")}`);

test("a record that does not say what it costs to reverse is refused, and the task branch never moves", async () => {
  const { requests, admit } = setup("Queue pushes\n\n```decision\ndecision: Queue pushes.\nreason:\n  - waitUntil drops work\n```\n");
  const { response, landed } = await admit();
  const text = await response.text();
  assert.equal(landed, false);
  assert.match(text, /ng refs\/heads\/tasks\/7 1111111 "Queue pushes\.": to_reverse is required/);
  assert.match(text, /\x02Fix the last commit with git commit --amend, then push again\.\n/);
  assert.deepEqual(requests.map(commandsOf), [["0 1 refs/quarantine/<id>"], ["1 0 refs/quarantine/<id>"]]);
  assert.ok(requests[0].endsWith("PACKDATA"));
  assert.doesNotMatch(requests[0], /side-band/);
});

test("a commit with a record, or with none, lands and its ids are reported", async () => {
  const { requests, admit } = setup("Queue pushes\n\n```decision\ndecision: Queue pushes.\nreason:\n  - waitUntil drops work\nto_reverse: Push handling moves to a new service.\n```\n");
  const { response, landed } = await admit();
  const text = await response.text();
  assert.equal(landed, true);
  assert.match(text, /ok refs\/heads\/tasks\/7\n/);
  assert.ok(text.includes(`${decisionIdFor(head, 0)} 1111111 Queue pushes.`));
  assert.deepEqual(requests.map(commandsOf), [["0 1 refs/quarantine/<id>"], ["b 1 refs/heads/tasks/7", "1 0 refs/quarantine/<id>"]]);

  const none = setup("Fix typo\n");
  assert.equal((await none.admit()).landed, true);
});

test("a push after the task branch was merged checks only its new commits, not the default branch's history", async () => {
  const root = "a".repeat(40);
  const merge = "c".repeat(40);
  const next = "d".repeat(40);
  const history = new Map<string, Commit>([
    [root, { hash: root, parents: [], message: "Initial commit\n" }],
    [base, { hash: base, parents: [root], message: "Earlier task work\n\nDecision: none\n" }],
    [merge, { hash: merge, parents: [root, base], message: "Merge pull request #1 from tasks/7\n" }],
    [next, { hash: next, parents: [merge], message: "More task work\n\nDecision: none\n" }],
  ]);
  const { admit } = setup("", null, history, { from: base, to: next });
  const { response, landed } = await admit();
  assert.equal(landed, true, await response.text());
});

test("a branch that moved during the check refuses the push and still releases the quarantine", async () => {
  const { requests, admit } = setup("Fix typo\n\nDecision: none\n", "stale ref");
  const { response, landed } = await admit();
  assert.equal(landed, false);
  assert.match(await response.text(), /ng refs\/heads\/tasks\/7 fetch first/);
  assert.equal(requests.length, 2);
});
