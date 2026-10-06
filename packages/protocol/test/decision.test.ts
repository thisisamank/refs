import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDecisions, narrative, parseDecisions, reviewCommits } from "../decision.ts";

const A = "DEC-01JB7Q3M8Z4K2N6V9XWRT5HYCE";
const B = "DEC-01JB6ZK2P0R8D4T1M7QWN3VXSA";

const message = `Move session storage to Durable Objects

Session writes were racing under concurrent logins.

\`\`\`decision
decision_id: ${A}
task: 52
decision: "Store sessions in Durable Objects rather than D1."
reason:
  - Need serialization for concurrent session mutation
  - Avoid stale replica reads during authentication
alternatives_considered:
  - D1
  - KV
rejected:
  D1: Read replication complicates authoritative session state.
  KV: 'Eventual consistency isn''t suitable.'
evidence:
  - src/auth/session.ts
supersedes:
  - ${B}
\`\`\`
`;

test("parses a full decision record", () => {
  const { decisions, problems } = parseDecisions(message);
  assert.deepEqual(problems, []);
  assert.deepEqual(decisions, [
    {
      decisionId: A,
      task: 52,
      decision: "Store sessions in Durable Objects rather than D1.",
      reason: ["Need serialization for concurrent session mutation", "Avoid stale replica reads during authentication"],
      alternativesConsidered: ["D1", "KV"],
      rejected: { D1: "Read replication complicates authoritative session state.", KV: "Eventual consistency isn't suitable." },
      assumptions: [],
      affectedComponents: [],
      evidence: ["src/auth/session.ts"],
      supersedes: [B],
    },
  ]);
});

test("a plain commit message has no decisions", () => {
  assert.deepEqual(parseDecisions("Fix typo in README\n"), { decisions: [], problems: [] });
});

test("reports missing, unknown and malformed fields", () => {
  const { decisions, problems } = parseDecisions("x\n\n```decision\ndecision_id: DEC-nope\ntask: abc\nstatus: active\nreason: one\n```\n");
  assert.deepEqual(decisions, []);
  assert.deepEqual(
    problems.map((problem) => problem.field),
    ["status", "decision_id", "task", "decision", "reason"],
  );
});

test("rejects tabs, unclosed blocks and mixed nesting", () => {
  assert.match(parseDecisions("```decision\ndecision:\tx\n```\n").problems[0].message, /tabs/);
  assert.match(parseDecisions("```decision\ndecision: x\n").problems[0].message, /not closed/);
  assert.match(parseDecisions("```decision\nreason:\n  - a\n  b: c\n```\n").problems[0].message, /mixes/);
  assert.match(parseDecisions("```decision\nreason:\ndecision: x\n```\n").problems[0].message, /reason has no value/);
});

test("checks task, duplicates and supersedes across a push", () => {
  const record = parseDecisions(message).decisions[0];
  assert.deepEqual(checkDecisions([record], { task: 52, known: new Set([B]) }), []);

  const problems = checkDecisions([record, record], { task: 53, known: new Set() });
  assert.deepEqual(
    problems.map((problem) => problem.field),
    ["task", "supersedes", "task", "decision_id", "supersedes"],
  );
});

test("reviews pushed commits into records to index and problems to report", () => {
  const broken = "Try again\n\n```decision\ndecision: no id\nreason:\n  - x\n```\n";
  const { records, problems } = reviewCommits(
    [
      { hash: "c1", message: "Fix typo" },
      { hash: "c2", message },
      { hash: "c3", message: broken },
      { hash: "c4", message },
    ],
    { task: 52, known: new Set([B]) },
  );
  assert.deepEqual(
    records.map(({ commit, record }) => [commit, record.decisionId]),
    [["c2", A]],
  );
  assert.deepEqual(problems, [
    { commit: "c3", message: "decision block 1: decision_id is required." },
    { commit: "c3", message: "decision block 1: task is required." },
    { commit: "c4", message: `${A} already exists.` },
  ]);
});

test("narrative keeps the body and drops the subject and decision blocks", () => {
  assert.equal(narrative(message), "Session writes were racing under concurrent logins.");
  assert.equal(narrative("Subject only"), "");
});
