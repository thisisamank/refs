import { ANONYMOUS, repoStream, taskStream } from "./events.ts";
import { resolveActor } from "./identity.ts";
import { Policy } from "./policy.ts";
import { findRepoRecord, namespacePolicy, repoFacts } from "./repos.ts";
import * as tasks from "./tasks.ts";

/** Hands a page's live socket to its repository's hub, once the viewer is known to see the repository and the task it watches. */
export async function serveLive(env: Env, ctx: ExecutionContext, request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)\/live$/);
  if (!match || request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket") return null;
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return new Response("Cross-origin socket blocked\n", { status: 403 });

  const { actor } = await resolveActor(env.DB, ctx, request);
  const record = await findRepoRecord(env.DB, match[1]);
  const policy = record ? await namespacePolicy(env.DB, new Policy(actor, null), record.namespace_id) : new Policy(actor, null);
  if (!record || !policy.canSeeRepo(repoFacts(record))) return new Response("Repository not found\n", { status: 404 });
  const task = Number(url.searchParams.get("task")) || null;
  const taskId = task && policy.canOpenTask(record.full_name, task) ? await env.DB.prepare("SELECT id FROM tasks WHERE repo_id = ? AND number = ?").bind(record.id, task).first<number>("id") : null;

  const headers = new Headers(request.headers);
  headers.set("x-refs-watch", [repoStream(record.id), ...(taskId ? [taskStream(taskId)] : []), policy.person ? `user:${policy.person.id}` : ANONYMOUS].join(" "));
  return env.REPO_HUB.get(env.REPO_HUB.idFromName(record.id)).fetch(new Request(request, { headers }));
}
