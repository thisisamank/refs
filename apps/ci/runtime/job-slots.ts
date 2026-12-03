import { DurableObject } from "cloudflare:workers";
import type { CiEnv } from "./ci-env.ts";

/** ponytail: one limit for every namespace; store a limit per namespace when plans differ. */
export const JOBS_PER_NAMESPACE = 4;

/**
 * The running-job limit of one namespace. A job holds a lease while its container runs. A lease ends when the job
 * releases it, or at its expiry, so a job whose release was lost cannot hold its slot for good.
 */
export class JobSlots extends DurableObject<CiEnv> {
  constructor(ctx: DurableObjectState, env: CiEnv) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS leases (job TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)");
  }

  /** Takes a slot for `job`, or returns false when the namespace already runs its limit. Taking it again renews it. */
  acquire(job: string, leaseMs: number, limit = JOBS_PER_NAMESPACE): boolean {
    const sql = this.ctx.storage.sql;
    const at = Date.now();
    sql.exec("DELETE FROM leases WHERE expires_at <= ?", at);
    const held = sql.exec<{ n: number }>("SELECT count(*) AS n FROM leases WHERE job != ?", job).one().n;
    if (held >= limit) return false;
    sql.exec("INSERT INTO leases (job, expires_at) VALUES (?, ?) ON CONFLICT (job) DO UPDATE SET expires_at = excluded.expires_at", job, at + leaseMs);
    return true;
  }

  release(job: string): void {
    this.ctx.storage.sql.exec("DELETE FROM leases WHERE job = ?", job);
  }

  running(): number {
    return this.ctx.storage.sql.exec<{ n: number }>("SELECT count(*) AS n FROM leases WHERE expires_at > ?", Date.now()).one().n;
  }
}
