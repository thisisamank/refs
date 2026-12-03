import { WorkerEntrypoint } from "cloudflare:workers";
import type { CiEnv } from "./ci-env.ts";
import { startRun, type StartResult } from "./start-run.ts";

/** One accepted push, as the main Worker's push queue saw it. */
export interface CiPush {
  readonly repoId: string;
  readonly repo: string;
  readonly pusher: "human" | "agent" | "system";
  readonly actorId: string | null;
  readonly updates: readonly { readonly ref: string; readonly to: string | null }[];
}

export type PushOutcome = { readonly ref: string } & StartResult;

/**
 * The CI Worker's RPC entry for the main Worker (D1). The main Worker calls it through a service binding after it
 * records a push. Each pushed branch tip starts at most one run. Deleted refs and tags start nothing.
 */
export class CiService extends WorkerEntrypoint<CiEnv> {
  async onPush(push: CiPush): Promise<PushOutcome[]> {
    const outcomes: PushOutcome[] = [];
    for (const update of push.updates) {
      if (!update.to || !update.ref.startsWith("refs/heads/")) continue;
      const branch = update.ref.slice("refs/heads/".length);
      const result = await startRun(this.env, { repoId: push.repoId, repo: push.repo, sha: update.to, ref: update.ref, source: { kind: "push", pusher: push.pusher, branch }, actorId: push.actorId });
      outcomes.push({ ref: update.ref, ...result });
    }
    return outcomes;
  }
}
