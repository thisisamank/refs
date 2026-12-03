import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Actor } from "../contract/actor.ts";
import { parseGitRoute } from "../git.ts";
import { Policy } from "../policy.ts";
import { sessionUser, sha256 } from "../auth.ts";
import { activateUser, findRepoRecord, namespacePolicy, repoFacts, slugError } from "../repos.ts";
import { listLabels, listTasks } from "../tasks.ts";

const migrations = new URL("../../../migrations/", import.meta.url);

function d1(sqlite: DatabaseSync): D1Database {
  const prepare = (sql: string, params: unknown[] = []): D1PreparedStatement =>
    ({
      sql,
      bind: (...values: unknown[]) => prepare(sql, values),
      all: async () => ({ results: sqlite.prepare(sql).all(...(params as never[])) }),
      run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...(params as never[])).changes) } }),
      first: async (column?: string) => {
        const row = (sqlite.prepare(sql).get(...(params as never[])) ?? null) as Record<string, unknown> | null;
        return column ? (row?.[column] ?? null) : row;
      },
    }) as unknown as D1PreparedStatement;
  const batch = async (statements: D1PreparedStatement[]) => {
    sqlite.exec("BEGIN");
    try {
      const results = [];
      for (const statement of statements) results.push(/^\s*(INSERT|UPDATE|DELETE)/i.test((statement as unknown as { sql?: string }).sql ?? "") ? await statement.run() : await statement.all());
      sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  };
  return { prepare, batch, exec: (sql: string) => sqlite.exec(sql) } as unknown as D1Database;
}

function seeded(): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(migrations).sort()) sqlite.exec(readFileSync(new URL(file, migrations), "utf8"));
  sqlite.exec(`
    INSERT INTO namespaces (id, slug, name, created_at) VALUES ('ns-a', 'alice', 'alice', 0), ('ns-b', 'bob', 'bob', 0);
    INSERT INTO users (id, email, name, password_hash, created_at) VALUES ('alice', 'a@example.com', 'Alice', 'x', 0), ('bob', 'b@example.com', 'Bob', 'x', 0);
    INSERT INTO memberships (namespace_id, user_id, role, created_at) VALUES ('ns-a', 'alice', 'owner', 0), ('ns-b', 'bob', 'owner', 0);
    INSERT INTO repos (id, namespace_id, name, visibility, artifacts_name, creator_id, created_at) VALUES
      ('a-secret', 'ns-a', 'app', 'private', 'a-secret', 'alice', 0),
      ('a-open', 'ns-a', 'site', 'public', 'a-open', 'alice', 0),
      ('b-app', 'ns-b', 'app', 'private', 'b-app', 'bob', 0);
    INSERT INTO tasks (repo_id, number, title, author_id, created_at, updated_at) VALUES ('a-secret', 1, 'alice task', 'alice', 0, 0), ('b-app', 1, 'bob task', 'bob', 0, 0);
    INSERT INTO labels (id, namespace_id, name, color, created_at) VALUES ('la', 'ns-a', 'bug', 'red', 0), ('lb', 'ns-b', 'bug', 'blue', 0);
  `);
  return d1(sqlite);
}

const human = (id: string): Actor => ({ kind: "human", person: { id, name: id, email: `${id}@example.com` }, via: "session" });

test("a private repository is visible only to members of its namespace", async () => {
  const db = seeded();
  const secret = repoFacts((await findRepoRecord(db, "alice/app"))!);
  const alice = await namespacePolicy(db, new Policy(human("alice"), null), "ns-a");
  const bob = await namespacePolicy(db, new Policy(human("bob"), null), "ns-a");
  assert.equal(alice.canSeeRepo(secret), true);
  assert.equal(alice.canWriteRepo(secret), true);
  assert.equal(bob.canSeeRepo(secret), false);
  assert.equal(bob.canWriteRepo(secret), false);
  assert.equal(bob.canCreateRepos(), false);
  assert.equal(bob.canManageMembers(), false);
  assert.equal(bob.canUseTasks(), false);
});

test("anyone can read another namespace's public repository, but only members write to it", async () => {
  const db = seeded();
  const site = repoFacts((await findRepoRecord(db, "alice/site"))!);
  const bob = await namespacePolicy(db, new Policy(human("bob"), null), "ns-a");
  const anonymous = await namespacePolicy(db, new Policy({ kind: "anonymous" }, null), "ns-a");
  assert.equal(bob.canSeeRepo(site), true);
  assert.equal(bob.canWriteRepo(site), false);
  assert.equal(anonymous.canSeeRepo(site), true);
});

test("each namespace has its own repository names", async () => {
  const db = seeded();
  assert.equal((await findRepoRecord(db, "alice/app"))?.id, "a-secret");
  assert.equal((await findRepoRecord(db, "bob/app"))?.id, "b-app");
  assert.equal(await findRepoRecord(db, "bob/site"), null);
});

test("task lists and labels stay inside their namespace", async () => {
  const db = seeded();
  const { page } = await listTasks(db, { namespaceId: "ns-b", status: "open" });
  assert.deepEqual(page.items.map((task) => task.title), ["bob task"]);
  assert.deepEqual((await listLabels(db, "ns-a")).map((label) => label.id), ["la"]);
});

test("git URLs name the namespace and the repository", () => {
  const route = parseGitRoute("GET", new URL("https://git.example/alice/app.git/info/refs?service=git-upload-pack"));
  assert.equal(route?.repo, "alice/app");
  assert.equal(parseGitRoute("GET", new URL("https://git.example/app.git/info/refs?service=git-upload-pack")), null);
});

test("a handle must be a lowercase slug that no route uses", () => {
  assert.equal(slugError("aman-k"), undefined);
  assert.ok(slugError("Aman"));
  assert.ok(slugError("-aman"));
  assert.ok(slugError("tasks"));
  assert.ok(slugError("a".repeat(40)));
});

test("activating a waitlisted user creates their namespace once, and only then can they hold a session", async () => {
  const db = seeded();
  (db as unknown as { exec(sql: string): void }).exec(
    `INSERT INTO users (id, email, name, password_hash, handle, status, created_at) VALUES ('carol', 'c@example.com', 'Carol', 'x', 'carol', 'waitlisted', 0);
     INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('${await sha256("carol-token")}', 'carol', 9999999999);`,
  );
  assert.equal(await sessionUser(db, "carol-token"), null);

  const first = await db.batch(activateUser(db, "carol", 1));
  assert.equal(first.at(-1)!.meta.changes, 1);
  const again = await db.batch(activateUser(db, "carol", 2));
  assert.equal(again.at(-1)!.meta.changes, 0);

  assert.equal((await sessionUser(db, "carol-token"))?.id, "carol");
  const namespace = await db.prepare("SELECT id FROM namespaces WHERE slug = 'carol'").first<{ id: string }>();
  const owner = await namespacePolicy(db, new Policy(human("carol"), null), namespace!.id);
  assert.equal(owner.role, "owner");
  assert.equal(owner.personal, true);
  assert.equal(owner.canCreateRepos(), true);
  assert.equal(owner.canManageMembers(), false);
});

test("an organization's owner manages its members", async () => {
  const db = seeded();
  const owner = await namespacePolicy(db, new Policy(human("alice"), null), "ns-a");
  assert.equal(owner.personal, false);
  assert.equal(owner.canManageMembers(), true);
});

test("an agent grant stops granting repository access once its expiry time passes", () => {
  const actor = { kind: "human", person: { id: "u1", name: "Aman", email: "a@x" }, via: "session" } as const;
  const grant = { repos: [{ name: "refs/demo", access: "write" as const }], org: "member" as const, expiresAt: 1000 };
  const repo = { name: "refs/demo", visibility: "private" as const, creatorId: "u1" };
  assert.equal(new Policy(actor, "member", [grant], false, 999).canWriteRepo(repo), true);
  assert.equal(new Policy(actor, "member", [grant], false, 1001).canWriteRepo(repo), false);
});

test("CI runs and secrets stay inside their repository and namespace", async () => {
  const db = seeded();
  await db.prepare("INSERT INTO ci_runs (id, repo_id, sha, ref, trigger, actor_kind, trust, secrets, trust_reason, state, config_hash, created_at) VALUES ('run-a', 'a-secret', 'abc', 'refs/heads/main', 'push', 'human', 'trusted', 'repo', 'x', 'queued', 'h', 0)").run();
  await db.prepare("INSERT INTO ci_namespace_secrets (namespace_id, name, ciphertext, wrapped_key, updated_by, updated_at) VALUES ('ns-a', 'TOKEN', 'c', 'k', 'alice', 0)").run();
  const env = { DB: db } as unknown as Env;
  const { openNamespaceSecrets, openRepoCi } = await import("../handles/ci.ts");
  const bobRepo = (await findRepoRecord(db, "bob/app"))!;
  const bobPolicy = await namespacePolicy(db, new Policy(human("bob"), null), "ns-b");
  const ci = openRepoCi(env, bobPolicy, bobRepo);
  assert.deepEqual(await ci.runs(), []);
  await assert.rejects(ci.run("run-a"), /not_found|No run/);
  await assert.rejects(ci.logs("run-a", "test"), /not_found|No run/);
  assert.deepEqual(await openNamespaceSecrets(env, bobPolicy, { id: "ns-b", slug: "bob", name: "bob", kind: "user" }).list(), []);
  assert.equal((await namespacePolicy(db, new Policy(human("bob"), null), "ns-a")).canManageCiSecrets(), false);
  assert.equal((await namespacePolicy(db, new Policy(human("alice"), null), "ns-a")).canManageCiSecrets(), true);
});
