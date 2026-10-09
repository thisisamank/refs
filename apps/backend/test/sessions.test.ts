import assert from "node:assert/strict";
import { test } from "node:test";
import { agentSessions, type Answer } from "../sessions.ts";
import { d1, migrated } from "./d1.ts";

const ORIGIN = "https://refs.test";

function sessions(clientSession: string) {
  const sqlite = migrated();
  sqlite.exec("INSERT INTO namespaces (id, slug, name, kind, created_at) VALUES ('ns', 'refs', 'refs', 'org', 0); INSERT INTO users (id, email, name, password_hash, created_at) VALUES ('u1', 'a@refs.test', 'Aman', '', 0); INSERT INTO memberships (namespace_id, user_id, role, created_at) VALUES ('ns', 'u1', 'owner', 0)");
  sqlite.exec("INSERT INTO repos (id, namespace_id, name, visibility, artifacts_name, creator_id, created_at) VALUES ('r1', 'ns', 'demo', 'private', 'demo', 'u1', 0)");
  sqlite.exec("INSERT INTO tasks (id, repo_id, number, title, author_id, created_at, updated_at) VALUES (1, 'r1', 7, 'Do it', 'u1', 0, 0)");
  return agentSessions({ DB: d1(sqlite) } as Env, { waitUntil() {} }, "u1", "mcp-1", "claude-code", ORIGIN, clientSession);
}

test("connect and take keep the token out of the text for the credential helper, and in it for clients without one", async () => {
  for (const credentials of ["helper", undefined]) {
    const agent = sessions(`client-${credentials}`);
    const connected = (await agent.connect("refs/demo", undefined, undefined, undefined, credentials)) as Answer;
    const taken = await agent.take(7, credentials);
    const released = (await agent.release(credentials)) as Answer;

    for (const answer of [connected, taken]) {
      assert.match(answer.refs!.token!, /^refs_agent_/);
      assert.equal(answer.refs!.remote, `${ORIGIN}/refs/demo.git`);
      assert.equal(answer.text.includes(answer.refs!.token!), credentials === undefined);
    }
    assert.notEqual(taken.refs!.token, connected.refs!.token);
    assert.deepEqual(released.refs, { remote: `${ORIGIN}/refs/demo.git` });
    assert.equal(/refs_agent_|extraHeader/.test(connected.text + taken.text + released.text), credentials === undefined);
  }
});
