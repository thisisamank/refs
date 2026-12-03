import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDecisions, decisionIdFor, DECISION_ID, MISSING_COST, narrative, netDecisions, parseDecisions, reviewCommits } from "../decision.ts";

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
      decision: "Store sessions in Durable Objects rather than D1.",
      toReverse: "",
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
    ["status", "decision_id", "decision", "reason"],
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
    { known: new Set([B]) },
  );
  assert.deepEqual(
    records.map(({ commit, record }) => [commit, record.decisionId]),
    [
      [sha(2), A],
      [sha(3), decisionIdFor(sha(3), 0)],
    ],
  );
  assert.deepEqual(problems, [
    { commit: sha(4), message: "decision block 1: reason is required." },
    { commit: sha(5), message: `${A} already exists.` },
  ]);
});

test("a strict review refuses a record that does not say what it costs to reverse", () => {
  const without = "Pick a queue\n\n```decision\ndecision: Queue pushes.\nreason:\n  - x\n```\n";
  const withCost = without.replace("```\n", "to_reverse: Teams build on the queue.\n```\n");
  const review = (text: string) => reviewCommits([{ hash: "3".repeat(40), message: text }], { known: new Set(), strict: true });
  assert.deepEqual(review(without).problems, [{ commit: "3".repeat(40), message: `"Queue pushes.": ${MISSING_COST}` }]);
  assert.deepEqual(review(withCost).problems, []);
  assert.equal(review(withCost).records[0].record.toReverse, "Teams build on the queue.");
  assert.deepEqual(review("Fix typo").problems, []);
});

test("net decisions leave out a superseded decision and a repeated sentence", () => {
  const entry = (decisionId: string, decision: string, supersedes: string[] = []) => ({ record: { ...parseDecisions(message, SHA).decisions[0], decisionId, decision, supersedes } });
  const net = netDecisions([entry("a", "Use a separate Worker."), entry("b", "Limit jobs."), entry("c", "Limit jobs."), entry("d", "Use the main Worker.", ["a"])]);
  assert.deepEqual(net.map(({ record }) => record.decisionId), ["b", "d"]);
});

test("derives a stable, valid id from the commit and the block's position", () => {
  const first = decisionIdFor(SHA, 0);
  assert.match(first, DECISION_ID);
  assert.equal(first, decisionIdFor(SHA, 0));
  assert.notEqual(first, decisionIdFor(SHA, 1));
  assert.notEqual(first, decisionIdFor("1".repeat(40), 0));
  const two = parseDecisions("x\n\n```decision\ndecision: a\nreason:\n  - r\n```\n\n```decision\ndecision: b\nreason:\n  - r\n```\n", SHA).decisions;
  assert.deepEqual(two.map((record) => record.decisionId), [decisionIdFor(SHA, 0), decisionIdFor(SHA, 1)]);
});

test("supersedes names a decision by id, or by its commit and block number", () => {
  const record = parseDecisions(`x\n\n\`\`\`decision\ndecision: a\nreason:\n  - r\nsupersedes:\n  - ${SHA}#2\n  - ${A}\n\`\`\`\n`, "1".repeat(40)).decisions[0];
  assert.deepEqual(record.supersedes, [decisionIdFor(SHA, 1), A]);
  const { problems } = parseDecisions(`x\n\n\`\`\`decision\ndecision: a\nreason:\n  - r\nsupersedes:\n  - 8ead82f#1\n\`\`\`\n`, SHA);
  assert.deepEqual(problems.map((problem) => problem.field), ["supersedes"]);
});

test("an old record that names a task is still valid, and the task is not kept", () => {
  const old = "x\n\n```decision\ntask: 9\ndecision: a\nreason:\n  - r\n```\n";
  const review = reviewCommits([{ hash: SHA, message: old }], { known: new Set() });
  assert.deepEqual(review.problems, []);
  assert.equal("task" in review.records[0].record, false);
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
