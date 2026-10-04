import { DurableObject } from "cloudflare:workers";

interface Machine {
  userId: string;
  name: string;
}

/** A mention the daemon answers with a sub-agent run. */
export interface RunMessage {
  readonly type: "run";
  readonly parent: string;
  readonly mention: string;
  readonly repo: string;
  readonly task: number;
  readonly title: string;
  readonly body: string;
  readonly assigned: boolean;
}

/** A mention of an OpenCode session: the daemon starts a turn in that live session. */
export interface WakeMessage {
  readonly type: "wake";
  readonly session: string;
  readonly mention: string;
  readonly task: number;
  readonly title: string;
  readonly by: string;
}

type DaemonMessage = { type: "hello"; machine: string; runtimes: string[]; version: string } | { type: "ping" };

const NAME = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * One per human. Holds the socket of every machine where that human runs the refs daemon, and keeps
 * the `machines` table's presence in step with them.
 */
export class UserHub extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get("x-refs-user");
    if (!userId || request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Expected a daemon socket\n", { status: 400 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId, name: "" } satisfies Machine);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Hands a run or a wake to the named machine's daemon. False when that machine isn't connected. */
  async dispatch(machine: string, run: RunMessage | WakeMessage): Promise<boolean> {
    const socket = this.ctx.getWebSockets().find((ws) => (ws.deserializeAttachment() as Machine).name === machine);
    if (!socket) return false;
    socket.send(JSON.stringify(run));
    return true;
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let message: DaemonMessage;
    try {
      message = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch {
      return ws.close(1008, "Malformed message");
    }
    const machine = ws.deserializeAttachment() as Machine;
    if (message.type === "hello") {
      if (!NAME.test(message.machine)) return ws.close(1008, "Invalid machine name");
      const runtimes = Array.isArray(message.runtimes) ? message.runtimes.filter((runtime) => NAME.test(runtime)).slice(0, 10) : [];
      ws.serializeAttachment({ ...machine, name: message.machine } satisfies Machine);
      await this.env.DB.prepare(
        "INSERT INTO machines (user_id, name, runtimes, version, connected, last_seen_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT (user_id, name) DO UPDATE SET runtimes = excluded.runtimes, version = excluded.version, connected = 1, last_seen_at = excluded.last_seen_at",
      )
        .bind(machine.userId, message.machine, JSON.stringify(runtimes), String(message.version ?? "").slice(0, 32), seconds())
        .run();
      ws.send(JSON.stringify({ type: "welcome", machine: message.machine }));
      return;
    }
    if (message.type === "ping" && machine.name) {
      await this.env.DB.prepare("UPDATE machines SET connected = 1, last_seen_at = ? WHERE user_id = ? AND name = ?").bind(seconds(), machine.userId, machine.name).run();
      ws.send(JSON.stringify({ type: "pong" }));
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const machine = ws.deserializeAttachment() as Machine;
    if (!machine.name) return;
    const stillOpen = this.ctx.getWebSockets().some((socket) => socket !== ws && (socket.deserializeAttachment() as Machine).name === machine.name);
    if (!stillOpen) await this.env.DB.prepare("UPDATE machines SET connected = 0 WHERE user_id = ? AND name = ?").bind(machine.userId, machine.name).run();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}

function seconds(): number {
  return Math.floor(Date.now() / 1000);
}
