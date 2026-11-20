import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDecisions, decisionIdFor, DECISION_ID, MISSING_RECORD, narrative, parseDecisions, reviewCommits } from "../decision.ts";

const A = "DEC-01JB7Q3M8Z4K2N6V9XWRT5HYCE";
const B = "DEC-01JB6ZK2P0R8D4T1M7QWN3VXSA";
const SHA = "8f8b47dcf240385c09a95af895ecda6e97734b1e";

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
  const { decisions, problems } = parseDecisions(message, SHA);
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
  assert.deepEqual(parseDecisions("Fix typo in README\n", SHA), { decisions: [], problems: [] });
});

test("reports missing, unknown and malformed fields", () => {
  const { decisions, problems } = parseDecisions("x\n\n```decision\ndecision_id: DEC-nope\ntask: abc\nstatus: active\nreason: one\n```\n", SHA);
  assert.deepEqual(decisions, []);
  assert.deepEqual(
    problems.map((problem) => problem.field),
    ["status", "decision_id", "task", "decision", "reason"],
  );
});

test("rejects tabs, unclosed blocks and mixed nesting", () => {
  assert.match(parseDecisions("```decision\ndecision:\tx\n```\n", SHA).problems[0].message, /tabs/);
  assert.match(parseDecisions("```decision\ndecision: x\n", SHA).problems[0].message, /not closed/);
  assert.match(parseDecisions("```decision\nreason:\n  - a\n  b: c\n```\n", SHA).problems[0].message, /mixes/);
  assert.match(parseDecisions("```decision\nreason:\ndecision: x\n```\n", SHA).problems[0].message, /reason has no value/);
});

test("checks duplicates and supersedes across a push", () => {
  const record = parseDecisions(message, SHA).decisions[0];
  assert.deepEqual(checkDecisions([record], { known: new Set([B]) }), []);

  const problems = checkDecisions([record, record], { known: new Set() });
  assert.deepEqual(
    problems.map((problem) => problem.field),
    ["supersedes", "decision_id", "supersedes"],
  );
});

test("reviews pushed commits into records to index and problems that reject the push", () => {
  const sha = (n: number) => String(n).repeat(40);
  const bare = "Pick a queue\n\n```decision\ndecision: Queue pushes.\nreason:\n  - x\n```\n";
  const broken = "Try again\n\n```decision\ndecision: no reason\n```\n";
  const { records, problems } = reviewCommits(
    [
      { hash: sha(1), message: "Fix typo" },
      { hash: sha(2), message },
      { hash: sha(3), message: bare },
      { hash: sha(4), message: broken },
      { hash: sha(5), message },
      { hash: sha(6), message: "Fix typo\n\nDecision: none\n" },
      { hash: sha(7), message: "Merge main", parents: [sha(5), sha(6)] },
    ],
    { task: 52, known: new Set([B]) },
  );
  assert.deepEqual(
    records.map(({ commit, record }) => [commit, record.decisionId, record.task]),
    [
      [sha(2), A, 52],
      [sha(3), decisionIdFor(sha(3), 0), 52],
    ],
  );
  assert.deepEqual(problems, [
    { commit: sha(1), message: MISSING_RECORD },
    { commit: sha(4), message: "decision block 1: reason is required." },
    { commit: sha(5), message: `${A} already exists.` },
  ]);
});

test("derives a stable, valid id from the commit and the block's position", () => {
  const first = decisionIdFor(SHA, 0);
  assert.match(first, DECISION_ID);
  assert.equal(first, decisionIdFor(SHA, 0));
  assert.notEqual(first, decisionIdFor(SHA, 1));
  assert.notEqual(first, decisionIdFor("1".repeat(40), 0));
  const two = parseDecisions("x\n\n```decision\ndecision: a\nreason:\n  - r\n```\n\n```decision\ndecision: b\nreason:\n  - r\n```\n", SHA).decisions;
  assert.deepEqual(two.map((record) => [record.decisionId, record.task]), [[decisionIdFor(SHA, 0), null], [decisionIdFor(SHA, 1), null]]);
});

test("supersedes names a decision by id, or by its commit and block number", () => {
  const record = parseDecisions(`x\n\n\`\`\`decision\ndecision: a\nreason:\n  - r\nsupersedes:\n  - ${SHA}#2\n  - ${A}\n\`\`\`\n`, "1".repeat(40)).decisions[0];
  assert.deepEqual(record.supersedes, [decisionIdFor(SHA, 1), A]);
  const { problems } = parseDecisions(`x\n\n\`\`\`decision\ndecision: a\nreason:\n  - r\nsupersedes:\n  - 8ead82f#1\n\`\`\`\n`, SHA);
  assert.deepEqual(problems.map((problem) => problem.field), ["supersedes"]);
});

test("a record keeps the task it names, and without a task held or named it links to none", () => {
  const other = "x\n\n```decision\ntask: 9\ndecision: a\nreason:\n  - r\n```\n";
  const bare = "x\n\n```decision\ndecision: a\nreason:\n  - r\n```\n";
  const review = reviewCommits([{ hash: SHA, message: other }], { task: 52, known: new Set() });
  assert.deepEqual([review.problems, review.records.map(({ record }) => record.task)], [[], [9]]);
  assert.deepEqual(reviewCommits([{ hash: SHA, message: bare }], { task: null, known: new Set() }).records.map(({ record }) => record.task), [null]);
});

test("narrative keeps the body and drops the subject and decision blocks", () => {
  assert.equal(narrative(message), "Session writes were racing under concurrent logins.");
  assert.equal(narrative("Subject only"), "");
  assert.equal(narrative("Fix typo\n\nOnly words.\n\nDecision: none\n"), "Only words.");
});

test("a commit with more decision blocks than allowed is refused, and no block past the cap gets an id", () => {
  const block = "```decision\ndecision: Keep it.\nreason:\n  - It works.\n```";
  const message = `Subject\n\n${Array.from({ length: 33 }, () => block).join("\n\n")}`;
  const { decisions, problems } = parseDecisions(message, "a".repeat(40));
  assert.equal(decisions.length, 32);
  assert.ok(decisions.every((record) => !record.decisionId.includes("undefined")));
  assert.ok(problems.some((problem) => /at most 32/.test(problem.message)));
});

test("narrative drops trailing git trailers and collapses runs of blank lines", () => {
  const message = "Subject\n\nFirst paragraph.\n\n\n\nSecond paragraph: with a colon.\n\n```decision\ndecision: Keep it.\nreason:\n  - It works.\n```\n\nCo-Authored-By: Claude <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_x\n";
  assert.equal(narrative(message), "First paragraph.\n\nSecond paragraph: with a colon.");
});
