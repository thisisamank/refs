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

function setup(message: string, refuseBranch: string | null = null) {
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
    log: async () => [
      { hash: head, parents: [base], message },
      { hash: base, parents: [], message: "Start" },
    ],
    [Symbol.dispose]() {},
  };
  const env = { DB: d1(migrated()), ARTIFACTS: { get: async () => handle } } as unknown as Env;
  const repo = { id: "repo", artifacts_name: "refs-art", default_branch: "main" } as RepoRecord;
  const commands: ReceiveCommands = { updates: [{ ref: branch, from: base, to: head }], capabilities: ["report-status", "side-band-64k", "agent=git/2"], length: 10 };
  const body = new Response("COMMANDS..PACKDATA").body!;
  return { requests, admit: () => admitAgentPush(env, 7, repo, commands, body) };
}

const commandsOf = (request: string) => [...request.matchAll(/([0-9a-f]{40}) ([0-9a-f]{40}) (refs\/[^\s\0]+)/g)].map((match) => `${match[1].slice(0, 1)} ${match[2].slice(0, 1)} ${match[3].replace(/[0-9a-f-]{36}$/, "<id>")}`);

test("a commit without a record is refused, and the task branch never moves", async () => {
  const { requests, admit } = setup("Fix typo\n");
  const { response, landed } = await admit();
  const text = await response.text();
  assert.equal(landed, false);
  assert.match(text, /ng refs\/heads\/tasks\/7 1111111 has no decision record/);
  assert.match(text, /\x02Fix the last commit with git commit --amend, then push again\.\n/);
  assert.deepEqual(requests.map(commandsOf), [["0 1 refs/quarantine/<id>"], ["1 0 refs/quarantine/<id>"]]);
  assert.ok(requests[0].endsWith("PACKDATA"));
  assert.doesNotMatch(requests[0], /side-band/);
});

test("a commit with a record, or Decision: none, lands and its ids are reported", async () => {
  const { requests, admit } = setup("Queue pushes\n\n```decision\ndecision: Queue pushes.\nreason:\n  - waitUntil drops work\n```\n");
  const { response, landed } = await admit();
  const text = await response.text();
  assert.equal(landed, true);
  assert.match(text, /ok refs\/heads\/tasks\/7\n/);
  assert.ok(text.includes(`${decisionIdFor(head, 0)} 1111111 Queue pushes.`));
  assert.deepEqual(requests.map(commandsOf), [["0 1 refs/quarantine/<id>"], ["b 1 refs/heads/tasks/7", "1 0 refs/quarantine/<id>"]]);

  const none = setup("Fix typo\n\nDecision: none\n");
  assert.equal((await none.admit()).landed, true);
});

test("a branch that moved during the check refuses the push and still releases the quarantine", async () => {
  const { requests, admit } = setup("Fix typo\n\nDecision: none\n", "stale ref");
  const { response, landed } = await admit();
  assert.equal(landed, false);
  assert.match(await response.text(), /ng refs\/heads\/tasks\/7 fetch first/);
  assert.equal(requests.length, 2);
});
