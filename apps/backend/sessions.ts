import { PROTOCOL_VERSION, taskBranch, tokenFromProtocols, type MintRequest, type MintResponse, type SessionTask, type TaskRequest } from "@refs/protocol";
import { agentSession, createAgentSession, now } from "./auth.ts";
import type { Actor } from "./contract/actor.ts";
import { recordEvent, repoStream } from "./events.ts";
import type { HubSession, RepoHub } from "./hub.ts";
import { agentActor, resolveActor } from "./identity.ts";
import { Policy } from "./policy.ts";
import { findRepoRecord, repoFacts, type RepoRecord } from "./repos.ts";
import { findTaskRecord, type TaskRecord } from "./tasks.ts";

const RUNTIME_PATTERN = /^[A-Za-z0-9:._-]{1,64}$/;
const MAX_INSTRUCTION_LENGTH = 10_000;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function failure(status: number, message: string): Response {
  return json(status, { error: message });
}

/** Serves `/api/` requests, or returns null for any other URL. */
export async function serveApi(env: Env, ctx: ExecutionContext, request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  if (url.pathname === "/api/protocol" && request.method === "GET") return json(200, { protocol: "ref", version: PROTOCOL_VERSION });
  if (url.pathname === "/api/sessions" && request.method === "POST") return mintSession(env, ctx, request);
  const socket = url.pathname.match(/^\/api\/sessions\/([0-9a-f-]{36})\/socket$/);
  if (socket && request.method === "GET") return openSocket(env, request, socket[1]);
  const action = url.pathname.match(/^\/api\/sessions\/([0-9a-f-]{36})\/(task|instructions|stop|end)$/);
  if (action && request.method === "POST") return act(env, ctx, request, action[1], action[2] as Action);
  return failure(404, "Not found.");
}

/** The hub that holds every session socket on a repository. */
export function repoHub(env: Env, repoId: string): DurableObjectStub<RepoHub> {
  return env.REPO_HUB.get(env.REPO_HUB.idFromName(repoId));
}

function sessionTask(number: number | null): SessionTask {
  return { task: number, branch: number === null ? null : taskBranch(number) };
}

/** An open task of `repo`, or the response explaining why `number` is not one. */
async function openTask(db: D1Database, repo: RepoRecord, number: unknown): Promise<TaskRecord | Response> {
  if (!Number.isInteger(number) || (number as number) < 1) return failure(400, "task must be a task number.");
  const task = await findTaskRecord(db, repo.id, number as number);
  if (!task || task.repo_id !== repo.id) return failure(404, `No task #${number} in ${repo.name}.`);
  if (task.status !== "open") return failure(409, `Task #${task.number} is closed.`);
  return task;
}

async function openSocket(env: Env, request: Request, id: string): Promise<Response> {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return failure(426, "Open this URL as a WebSocket.");
  const token = tokenFromProtocols(request.headers.get("sec-websocket-protocol"));
  const session = token ? await agentSession(env.DB, token) : null;
  if (!session || session.id !== id) return failure(401, "Send the session token as the bearer.<token> subprotocol.");

  const hub: HubSession = { session: session.id, repoStream: repoStream(session.repo_id) };
  const headers = new Headers(request.headers);
  headers.set("x-refs-session", JSON.stringify(hub));
  return repoHub(env, session.repo_id).fetch(new Request(request, { headers }));
}

async function mintSession(env: Env, ctx: ExecutionContext, request: Request): Promise<Response> {
  const db = env.DB;
  const { actor } = await resolveActor(db, ctx, request);
  if (actor.kind !== "human" || actor.via !== "token") return failure(401, "Mint sessions with a personal access token.");

  const input = (await request.json().catch(() => null)) as Partial<MintRequest> | null;
  if (typeof input?.repo !== "string" || typeof input.runtime !== "string" || !RUNTIME_PATTERN.test(input.runtime)) {
    return failure(400, 'Send {"repo": string, "runtime": string, "task"?: number}.');
  }

  const policy = new Policy(actor);
  const repo = await findRepoRecord(db, input.repo);
  if (!repo || !policy.canSeeRepo(repoFacts(repo))) return failure(404, `No repository named "${input.repo}".`);
  if (!policy.canWriteRepo(repoFacts(repo))) return failure(403, `You cannot push to ${repo.name}.`);
  const task = input.task === undefined ? null : await openTask(db, repo, input.task);
  if (task instanceof Response) return task;

  const session = await createAgentSession(db, { userId: actor.person.id, repoId: repo.id, taskId: task?.id ?? null, runtime: input.runtime });
  const agent = agentActor({
    id: session.id,
    runtime: input.runtime,
    expires_at: session.expiresAt,
    task_id: task?.id ?? null,
    task_number: task?.number ?? null,
    repo_id: repo.id,
    repo_name: repo.name,
    user_id: actor.person.id,
    email: actor.person.email,
    name: actor.person.name,
    role: actor.person.role,
  });
  await db.batch([session.insert, recordEvent(db, agent, repoStream(repo.id), "session.started", { runtime: input.runtime, task: task?.number ?? null }, now())]);

  const socket = new URL(`/api/sessions/${session.id}/socket`, request.url);
  socket.protocol = socket.protocol === "http:" ? "ws:" : "wss:";
  const body: MintResponse = { session: { id: session.id, status: "running", ...sessionTask(task?.number ?? null) }, token: session.token, socket: socket.href };
  return json(201, body);
}

type Action = "task" | "instructions" | "stop" | "end";

interface SessionTarget {
  id: string;
  repo_id: string;
  repo_name: string;
  ended_at: number | null;
}

/**
 * The session takes or releases a task, and ends itself; humans instruct or stop it. Each records an
 * event on the repository's stream, ending also revokes the token, and the repository's hub delivers
 * the result to the session.
 */
async function act(env: Env, ctx: ExecutionContext, request: Request, id: string, action: Action): Promise<Response> {
  const db = env.DB;
  const { actor } = await resolveActor(db, ctx, request);
  const target = await db
    .prepare("SELECT s.id, s.repo_id, s.ended_at, r.name AS repo_name FROM agent_sessions s JOIN repos r ON r.id = s.repo_id WHERE s.id = ?")
    .bind(id)
    .first<SessionTarget>();
  const refused = target ? await authorize(db, actor, target, action) : failure(404, "No such session.");
  if (refused) return refused;
  if (target!.ended_at !== null) return failure(409, "This session has already ended.");

  const input = (await request.json().catch(() => ({}))) as { body?: unknown; reason?: unknown; outcome?: unknown } & Partial<TaskRequest>;
  const at = now();
  const stream = repoStream(target!.repo_id);
  let statements: D1PreparedStatement[];
  let result: unknown = { ok: true };

  if (action === "task") {
    const repo = (await findRepoRecord(db, target!.repo_name))!;
    const task = input.task === null || input.task === undefined ? null : await openTask(db, repo, input.task);
    if (task instanceof Response) return task;
    statements = [
      db.prepare("UPDATE agent_sessions SET task_id = ? WHERE id = ? AND ended_at IS NULL").bind(task?.id ?? null, id),
      recordEvent(db, actor, stream, "session.tasked", { session: id, task: task?.number ?? null }, at),
    ];
    result = sessionTask(task?.number ?? null);
  } else if (action === "instructions") {
    if (typeof input.body !== "string" || !input.body.trim() || input.body.length > MAX_INSTRUCTION_LENGTH) return failure(400, `Send {"body": string} of 1–${MAX_INSTRUCTION_LENGTH} characters.`);
    statements = [recordEvent(db, actor, stream, "session.instructed", { session: id, body: input.body.trim() }, at)];
  } else {
    const outcome = action === "end" && input.outcome === "failed" ? "failed" : "finished";
    const reason = typeof input.reason === "string" && input.reason.trim() ? input.reason.trim().slice(0, 500) : action === "stop" ? "Stopped by a human." : "Ended by the agent.";
    statements = [
      db.prepare("UPDATE agent_sessions SET status = ?, ended_at = ? WHERE id = ? AND ended_at IS NULL").bind(outcome, at, id),
      recordEvent(db, actor, stream, "session.ended", { session: id, outcome, reason }, at),
    ];
  }

  await db.batch(statements);
  ctx.waitUntil(repoHub(env, target!.repo_id).notify());
  return json(action === "task" ? 200 : 202, result);
}

async function authorize(db: D1Database, actor: Actor, target: SessionTarget, action: Action): Promise<Response | null> {
  if (action === "end" || action === "task") {
    return actor.kind === "agent" && actor.sessionId === target.id ? null : failure(403, action === "end" ? "Only the session itself can end it. Humans use /stop." : "Only the session itself can take or release a task.");
  }
  if (actor.kind !== "human" || actor.via !== "token") return failure(401, "Instruct and stop sessions with a personal access token.");
  const repo = await findRepoRecord(db, target.repo_name);
  return repo !== null && new Policy(actor).canWriteRepo(repoFacts(repo)) ? null : failure(404, "No such session.");
}
