import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { Advance } from "../runs/run.ts";
import type { RunState } from "../runs/states.ts";
import type { CiEnv } from "./ci-env.ts";
import { failedJob, type JobResult, type JobSpec } from "./job-spec.ts";
import { jobRunnerName } from "./run-id.ts";

export interface RunParams {
  readonly runId: string;
}

const MAX_WAVES = 200;
const APPROVAL_TIMEOUT = "7 days";
const STEP_MARGIN_MINUTES = 10;

const TERMINAL: readonly RunState[] = ["succeeded", "failed", "cancelled", "timed_out"];

export function approvalEvent(job: string): string {
  return `approval-${job}`;
}

/**
 * The durable driver of one run (D2). Each wave asks RunHub which jobs may start, runs them in parallel as steps, and
 * records each result. When nothing may start, it waits for an approval event or ends. Step names are stable, so a
 * replay after a restart reuses every finished step instead of running a job twice.
 */
export class RunPipeline extends WorkflowEntrypoint<CiEnv, RunParams> {
  async run(event: Readonly<WorkflowEvent<RunParams>>, step: WorkflowStep): Promise<RunState> {
    const { runId } = event.payload;
    const hub = this.env.RUN_HUB.getByName(runId);
    for (let wave = 0; wave < MAX_WAVES; wave++) {
      const advance = await step.do(`advance ${wave}`, async (): Promise<Advance> => hub.advance());
      if (advance.start.length) {
        await Promise.all(advance.start.map(({ job }) => this.#runJob(step, runId, job)));
        continue;
      }
      const state = await step.do(`state ${wave}`, async (): Promise<RunState> => hub.state());
      if (TERMINAL.includes(state)) return state;
      const [waiting] = await step.do(`waiting ${wave}`, async (): Promise<readonly string[]> => hub.awaitingApproval());
      if (!waiting) return state;
      try {
        await step.waitForEvent(`approval ${waiting} ${wave}`, { type: approvalEvent(waiting), timeout: APPROVAL_TIMEOUT });
      } catch {
        await step.do(`approval expired ${wave}`, async () => {
          await hub.cancel(`Nobody approved ${waiting} within ${APPROVAL_TIMEOUT}.`);
        });
      }
    }
    return step.do("give up", async (): Promise<RunState> => {
      await hub.cancel(`The run stopped after ${MAX_WAVES} waves.`);
      return hub.state();
    });
  }

  async #runJob(step: WorkflowStep, runId: string, job: string): Promise<string> {
    const hub = this.env.RUN_HUB.getByName(runId);
    const spec = await step.do(`spec ${job}`, async (): Promise<JobSpec> => hub.spec(job));
    return step.do(`job ${job}`, { retries: { limit: 0, delay: 0 }, timeout: `${spec.timeoutMinutes + STEP_MARGIN_MINUTES} minutes` }, async (): Promise<string> => {
      let result: JobResult;
      try {
        result = await this.env.JOB_RUNNER.getByName(jobRunnerName(runId, job)).run(spec);
      } catch (error) {
        result = failedJob(`The job runner failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      await hub.record(job, result);
      return result.outcome;
    });
  }
}
