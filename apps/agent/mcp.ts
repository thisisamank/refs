import { createInterface } from "node:readline";
import { newDecisionId, SessionClient, type MintResponse } from "@refs/protocol";
import { describeDeliveries } from "./hook.ts";
import { clearSession, countInbox, originRemote, personalToken, readSession, spool, takeInbox, useSessionToken, workspaceRoot, writeSession, type SavedSession } from "./workspace.ts";

const DEFAULT_PROTOCOL_VERSION = "2025-06-18";

type Json = Record<string, unknown>;

interface Tool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Json;
  run(args: Json): Promise<string>;
}

class ToolError extends Error {}

export class Agent {
  runtime = "agent";
  private client: SessionClient | null = null;
  private readonly root: string;

  constructor(cwd: string) {
    this.root = workspaceRoot(cwd);
  }

  async start(task: number): Promise<string> {
    const remote = originRemote(this.root) ?? fail("The origin remote is not a refs HTTPS URL.");
    const current = readSession(this.root);
    if (this.client && !this.client.ended && current?.task === task) return this.describe(current);
    await this.end("finished", "Replaced by a new session.").catch(() => {});

    const pat = personalToken(this.root, remote) ?? fail("No personal access token: set REFS_TOKEN or store one in git's credential helper for the origin.");
    const response = await fetch(`${remote.origin}/api/sessions`, {
      method: "POST",
      headers: { authorization: `Bearer ${pat}`, "content-type": "application/json" },
      body: JSON.stringify({ repo: remote.repo, task, runtime: this.runtime }),
    });
    const minted = (await response.json().catch(() => ({}))) as MintResponse & { error?: string };
    if (!response.ok) fail(minted.error ?? `Minting a session failed with HTTP ${response.status}.`);

    const session: SavedSession = { id: minted.session.id, token: minted.token, socket: minted.socket, task, branch: minted.session.branch, after: null };
    writeSession(this.root, session);
    useSessionToken(this.root, remote, session.token);
    this.connect(session);
    return this.describe(session);
  }

  status(): string {
    const session = readSession(this.root);
    if (!session) return "No refs session. Call refs_start with your task number.";
    return `Session ${session.id} on task #${session.task}, branch ${session.branch}. ${this.client?.online ? "Online" : "Offline"}. ${countInbox(this.root)} undelivered update(s).`;
  }

  events(): string {
    const deliveries = takeInbox(this.root);
    return deliveries.length ? describeDeliveries(deliveries) : "No new updates.";
  }

  async end(outcome: "finished" | "failed", reason: string): Promise<string> {
    const session = readSession(this.root);
    if (!session) return "No refs session to end.";
    const remote = originRemote(this.root);
    if (remote) {
      await fetch(`${remote.origin}/api/sessions/${session.id}/end`, {
        method: "POST",
        headers: { authorization: `Bearer ${session.token}`, "content-type": "application/json" },
        body: JSON.stringify({ outcome, reason }),
      }).catch(() => {});
    }
    this.finish();
    return `Session ${session.id} ended as ${outcome}.`;
  }

  private connect(session: SavedSession): void {
    const client = new SessionClient({
      url: session.socket,
      token: session.token,
      after: session.after,
      onDelivery: () => {
        const deliveries = client.drain();
        spool(this.root, deliveries);
        const last = deliveries.filter((delivery) => delivery.type !== "stop").at(-1);
        const saved = readSession(this.root);
        if (last && saved?.id === session.id) writeSession(this.root, { ...saved, after: last.id });
        if (deliveries.some((delivery) => delivery.type === "stop")) this.finish();
      },
    });
    this.client = client;
    client.connect();
  }

  private finish(): void {
    this.client?.close();
    this.client = null;
    const remote = originRemote(this.root);
    if (remote) useSessionToken(this.root, remote, null);
    clearSession(this.root);
  }

  private describe(session: SavedSession): string {
    return [
      `Session ${session.id} is online for task #${session.task}. Your git pushes to the origin now authenticate as this session, which may only push ${session.branch}.`,
      `Work on ${session.branch}: \`git fetch origin\`, then \`git checkout -B ${session.branch} origin/${session.branch}\` if it exists, otherwise \`git checkout -b ${session.branch}\`.`,
      `Push with \`git push origin HEAD:${session.branch}\`. If the push is rejected as non-fast-forward, run \`git pull --rebase\` and push again. Never force-push.`,
    ].join("\n");
  }
}

function fail(message: string): never {
  throw new ToolError(message);
}

function tools(agent: Agent): Tool[] {
  return [
    {
      name: "refs_start",
      description: "Start a refs session for a task. Do this before any work on the task; it puts you online and routes your git pushes through the session.",
      inputSchema: { type: "object", properties: { task: { type: "integer", minimum: 1, description: "Task number in this repository" } }, required: ["task"] },
      run: async (args) => (Number.isInteger(args.task) && (args.task as number) > 0 ? agent.start(args.task as number) : fail("task must be a task number.")),
    },
    {
      name: "refs_status",
      description: "Show the current refs session and how many updates are waiting.",
      inputSchema: { type: "object", properties: {} },
      run: async () => agent.status(),
    },
    {
      name: "refs_events",
      description: "Read updates for your task: pushes by other agents, problems with your decision records, instructions and stop. Call before every push if your client has no refs hook.",
      inputSchema: { type: "object", properties: {} },
      run: async () => agent.events(),
    },
    {
      name: "refs_decision_id",
      description: "Generate a new decision_id for a decision record.",
      inputSchema: { type: "object", properties: {} },
      run: async () => newDecisionId(),
    },
    {
      name: "refs_end",
      description: "End your refs session when the task is done or you give up. This revokes the session token.",
      inputSchema: { type: "object", properties: { outcome: { type: "string", enum: ["finished", "failed"] }, reason: { type: "string" } } },
      run: async (args) => agent.end(args.outcome === "failed" ? "failed" : "finished", typeof args.reason === "string" ? args.reason : "Ended by the agent."),
    },
  ];
}

function runtimeName(clientInfo: unknown): string {
  const name = typeof (clientInfo as Json | undefined)?.name === "string" ? ((clientInfo as Json).name as string) : "agent";
  return name.replace(/[^A-Za-z0-9:._-]/g, "-").slice(0, 64) || "agent";
}

/** Answers one JSON-RPC message, or returns null for notifications. */
export async function handle(agent: Agent, available: readonly Tool[], message: Json): Promise<Json | null> {
  const id = message.id;
  if (id === undefined || id === null) return null;
  const params = (message.params ?? {}) as Json;
  const result = (value: Json) => ({ jsonrpc: "2.0", id, result: value });

  switch (message.method) {
    case "initialize":
      agent.runtime = runtimeName(params.clientInfo);
      return result({
        protocolVersion: typeof params.protocolVersion === "string" ? params.protocolVersion : DEFAULT_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "refs", version: "0.1.0" },
        instructions: "refs connects you to the task's other agents. Call refs_start with your task number before working, write decision records in commits, and call refs_end when done.",
      });
    case "ping":
      return result({});
    case "tools/list":
      return result({ tools: available.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = available.find((candidate) => candidate.name === params.name);
      if (!tool) return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool ${String(params.name)}` } };
      try {
        return result({ content: [{ type: "text", text: await tool.run((params.arguments ?? {}) as Json) }] });
      } catch (error) {
        if (!(error instanceof ToolError)) console.error(error);
        return result({ content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }], isError: true });
      }
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${String(message.method)}` } };
  }
}

export function createAgent(cwd: string): { agent: Agent; tools: Tool[] } {
  const agent = new Agent(cwd);
  return { agent, tools: tools(agent) };
}

/** Serves MCP over stdio: one JSON-RPC message per line. */
export function serveMcp(): void {
  const { agent, tools: available } = createAgent(process.cwd());
  const lines = createInterface({ input: process.stdin });
  lines.on("line", async (line) => {
    let message: Json;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const response = await handle(agent, available, message);
    if (response) process.stdout.write(JSON.stringify(response) + "\n");
  });
  lines.on("close", () => process.exit(0));
}
