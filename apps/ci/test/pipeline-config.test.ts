import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePipeline } from "../config/parse-pipeline.ts";
import type { ParseResult, Pipeline } from "../config/pipeline.ts";

function valid(result: ParseResult): Pipeline {
  if (result.kind !== "valid") assert.fail(`expected a valid pipeline, got ${JSON.stringify(result.problems)}`);
  return result.pipeline;
}

function problems(result: ParseResult): string[] {
  if (result.kind !== "invalid") assert.fail("expected problems");
  return result.problems.map((problem) => `${problem.path}: ${problem.message}`);
}

const DESIGN_EXAMPLE = `
on:
  push: { branches: [main, "tasks/*"] }
  pull_request: {}
  manual: {}

jobs:
  test:
    image: node
    size: standard-2
    cache: { key: package-lock.json, paths: [node_modules] }
    steps:
      - run: npm ci
      - run: npm test

  build:
    image: node
    needs: [test]
    steps:
      - run: npm run build
    artifacts: [build/]

  deploy:
    image: node
    needs: [build]
    environment: production
    steps:
      - run: npx wrangler deploy
`;

test("the pipeline from the design page parses", () => {
  const pipeline = valid(parsePipeline(DESIGN_EXAMPLE));
  assert.deepEqual(pipeline.triggers, { push: { branches: ["main", "tasks/*"] }, pullRequest: { branches: [] }, manual: true });
  assert.deepEqual([...pipeline.jobs.keys()], ["test", "build", "deploy"]);
  const test = pipeline.jobs.get("test")!;
  assert.deepEqual(test.image, { kind: "built-in", name: "node", version: null });
  assert.deepEqual(test.cache, { key: "package-lock.json", paths: ["node_modules"] });
  assert.deepEqual(test.steps, [
    { name: "npm ci", run: "npm ci" },
    { name: "npm test", run: "npm test" },
  ]);
  assert.equal(test.timeoutMinutes, 60);
  assert.deepEqual(pipeline.jobs.get("build")!.artifacts, ["build/"]);
  assert.equal(pipeline.jobs.get("deploy")!.environment, "production");
});

test("a pipeline without on runs on every push, pull request and manual start", () => {
  const pipeline = valid(parsePipeline("jobs:\n  test:\n    steps: [make test]\n"));
  assert.deepEqual(pipeline.triggers, { push: { branches: [] }, pullRequest: { branches: [] }, manual: true });
  const job = pipeline.jobs.get("test")!;
  assert.deepEqual(job.image, { kind: "built-in", name: "base", version: null });
  assert.equal(job.size, "standard-2");
});

test("on lists only the triggers it names", () => {
  const pipeline = valid(parsePipeline("on:\n  push:\njobs:\n  a:\n    steps: [x]\n"));
  assert.deepEqual(pipeline.triggers, { push: { branches: [] }, pullRequest: null, manual: false });
});

test("a step is named after the first line of its command", () => {
  const pipeline = valid(parsePipeline(`jobs:\n  a:\n    steps:\n      - |\n        npm ci\n        npm test\n      - name: Lint\n        run: npm run lint\n      - ${"x".repeat(100)}\n`));
  const [multi, named, long] = pipeline.jobs.get("a")!.steps;
  assert.equal(multi.name, "npm ci");
  assert.equal(named.name, "Lint");
  assert.equal(long.name.length, 80);
});

test("images: built-in and dated built-in; an unknown image is refused", () => {
  const pipeline = valid(parsePipeline("jobs:\n  a:\n    image: rust@2026-12\n    steps: [x]\n  b:\n    image: refs/android\n    steps: [x]\n"));
  assert.deepEqual(pipeline.jobs.get("a")!.image, { kind: "built-in", name: "rust", version: "2026-12" });
  assert.deepEqual(pipeline.jobs.get("b")!.image, { kind: "built-in", name: "android", version: null });
  assert.deepEqual(problems(parsePipeline("jobs:\n  c:\n    image: rust-wasm\n    steps: [x]\n")).map((problem) => problem.split(":")[0]), ["jobs.c.image"]);
});

test("a job names the secrets it gets, in secret-name form", () => {
  const pipeline = valid(parsePipeline("jobs:\n  a:\n    secrets: [NPM_TOKEN, DEPLOY_KEY]\n    steps: [x]\n"));
  assert.deepEqual(pipeline.jobs.get("a")!.secrets, ["NPM_TOKEN", "DEPLOY_KEY"]);
  assert.deepEqual(problems(parsePipeline("jobs:\n  a:\n    secrets: [npm-token]\n    steps: [x]\n")).map((problem) => problem.split(":")[0]), ["jobs.a.secrets"]);
});

test("every problem is reported with its path, not only the first", () => {
  const found = problems(
    parsePipeline(`
color: blue
jobs:
  test:
    image: rust-wasm@2026-12
    size: huge
    timeout_minutes: 0
    steps: []
  "bad name!":
    steps: [x]
  ok:
    image: refs/cobol
    stesp: [x]
`),
  );
  assert.deepEqual(found, [
    "color: Unknown key \"color\".",
    "jobs.test.image: Only built-in images have dated versions.",
    "jobs.test.size: Must be one of lite, standard-1, standard-2, standard-3, standard-4.",
    "jobs.test.steps: Must be a list with at least one step.",
    "jobs.test.timeout_minutes: Must be a whole number of minutes from 1 to 360.",
    "jobs.bad name!: A job name uses letters, digits, - and _, and is at most 64 characters.",
    "jobs.ok.stesp: Unknown key \"stesp\".",
    "jobs.ok.image: There is no built-in image named \"cobol\".",
    "jobs.ok.steps: Must be a list with at least one step.",
  ]);
});

test("needs must name other jobs and must not form a cycle", () => {
  assert.deepEqual(problems(parsePipeline("jobs:\n  a:\n    needs: [missing, a]\n    steps: [x]\n")), [
    "jobs.a.needs[0]: No job is named \"missing\".",
    "jobs.a.needs[1]: A job cannot need itself.",
  ]);
  assert.deepEqual(problems(parsePipeline("jobs:\n  a:\n    needs: c\n    steps: [x]\n  b:\n    needs: a\n    steps: [x]\n  c:\n    needs: b\n    steps: [x]\n")), [
    "jobs.a.needs: These jobs need each other in a cycle: a → c → b → a.",
  ]);
});

test("YAML that does not parse, a duplicate key, and a file that is not a mapping are invalid", () => {
  assert.equal(parsePipeline("jobs: [unclosed").kind, "invalid");
  assert.equal(parsePipeline("jobs:\n  a:\n    steps: [x]\n  a:\n    steps: [y]\n").kind, "invalid");
  assert.deepEqual(problems(parsePipeline("- just a list")), [": The file must be a mapping with a jobs key."]);
  assert.deepEqual(problems(parsePipeline("on: {}\n")), ["jobs: Must be a mapping with at least one job."]);
});

test("on is a key, not the YAML 1.1 boolean", () => {
  const pipeline = valid(parsePipeline("on:\n  manual: true\njobs:\n  a:\n    steps: [x]\n"));
  assert.equal(pipeline.triggers.manual, true);
});

test("a file over 64 KB is refused before parsing", () => {
  assert.deepEqual(problems(parsePipeline(`# ${"x".repeat(64 * 1024)}\njobs: {}`)), [": The file is larger than 64 KB."]);
});

test("an agent job names a hosted agent and an optional prompt, and takes no container keys", () => {
  const pipeline = valid(parsePipeline("jobs:\n  test:\n    steps: [npm test]\n  review:\n    agent: '@reviewer'\n    prompt: Check the retry logic.\n    needs: test\n"));
  const review = pipeline.jobs.get("review")!;
  assert.deepEqual(review.agent, { handle: "reviewer", prompt: "Check the retry logic." });
  assert.deepEqual(review.needs, ["test"]);
  assert.equal(review.timeoutMinutes, 20);
  assert.deepEqual(review.steps, [{ name: "@reviewer", run: "Check the retry logic." }]);
  assert.equal(pipeline.jobs.get("test")!.agent, null);
  assert.deepEqual(problems(parsePipeline("jobs:\n  review:\n    agent: reviewer\n    image: node\n    steps: [ls]\n")), [
    "jobs.review.image: An agent job takes only agent, prompt, needs and timeout_minutes.",
    "jobs.review.steps: An agent job takes only agent, prompt, needs and timeout_minutes.",
  ]);
  assert.deepEqual(problems(parsePipeline("jobs:\n  review:\n    agent: Not A Handle\n")), ["jobs.review.agent: Must be the handle of a hosted agent, such as reviewer."]);
  assert.ok(problems(parsePipeline("jobs:\n  test:\n    prompt: hi\n    steps: [ls]\n")).includes("jobs.test.prompt: Only an agent job takes a prompt. Add agent, or remove prompt."));
});
