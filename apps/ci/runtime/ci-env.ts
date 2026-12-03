import type { JobRunner } from "./job-runner.ts";
import type { RunHub } from "./run-hub.ts";
import type { RunParams } from "./run-pipeline.ts";

export interface CiEnv {
  readonly ARTIFACTS: Artifacts;
  readonly DB: D1Database;
  readonly RUN_HUB: DurableObjectNamespace<RunHub>;
  readonly JOB_RUNNER: DurableObjectNamespace<JobRunner>;
  readonly RUNS: Workflow<RunParams>;
  readonly CI_ADMIN_TOKEN: string;
}
