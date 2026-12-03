import { serveCi } from "@refs/ci/runtime";
import type { CiEnv } from "@refs/ci/runtime";

export { CiService, JobRunner, RunHub, RunPipeline } from "@refs/ci/runtime";

export default {
  fetch: (request, env) => serveCi(request, env),
} satisfies ExportedHandler<CiEnv>;
