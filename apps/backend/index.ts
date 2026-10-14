export { cliApi } from "./cli.ts";
export { RepoHub, UserHub, withHints } from "./hub.ts";
export { mcpApi } from "./mcp.ts";
export { consumePushes, processPush, reconcilePushes, type PushMessage } from "./pushes.ts";
import { starterFiles, writeFirstCommit } from "./starter.ts";
import {
  EMAIL_PATTERN,
  SESSION_TTL_SECONDS,
  accountError,
  createAccessToken,
  createSession,
  deleteSession,
  hashPassword,
  now,
  pendingInvite,
  randomToken,
  sha256,
  verifyPassword,
} from "./auth.ts";
import { defaultRef, imageType, isBinary, lastChanges, listRefs, loadCommits, loadFile, loadTree, locate, readFileAt } from "./browse.ts";
import { branchChanges, commitDetail, mergeBase, readCommit, readTree, rememberReads, rowsInRange } from "./diff.ts";
import { commitBody, gitObject, mergeTrees, pushRef, treeBody } from "./gitwrite.ts";
import type { Grant, Person, Role } from "./contract/actor.ts";
import type { Outcome } from "./contract/common.ts";
import type { TimelineItem } from "./contract/events.ts";
import type { Backend, Gate, Labels, LabelInput, Me, Members, NewRepo, NewTask, PendingInvitation, Pull, Refs, Repo, RepoSettings, Session, Task, TaskQuery, Waitlist } from "./contract/handles.ts";
import type { ChangeSet, Invitation, Label, Member, NamespaceRef, RepoSummary, TaskStatus, WaitlistEntry } from "./contract/views.ts";
import * as mail from "./mail.ts";
import { captureAccountEvent, captureRepositoryEvent, captureWorkEvent } from "./analytics.ts";
import { decorateMentions, deliverMentions, mentionStates, onPull, onTask } from "./mentions.ts";
import { pullStream, recordEvent, readStream, repoStream, taskStream } from "./events.ts";
import { parseGitRoute, proxyGit, readReceiveCommands, readRefs, rejectPush, scopeFor, type Refs as GitRefs, type RefUpdate } from "./git.ts";
import { admitAgentPush } from "./decisions.ts";
import type { Actor } from "./contract/actor.ts";
import { ANONYMOUS } from "./hub.ts";
import { readCookie, resolveActor } from "./identity.ts";
import { NAMESPACE_COOKIE } from "./contract/limits.ts";
import { invalid, ok, problem, raise } from "./outcomes.ts";
import { Policy, type RepoFacts } from "./policy.ts";
import { activateUser, descriptionError, findRepoRecord, findRepoRecordById, memberNamespaces, namespaceBySlug, namespacePolicy, importUrlError, listRepoRecords, provisionRepo, repoFacts, repoNameError, slugError, toSummary as repoSummary, type Namespace, type ProvisionInput, type RepoRecord } from "./repos.ts";
import { agentGrants, openAgentConsent, revokeAgentGrant } from "./oauth.ts";
import { AGENT_IDLE_SECONDS, AGENT_ONLINE_SECONDS, decidePermission, pendingPermissions, serveApi } from "./sessions.ts";
import * as pulls from "./pulls.ts";
import { pusher, type PushMessage } from "./pushes.ts";
import * as tasks from "./tasks.ts";
import { branchProblem, claimableBranch, parseDecisions, refProblem } from "@refs/protocol";

const INVITE_TTL_SECONDS = 60 * 60 * 24 * 7;
const ROLE_ORDER = "CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END";

interface Deps {
  env: Env;
  ctx: ExecutionContext;
  origin: string;
}

/**
 * A change set depends only on its two commits, so it is cached by them in the colo's cache. Callers check
 * access before asking; the key is never reachable from outside the Worker.
 */
async function cachedChanges(deps: Deps, repoId: string, handle: ArtifactsRepo, baseTip: string, headTip: string): Promise<ChangeSet> {
  const key = new Request(`${deps.origin}/__refs-cache/changes/v4/${repoId}/${baseTip}/${headTip}`);
  const cache = await caches.open("refs-changes").catch(() => null);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit.json();
  const changes = await branchChanges(handle, baseTip, headTip);
  if (cache) deps.ctx.waitUntil(cache.put(key, new Response(JSON.stringify(changes), { headers: { "content-type": "application/json", "cache-control": "max-age=2592000" } })).catch(() => undefined));
  return changes;
}

async function handleTaken(db: D1Database, handle: string): Promise<boolean> {
  const found = await db.prepare("SELECT EXISTS (SELECT 1 FROM namespaces WHERE slug = ?1) OR EXISTS (SELECT 1 FROM users WHERE handle = ?1) AS taken").bind(handle).first<number>("taken");
  return Boolean(found);
}

function adminEmails(env: Env): Set<string> {
  return new Set(env.ADMIN_EMAILS.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

function session(token: string): Session {
  return { token, maxAge: SESSION_TTL_SECONDS };
}

export function createBackend(env: Env, ctx: ExecutionContext): Backend {
  return {
    async refs(request, namespace) {
      const { actor } = await resolveActor(env.DB, ctx, request);
      const base = new Policy(actor, null);
      const mine = await memberNamespaces(env.DB, actor);
      const preferred = readCookie(request, NAMESPACE_COOKIE);
      const home = namespace ? await namespaceBySlug(env.DB, namespace) : (mine.find((candidate) => candidate.slug === preferred) ?? mine[0] ?? null);
      const policy = home ? await namespacePolicy(env.DB, base, home.id) : base;
      return openRefs({ env, ctx, origin: new URL(request.url).origin }, policy, home, mine);
    },
    gate: () => openGate(env, ctx),
    git: (request) => serveGit(env, ctx, request),
    api: (request) => serveApi(env, ctx, request),
    live: (request) => serveLive(env, ctx, request),
    agentConsent: (request) => openAgentConsent(env, ctx, request),
  };
}

/** A repository as an agent sees it, for the MCP tools that act through the same rules as the web. */
export function agentRepo(env: Env, ctx: Pick<ExecutionContext, "waitUntil">, origin: string, actor: Actor, name: string): Promise<Repo> {
  return openRefs({ env, ctx: ctx as ExecutionContext, origin }, new Policy(actor, null), null, []).repo(name);
}

function openGate(env: Env, ctx: ExecutionContext): Gate {
  const db = env.DB;
  return {
    async signUp(input) {
      const { success } = await env.LOGIN_LIMITER.limit({ key: `signup:${input.ip}` });
      if (!success) return problem("rate_limited", "Too many attempts. Try again in a minute.");
      const email = input.email.trim().toLowerCase();
      const handle = input.handle.trim().toLowerCase();
      if (!EMAIL_PATTERN.test(email)) return invalid("Enter a valid email address.", "email");
      const handleProblem = slugError(handle);
      if (handleProblem) return invalid(handleProblem, "handle");
      const accountProblem = accountError(input.name, input.password);
      if (accountProblem) return invalid(accountProblem);

      const emailTaken = await db.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
      if (emailTaken) return problem("conflict", "An account with this email already exists. Sign in instead.", "email");
      if (await handleTaken(db, handle)) return problem("conflict", `"${handle}" is taken.`, "handle");

      const id = crypto.randomUUID();
      const at = now();
      try {
        await db
          .prepare("INSERT INTO users (id, email, name, password_hash, handle, status, created_at) VALUES (?, ?, ?, ?, ?, 'waitlisted', ?)")
          .bind(id, email, input.name, await hashPassword(input.password), handle, at)
          .run();
      } catch {
        return problem("conflict", "That email or handle was just taken. Try again.");
      }
      if (!adminEmails(env).has(email)) {
        captureAccountEvent(env, ctx, { name: "account.signed_up", userId: id, entryPath: "waitlist" });
        mail.send(env, ctx, mail.waitlisted(env.PUBLIC_ORIGIN, email, handle));
        for (const admin of adminEmails(env)) mail.send(env, ctx, mail.newSignup(env.PUBLIC_ORIGIN, admin, { name: input.name, email, handle }));
        return ok({ session: null });
      }
      await db.batch(activateUser(db, id, at));
      captureAccountEvent(env, ctx, { name: "account.signed_up", userId: id, entryPath: "admin" });
      captureAccountEvent(env, ctx, { name: "account.approved", userId: id, approvalPath: "admin" });
      const token = await createSession(db, id);
      captureAccountEvent(env, ctx, { name: "account.signed_in", userId: id });
      return ok({ session: session(token) });
    },

    async signIn(input) {
      const { success } = await env.LOGIN_LIMITER.limit({ key: input.ip });
      if (!success) return problem("rate_limited", "Too many sign-in attempts. Try again in a minute.");
      const user = await db.prepare("SELECT id, password_hash, status FROM users WHERE email = ?").bind(input.email.trim().toLowerCase()).first<{ id: string; password_hash: string; status: string }>();
      const valid = await verifyPassword(input.password, user?.password_hash);
      if (!user || !valid) return invalid("Incorrect email or password.");
      if (user.status !== "active") return invalid("You're on the waitlist. You can sign in once your account is approved.");
      const token = await createSession(db, user.id);
      captureAccountEvent(env, ctx, { name: "account.signed_in", userId: user.id });
      return ok(session(token));
    },

    async signOut(token) {
      await deleteSession(db, token);
    },

    async invitation(token) {
      const invite = await pendingInvite(db, token);
      const namespace = invite && (await db.prepare("SELECT name FROM namespaces WHERE id = ?").bind(invite.namespace_id).first<{ name: string }>());
      if (!namespace || !invite) raise("not_found", "This invitation is invalid, has expired, or was already used.");
      const existingAccount = Boolean(await db.prepare("SELECT 1 FROM users WHERE email = ?").bind(invite.email.toLowerCase()).first());
      return openInvitation(env, ctx, token, namespace.name, invite, existingAccount);
    },
  };
}

function openInvitation(env: Env, ctx: ExecutionContext, token: string, org: string, invite: { email: string; role: Role; namespace_id: string }, existingAccount: boolean): PendingInvitation {
  const db = env.DB;
  return {
    org: { name: org },
    email: invite.email,
    role: invite.role,
    existingAccount,
    async accept({ name, handle: requested, password }) {
      const handle = requested.trim().toLowerCase();
      const handleProblem = slugError(handle);
      if (handleProblem) return invalid(handleProblem, "handle");
      const accountProblem = accountError(name, password);
      if (accountProblem) return invalid(accountProblem);
      if (await handleTaken(db, handle)) return problem("conflict", `"${handle}" is taken.`, "handle");

      const id = crypto.randomUUID();
      const tokenHash = await sha256(token);
      const at = now();
      try {
        const [inserted] = await db.batch([
          db
            .prepare("INSERT INTO users (id, email, name, password_hash, handle, status, created_at) SELECT ?, lower(email), ?, ?, ?, 'waitlisted', ? FROM invitations WHERE token_hash = ? AND status = 'pending' AND expires_at > ?")
            .bind(id, name, await hashPassword(password), handle, at, tokenHash, at),
          db
            .prepare("INSERT INTO memberships (namespace_id, user_id, role, created_at) SELECT namespace_id, ?, role, ? FROM invitations WHERE token_hash = ? AND status = 'pending' AND expires_at > ?")
            .bind(id, at, tokenHash, at),
          db.prepare("UPDATE invitations SET status = 'accepted' WHERE token_hash = ? AND status = 'pending'").bind(tokenHash),
          ...activateUser(db, id, at),
        ]);
        if (!inserted.meta.changes) return problem("conflict", "This invitation is no longer valid.");
      } catch {
        return problem("conflict", "An account with this email already exists, or someone just took that username.");
      }

      const person: Person = { id, name, email: invite.email };
      ctx.waitUntil(recordEvent(db, { kind: "human", person, via: "session" }, "org", "member.joined", { person: { id, name }, role: invite.role }, at).run());
      captureAccountEvent(env, ctx, { name: "account.signed_up", userId: id, entryPath: "invitation" });
      captureAccountEvent(env, ctx, { name: "account.approved", userId: id, approvalPath: "invitation" });
      captureAccountEvent(env, ctx, { name: "member.joined", userId: id, namespaceId: invite.namespace_id, role: invite.role, joinPath: "new_account" });
      const sessionToken = await createSession(db, id);
      captureAccountEvent(env, ctx, { name: "account.signed_in", userId: id });
      return ok(session(sessionToken));
    },
  };
}

async function serveGit(env: Env, ctx: ExecutionContext, request: Request): Promise<Response | null> {
  const route = parseGitRoute(request.method, new URL(request.url));
  if (!route) return null;

  const unauthorized = () => new Response("Authentication required\n", { status: 401, headers: { "www-authenticate": 'Basic realm="refs"' } });
  const { actor, badCredentials } = await resolveActor(env.DB, ctx, request);
  if (badCredentials) return unauthorized();

  const record = await findRepoRecord(env.DB, route.repo);
  const policy = record ? await namespacePolicy(env.DB, new Policy(actor, null), record.namespace_id) : new Policy(actor, null);
  const facts = record ? repoFacts(record) : null;
  const allowed = facts !== null && policy.canSeeRepo(facts) && (scopeFor(route.service) === "read" || policy.canWriteRepo(facts));
  if (!allowed) return policy.signedIn ? new Response("Repository not found\n", { status: 404 }) : unauthorized();

  if (route.suffix !== "/git-receive-pack" || !request.body) return proxyGit(request, env.ARTIFACTS, record!.artifacts_name, route);

  const [forwarded, inspected] = request.body.tee();
  const commands = readReceiveCommands(inspected);

  if (actor.kind === "agent") {
    const received = await commands;
    const task = actor.grant.tasks === "all" ? undefined : actor.grant.tasks[0];
    const branch = actor.grant.repos === "all" ? null : (actor.grant.repos[0]?.branches?.[0] ?? null);
    const claim = branch === null ? claimableBranch(received.updates, record!.default_branch) : null;
    const reasons = new Map<string, string>();
    for (const update of received.updates) {
      const reason = claim ? null : refProblem(branch, update);
      if (reason) reasons.set(update.ref, reason);
    }
    if (reasons.size) {
      ctx.waitUntil(forwarded.cancel());
      return rejectPush(received, reasons);
    }
    const admitted = await admitAgentPush(env, task?.number ?? null, record!, received, forwarded);
    if (admitted.landed && claim) await claimBranch(env.DB, actor, record!.id, claim);
    if (admitted.landed) {
      ctx.waitUntil(queuePush(env, record!.id, actor, received.updates));
      captureWorkEvent(env, ctx, actor, { name: "agent.push_accepted", repoId: record!.id, namespaceId: record!.namespace_id, taskNumber: task?.number ?? null, branch: claim ?? branch });
    }
    return admitted.response;
  }

  const response = await proxyGit(new Request(request, { body: forwarded }), env.ARTIFACTS, record!.artifacts_name, route);
  if (response.ok) {
    ctx.waitUntil(
      commands.then(async ({ updates }) => {
        const corrected = await agentBranch(env.DB, record!.id, updates);
        if (corrected) captureWorkEvent(env, ctx, actor, { name: "work.corrected", repoId: record!.id, namespaceId: record!.namespace_id, ...corrected });
        return queuePush(env, record!.id, actor, updates);
      }),
    );
  }
  return response;
}

/** The agent work a person's push changed: an existing `tasks/<n>` branch, or an existing branch a live agent session works on. */
async function agentBranch(db: D1Database, repoId: string, updates: readonly RefUpdate[]): Promise<{ taskNumber: number | null; branch: string } | null> {
  const branches = updates.flatMap((update) => (update.from !== null && update.to !== null && update.ref.startsWith("refs/heads/") ? [update.ref.slice("refs/heads/".length)] : []));
  const task = branches.find((name) => /^tasks\/\d+$/.test(name));
  if (task) return { taskNumber: Number(task.slice("tasks/".length)), branch: task };
  if (!branches.length) return null;
  const row = await db
    .prepare("SELECT s.branch, t.number FROM agent_sessions s LEFT JOIN tasks t ON t.id = s.task_id WHERE s.repo_id = ? AND s.ended_at IS NULL AND s.branch IN (SELECT value FROM json_each(?)) LIMIT 1")
    .bind(repoId, JSON.stringify(branches))
    .first<{ branch: string; number: number | null }>();
  return row && { taskNumber: row.number, branch: row.branch };
}

/** Makes the branch an agent just created by pushing it the session's branch, unless the session claimed another one meanwhile. */
async function claimBranch(db: D1Database, actor: Extract<Actor, { kind: "agent" }>, repoId: string, branch: string): Promise<void> {
  const { meta } = await db.prepare("UPDATE agent_sessions SET branch = ? WHERE id = ? AND branch IS NULL AND ended_at IS NULL").bind(branch, actor.sessionId).run();
  if (meta.changes) await recordEvent(db, actor, repoStream(repoId), "session.tasked", { session: actor.sessionId, task: null, branch }, now()).run();
}

async function queuePush(env: Env, repoId: string, actor: Actor, updates: RefUpdate[]): Promise<void> {
  if (updates.length) await env.PUSHES.send({ repoId, actor: pusher(actor), updates, at: now() } satisfies PushMessage).catch((error) => console.error(`push not queued for repo ${repoId}`, error));
}

/** Hands a page's live socket to its repository's hub, once the viewer is known to see the repository and the task it watches. */
async function serveLive(env: Env, ctx: ExecutionContext, request: Request): Promise<Response | null> {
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

function openRefs(deps: Deps, policy: Policy, home: Namespace | null, mine: readonly Namespace[]): Refs {
  const { env } = deps;
  const db = env.DB;
  const actor = policy.actor;

  const signedIn = (): Person => policy.person ?? raise("sign_in_required", "Sign in to continue.");
  const member = (): { person: Person; namespace: Namespace } => {
    const person = signedIn();
    if (!home || !policy.member) raise("not_found", "Only members of this namespace can do that.");
    return { person, namespace: home };
  };

  const policyFor = (record: RepoRecord): Promise<Policy> => (record.namespace_id === home?.id ? Promise.resolve(policy) : namespacePolicy(db, policy, record.namespace_id));

  async function visibleRepo(name: string): Promise<RepoRecord> {
    const record = await findRepoRecord(db, name);
    if (!record || !(await policyFor(record)).canSeeRepo(repoFacts(record))) raise("not_found", `No repository named "${name}".`);
    return record;
  }

  /** Gives a new, empty repository its first commit: the files that set agents up for refs. A failure leaves it empty, as if not asked. */
  async function setUpRepo(name: string, person: { readonly name: string; readonly email: string }): Promise<void> {
    const record = (await findRepoRecord(db, name))!;
    const files = starterFiles({ repo: record.full_name, name: record.name, description: record.description, origin: deps.origin });
    const at = now();
    const written = await writeFirstCommit(await env.ARTIFACTS.get(record.artifacts_name), record.default_branch, files, person, at, `Set up ${record.full_name} for agents on refs\n\nDecision: none`).catch((error: unknown) => ({ ok: false as const, reason: String(error) }));
    if (!written.ok) return console.error(`set-up commit not written for ${record.full_name}: ${written.reason}`);
    await recordEvent(db, actor, repoStream(record.id), "repo.pushed", { updates: [{ ref: `refs/heads/${record.default_branch}`, from: null, to: written.commit }] }, at).run();
  }

  async function provision(input: ProvisionInput, create: (id: string) => Promise<unknown>, event: "repo.created" | "repo.forked" | "repo.imported", data: Record<string, string>, owner?: string): Promise<Outcome<RepoSummary>> {
    signedIn();
    const target = owner ? mine.find((namespace) => namespace.slug === owner.toLowerCase()) : event === "repo.forked" ? mine[0] : home;
    if (!target) return invalid("Choose a namespace you belong to.", "owner");
    const targetPolicy = target.id === home?.id ? policy : await namespacePolicy(db, policy, target.id);
    if (!targetPolicy.canCreateRepos()) return invalid(`You can't create repositories in ${target.slug}.`, "owner");
    const nameProblem = repoNameError(input.name) ?? descriptionError(input.description);
    if (nameProblem) return invalid(nameProblem, repoNameError(input.name) ? "name" : "description");

    const created = await provisionRepo(db, actor, target.id, input, create);
    const entryPath: "import" | "fork" | "new_project" = event === "repo.imported" ? "import" : event === "repo.forked" ? "fork" : "new_project";
    const measurement = {
      namespaceId: target.id,
      namespaceKind: target.kind,
      visibility: input.visibility,
      entryPath,
      importUrl: input.importUrl,
    };
    if ("error" in created) {
      captureRepositoryEvent(env, deps.ctx, actor, { ...measurement, name: "repo.provision_failed", reason: created.conflict ? "conflict" : "storage_unavailable" });
      return problem(created.conflict ? "conflict" : "unavailable", created.error, created.conflict ? "name" : undefined);
    }
    await recordEvent(db, actor, repoStream(created.id), event, { name: input.name, ...data } as never, now()).run();
    captureRepositoryEvent(env, deps.ctx, actor, { ...measurement, name: event, repoId: created.id });
    return ok(repoSummary((await findRepoRecordById(db, created.id))!, targetPolicy, deps.origin));
  }

  const refs: Refs = {
    viewer: {
      namespace: home && { slug: home.slug, name: home.name, kind: home.kind },
      namespaces: mine.map(({ slug, name, kind }) => ({ slug, name, kind })),
      person: policy.person,
      agent: actor.kind === "agent" ? actor.agent : null,
      can: { createRepos: policy.canCreateRepos(), manageMembers: policy.canManageMembers(), manageLabels: policy.canManageLabels(), useTasks: policy.canUseTasks(), reviewWaitlist: actor.kind === "human" && adminEmails(env).has(actor.person.email.toLowerCase()) },
    },

    async repos() {
      if (!home) return [];
      return (await listRepoRecords(db, home.id)).filter((record) => policy.canSeeRepo(repoFacts(record))).map((record) => repoSummary(record, policy, deps.origin));
    },

    async repo(name) {
      const record = await visibleRepo(name);
      return openRepo(deps, await policyFor(record), record, provision);
    },

    async createRepo(input: NewRepo) {
      const description = input.description.trim();
      const values = { name: input.name.trim(), description, visibility: input.visibility };
      if (!input.importFrom) {
        const outcome = await provision(values, (id) => env.ARTIFACTS.create(id, { description: description || undefined, setDefaultBranch: "main" }), "repo.created", { visibility: input.visibility }, input.owner);
        if (outcome.ok && input.setUp && policy.person) await setUpRepo(outcome.value.name, policy.person);
        return outcome;
      }
      const url = input.importFrom.trim();
      const urlProblem = importUrlError(url);
      if (urlProblem) return invalid(urlProblem, "importFrom");
      return provision({ ...values, importUrl: url }, (id) => env.ARTIFACTS.import({ source: { url }, target: { name: id, opts: { description: description || undefined } } }), "repo.imported", { url }, input.owner);
    },

    async acceptInvitation(token) {
      const person = signedIn();
      if (actor.kind !== "human") raise("not_found", "Only people accept invitations.");
      const invite = await pendingInvite(db, token);
      if (!invite) raise("not_found", "This invitation is invalid, has expired, or was already used.");
      if (invite.email.toLowerCase() !== person.email.toLowerCase()) return invalid(`This invitation is for ${invite.email}. Sign in with that account to accept it.`);
      const tokenHash = await sha256(token);
      const at = now();
      const [joined] = await db.batch([
        db
          .prepare("INSERT OR IGNORE INTO memberships (namespace_id, user_id, role, created_at) SELECT namespace_id, ?, role, ? FROM invitations WHERE token_hash = ? AND status = 'pending' AND expires_at > ?")
          .bind(person.id, at, tokenHash, at),
        db.prepare("UPDATE invitations SET status = 'accepted' WHERE token_hash = ? AND status = 'pending'").bind(tokenHash),
      ]);
      const namespace = (await db.prepare("SELECT slug, name, kind FROM namespaces WHERE id = ?").bind(invite.namespace_id).first<NamespaceRef>())!;
      if (joined.meta.changes) {
        await recordEvent(db, actor, "org", "member.joined", { person: { id: person.id, name: person.name }, role: invite.role }, at).run();
        captureAccountEvent(env, deps.ctx, { name: "member.joined", userId: person.id, namespaceId: invite.namespace_id, role: invite.role, joinPath: "existing_account" });
      }
      return ok(namespace);
    },

    async createOrganization(input) {
      const person = signedIn();
      if (actor.kind !== "human") raise("not_found", "Only people create organizations.");
      const slug = input.slug.trim().toLowerCase();
      const name = input.name.trim() || slug;
      const slugProblem = slugError(slug);
      if (slugProblem) return invalid(slugProblem, "slug");
      if (name.length > 64) return invalid("Display names are at most 64 characters.", "name");
      if (await handleTaken(db, slug)) return problem("conflict", `"${slug}" is taken.`, "slug");
      const id = crypto.randomUUID();
      const at = now();
      try {
        await db.batch([
          db.prepare("INSERT INTO namespaces (id, slug, name, kind, created_at) VALUES (?, ?, ?, 'org', ?)").bind(id, slug, name, at),
          db.prepare("INSERT INTO memberships (namespace_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)").bind(id, person.id, at),
        ]);
      } catch {
        return problem("conflict", `"${slug}" was just taken.`, "slug");
      }
      return ok({ slug, name, kind: "org" });
    },

    async tasks(query: TaskQuery) {
      const { person, namespace } = member();
      const repo = query.repo ? await visibleRepo(query.repo) : null;
      return tasks.listTasks(db, {
        namespaceId: namespace.id,
        status: query.status,
        repoId: repo?.id,
        label: query.label,
        assigneeId: query.assignee === "me" ? person.id : query.assignee,
        cursor: query.page?.cursor,
        limit: query.page?.limit,
      });
    },

    async task(repoName, number) {
      signedIn();
      const repo = await visibleRepo(repoName);
      const repoPolicy = await policyFor(repo);
      const record = await tasks.findTaskRecord(db, repo.id, number);
      if (!record || !repoPolicy.canOpenTask(record.repo_name, record.number)) raise("not_found", `No task #${number} in ${repoName}.`);
      return openTask(deps, repoPolicy, record, visibleRepo);
    },

    async createTask(input: NewTask) {
      const author = signedIn();
      const title = input.title.trim();
      const body = input.body.trim();
      const textProblem = tasks.titleError(title) ?? tasks.bodyError(body);
      if (textProblem) return invalid(textProblem, tasks.titleError(title) ? "title" : "body");

      const repo = await findRepoRecord(db, input.repo);
      const repoPolicy = repo && (await policyFor(repo));
      if (!repo || !repoPolicy?.member || !repoPolicy.canSeeRepo(repoFacts(repo))) return invalid("Choose a repository.", "repo");
      if (input.assignee && !(await tasks.memberName(db, repo.id, input.assignee))) return invalid("Choose a member to assign.", "assignee");

      const created = await tasks.createTaskRecord(db, actor, { repoId: repo.id, title, body, authorId: author.id, assigneeId: input.assignee, labelIds: input.labels });
      const record = (await tasks.findTaskRecord(db, repo.id, created.number))!;
      await deliverMentions(env, deps.ctx, actor, onTask(record), body, null, { assign: input.assign });
      const extras = await tasks.taskExtras(db, record.id);
      return ok(tasks.toSummary(record, extras.labels, extras.comments));
    },

    async taskChoices() {
      const { namespace } = member();
      const [repos, people, labels] = await Promise.all([
        refs.repos(),
        db.prepare("SELECT u.id, u.name FROM users u JOIN memberships m ON m.user_id = u.id WHERE m.namespace_id = ? ORDER BY u.name COLLATE NOCASE").bind(namespace.id).all<{ id: string; name: string }>(),
        db.prepare("SELECT id, name, color, description FROM labels WHERE namespace_id = ? ORDER BY name COLLATE NOCASE").bind(namespace.id).all<Label>(),
      ]);
      return { repos: repos.map((repo) => ({ id: repo.name, name: repo.name })), people: people.results, labels: labels.results };
    },

    async labels() {
      signedIn();
      return openLabels(db, policy, member().namespace.id);
    },

    async me() {
      return openMe(env, signedIn());
    },

    async members() {
      if (!policy.canManageMembers()) raise("not_found", "Members are managed by admins.");
      return openMembers(deps, policy, member().namespace);
    },

    async waitlist() {
      const person = signedIn();
      if (actor.kind !== "human" || !adminEmails(env).has(person.email.toLowerCase())) raise("not_found", "The waitlist is for admins.");
      return openWaitlist(env, deps.ctx);
    },

    attenuate(grant: Grant) {
      return openRefs(deps, policy.narrowed(grant), home, mine);
    },
  };
  return refs;
}

type Provision = (input: ProvisionInput, create: (id: string) => Promise<unknown>, event: "repo.forked", data: Record<string, string>, owner?: string) => Promise<Outcome<RepoSummary>>;

function openRepo(deps: Deps, policy: Policy, record: RepoRecord, provision: Provision): Repo {
  const { env, ctx } = deps;
  const db = env.DB;
  const facts = repoFacts(record);

  let artifacts: Promise<ArtifactsRepo> | undefined;
  let advertised: Promise<GitRefs> | undefined;
  const handle = () => (artifacts ??= env.ARTIFACTS.get(record.artifacts_name).then((opened) => rememberReads(opened, record.id)));
  const gitRefs = () => (advertised ??= handle().then(readRefs));

  async function at<T>(segments: readonly string[], load: (handle: ArtifactsRepo, ref: string, path: string[]) => Promise<T | null>) {
    const opened = await handle().catch(() => raise("not_found", "The repository is not ready yet."));
    const found = await locate(gitRefs(), [...segments], (ref, path) => load(opened, ref, path));
    return found ?? raise("not_found", `Nothing at ${segments.join("/")} in ${record.full_name}.`);
  }

  return {
    summary: repoSummary(record, policy, deps.origin),

    async permissions() {
      return policy.person ? pendingPermissions(db, record.id, policy.person.id) : [];
    },

    async latest(task) {
      const taskId = task ? await db.prepare("SELECT id FROM tasks WHERE repo_id = ? AND number = ?").bind(record.id, task).first<number>("id") : null;
      const row = await db
        .prepare("SELECT max(id) AS latest FROM events WHERE stream IN (?, ?)")
        .bind(repoStream(record.id), taskId === null ? repoStream(record.id) : taskStream(taskId))
        .first<number | null>("latest");
      return row ?? 0;
    },

    async decidePermission(session, requestId, behavior) {
      if (!(await decidePermission(db, policy.actor, record.id, session, requestId, behavior))) return invalid("Only the agent's own human can answer this, and only while it is waiting.");
      await env.REPO_HUB.get(env.REPO_HUB.idFromName(record.id)).decide(session, requestId, behavior).catch(() => undefined);
      return ok();
    },

    async agents() {
      if (!policy.canUseTasks()) return [];
      const at = now();
      const { results } = await db
        .prepare(
          `SELECT s.id, s.runtime, s.created_at, s.last_seen_at, s.machine, s.branch, u.id AS person_id, u.name AS person_name, t.number, t.title
           FROM agent_sessions s LEFT JOIN tasks t ON t.id = s.task_id JOIN users u ON u.id = s.user_id LEFT JOIN machines m ON m.user_id = s.user_id AND m.name = s.machine
           WHERE s.repo_id = ? AND s.parent_session IS NULL AND s.ended_at IS NULL AND s.status = 'running' AND s.expires_at > ? AND s.mcp_session IS NOT NULL AND ((m.connected = 1 AND s.last_seen_at > ?) OR s.last_seen_at > ?)
           ORDER BY s.last_seen_at DESC`,
        )
        .bind(record.id, at, at - AGENT_IDLE_SECONDS, at - AGENT_ONLINE_SECONDS)
        .all<{ id: string; runtime: string; created_at: number; last_seen_at: number; machine: string | null; branch: string | null; person_id: string; person_name: string; number: number | null; title: string | null }>();
      return results.map((row) => ({
        session: row.id,
        runtime: row.runtime,
        onBehalfOf: { id: row.person_id, name: row.person_name },
        task: row.number !== null && policy.canOpenTask(record.full_name, row.number) ? { number: row.number, title: row.title! } : null,
        branch: row.branch,
        since: row.created_at,
        lastSeen: row.last_seen_at,
        machine: row.machine,
      }));
    },

    async home() {
      const opened = await handle().catch((error) => {
        console.error("repository not ready", record.artifacts_name, error);
        return null;
      });
      if (!opened) return { kind: "preparing" };

      const speculative = loadTree(opened, record.full_name, record.default_branch, []).catch(() => null);
      const refs = await gitRefs();
      const ref = defaultRef(refs);
      if (ref && ref !== record.default_branch) ctx.waitUntil(db.prepare("UPDATE repos SET default_branch = ? WHERE id = ?").bind(ref, record.id).run());
      const tree = ref && (ref === record.default_branch ? await speculative : (await Promise.all([speculative, loadTree(opened, record.full_name, ref, [])]))[1]);
      if (!ref || !tree) {
        await speculative;
        return { kind: "empty" };
      }
      return { kind: "tree", refs: listRefs(refs), tree };
    },

    async refs() {
      await handle().catch(() => raise("not_found", "The repository is not ready yet."));
      return listRefs(await gitRefs());
    },

    async tree(segments) {
      return (await at(segments, (opened, ref, path) => loadTree(opened, record.full_name, ref, path))).data;
    },

    async file(segments) {
      return (await at(segments, (opened, ref, path) => loadFile(opened, record.full_name, ref, path))).data;
    },

    async raw(segments) {
      const found = await at(segments, (opened, ref, path) => readFileAt(opened, ref, path));
      const name = found.path[found.path.length - 1];
      const bytes = new Uint8Array(await found.data.arrayBuffer());
      const contentType = imageType(name) ?? (isBinary(bytes) ? "application/octet-stream" : "text/plain; charset=utf-8");
      return { name, contentType, body: new Response(bytes).body!, cacheable: record.visibility === "public" };
    },

    async history(segments, page) {
      const number = Math.max(1, Number(page?.cursor) || 1);
      const found = await at(segments, (opened, ref) => loadCommits(opened, ref, number));
      return { location: { ref: found.ref, path: found.path }, page: { items: found.data.commits, next: found.data.hasOlder ? String(number + 1) : null } };
    },

    async lastChanges(segments) {
      const found = await at(segments, (opened, ref, path) => lastChanges(opened, ref, path));
      return { asOf: now(), changes: found.data };
    },

    async compare(base, head) {
      const [opened, refs] = await Promise.all([handle(), gitRefs()]);
      const baseTip = refs.branches.get(base);
      const headTip = refs.branches.get(head);
      if (!baseTip || !headTip) raise("not_found", `No branch named "${baseTip ? head : base}" in ${record.full_name}.`);
      return cachedChanges(deps, record.id, opened, baseTip, headTip);
    },

    async pulls(query) {
      if (!policy.canUseTasks()) raise("sign_in_required", "Sign in to see pull requests.");
      const found = await pulls.listPulls(db, record.id, query.status);
      return { items: found.items.filter((row) => policy.canOpenPull(record.full_name, { task: row.task_number, head: row.head_ref })).map(pulls.toPullSummary), counts: found.counts };
    },

    async pull(number) {
      const row = await pulls.findPull(db, record.id, number);
      if (!row || !policy.canOpenPull(record.full_name, { task: row.task_number, head: row.head_ref })) raise("not_found", `No pull request #${number} in ${record.full_name}.`);
      return openPull(deps, policy, row, facts, record.namespace_id, handle, gitRefs);
    },

    async openPull(input) {
      const person = policy.person ?? raise("sign_in_required", "Sign in to open a pull request.");
      const title = input.title.trim();
      const body = input.body.trim();
      const problem = tasks.titleError(title) ?? tasks.bodyError(body);
      if (problem) return invalid(problem, tasks.titleError(title) ? "title" : "body");
      if (input.base === input.head) return invalid("Choose two different branches.", "head");
      const task = input.task === null ? null : await tasks.findTaskRecord(db, record.id, input.task);
      if (input.task !== null && (!task || task.repo_id !== record.id)) return invalid(`No task #${input.task} in ${record.full_name}.`, "task");
      if (!policy.canOpenPull(record.full_name, { task: task?.number ?? null, head: input.head })) return invalid("You can only open pull requests for your task or from your branch.", "task");
      const [opened, refs] = await Promise.all([handle(), gitRefs()]);
      const baseTip = refs.branches.get(input.base);
      const headTip = refs.branches.get(input.head);
      if (!baseTip || !headTip) return invalid(`No branch named "${baseTip ? input.head : input.base}".`, baseTip ? "head" : "base");
      const existing = await db.prepare("SELECT number FROM pulls WHERE repo_id = ? AND base_ref = ? AND head_ref = ? AND status = 'open'").bind(record.id, input.base, input.head).first<number>("number");
      if (existing) return invalid(`Pull request #${existing} already proposes ${input.head} into ${input.base}.`, "head");
      if (!(await cachedChanges(deps, record.id, opened, baseTip, headTip)).commits.length) return invalid(`${input.base} already contains every commit on ${input.head}.`, "head");
      const number = await pulls.createPull(db, policy.actor, { repoId: record.id, title, body, authorId: person.id, taskId: task?.id ?? null, base: input.base, head: input.head });
      return ok(pulls.toPullSummary((await pulls.findPull(db, record.id, number))!));
    },

    async commit(hash) {
      if (!/^[0-9a-f]{40}$/.test(hash)) raise("not_found", "Commit not found.");
      return (await commitDetail(await handle(), hash)) ?? raise("not_found", "Commit not found.");
    },

    async fork(input) {
      const values = { name: input.name.trim(), description: input.description.trim(), visibility: input.visibility, forkOf: record.id };
      return provision(
        values,
        async (id) => {
          const source = await handle();
          await source.fork(id, { description: values.description || undefined });
        },
        "repo.forked",
        { from: record.full_name },
        input.owner,
      );
    },

    async settings() {
      if (!policy.canAdminRepo(facts)) raise("not_found", "Only admins can change repository settings.");
      return openRepoSettings(env, policy, record);
    },
  };
}

function openRepoSettings(env: Env, policy: Policy, record: RepoRecord): RepoSettings {
  const db = env.DB;
  return {
    description: record.description,
    visibility: record.visibility,

    async update(changes) {
      const description = changes.description?.trim() ?? record.description;
      const visibility = changes.visibility ?? record.visibility;
      const descriptionProblem = descriptionError(description);
      if (descriptionProblem) return invalid(descriptionProblem, "description");
      if (description === record.description && visibility === record.visibility) return ok();

      const at = now();
      const changed = { ...(description !== record.description ? { description } : {}), ...(visibility !== record.visibility ? { visibility } : {}) };
      await db.batch([
        db.prepare("UPDATE repos SET description = ?, visibility = ? WHERE id = ?").bind(description, visibility, record.id),
        recordEvent(db, policy.actor, repoStream(record.id), "repo.updated", changed, at),
      ]);
      if (visibility === "private" && record.visibility !== "private") await env.REPO_HUB.get(env.REPO_HUB.idFromName(record.id)).disconnect(ANONYMOUS).catch(() => undefined);
      return ok();
    },

    async delete(confirmName) {
      if (confirmName !== record.full_name) return invalid("The confirmation didn't match the repository name.", "confirm");
      try {
        await env.ARTIFACTS.delete(record.artifacts_name);
      } catch (error) {
        console.error("artifacts delete failed", record.artifacts_name, error);
        return problem("unavailable", "Couldn't delete the repository storage. Try again.");
      }
      await db.batch([
        db.prepare("DELETE FROM events WHERE stream IN (SELECT 'task:' || id FROM tasks WHERE repo_id = ?)").bind(record.id),
        db.prepare("DELETE FROM events WHERE stream IN (SELECT 'pull:' || id FROM pulls WHERE repo_id = ?)").bind(record.id),
        db.prepare("DELETE FROM repos WHERE id = ?").bind(record.id),
        recordEvent(db, policy.actor, repoStream(record.id), "repo.deleted", { name: record.full_name }, now()),
      ]);
      return ok();
    },
  };
}

async function openTask(deps: Deps, policy: Policy, record: tasks.TaskRecord, visibleRepo: (name: string) => Promise<RepoRecord>): Promise<Task> {
  const db = deps.env.DB;
  const actor = policy.actor;
  const person = policy.person!;
  const extras = await tasks.taskExtras(db, record.id);

  const commentAuthor = (item: TimelineItem) => item.by.onBehalfOf?.id ?? item.by.actor.id;
  const detail = tasks.toDetail(record, extras.labels, extras.comments);
  return {
    detail: detail.bodyHtml ? { ...detail, bodyHtml: await decorateMentions(db, detail.bodyHtml) } : detail,

    async timeline() {
      const moderator = policy.canModerateComments();
      const events = await readStream(db, taskStream(record.id));
      return Promise.all(
        events.map(async (event) =>
          event.kind === "task.commented"
            ? {
                ...event,
                data: { ...event.data, html: await decorateMentions(db, event.data.html) },
                can: { edit: event.by.actor.kind === "human" && event.by.actor.id === person.id, delete: moderator || commentAuthor(event) === person.id },
              }
            : event,
        ),
      );
    },

    async comment(body, then, assign) {
      const text = body.trim();
      if (!text) return invalid("Write a comment first.", "body");
      const bodyProblem = tasks.bodyError(text, "Comment");
      if (bodyProblem) return invalid(bodyProblem, "body");
      const comment = await tasks.addComment(db, actor, record, text, then);
      await deliverMentions(deps.env, deps.ctx, actor, onTask(record), text, comment, { assign });
      return ok();
    },

    mentions: () => mentionStates(db, record.repo_id, { task: record.number }),
    pulls: async () => (await pulls.pullsForTask(db, record)).filter((row) => policy.canOpenPull(record.repo_name, { task: row.task_number, head: row.head_ref })).map(pulls.toPullSummary),

    permissions: () => pendingPermissions(db, record.repo_id, person.id, record.number),

    async setStatus(status: TaskStatus) {
      await tasks.setStatus(db, actor, record, status);
      return ok();
    },

    async rename(title) {
      const text = title.trim();
      const titleProblem = tasks.titleError(text);
      if (titleProblem) return invalid(titleProblem, "title");
      await tasks.rename(db, actor, record, text);
      return ok();
    },

    async describe(body, assign) {
      const text = body.trim();
      const bodyProblem = tasks.bodyError(text);
      if (bodyProblem) return invalid(bodyProblem, "body");
      await tasks.describe(db, record, text);
      await deliverMentions(deps.env, deps.ctx, actor, onTask(record), text, null, { before: record.body, assign });
      return ok();
    },

    async assign(id) {
      if (id === null) {
        await tasks.assign(db, actor, record, null);
        return ok();
      }
      const name = await tasks.memberName(db, record.repo_id, id);
      if (!name) return invalid("Choose a member to assign.", "assignee");
      await tasks.assign(db, actor, record, { id, name });
      return ok();
    },

    async transfer(repoName) {
      const target = await visibleRepo(repoName).catch(() => null);
      if (!target) return invalid("Choose a repository.", "repo");
      if (target.id === record.repo_id) return ok({ repo: record.repo_name, number: record.number });
      return ok(await tasks.transfer(db, actor, record, { id: target.id, name: target.full_name }));
    },

    async setLabels(labels) {
      await tasks.setLabels(db, actor, record, labels);
      return ok();
    },

    async editComment(comment, body) {
      const text = body.trim();
      const bodyProblem = !text ? "Comments can't be empty." : tasks.bodyError(text, "Comment");
      if (bodyProblem) return invalid(bodyProblem, "body");
      const before = await db.prepare("SELECT json_extract(data, '$.body') AS body FROM events WHERE id = ? AND stream = ?").bind(Number(comment), taskStream(record.id)).first<string>("body");
      if (!(await tasks.editComment(db, record, Number(comment), person.id, text))) raise("not_found", "No such comment, or it isn't yours.");
      await deliverMentions(deps.env, deps.ctx, actor, onTask(record), text, Number(comment), { before: before ?? "" });
      return ok();
    },

    async deleteComment(comment) {
      if (!(await tasks.deleteComment(db, record, Number(comment), person.id, policy.canModerateComments()))) raise("not_found", "No such comment, or you can't delete it.");
      return ok();
    },
  };
}

function openPull(deps: Deps, policy: Policy, row: pulls.PullRecord, facts: RepoFacts, namespaceId: string, handle: () => Promise<ArtifactsRepo>, gitRefs: () => Promise<GitRefs>): Pull {
  const db = deps.env.DB;
  const actor = policy.actor;

  async function liveTips(): Promise<{ base: string; head: string } | null> {
    const branches = (await gitRefs()).branches;
    const base = branches.get(row.base_ref);
    const head = branches.get(row.head_ref);
    return base && head ? { base, head } : null;
  }

  async function reopenProblem(): Promise<Outcome | null> {
    if (row.status === "merged") return invalid("A merged pull request can't be closed or reopened.");
    const clash = await db.prepare("SELECT number FROM pulls WHERE repo_id = ? AND base_ref = ? AND head_ref = ? AND status = 'open' AND id != ?").bind(row.repo_id, row.base_ref, row.head_ref, row.id).first<number>("number");
    return clash ? invalid(`Pull request #${clash} is already open for these branches.`) : null;
  }

  const linkedTask = () => (row.task_number === null ? Promise.resolve(null) : tasks.findTaskRecord(db, row.repo_id, row.task_number));
  const subject = async () => onPull(row, await linkedTask());
  /** A branch name from `title` that the repository doesn't have yet and that agents may push. */
  async function freshBranch(title: string): Promise<string> {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "branch";
    const [{ branches }, base] = await Promise.all([gitRefs(), db.prepare("SELECT default_branch FROM repos WHERE id = ?").bind(row.repo_id).first<string>("default_branch")]);
    let name = slug;
    for (let n = 2; branches.has(name) || branchProblem(name, base!) !== null; n++) name = `${slug}-${n}`;
    return name;
  }
  const canResolve = () => policy.actor.kind === "human" && policy.canWriteRepo(facts);
  const captureReview = (name: "work.rejected" | "review.thread_resolved") => {
    if (actor.kind === "human") captureWorkEvent(deps.env, deps.ctx, actor, { name, repoId: row.repo_id, namespaceId, taskNumber: row.task_number, branch: row.head_ref });
  };

  /** What merging would produce right now: the tips it was computed from and the merged tree, or why it can't. */
  async function planMerge() {
    if (row.status !== "open") return { problem: "This pull request is not open." } as const;
    const tips = await liveTips();
    if (!tips) return { problem: `The ${row.head_ref} or ${row.base_ref} branch no longer exists.` } as const;
    const opened = await handle();
    const common = await mergeBase(opened, tips.base, tips.head);
    if (common === tips.head) return { problem: `${row.base_ref} already contains every commit on ${row.head_ref}.` } as const;
    const [baseCommit, ourCommit, theirCommit] = await Promise.all([readCommit(opened, common), readCommit(opened, tips.base), readCommit(opened, tips.head)]);
    if (!baseCommit || !ourCommit || !theirCommit) return { problem: "A commit of this pull request could not be read." } as const;
    const merged = await mergeTrees((hash) => readTree(opened, hash), baseCommit.treeHash, ourCommit.treeHash, theirCommit.treeHash);
    return { opened, tips, merged } as const;
  }

  const pull: Pull = {
    detail: pulls.toPullDetail(row),

    async timeline() {
      const events = await readStream(db, pullStream(row.id));
      return Promise.all(events.map(async (event) => (event.kind === "pull.commented" ? { ...event, data: { ...event.data, html: await decorateMentions(db, event.data.html) } } : event)));
    },

    async permissions() {
      return row.task_number !== null && policy.person ? pendingPermissions(db, row.repo_id, policy.person.id, row.task_number) : [];
    },

    async mentions() {
      return (await mentionStates(db, row.repo_id, { pull: row.number })).filter((mention) => mention.comment !== null);
    },

    async changes() {
      const tips = row.base_sha && row.head_sha ? { base: row.base_sha, head: row.head_sha } : await liveTips();
      if (!tips) raise("not_found", `The ${row.head_ref} or ${row.base_ref} branch no longer exists.`);
      return cachedChanges(deps, row.repo_id, await handle(), tips.base, tips.head);
    },

    async comment(body, then, assign) {
      const text = body.trim();
      if (!text && !then) return invalid("Write a comment first.", "body");
      const bodyProblem = tasks.bodyError(text, "Comment");
      if (bodyProblem) return invalid(bodyProblem, "body");
      if (then && then !== row.status) {
        const problem = then === "open" || row.status === "merged" ? await reopenProblem() : null;
        if (problem) return problem;
      }
      const change = then && then !== row.status ? { status: then, tips: then === "closed" ? await liveTips() : null } : undefined;
      if (!text) {
        if (change) await pulls.setPullStatus(db, actor, row, change.status, change.tips);
        if (change?.status === "closed") captureReview("work.rejected");
        return ok();
      }
      const comment = await pulls.commentOnPull(db, actor, row, text, change);
      if (change?.status === "closed") captureReview("work.rejected");
      await deliverMentions(deps.env, deps.ctx, actor, await subject(), pulls.mentionText(row, deps.origin, text), comment, { assign });
      return ok();
    },

    async setStatus(status) {
      if (status === row.status) return ok();
      const problem = status === "open" || row.status === "merged" ? await reopenProblem() : null;
      if (problem) return problem;
      await pulls.setPullStatus(db, actor, row, status, status === "closed" ? await liveTips() : null);
      if (status === "closed") captureReview("work.rejected");
      return ok();
    },

    async rename(title) {
      const text = title.trim();
      const titleProblem = tasks.titleError(text);
      if (titleProblem) return invalid(titleProblem, "title");
      await pulls.renamePull(db, actor, row, text);
      return ok();
    },

    async reviewComment({ revision, path, range, body, assign }) {
      const text = body.trim();
      const problem = !text ? "Write a comment first." : tasks.bodyError(text, "Comment");
      if (problem) return invalid(problem, "body");
      const changes = await pull.changes();
      if (revision !== changes.head) return invalid("A newer revision was pushed while you were reviewing. Reload the diff and try again.");
      const file = changes.files.find((candidate) => candidate.path === path);
      const rows = file?.kind === "text" ? rowsInRange(file.before ?? "", file.after ?? "", range) : null;
      if (!rows?.length) return invalid(`Those lines are not part of the diff of ${path}.`);
      const created = await pulls.startThread(db, actor, row, { path, range, revision, code: rows.map((line) => line.text).join("\n"), body: text });
      const thread = (await pulls.findThread(db, row.id, created.thread))!;
      await deliverMentions(deps.env, deps.ctx, actor, await subject(), pulls.threadMentionText(row, deps.origin, thread, text), created.comment, { assign, thread: thread.id });
      return ok({ thread: created.thread });
    },

    async steer({ revision, decision, body, assign }) {
      const text = body.trim();
      const problem = !text ? "Write a comment first." : tasks.bodyError(text, "Comment");
      if (problem) return invalid(problem, "body");
      const changes = await pull.changes();
      if (revision !== changes.head) return invalid("A newer revision was pushed while you were reading. Reload and try again.");
      const record = changes.commits.flatMap((commit) => parseDecisions(commit.message ?? "", commit.hash).decisions).find((candidate) => candidate.decisionId === decision);
      if (!record) return invalid(`${decision} is not a decision on ${row.head_ref}.`);
      const created = await pulls.startThread(db, actor, row, { decision, revision, code: record.decision, body: text });
      const thread = (await pulls.findThread(db, row.id, created.thread))!;
      await deliverMentions(deps.env, deps.ctx, actor, await subject(), pulls.threadMentionText(row, deps.origin, thread, text), created.comment, { assign, thread: thread.id });
      return ok({ thread: created.thread });
    },

    async branch({ from, title, instruction, assign }) {
      const person = policy.person;
      if (!canResolve() || !person) return invalid("Only a person with write access can branch from a pull request.");
      const name = title.trim();
      const text = instruction.trim();
      const problem = tasks.titleError(name) ?? (!text ? "Say what to try from here." : tasks.bodyError(text, "Instruction"));
      if (problem) return invalid(problem, tasks.titleError(name) ? "title" : "instruction");
      const changes = await pull.changes();
      const step = changes.commits.findIndex((commit) => commit.hash === from);
      if (from !== changes.base && step === -1) return invalid(`${from.slice(0, 7)} is not a step of this pull request.`);
      const point = step === -1 ? `the start of #${row.number}, before its first step` : `step ${step + 1} of #${row.number}, ${from.slice(0, 7)} ${changes.commits[step].title}`;
      const body = `Branched from ${point}.\n\n${text}`;
      const head = await freshBranch(name);
      const pushed = await pushRef(await handle(), `refs/heads/${head}`, "0".repeat(40), from, []);
      if (!pushed.ok) return invalid(`Couldn't create ${head}: ${pushed.reason}.`);
      await recordEvent(db, actor, repoStream(row.repo_id), "repo.pushed", { updates: [{ ref: `refs/heads/${head}`, from: null, to: from }] }, now()).run();
      const number = await pulls.createPull(db, actor, { repoId: row.repo_id, title: name, body, authorId: person.id, taskId: row.task_id, base: row.base_ref, head, branchedFrom: { pull: row.id, commit: from } });
      const fresh = (await pulls.findPull(db, row.repo_id, number))!;
      const briefing = `${text}\n\nThe branch ${head} already exists and starts at ${from} (${point}). Check it out and continue from there: decisions made after that point on ${row.head_ref} don't bind this branch.`;
      await deliverMentions(deps.env, deps.ctx, actor, onPull(fresh, await linkedTask()), pulls.mentionText(fresh, deps.origin, briefing), null, { assign });
      return ok({ pull: number });
    },

    async branches() {
      return (await pulls.listBranches(db, row)).map((branch) => ({ commit: branch.branched_at!, pull: pulls.toPullSummary(branch) }));
    },

    async threads() {
      const [records, events] = await Promise.all([pulls.listThreads(db, row.id), readStream(db, pullStream(row.id))]);
      const changes = records.length ? await pull.changes().catch(() => null) : null;
      const outdated = (thread: pulls.ThreadRecord) => {
        if (!changes || thread.revision === changes.head) return false;
        const file = changes.files.find((candidate) => candidate.path === thread.path);
        const range = pulls.threadRange(thread);
        if (!range) return false;
        const rows = file?.kind === "text" ? rowsInRange(file.before ?? "", file.after ?? "", range) : null;
        return rows?.map((line) => line.text).join("\n") !== thread.code;
      };
      const threadOf = (event: (typeof events)[number]) => (event.data as { thread?: number }).thread;
      return records.map((thread) => {
        const mine = events.filter((event) => threadOf(event) === thread.id);
        const addressed = mine.findLast((event) => event.kind === "pull.thread_addressed");
        const resolved = mine.findLast((event) => event.kind === "pull.thread_resolved");
        return {
          id: thread.id,
          path: thread.path,
          range: pulls.threadRange(thread),
          decision: thread.decision_id,
          revision: thread.revision,
          code: thread.code,
          status: thread.status,
          addressed: thread.status === "addressed" && addressed ? { commit: thread.addressed_commit!, by: addressed.by, at: addressed.at } : null,
          resolved: thread.status === "resolved" && resolved ? { by: resolved.by, at: resolved.at } : null,
          comments: mine.filter((event) => event.kind === "pull.commented").map((event) => event.id),
          outdated: outdated(thread),
        };
      });
    },

    async replyToThread(id, body, assign) {
      const thread = await pulls.findThread(db, row.id, id);
      if (!thread) raise("not_found", `No review thread ${id} on pull request #${row.number}.`);
      const text = body.trim();
      const problem = !text ? "Write a reply first." : tasks.bodyError(text, "Reply");
      if (problem) return invalid(problem, "body");
      const comment = await pulls.commentOnPull(db, actor, row, text, undefined, thread.id);
      await deliverMentions(deps.env, deps.ctx, actor, await subject(), pulls.threadMentionText(row, deps.origin, thread, text), comment, { assign, thread: thread.id });
      return ok();
    },

    async mergeability() {
      const plan = await planMerge();
      if ("problem" in plan) return { state: "unavailable", reason: plan.problem! };
      return plan.merged.conflicts.length ? { state: "conflicts", paths: plan.merged.conflicts } : { state: "clean" };
    },

    async merge() {
      const person = policy.person;
      if (!canResolve() || !person) return invalid("Only a person with write access can merge a pull request.");
      const plan = await planMerge();
      if ("problem" in plan) return invalid(plan.problem!);
      const { opened, tips, merged } = plan;
      if (merged.conflicts.length) return invalid(`${merged.conflicts.length === 1 ? "A file conflicts" : `${merged.conflicts.length} files conflict`} with ${row.base_ref}: ${merged.conflicts.slice(0, 5).join(", ")}. Merge ${row.base_ref} into ${row.head_ref} locally and push to resolve.`);
      const empty = merged.tree === null ? await gitObject("tree", treeBody([])) : null;
      const at = now();
      const commit = await gitObject(
        "commit",
        commitBody({ tree: merged.tree ?? empty!.hash, parents: [tips.base, tips.head], author: { name: person.name, email: person.email }, at, message: `Merge pull request #${row.number} from ${row.head_ref}\n\n${row.title}` }),
      );
      const ref = `refs/heads/${row.base_ref}`;
      const pushed = await pushRef(opened, ref, tips.base, commit.hash, [...merged.objects, ...(empty ? [empty] : []), commit]);
      if (!pushed.ok) return invalid(`Couldn't merge: ${pushed.reason}. If ${row.base_ref} just moved, reload and try again.`);
      await db.batch([...pulls.markMerged(db, actor, row, tips, at), ...(await pulls.closeOnMerge(db, actor, row, at)), recordEvent(db, actor, repoStream(row.repo_id), "repo.pushed", { updates: [{ ref, from: tips.base, to: commit.hash }] }, at)]);
      captureWorkEvent(deps.env, deps.ctx, actor, { name: "work.landed", repoId: row.repo_id, namespaceId, taskNumber: row.task_number, branch: row.head_ref, mergeMethod: "web" });
      return ok({ commit: commit.hash });
    },

    async resolveThread(id) {
      if (!canResolve()) return invalid("Only a person with write access can resolve a review thread.");
      const thread = await pulls.findThread(db, row.id, id);
      if (!thread) raise("not_found", `No review thread ${id} on pull request #${row.number}.`);
      if (thread.status !== "resolved") {
        await pulls.setThreadStatus(db, actor, row, thread, "resolved");
        captureReview("review.thread_resolved");
      }
      return ok();
    },

    async reopenThread(id) {
      if (!canResolve()) return invalid("Only a person with write access can reopen a review thread.");
      const thread = await pulls.findThread(db, row.id, id);
      if (!thread) raise("not_found", `No review thread ${id} on pull request #${row.number}.`);
      if (thread.status !== "open") await pulls.setThreadStatus(db, actor, row, thread, "open");
      return ok();
    },
  };
  return pull;
}

function openLabels(db: D1Database, policy: Policy, namespaceId: string): Labels {
  const manage = () => {
    if (!policy.canManageLabels()) raise("not_found", "You can't manage labels.");
  };
  const values = (input: LabelInput) => ({ name: input.name.trim(), color: input.color, description: input.description.trim() });
  const byId = (id: string) => db.prepare("SELECT id, name, color, description FROM labels WHERE id = ? AND namespace_id = ?").bind(id, namespaceId).first<Label>();

  return {
    list: () => tasks.listLabels(db, namespaceId),

    async create(input) {
      manage();
      const label = values(input);
      const labelProblem = tasks.labelError(label);
      if (labelProblem) return invalid(labelProblem);
      const id = crypto.randomUUID();
      try {
        await db.prepare("INSERT INTO labels (id, namespace_id, name, color, description, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, namespaceId, label.name, label.color, label.description, now()).run();
      } catch {
        return problem("conflict", `A label named "${label.name}" already exists.`, "name");
      }
      return ok({ id, ...label });
    },

    async update(id, input) {
      manage();
      const label = values(input);
      const labelProblem = tasks.labelError(label);
      if (labelProblem) return invalid(labelProblem);
      try {
        const result = await db.prepare("UPDATE labels SET name = ?, color = ?, description = ? WHERE id = ? AND namespace_id = ?").bind(label.name, label.color, label.description, id, namespaceId).run();
        if (!result.meta.changes) raise("not_found", "No such label.");
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("refs:")) throw error;
        return problem("conflict", `A label named "${label.name}" already exists.`, "name");
      }
      return ok((await byId(id))!);
    },

    async delete(id) {
      manage();
      await db.prepare("DELETE FROM labels WHERE id = ? AND namespace_id = ?").bind(id, namespaceId).run();
      return ok();
    },
  };
}

function openMe(env: Env, person: Person): Me {
  const db = env.DB;
  return {
    person,

    async tokens() {
      const { results } = await db
        .prepare("SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt FROM access_tokens WHERE user_id = ? ORDER BY created_at DESC")
        .bind(person.id)
        .all<{ id: string; name: string; createdAt: number; lastUsedAt: number | null }>();
      return results;
    },

    async createToken(name) {
      const text = name.trim();
      if (!text || text.length > 64) return invalid("Token name must be 1–64 characters.", "name");
      const secret = await createAccessToken(db, person.id, text);
      const token = (await db.prepare("SELECT id, name, created_at AS createdAt, last_used_at AS lastUsedAt FROM access_tokens WHERE token_hash = ?").bind(await sha256(secret)).first<{ id: string; name: string; createdAt: number; lastUsedAt: number | null }>())!;
      return ok({ token, secret });
    },

    async revokeToken(id) {
      await db.prepare("DELETE FROM access_tokens WHERE id = ? AND user_id = ?").bind(id, person.id).run();
      return ok();
    },

    agentGrants: () => agentGrants(env, person.id),

    async revokeAgentGrant(id) {
      await revokeAgentGrant(env, person.id, id);
      await env.DB.prepare("UPDATE agent_sessions SET status = 'finished', ended_at = ? WHERE user_id = ? AND ended_at IS NULL").bind(now(), person.id).run();
      return ok();
    },
  };
}

function openWaitlist(env: Env, ctx: ExecutionContext): Waitlist {
  const db = env.DB;
  return {
    async list() {
      const { results } = await db
        .prepare("SELECT id, name, email, handle, created_at AS joinedAt FROM users WHERE status = 'waitlisted' ORDER BY created_at")
        .all<WaitlistEntry>();
      return results;
    },

    async approve(id) {
      try {
        const results = await db.batch(activateUser(db, id, now()));
        if (!results.at(-1)!.meta.changes) return problem("conflict", "This person is no longer on the waitlist.");
      } catch {
        return problem("conflict", "Someone already has this person's handle. Ask them to sign up again with another one.");
      }
      captureAccountEvent(env, ctx, { name: "account.approved", userId: id, approvalPath: "waitlist" });
      const person = await db.prepare("SELECT email, handle FROM users WHERE id = ?").bind(id).first<{ email: string; handle: string }>();
      if (person) mail.send(env, ctx, mail.approved(env.PUBLIC_ORIGIN, person.email, person.handle));
      return ok();
    },
  };
}

function openMembers(deps: Deps, policy: Policy, namespace: Namespace): Members {
  const db = deps.env.DB;
  const roles = policy.invitableRoles();

  return {
    invitableRoles: roles,

    async list() {
      const { results } = await db
        .prepare(`SELECT u.id, u.name, u.email, m.role, m.created_at AS joinedAt FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.namespace_id = ? ORDER BY ${ROLE_ORDER}, u.name COLLATE NOCASE`)
        .bind(namespace.id)
        .all<Member>();
      return results;
    },

    async invitations() {
      const at = now();
      const { results } = await db
        .prepare(
          "SELECT i.id, i.email, i.role, i.expires_at AS expiresAt, i.inviter_id AS inviterId, u.name AS inviterName FROM invitations i JOIN users u ON u.id = i.inviter_id WHERE i.namespace_id = ? AND i.status = 'pending' ORDER BY i.created_at DESC",
        )
        .bind(namespace.id)
        .all<{ id: string; email: string; role: Role; expiresAt: number; inviterId: string; inviterName: string }>();
      return results.map(({ inviterId, inviterName, ...row }): Invitation => ({ ...row, invitedBy: { id: inviterId, name: inviterName }, expired: row.expiresAt <= at }));
    },

    async invite(input) {
      const invitee = input.invitee.trim().toLowerCase();
      const email = invitee.includes("@") ? invitee : await db.prepare("SELECT email FROM users WHERE handle = ? AND status = 'active'").bind(invitee).first<string>("email");
      if (!email) return invalid(`No one has the username "${invitee}".`, "invitee");
      if (!EMAIL_PATTERN.test(email)) return invalid("Enter a valid email address or username.", "invitee");
      if (!roles.includes(input.role)) return invalid("You can't invite someone with that role.", "role");

      const at = now();
      const existing = await db
        .prepare(
          "SELECT EXISTS (SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE u.email = ?1 AND m.namespace_id = ?3) AS member, EXISTS (SELECT 1 FROM invitations WHERE email = ?1 AND namespace_id = ?3 AND status = 'pending' AND expires_at > ?2) AS invited",
        )
        .bind(email, at, namespace.id)
        .first<{ member: number; invited: number }>();
      if (existing?.member) return problem("conflict", `${email} is already a member.`, "email");
      if (existing?.invited) return problem("conflict", `${email} already has a pending invitation. Revoke it to send a new one.`, "email");

      const token = randomToken();
      const id = crypto.randomUUID();
      const inviter = policy.person!;
      await db.batch([
        db.prepare("INSERT INTO invitations (id, namespace_id, email, role, token_hash, expires_at, inviter_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, namespace.id, email, input.role, await sha256(token), at + INVITE_TTL_SECONDS, inviter.id, at),
        recordEvent(db, policy.actor, "org", "member.invited", { email, role: input.role }, at),
      ]);
      const invitation: Invitation = { id, email, role: input.role, invitedBy: { id: inviter.id, name: inviter.name }, expiresAt: at + INVITE_TTL_SECONDS, expired: false };
      const link = `${deps.origin}/invite/${token}`;
      mail.send(deps.env, deps.ctx, mail.invited(email, namespace.name, inviter.name, link));
      return ok({ invitation, link });
    },

    async revokeInvitation(id) {
      const revoked = await db
        .prepare("UPDATE invitations SET status = 'revoked' WHERE id = ? AND namespace_id = ? AND status = 'pending' AND role IN (SELECT value FROM json_each(?)) RETURNING email")
        .bind(id, namespace.id, JSON.stringify(roles))
        .first<string>("email");
      if (revoked) await recordEvent(db, policy.actor, "org", "invitation.revoked", { email: revoked }, now()).run();
      return ok();
    },
  };
}
