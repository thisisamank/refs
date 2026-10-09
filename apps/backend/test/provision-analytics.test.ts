import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createSession } from "../auth.ts";
import { SESSION_COOKIE } from "../contract/limits.ts";
import { d1, migrated } from "./d1.ts";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === "cloudflare:workers"
      ? { url: "data:text/javascript,export class DurableObject {} export class WorkerEntrypoint {}", shortCircuit: true }
      : nextResolve(specifier, context);
  },
});
const { createBackend } = await import("../index.ts").finally(() => hooks.deregister());

async function setup(failStorage = false) {
  const sqlite = migrated();
  sqlite.exec("INSERT INTO users (id, email, name, password_hash, handle, status, created_at) VALUES ('user-id', 'private@example.test', 'Private name', 'hash', 'pilot', 'active', 1)");
  sqlite.exec("INSERT INTO namespaces (id, slug, name, kind, created_at) VALUES ('namespace-id', 'pilot', 'Pilot', 'user', 1)");
  sqlite.exec("INSERT INTO memberships (namespace_id, user_id, role, created_at) VALUES ('namespace-id', 'user-id', 'owner', 1)");
  const db = d1(sqlite);
  const token = await createSession(db, "user-id");
  const pending: Promise<unknown>[] = [];
  let complete: (() => void) | undefined;
  const storage = () => failStorage ? Promise.reject(new Error("Private storage detail")) : new Promise<void>((resolve) => { complete = resolve; });
  const env = {
    DB: db,
    ARTIFACTS: { create: storage, import: storage, get: async () => ({ fork: storage, [Symbol.dispose]() {} }) },
    POSTHOG_ENABLED: "true",
    POSTHOG_PROJECT_TOKEN: "project-token",
    POSTHOG_HOST: "https://us.i.posthog.com",
    ADMIN_EMAILS: "",
  } as unknown as Env;
  const ctx = { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as unknown as ExecutionContext;
  const refs = await createBackend(env, ctx).refs(new Request("https://refs.test/new", { headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
  return { refs, sqlite, pending, finishStorage: () => { assert.ok(complete); complete(); } };
}

test("creation and import are captured only after storage and the domain event succeed", async (t) => {
  const payloads: { event: string; properties: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    payloads.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  });
  for (const importFrom of [undefined, "https://github.com/private-owner/private-repo"]) {
    const fixture = await setup();
    const before = payloads.length;
    const operation = fixture.refs.createRepo({ name: "project", description: "Private description", visibility: "private", importFrom });
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(payloads.length, before);
    fixture.finishStorage();
    const result = await operation;
    assert.equal(result.ok, true);
    await Promise.all(fixture.pending);
    const payload = payloads.at(-1)!;
    assert.equal(payload.event, importFrom ? "repo.imported" : "repo.created");
    assert.equal(payload.properties.entry_path, importFrom ? "import" : "new_project");
    assert.equal(payload.properties.namespace_id, "namespace-id");
    const row = fixture.sqlite.prepare("SELECT id FROM repos WHERE name = 'project'").get()!;
    assert.equal(payload.properties.repo_id, row.id);
    assert.equal(fixture.sqlite.prepare("SELECT count(*) AS n FROM events WHERE kind = ?").get(payload.event)!.n, 1);
    assert.doesNotMatch(JSON.stringify(payload), /Private|private-owner|private-repo|private@example/);
    fixture.sqlite.close();
  }
});

test("storage failure captures failure, rolls back the repository, and emits no success", async (t) => {
  const payloads: { event: string; properties: Record<string, unknown> }[] = [];
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    payloads.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  });
  const fixture = await setup(true);
  const result = await fixture.refs.createRepo({ name: "project", description: "", visibility: "private", importFrom: "https://github.com/owner/repo" });
  assert.equal(result.ok, false);
  await Promise.all(fixture.pending);
  assert.equal(fixture.sqlite.prepare("SELECT count(*) AS n FROM repos").get()!.n, 0);
  assert.equal(payloads.length, 1);
  assert.equal(payloads[0].event, "repo.provision_failed");
  assert.equal(payloads[0].properties.failure_reason, "storage_unavailable");
  fixture.sqlite.close();
});

test("validation failures do not become storage attempts or successful adoption", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  const fixture = await setup();
  const result = await fixture.refs.createRepo({ name: "invalid/name", description: "", visibility: "private" });
  assert.equal(result.ok, false);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(fixture.pending.length, 0);
  fixture.sqlite.close();
});

test("a name conflict emits a conflict outcome without a second success", async (t) => {
  const payloads: { event: string; properties: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    payloads.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  });
  const fixture = await setup();
  const input = { name: "project", description: "", visibility: "private" } as const;
  const first = fixture.refs.createRepo(input);
  await new Promise<void>((resolve) => setImmediate(resolve));
  fixture.finishStorage();
  assert.equal((await first).ok, true);
  assert.equal((await fixture.refs.createRepo(input)).ok, false);
  await Promise.all(fixture.pending);
  assert.deepEqual(payloads.map((payload) => payload.event), ["$groupidentify", "repo.created", "repo.provision_failed"]);
  assert.deepEqual(payloads[0].properties.$group_set, { kind: "user" });
  assert.equal(payloads[0].properties.$group_key, "namespace-id");
  assert.deepEqual(payloads[2].properties.$groups, { workspace: "namespace-id" });
  assert.equal(payloads[2].properties.failure_reason, "conflict");
  assert.equal(fixture.sqlite.prepare("SELECT count(*) AS n FROM repos").get()!.n, 1);
  fixture.sqlite.close();
});

test("a failed domain event write does not emit a provisioning success", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  const fixture = await setup();
  fixture.sqlite.exec("CREATE TRIGGER fail_events BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'event write failed'); END");
  const operation = fixture.refs.createRepo({ name: "project", description: "", visibility: "private" });
  const rejected = assert.rejects(operation, /event write failed/);
  await new Promise<void>((resolve) => setImmediate(resolve));
  fixture.finishStorage();
  await rejected;
  assert.equal(fetch.mock.callCount(), 0);
  fixture.sqlite.close();
});

test("forks use a separate entry path rather than counting as imports or new projects", async (t) => {
  const payloads: { event: string; properties: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    payloads.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 204 });
  });
  const fixture = await setup();
  const first = fixture.refs.createRepo({ name: "project", description: "", visibility: "private" });
  await new Promise<void>((resolve) => setImmediate(resolve));
  fixture.finishStorage();
  await first;
  const repo = await fixture.refs.repo("pilot/project");
  const fork = repo.fork({ name: "forked-project", description: "", visibility: "private" });
  await new Promise<void>((resolve) => setImmediate(resolve));
  fixture.finishStorage();
  assert.equal((await fork).ok, true);
  await Promise.all(fixture.pending);
  assert.equal(payloads.at(-1)?.event, "repo.forked");
  assert.equal(payloads.at(-1)?.properties.entry_path, "fork");
  assert.equal(payloads.at(-1)?.properties.import_provider, undefined);
  fixture.sqlite.close();
});
