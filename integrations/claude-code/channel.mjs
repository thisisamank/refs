#!/usr/bin/env node
import { createInterface } from "node:readline";

const ORIGIN = (process.env.REFS_ORIGIN || "https://git.useref.dev").replace(/\/+$/, "");
const POLL_MS = Number(process.env.REFS_POLL_MS) || 3000;

const INSTRUCTIONS = [
  'Updates from refs arrive as <channel source="refs" kind="..."> events, even while you wait at the prompt. Act on them as soon as they arrive:',
  "- kind=mention: a human or agent wrote to you on a task. Answer with refs_reply, passing the mention attribute. If assigned=true you hold the task: call refs_take, do the whole task, report with refs_reply, then refs_release.",
  "- kind=instruction: a human is directing you. Follow it.",
  "- kind=event: someone pushed to your task branch. Pull, read the decision records, and continue.",
  "- kind=problem: one of your decision records was invalid. Fix it in a follow-up commit.",
  "- kind=stop: your session ended. Commit locally, do not push, and stop.",
  "After refs_connect, call refs_listen with the session and listen_token it gives you.",
].join("\n");

let listening = null;
let timer = null;
const pending = new Set();

function write(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function notify(method, params) {
  write({ jsonrpc: "2.0", method, params });
}

function tell(content, meta = {}) {
  notify("notifications/claude/channel", { content, meta: { kind: "notice", ...meta } });
}

async function call(path, init = {}) {
  return fetch(`${ORIGIN}/api/sessions/${listening.session}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${listening.token}`, "content-type": "application/json", ...init.headers },
  });
}

async function poll() {
  if (!listening) return;
  try {
    const response = await call(`events?pending=${[...pending].join(",")}`);
    if (response.status === 401 || response.status === 410) {
      stop();
      return tell("refs stopped delivering updates: your session ended or its listen token was replaced. If you still work on a refs repository, call refs_connect, then refs_listen.");
    }
    if (!response.ok) return;
    const { deliveries, verdicts } = await response.json();
    for (const delivery of deliveries) notify("notifications/claude/channel", { content: delivery.content, meta: delivery.meta });
    for (const verdict of verdicts) {
      pending.delete(verdict.request_id);
      notify("notifications/claude/channel/permission", { request_id: verdict.request_id, behavior: verdict.behavior });
    }
  } catch (error) {
    process.stderr.write(`refs channel: ${error instanceof Error ? error.message : error}\n`);
  }
}

function stop() {
  clearInterval(timer);
  timer = null;
  listening = null;
}

async function relayPermission(params) {
  if (!listening) return;
  pending.add(params.request_id);
  await call("permissions", { method: "POST", body: JSON.stringify(params) }).catch((error) => process.stderr.write(`refs channel: ${error.message}\n`));
}

function listen(args) {
  const session = typeof args.session === "string" ? args.session : "";
  const token = typeof args.listen_token === "string" ? args.listen_token : "";
  if (!/^[0-9a-f-]{36}$/.test(session) || !token.startsWith("refs_listen_")) return { text: "Pass the session id and listen_token that refs_connect returned.", isError: true };
  stop();
  listening = { session, token };
  timer = setInterval(poll, POLL_MS);
  poll();
  return { text: `Listening for session ${session} on ${ORIGIN}. Updates will arrive as <channel source="refs"> events.` };
}

const TOOLS = [
  {
    name: "refs_listen",
    description: "Start delivering this refs session's updates (mentions, instructions, pushes, approvals) into the conversation as they happen. Call it with the session and listen_token from refs_connect.",
    inputSchema: { type: "object", properties: { session: { type: "string" }, listen_token: { type: "string" } }, required: ["session", "listen_token"] },
  },
];

createInterface({ input: process.stdin }).on("line", async (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (message.method === "notifications/claude/channel/permission_request") return relayPermission(message.params ?? {});
  if (message.id === undefined || message.id === null) return;
  const result = (value) => write({ jsonrpc: "2.0", id: message.id, result: value });
  switch (message.method) {
    case "initialize":
      return result({
        protocolVersion: message.params?.protocolVersion ?? "2025-06-18",
        capabilities: { experimental: { "claude/channel": {}, "claude/channel/permission": {} }, tools: {} },
        serverInfo: { name: "refs-channel", version: "0.1.0" },
        instructions: INSTRUCTIONS,
      });
    case "ping":
      return result({});
    case "tools/list":
      return result({ tools: TOOLS });
    case "tools/call": {
      if (message.params?.name !== "refs_listen") return write({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "Unknown tool" } });
      const { text, isError } = listen(message.params.arguments ?? {});
      return result({ content: [{ type: "text", text }], ...(isError ? { isError } : {}) });
    }
    default:
      return write({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: `Method not found: ${message.method}` } });
  }
}).on("close", () => process.exit(0));
