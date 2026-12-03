import assert from "node:assert/strict";
import { test } from "node:test";
import type { CiJob } from "@refs/backend/contract";
import { stepViews } from "../lib/ci-steps.ts";

const job = (state: CiJob["state"], failedStep: number | null = null): CiJob => ({ name: "test", state, reason: null, environment: null, image: "node", steps: ["Install", "Test", "Lint"], exitCode: null, failedStep, startedAt: 0, endedAt: null });
const log = (step: number, text = "") => ({ step, text, startedAt: step * 1000, endedAt: null });

test("a failed step fails, the steps before it succeed and the steps after it are skipped", () => {
  const views = stepViews(job("failed", 2), [log(0, "Checked out\n"), log(1, "added 206 packages\n"), log(2, "\x1b[31mnot ok 1\x1b[0m\nprogress 10%\rprogress 100%\n")]);
  assert.deepEqual(views.map((view) => [view.name, view.state]), [["Set up job", "succeeded"], ["Install", "succeeded"], ["Test", "failed"], ["Lint", "skipped"]]);
  assert.deepEqual(views[2].lines, ["not ok 1", "progress 100%"]);
});

test("in a running job the last started step runs and later steps wait", () => {
  assert.deepEqual(stepViews(job("running"), [log(0), log(1, "x\n")]).map((view) => view.state), ["succeeded", "running", "pending", "pending"]);
});

test("a cancelled job marks the step it stopped in, and a job that never ran skips every step", () => {
  assert.deepEqual(stepViews(job("cancelled"), [log(0), log(1)]).map((view) => view.state), ["succeeded", "cancelled", "skipped", "skipped"]);
  assert.deepEqual(stepViews(job("skipped"), []).map((view) => view.state), ["skipped", "skipped", "skipped", "skipped"]);
  assert.deepEqual(stepViews(job("succeeded"), [log(0), log(1), log(2), log(3)]).map((view) => view.state), ["succeeded", "succeeded", "succeeded", "succeeded"]);
});
