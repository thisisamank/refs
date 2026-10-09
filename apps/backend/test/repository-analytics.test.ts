import assert from "node:assert/strict";
import { test } from "node:test";
import { captureRepositoryEvent } from "../analytics.ts";
import type { Actor } from "../contract/actor.ts";

const config = { POSTHOG_ENABLED: "true", POSTHOG_PROJECT_TOKEN: "project-token", POSTHOG_HOST: "https://us.i.posthog.com" };
const human: Actor = { kind: "human", person: { id: "user-id", name: "Private name", email: "private@example.test" }, via: "session" };
const repository = { namespaceId: "namespace-id", namespaceKind: "user", visibility: "private", entryPath: "import" } as const;

test("repository imports classify the provider without sending source URLs or account details", async (t) => {
  const payloads: { event: string; distinct_id: string; properties: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    payloads.push(JSON.parse(String(init.body)));
    assert.doesNotMatch(String(init.body), /private@example|Private name|private-repo|secret-query|github\.com/);
    return new Response(null, { status: 204 });
  });
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => pending.push(promise) };
  for (const [url, provider] of [
    ["https://github.com/private-owner/private-repo?token=secret-query", "github"],
    ["https://gitlab.com/private-owner/private-repo", "gitlab"],
    ["https://bitbucket.org/private-owner/private-repo", "bitbucket"],
    ["https://github.com.untrusted.test/private-repo", "other"],
    ["https://enterprise.test/private-repo", "other"],
    ["invalid", "other"],
  ]) {
    captureRepositoryEvent(config, ctx, human, { ...repository, name: "repo.imported", repoId: "repo-id", importUrl: url });
    assert.equal(payloads.at(-1)?.properties.import_provider, provider);
  }
  await Promise.all(pending);
  const [imported] = payloads.filter((payload) => payload.event === "repo.imported");
  assert.deepEqual(imported, {
    ...imported,
    distinct_id: "human:user-id",
    properties: {
      schema_version: 1,
      $geoip_disable: true,
      actor_kind: "human",
      subject_kind: "human",
      is_user_activity: true,
      auth_method: "session",
      namespace_id: "namespace-id",
      namespace_kind: "user",
      visibility: "private",
      entry_path: "import",
      import_provider: "github",
      repo_id: "repo-id",
      $groups: { workspace: "namespace-id" },
    },
  });
});

test("agent repository work remains separate from human activity", async (t) => {
  let payload: { distinct_id: string; properties: Record<string, unknown> } | undefined;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    payload = JSON.parse(String(init.body));
    return new Response(null, { status: 204 });
  });
  const pending: Promise<unknown>[] = [];
  const actor: Actor = {
    kind: "agent",
    agent: { id: "agent-id", name: "Private agent name", runtime: "private-runtime" },
    onBehalfOf: human.person,
    sessionId: "session-id",
    grant: { repos: "all", tasks: "all", org: "admin" },
  };
  captureRepositoryEvent(config, { waitUntil: (promise) => pending.push(promise) }, actor, { ...repository, entryPath: "new_project", name: "repo.created", repoId: "repo-id" });
  await Promise.all(pending);
  assert.equal(payload?.distinct_id, "agent:session-id");
  assert.equal(payload?.properties.owner_id, "human:user-id");
  assert.equal(payload?.properties.actor_kind, "agent");
  assert.equal(payload?.properties.is_user_activity, false);
  assert.equal(payload?.properties.$process_person_profile, false);
  assert.equal(payload?.properties.import_provider, undefined);
  assert.doesNotMatch(JSON.stringify(payload), /Private|private-runtime|private@example/);
});

test("provisioning failures use fixed reason codes without claiming a repository exists", async (t) => {
  let properties: Record<string, unknown> | undefined;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    properties = JSON.parse(String(init.body)).properties;
    return new Response(null, { status: 204 });
  });
  const pending: Promise<unknown>[] = [];
  captureRepositoryEvent(config, { waitUntil: (promise) => pending.push(promise) }, human, { ...repository, name: "repo.provision_failed", reason: "storage_unavailable" });
  await Promise.all(pending);
  assert.equal(properties?.failure_reason, "storage_unavailable");
  assert.equal(properties?.repo_id, undefined);
});

test("anonymous repository activity is not captured", (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  captureRepositoryEvent(config, { waitUntil: () => assert.fail("Unexpected delivery") }, { kind: "anonymous" }, { ...repository, name: "repo.imported", repoId: "repo-id" });
  assert.equal(fetch.mock.callCount(), 0);
});
