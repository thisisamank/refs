import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DECISION_ID } from "@refs/protocol";
import { describeDelivery, runHook } from "../hook.ts";
import { createAgent, handle } from "../mcp.ts";
import { spool, takeInbox } from "../workspace.ts";

const push = { v: 1, type: "event", id: "40", event: "repo.pushed", ref: "refs/heads/tasks/52", from: "a".repeat(40), to: "b".repeat(40), by: { session: "s2", actor: "codex" } } as const;

test("describes each delivery as an instruction the agent can act on", () => {
  assert.match(describeDelivery(push), /^Agent codex \(session s2\) pushed tasks\/52 aaaaaaa → bbbbbbb\. .*git pull --rebase.*git log a{40}\.\.b{40}/);
  assert.match(describeDelivery({ ...push, by: { session: null, actor: "Aman" } }), /^Aman \(human\) pushed/);
  assert.match(describeDelivery({ ...push, from: null }), /pushed tasks\/52 nothing → bbbbbbb\. .*git log origin\/HEAD\.\.b{40}/);
  assert.match(describeDelivery({ v: 1, type: "problem", id: "41", commit: "c".repeat(40), message: "reason is required." }), /commit ccccccc .*reason is required\. Fix it/);
  assert.equal(describeDelivery({ v: 1, type: "instruction", id: "42", body: "Use KV", by: { person: "Aman" } }), "Instruction from Aman: Use KV");
  assert.match(describeDelivery({ v: 1, type: "stop", id: "43", reason: "Done." }), /stopped: Done\. Commit your work locally/);
});

test("spooled deliveries are taken once, in order, and handed to the hook", () => {
  const root = mkdtempSync(join(tmpdir(), "refs-agent-"));
  assert.deepEqual(takeInbox(root), []);
  spool(root, [push]);
  spool(root, [{ v: 1, type: "instruction", id: "42", body: "Use KV", by: { person: "Aman" } }]);
  assert.equal(readFileSync(join(root, ".refs", ".gitignore"), "utf8"), "*\n");

  const output = JSON.parse(runHook(JSON.stringify({ hook_event_name: "UserPromptSubmit", cwd: root })));
  assert.equal(output.hookSpecificOutput.hookEventName, "UserPromptSubmit");
  assert.match(output.hookSpecificOutput.additionalContext, /^\[refs\] Updates for your task:\n- Agent codex.*\n- Instruction from Aman: Use KV$/s);
  assert.equal(runHook(JSON.stringify({ hook_event_name: "PostToolUse", cwd: root })), "");
});

test("speaks enough MCP to list and call tools", async () => {
  const { agent, tools } = createAgent(mkdtempSync(join(tmpdir(), "refs-agent-")));
  const call = (method: string, params: object = {}) => handle(agent, tools, { jsonrpc: "2.0", id: 1, method, params });

  const init = (await call("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "claude code" } }))!.result as { protocolVersion: string };
  assert.equal(init.protocolVersion, "2025-06-18");
  assert.equal(agent.runtime, "claude-code");
  assert.equal(await handle(agent, tools, { jsonrpc: "2.0", method: "notifications/initialized" }), null);

  const listed = (await call("tools/list"))!.result as { tools: { name: string }[] };
  assert.deepEqual(
    listed.tools.map((tool) => tool.name),
    ["refs_take", "refs_release", "refs_status", "refs_events", "refs_decision_id", "refs_end"],
  );

  const id = (await call("tools/call", { name: "refs_decision_id" }))!.result as { content: { text: string }[] };
  assert.match(id.content[0].text, DECISION_ID);

  const bad = (await call("tools/call", { name: "refs_take", arguments: { task: 0 } }))!.result as { isError: boolean; content: { text: string }[] };
  assert.equal(bad.isError, true);
  assert.equal((await call("nope"))!.error && true, true);
});
