export const PROTOCOL_VERSION = 1;
export const HEARTBEAT_SECONDS = 30;
export const STALE_AFTER_SECONDS = 300;

export type SessionStatus = "running" | "stale" | "finished" | "failed";

/** A session belongs to a repository. It may start on a task, or idle until it takes one. */
export interface MintRequest {
  readonly repo: string;
  readonly runtime: string;
  readonly task?: number;
}

/** The task a session is working on, and the only branch it may push. Both are null while it idles. */
export interface SessionTask {
  readonly task: number | null;
  readonly branch: string | null;
}

export interface MintResponse {
  readonly session: { readonly id: string; readonly status: SessionStatus } & SessionTask;
  readonly token: string;
  readonly socket: string;
}

/** Body of `POST /api/sessions/:id/task`: take a task, or release the current one with null. */
export interface TaskRequest {
  readonly task: number | null;
}

export interface RefUpdate {
  readonly ref: string;
  readonly from: string | null;
  readonly to: string | null;
}

export type ClientFrame =
  | { readonly v: 1; readonly type: "hello"; readonly id: string; readonly after: string | null }
  | { readonly v: 1; readonly type: "ping"; readonly id: string }
  | { readonly v: 1; readonly type: "ack"; readonly id: string; readonly of: string };

/** `event`, `problem` and `instruction` frames carry the id of the task event they deliver, which is what `hello.after` and `ack.of` refer to. */
export type ServerFrame =
  | {
      readonly v: 1;
      readonly type: "event";
      readonly id: string;
      readonly event: "repo.pushed";
      readonly ref: string;
      readonly from: string | null;
      readonly to: string | null;
      /** `session` is null when a human pushed; `actor` is the agent runtime or the human's name. */
      readonly by: { readonly session: string | null; readonly actor: string };
    }
  | { readonly v: 1; readonly type: "instruction"; readonly id: string; readonly body: string; readonly by: { readonly person: string } }
  | { readonly v: 1; readonly type: "problem"; readonly id: string; readonly commit: string; readonly message: string }
  | { readonly v: 1; readonly type: "stop"; readonly id: string; readonly reason: string }
  | { readonly v: 1; readonly type: "pong"; readonly id: string };

export function taskBranch(task: number): string {
  return `tasks/${task}`;
}

/** Why a session on `task` may not apply `update`, or null when it may. Fast-forward checks need the object graph and stay with the origin. */
export function refProblem(task: number | null, update: RefUpdate): string | null {
  if (task === null) return `${update.ref}: this session has no task. Take one with refs_take before pushing.`;
  const allowed = `refs/heads/${taskBranch(task)}`;
  if (update.ref !== allowed) return `${update.ref}: this session may only push to ${allowed}.`;
  if (update.to === null) return `${update.ref}: sessions cannot delete their task branch.`;
  return null;
}

export function encodeFrame(frame: ClientFrame | ServerFrame): string {
  return JSON.stringify(frame);
}

export function parseClientFrame(text: string): ClientFrame | null {
  const frame = envelope(text);
  if (!frame) return null;
  switch (frame.type) {
    case "hello":
      return frame.after === null || isText(frame.after) ? (frame as ClientFrame) : null;
    case "ping":
      return frame as ClientFrame;
    case "ack":
      return isText(frame.of) ? (frame as ClientFrame) : null;
    default:
      return null;
  }
}

export function parseServerFrame(text: string): ServerFrame | null {
  const frame = envelope(text);
  if (!frame) return null;
  switch (frame.type) {
    case "event": {
      const by = frame.by as Record<string, unknown> | null;
      const sha = (value: unknown) => value === null || isText(value);
      const valid = frame.event === "repo.pushed" && isText(frame.ref) && sha(frame.from) && sha(frame.to) && isObject(by) && (by.session === null || isText(by.session)) && isText(by.actor);
      return valid ? (frame as ServerFrame) : null;
    }
    case "instruction":
      return isText(frame.body) && isObject(frame.by) && isText((frame.by as Record<string, unknown>).person) ? (frame as ServerFrame) : null;
    case "problem":
      return isText(frame.commit) && isText(frame.message) ? (frame as ServerFrame) : null;
    case "stop":
      return typeof frame.reason === "string" ? (frame as ServerFrame) : null;
    case "pong":
      return frame as ServerFrame;
    default:
      return null;
  }
}

function envelope(text: string): Record<string, unknown> | null {
  let frame: unknown;
  try {
    frame = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(frame) || frame.v !== PROTOCOL_VERSION || !isText(frame.id) || typeof frame.type !== "string") return null;
  return frame;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}
