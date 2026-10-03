import { taskBranch, tokenFromProtocols, type MintRequest, type MintResponse } from "@refs/protocol";
import { agentSession, createAgentSession, now } from "./auth.ts";
import { recordEvent, repoStream, taskStream } from "./events.ts";
import type { HubSession, TaskHub } from "./hub.ts";
import type { Actor } from "./contract/actor.ts";
import { agentActor, resolveActor } from "./identity.ts";
import { Policy } from "./policy.ts";
import { findRepoRecord, repoFacts } from "./repos.ts";
import { findTaskRecord } from "./tasks.ts";

const RUNTIME_PATTERN = /^[A-Za-z0-9:._-]{1,64}$/;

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
  if (url.pathname === "/api/sessions" && request.method === "POST") return mintSession(env, ctx, request);
  const socket = url.pathname.match(/^\/api\/sessions\/([0-9a-f-]{36})\/socket$/);
  if (socket && request.method === "GET") return openSocket(env, request, socket[1]);
  const action = url.pathname.match(/^\/api\/sessions\/([0-9a-f-]{36})\/(instructions|stop|end)$/);
  if (action && request.method === "POST") return act(env, ctx, request, action[1], action[2] as "instructions" | "stop" | "end");
  return failure(404, "Not found.");
}

/** The hub that holds every session socket on a task. */
export function taskHub(env: Env, taskId: number): DurableObjectStub<TaskHub> {
  return env.TASK_HUB.get(env.TASK_HUB.idFromName(String(taskId)));
}

async function openSocket(env: Env, request: Request, id: string): Promise<Response> {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return failure(426, "Open this URL as a WebSocket.");
  const token = tokenFromProtocols(request.headers.get("sec-websocket-protocol"));
  const session = token ? await agentSession(env.DB, token) : null;
  if (!session || session.id !== id) return failure(401, "Send the session token as the bearer.<token> subprotocol.");

  const hub: HubSession = {
    session: session.id,
    taskStream: taskStream(session.task_id),
    repoStream: repoStream(session.repo_id),
    branchRef: `refs/heads/${taskBranch(session.task_number)}`,
  };
  const headers = new Headers(request.headers);
  headers.set("x-refs-session", JSON.stringify(hub));
  return taskHub(env, session.task_id).fetch(new Request(request, { headers }));
}

async function mintSession(env: Env, ctx: ExecutionContext, request: Request): Promise<Response> {
  const db = env.DB;
  const { actor } = await resolveActor(db, ctx, request);
  if (actor.kind !== "human" || actor.via !== "token") return failure(401, "Mint sessions with a personal access token.");

  const input = (await request.json().catch(() => null)) as Partial<MintRequest> | null;
  if (typeof input?.repo !== "string" || !Number.isInteger(input.task) || typeof input.runtime !== "string" || !RUNTIME_PATTERN.test(input.runtime)) {
    return failure(400, 'Send {"repo": string, "task": number, "runtime": string}.');
  }

  const policy = new Policy(actor);
  const repo = await findRepoRecord(db, input.repo);
  if (!repo || !policy.canSeeRepo(repoFacts(repo))) return failure(404, `No repository named "${input.repo}".`);
  if (!policy.canWriteRepo(repoFacts(repo))) return failure(403, `You cannot push to ${repo.name}.`);
  const task = await findTaskRecord(db, repo.id, input.task!);
  if (!task || task.repo_id !== repo.id) return failure(404, `No task #${input.task} in ${repo.name}.`);
  if (task.status !== "open") return failure(409, `Task #${task.number} is closed.`);

  const session = await createAgentSession(db, { userId: actor.person.id, taskId: task.id, runtime: input.runtime });
  const agent = agentActor({
    id: session.id,
    runtime: input.runtime,
    expires_at: session.expiresAt,
    task_id: task.id,
    task_number: task.number,
    repo_id: repo.id,
    repo_name: repo.name,
    user_id: actor.person.id,
    email: actor.person.email,
    name: actor.person.name,
    role: actor.person.role,
  });
  await db.batch([session.insert, recordEvent(db, agent, taskStream(task.id), "session.started", { runtime: input.runtime }, now())]);

  const socket = new URL(`/api/sessions/${session.id}/socket`, request.url);
  socket.protocol = socket.protocol === "http:" ? "ws:" : "wss:";
  const body: MintResponse = { session: { id: session.id, branch: taskBranch(task.number), status: "running" }, token: session.token, socket: socket.href };
  return json(201, body);
}

const MAX_INSTRUCTION_LENGTH = 10_000;

interface SessionTarget {
  id: string;
  task_id: number;
  task_number: number;
  repo_name: string;
  ended_at: number | null;
}

/**
 * Humans instruct or stop a session; only the session itself may end it. Each records an event on the
 * task stream, ending also revokes the token, and the task hub delivers the result to the session.
 */
async function act(env: Env, ctx: ExecutionContext, request: Request, id: string, action: "instructions" | "stop" | "end"): Promise<Response> {
  const db = env.DB;
  const { actor } = await resolveActor(db, ctx, request);
  const target = await db
    .prepare("SELECT s.id, s.task_id, s.ended_at, t.number AS task_number, r.name AS repo_name FROM agent_sessions s JOIN tasks t ON t.id = s.task_id JOIN repos r ON r.id = t.repo_id WHERE s.id = ?")
    .bind(id)
    .first<SessionTarget>();
  const refused = target ? await authorize(db, actor, target, action) : failure(404, "No such session.");
  if (refused) return refused;
  if (target!.ended_at !== null) return failure(409, "This session has already ended.");

  const input = (await request.json().catch(() => ({}))) as { body?: unknown; reason?: unknown; outcome?: unknown };
  const at = now();
  const stream = taskStream(target!.task_id);
  let statements: D1PreparedStatement[];

  if (action === "instructions") {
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
  ctx.waitUntil(taskHub(env, target!.task_id).notify());
  return json(202, { ok: true });
}

async function authorize(db: D1Database, actor: Actor, target: SessionTarget, action: "instructions" | "stop" | "end"): Promise<Response | null> {
  if (action === "end") return actor.kind === "agent" && actor.sessionId === target.id ? null : failure(403, "Only the session itself can end it. Humans use /stop.");
  if (actor.kind !== "human" || actor.via !== "token") return failure(401, "Instruct and stop sessions with a personal access token.");
  const policy = new Policy(actor);
  const repo = await findRepoRecord(db, target.repo_name);
  const allowed = repo !== null && policy.canWriteRepo(repoFacts(repo)) && policy.canOpenTask(target.repo_name, target.task_number);
  return allowed ? null : failure(404, "No such session.");
}
