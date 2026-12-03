import { DurableObject } from "cloudflare:workers";
import { JobGraph } from "../config/job-graph.ts";
import { parsePipeline } from "../config/parse-pipeline.ts";
import type { Pipeline } from "../config/pipeline.ts";
import { LogMasker } from "../logs/log-masker.ts";
import { Run, type Advance, type JobRecord } from "../runs/run.ts";
import type { JobState, RunState } from "../runs/states.ts";

const TERMINAL_RUN: readonly RunState[] = ["succeeded", "failed", "cancelled", "timed_out"];
function runEnded(state: RunState): boolean {
  return TERMINAL_RUN.includes(state);
}
import type { TrustDecision } from "../runs/trust.ts";
import type { CiEnv } from "./ci-env.ts";
import type { JobResult, JobSpec } from "./job-spec.ts";

export interface RunMeta {
  readonly runId: string;
  /** The refs repository's ID, or null for a run on a bare Artifacts repo that refs does not track. */
  readonly repoId: string | null;
  readonly repo: string;
  readonly sha: string;
  readonly ref: string;
  readonly trigger: "push" | "pull_request" | "manual";
  readonly trust: TrustDecision;
  readonly createdAt: number;
}

export interface JobView extends JobRecord {
  readonly environment: string | null;
  readonly exitCode: number | null;
  readonly failedStep: number | null;
  readonly startedAt: number | null;
  readonly endedAt: number | null;
}

export interface RunStatus {
  readonly meta: RunMeta;
  readonly state: RunState;
  readonly jobs: readonly JobView[];
}

export type LogLine = {
  readonly seq: number;
  readonly job: string;
  readonly step: number;
  readonly at: number;
  readonly text: string;
};

export class RunNotFound extends Error {
  constructor() {
    super("This run does not exist.");
  }
}

const REPLAYED_LINES = 2000;

interface Loaded {
  readonly meta: RunMeta;
  readonly pipeline: Pipeline;
  readonly run: Run;
}

type JobRow = { name: string; state: JobState; reason: string | null; exit_code: number | null; failed_step: number | null; started_at: number | null; ended_at: number | null };

/**
 * One run's state and logs (D4). It is the only writer of both: the Workflow, the job runners and the routes all call
 * it, and it saves after each change. It masks job output before it stores or sends a line.
 */
export class RunHub extends DurableObject<CiEnv> {
  #loaded: Loaded | null = null;
  #mirrored: RunState | null = null;
  readonly #maskers = new Map<string, LogMasker>();
  readonly #watchers = new Set<WritableStreamDefaultWriter<Uint8Array>>();

  constructor(ctx: DurableObjectState, env: CiEnv) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS jobs (name TEXT PRIMARY KEY, state TEXT NOT NULL, reason TEXT, exit_code INTEGER, failed_step INTEGER, started_at INTEGER, ended_at INTEGER);
        CREATE TABLE IF NOT EXISTS logs (seq INTEGER PRIMARY KEY AUTOINCREMENT, job TEXT NOT NULL, step INTEGER NOT NULL, at INTEGER NOT NULL, text TEXT NOT NULL);
      `);
    });
  }

  init(meta: RunMeta, config: string): "created" | "exists" {
    if (this.#meta("meta")) return "exists";
    const pipeline = parseValid(config);
    const sql = this.ctx.storage.sql;
    sql.exec("INSERT INTO meta (key, value) VALUES ('meta', ?), ('config', ?)", JSON.stringify(meta), config);
    for (const name of pipeline.jobs.keys()) sql.exec("INSERT INTO jobs (name, state) VALUES (?, 'pending')", name);
    return "created";
  }

  /**
   * Moves the run on, and returns the jobs to start: the ones it queued now, and queued jobs that a person approved.
   * Only the Workflow calls it, and only when no job is in flight, so a queued job here has not started.
   */
  advance(): Advance {
    const { pipeline, run } = this.#load();
    const advance = run.advance((job) => {
      const environment = pipeline.jobs.get(job)?.environment;
      return environment ? { kind: "needs_approval", waitSeconds: 0, reason: `Jobs in the ${environment} environment need a person to approve them.` } : null;
    });
    this.#save();
    const approved = run.records().filter((job) => job.state === "queued" && !advance.start.some((entry) => entry.job === job.name));
    return { ...advance, start: [...advance.start, ...approved.map((job) => ({ job: job.name, waitSeconds: 0 }))] };
  }

  spec(job: string): JobSpec {
    const { meta, pipeline } = this.#load();
    const definition = pipeline.jobs.get(job);
    if (!definition) throw new Error(`No job named ${job}.`);
    const image = definition.image.kind === "built-in" ? definition.image.name : `custom:${definition.image.name}`;
    return { runId: meta.runId, job, repo: meta.repo, sha: meta.sha, ref: meta.ref, image, size: definition.size, steps: definition.steps, timeoutMinutes: definition.timeoutMinutes };
  }

  started(job: string): void {
    if (this.#load().run.started(job) === "applied") this.ctx.storage.sql.exec("UPDATE jobs SET started_at = ? WHERE name = ?", Date.now(), job);
    this.#save();
  }

  record(job: string, result: JobResult): void {
    const { run } = this.#load();
    this.#flushMasker(job);
    const applied = result.outcome === "cancelled" ? run.finished(job, "failed", result.reason) : run.finished(job, result.outcome, result.reason);
    if (applied === "applied") this.ctx.storage.sql.exec("UPDATE jobs SET exit_code = ?, failed_step = ?, ended_at = ? WHERE name = ?", result.exitCode, result.failedStep, Date.now(), job);
    this.#save();
  }

  decide(job: string, decision: "approved" | "rejected", by: string): void {
    const { run } = this.#load();
    if (decision === "approved") run.approve(job, by);
    else run.reject(job, by);
    this.#save();
  }

  /** Cancels the run. Returns the jobs that have a container, so the caller can stop them. */
  cancel(reason: string): readonly string[] {
    const live = this.#load().run.cancel(reason);
    this.#save();
    return live;
  }

  awaitingApproval(): readonly string[] {
    return this.#load().run.records().filter((job) => job.state === "waiting_approval").map((job) => job.name);
  }

  state(): RunState {
    return this.#load().run.state;
  }

  status(): RunStatus {
    const { meta, pipeline, run } = this.#load();
    const rows = new Map(this.ctx.storage.sql.exec<JobRow>("SELECT * FROM jobs").toArray().map((row) => [row.name, row]));
    const jobs = run.records().map((record) => {
      const row = rows.get(record.name);
      return { ...record, environment: pipeline.jobs.get(record.name)?.environment ?? null, exitCode: row?.exit_code ?? null, failedStep: row?.failed_step ?? null, startedAt: row?.started_at ?? null, endedAt: row?.ended_at ?? null };
    });
    return { meta, state: run.state, jobs };
  }

  append(job: string, step: number, text: string): void {
    const masker = this.#maskers.get(job) ?? new LogMasker([]);
    this.#maskers.set(job, masker);
    this.#store(job, step, masker.push(text));
  }

  logs(job: string | null): string {
    const rows = job === null ? this.ctx.storage.sql.exec<{ text: string }>("SELECT text FROM logs ORDER BY seq") : this.ctx.storage.sql.exec<{ text: string }>("SELECT text FROM logs WHERE job = ? ORDER BY seq", job);
    return rows.toArray().map((row) => row.text).join("");
  }

  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== "/events") return new Response("Not found\n", { status: 404 });
    this.#load();
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const writer = writable.getWriter();
    const recent = this.ctx.storage.sql.exec<LogLine>("SELECT * FROM (SELECT * FROM logs ORDER BY seq DESC LIMIT ?) ORDER BY seq", REPLAYED_LINES).toArray();
    void writer.write(sse("status", this.status()));
    for (const line of recent) void writer.write(sse("log", line));
    this.#watchers.add(writer);
    writer.closed.catch(() => undefined).finally(() => this.#watchers.delete(writer));
    return new Response(readable, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
  }

  #load(): Loaded {
    if (this.#loaded) return this.#loaded;
    const meta = this.#meta("meta");
    const config = this.#meta("config");
    if (!meta || !config) throw new RunNotFound();
    const pipeline = parseValid(config);
    const checked = JobGraph.check(pipeline.jobs);
    if ("problems" in checked) throw new Error("The stored pipeline has a job graph problem.");
    const records = this.ctx.storage.sql.exec<JobRow>("SELECT name, state, reason FROM jobs").toArray();
    this.#loaded = { meta: JSON.parse(meta) as RunMeta, pipeline, run: new Run(checked.graph, records) };
    return this.#loaded;
  }

  #meta(key: string): string | null {
    return this.ctx.storage.sql.exec<{ value: string }>("SELECT value FROM meta WHERE key = ?", key).toArray()[0]?.value ?? null;
  }

  #save(): void {
    const { run } = this.#load();
    for (const job of run.records()) this.ctx.storage.sql.exec("UPDATE jobs SET state = ?, reason = ? WHERE name = ?", job.state, job.reason, job.name);
    this.#broadcast(sse("status", this.status()));
    this.#mirror();
  }

  /** Copies the run state to D1's ci_runs, where lists and the push hook read it. A failed copy is retried at the next save. */
  #mirror(): void {
    const { meta, run } = this.#load();
    const state = run.state;
    if (!meta.repoId || state === this.#mirrored) return;
    this.#mirrored = state;
    const ended = runEnded(state) ? Date.now() : null;
    const update = this.env.DB.prepare("UPDATE ci_runs SET state = ?, ended_at = COALESCE(ended_at, ?) WHERE id = ?").bind(state, ended, meta.runId).run();
    this.ctx.waitUntil(update.then(() => undefined, (error: unknown) => {
      this.#mirrored = null;
      console.error(`ci_runs mirror failed for ${meta.runId}`, error);
    }));
  }

  #flushMasker(job: string): void {
    const masker = this.#maskers.get(job);
    if (!masker) return;
    this.#maskers.delete(job);
    const rest = masker.flush();
    if (rest) this.#store(job, -1, rest);
  }

  #store(job: string, step: number, text: string): void {
    if (!text) return;
    const at = Date.now();
    const seq = this.ctx.storage.sql.exec<{ seq: number }>("INSERT INTO logs (job, step, at, text) VALUES (?, ?, ?, ?) RETURNING seq", job, step, at, text).one().seq;
    this.#broadcast(sse("log", { seq, job, step, at, text } satisfies LogLine));
  }

  #broadcast(event: Uint8Array): void {
    for (const writer of this.#watchers) writer.write(event).catch(() => this.#watchers.delete(writer));
  }
}

function parseValid(config: string): Pipeline {
  const result = parsePipeline(config);
  if (result.kind === "invalid") throw new Error(`The pipeline is invalid: ${result.problems.map((problem) => problem.message).join(" ")}`);
  return result.pipeline;
}

function sse(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}
