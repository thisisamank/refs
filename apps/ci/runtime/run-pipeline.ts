import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import type { Advance } from "../runs/run.ts";
import type { RunState } from "../runs/states.ts";
import type { CiEnv } from "./ci-env.ts";
import { failedJob, type JobResult, type JobSpec } from "./job-spec.ts";
import { SLOTS } from "./job-slots.ts";
import { approvalEvent, jobRunnerName } from "./run-id.ts";

export interface RunParams {
  readonly runId: string;
}

const MAX_WAVES = 200;
const APPROVAL_TIMEOUT = "7 days";
const STEP_MARGIN_MINUTES = 10;
const SLOT_WAIT = "30 seconds";
const MAX_SLOT_WAITS = 240;

const TERMINAL: readonly RunState[] = ["succeeded", "failed", "cancelled", "timed_out"];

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
        await Promise.all(advance.start.map(({ job, waitSeconds }) => this.#runJob(step, runId, job, waitSeconds)));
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

  /** Waits out the environment's timer, then for a free slot in refs, then runs the job and frees the slot. */
  async #runJob(step: WorkflowStep, runId: string, job: string, waitSeconds: number): Promise<string> {
    const hub = this.env.RUN_HUB.getByName(runId);
    if (waitSeconds > 0) await step.sleep(`wait ${job}`, waitSeconds * 1000);
    const spec = await step.do(`spec ${job}`, async (): Promise<JobSpec> => hub.spec(job));
    const slots = this.env.JOB_SLOTS.getByName(SLOTS);
    const key = jobRunnerName(runId, job);
    const leaseMs = (spec.timeoutMinutes + STEP_MARGIN_MINUTES) * 60_000;
    for (let attempt = 0; ; attempt++) {
      const slot = await step.do(`slot ${job} ${attempt}`, async (): Promise<"taken" | "full" | "gone"> => {
        if (!(await hub.isQueued(job))) return "gone";
        return (await slots.acquire(key, leaseMs)) ? "taken" : "full";
      });
      if (slot === "gone") return "cancelled";
      if (slot === "taken") break;
      if (attempt + 1 >= MAX_SLOT_WAITS) {
        return step.do(`no slot ${job}`, async (): Promise<string> => {
          await hub.record(job, failedJob("refs ran its limit of jobs for 2 hours, so this job never got a slot."));
          return "failed";
        });
      }
      await step.sleep(`slot wait ${job} ${attempt}`, SLOT_WAIT);
    }
    const outcome = await step.do(`job ${job}`, { retries: { limit: 0, delay: 0 }, timeout: `${spec.timeoutMinutes + STEP_MARGIN_MINUTES} minutes` }, async (): Promise<string> => {
      let result: JobResult;
      try {
        result = await this.env.JOB_RUNNER.getByName(key).run(spec);
      } catch (error) {
        result = failedJob(`The job runner failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      await hub.record(job, result);
      return result.outcome;
    });
    await step.do(`release ${job}`, async () => slots.release(key));
    return outcome;
  }
}
