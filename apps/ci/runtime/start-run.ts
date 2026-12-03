import { matchesAny } from "../config/branch-pattern.ts";
import { CONFIG_PATH, parsePipeline } from "../config/parse-pipeline.ts";
import type { ConfigProblem } from "../config/pipeline.ts";
import { decideTrust, type RunSource } from "../runs/trust.ts";
import type { CiEnv } from "./ci-env.ts";
import type { RunMeta } from "./run-hub.ts";
import { configHash, jobRunnerName, runIdFor } from "./run-id.ts";

export interface RunRequest {
  /** The refs repository's ID. Null for a bare Artifacts repo, which gets no ci_runs row. */
  readonly repoId: string | null;
  readonly repo: string;
  readonly sha: string;
  readonly ref: string;
  readonly source: RunSource;
  readonly actorId: string | null;
}

export type StartResult =
  | { readonly kind: "started" | "exists"; readonly runId: string }
  | { readonly kind: "no_config" }
  | { readonly kind: "invalid"; readonly problems: readonly ConfigProblem[] }
  | { readonly kind: "not_triggered"; readonly reason: string };

/**
 * Starts one run for one commit (D2): read the pipeline at that commit, check that the source triggers it, decide
 * trust, create the RunHub and the Workflow instance. Starting the same commit and config again starts nothing.
 */
export async function startRun(env: CiEnv, request: RunRequest): Promise<StartResult> {
  using handle = await env.ARTIFACTS.get(request.repo);
  const file = await handle.readFile({ ref: request.sha, path: CONFIG_PATH });
  if (!file) return { kind: "no_config" };
  const config = await file.text();
  const parsed = parsePipeline(config);
  if (parsed.kind === "invalid") return { kind: "invalid", problems: parsed.problems };
  const { triggers } = parsed.pipeline;
  const source = request.source;
  if (source.kind === "manual" && !triggers.manual) return { kind: "not_triggered", reason: `The pipeline does not allow manual runs. Add manual under on in ${CONFIG_PATH}.` };
  if (source.kind === "push" && (!triggers.push || !matchesAny(triggers.push.branches, source.branch))) return { kind: "not_triggered", reason: `The pipeline does not run on pushes to ${source.branch}.` };
  if (source.kind === "pull_request" && !triggers.pullRequest) return { kind: "not_triggered", reason: "The pipeline does not run on pull requests." };

  const protectedBranches = request.repoId ? await protectedBranchesOf(env.DB, request.repoId) : [];
  const trust = decideTrust(source, protectedBranches);
  const runId = await runIdFor(request.repo, request.sha, config);
  const meta: RunMeta = { runId, repoId: request.repoId, repo: request.repo, sha: request.sha, ref: request.ref, trigger: source.kind, trust, createdAt: Date.now() };
  const hub = env.RUN_HUB.getByName(runId);
  if ((await hub.init(meta, config)) === "exists") return { kind: "exists", runId };
  if (request.repoId) {
    const actorKind = source.kind === "push" ? source.pusher : "human";
    await env.DB.prepare("INSERT INTO ci_runs (id, repo_id, sha, ref, trigger, actor_kind, actor_id, trust, secrets, trust_reason, state, config_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?) ON CONFLICT (id) DO NOTHING")
      .bind(runId, request.repoId, request.sha, request.ref, source.kind, actorKind, request.actorId, trust.trust, trust.secrets, trust.reason, await configHash(config), meta.createdAt)
      .run();
  }
  await env.RUNS.create({ id: runId, params: { runId } });
  if (request.repoId && source.kind === "push") await supersede(env, request.repoId, request.ref, runId, meta.createdAt);
  return { kind: "started", runId };
}

/** A newer push to a branch cancels the older runs of that branch that have not ended. */
async function supersede(env: CiEnv, repoId: string, ref: string, newer: string, createdAt: number): Promise<void> {
  const { results } = await env.DB.prepare("SELECT id FROM ci_runs WHERE repo_id = ? AND ref = ? AND trigger = 'push' AND id != ? AND created_at < ? AND ended_at IS NULL").bind(repoId, ref, newer, createdAt).all<{ id: string }>();
  for (const { id } of results) {
    try {
      const live = await env.RUN_HUB.getByName(id).cancel(`A newer push to ${ref} replaced this run.`);
      await stopRun(env, id, live);
      await env.DB.prepare("UPDATE ci_runs SET superseded_by = ? WHERE id = ?").bind(newer, id).run();
    } catch (error) {
      console.error(`could not supersede run ${id}`, error);
    }
  }
}

async function protectedBranchesOf(db: D1Database, repoId: string): Promise<string[]> {
  const { results } = await db.prepare("SELECT pattern FROM ci_protected_branches WHERE repo_id = ?").bind(repoId).all<{ pattern: string }>();
  return results.map((row) => row.pattern);
}

/**
 * Stops what still runs after RunHub cancelled a run. With jobs live, the runners stop their containers and the
 * Workflow ends on its own. With none, the Workflow may wait for an approval that will not come, so it is ended.
 */
export async function stopRun(env: CiEnv, runId: string, live: readonly string[]): Promise<void> {
  if (live.length) {
    await Promise.all(live.map((job) => env.JOB_RUNNER.getByName(jobRunnerName(runId, job)).cancel()));
    return;
  }
  const instance = await env.RUNS.get(runId).catch(() => null);
  await instance?.terminate().catch(() => undefined);
}
