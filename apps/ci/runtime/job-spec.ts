import type { InstanceSize, Step } from "../config/pipeline.ts";
import type { Outcome } from "../runs/run.ts";

/**
 * Everything a job runner needs to run one job. It holds no secret, because the Workflow stores it: the runner asks
 * RunHub for the job's secrets and fetches its own short-lived clone token.
 */
export interface JobSpec {
  readonly runId: string;
  readonly job: string;
  /** The key of the namespace's job slots. */
  readonly slots: string;
  readonly repo: string;
  readonly sha: string;
  readonly ref: string;
  readonly image: string;
  readonly size: InstanceSize;
  readonly steps: readonly Step[];
  readonly timeoutMinutes: number;
}

export type JobResult =
  | { readonly outcome: Outcome; readonly exitCode: number | null; readonly failedStep: number | null; readonly reason: string | null }
  | { readonly outcome: "cancelled"; readonly exitCode: null; readonly failedStep: null; readonly reason: string };

export function failedJob(reason: string): JobResult {
  return { outcome: "failed", exitCode: null, failedStep: null, reason };
}
