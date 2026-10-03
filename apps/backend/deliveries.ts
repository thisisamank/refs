import type { ServerFrame } from "@refs/protocol";
import type { RefUpdate } from "./git.ts";

export interface DeliverableRow {
  id: number;
  stream: string;
  kind: string;
  data: string;
  session_id: string | null;
  actor: string | null;
}

export interface Recipient {
  session: string;
  taskStream: string;
  repoStream: string;
  branchRef: string;
}

export const DELIVERABLE_KINDS = ["repo.pushed", "session.problem", "session.instructed", "session.ended"] as const;

/**
 * The frames one session receives for one event: pushes to its task branch by anyone else, problems
 * with its own commits, and the instructions and stop addressed to it.
 */
export function framesFor(row: DeliverableRow, to: Recipient): ServerFrame[] {
  const id = String(row.id);
  if (row.kind === "repo.pushed" && row.stream === to.repoStream && row.session_id !== to.session) {
    const { updates } = JSON.parse(row.data) as { updates: RefUpdate[] };
    const by = { session: row.session_id, actor: row.actor ?? "unknown" };
    return updates.filter((update) => update.ref === to.branchRef).map((update) => ({ v: 1, type: "event", id, event: "repo.pushed", ref: update.ref, from: update.from, to: update.to, by }));
  }
  if (row.kind === "session.problem" && row.stream === to.taskStream && row.session_id === to.session) {
    const { commit, message } = JSON.parse(row.data) as { commit: string; message: string };
    return [{ v: 1, type: "problem", id, commit, message }];
  }
  if (row.kind === "session.instructed" && row.stream === to.taskStream) {
    const { session, body } = JSON.parse(row.data) as { session: string; body: string };
    return session === to.session ? [{ v: 1, type: "instruction", id, body, by: { person: row.actor ?? "unknown" } }] : [];
  }
  if (row.kind === "session.ended" && row.stream === to.taskStream) {
    const { session, reason } = JSON.parse(row.data) as { session: string; reason: string };
    return session === to.session ? [{ v: 1, type: "stop", id, reason }] : [];
  }
  return [];
}
