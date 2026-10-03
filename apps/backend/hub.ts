import { DurableObject } from "cloudflare:workers";
import { encodeFrame, parseClientFrame, SUBPROTOCOL, taskBranch } from "@refs/protocol";
import { DELIVERABLE_KINDS, framesFor, type DeliverableRow } from "./deliveries.ts";

const REPLAY_BATCH = 500;

export interface HubSession {
  session: string;
  repoStream: string;
}

interface Attachment extends HubSession {
  cursor: number | null;
}

/**
 * One per repository. Holds the sockets of every session on the repository, idle or on a task, and
 * delivers the repository's events to them. Delivery is driven by each socket's cursor into the
 * `events` table, so replay after a reconnect and live delivery are the same code path.
 */
export class RepoHub extends DurableObject<Env> {
  private delivering: Promise<void> = Promise.resolve();

  async fetch(request: Request): Promise<Response> {
    const session = JSON.parse(request.headers.get("x-refs-session") ?? "null") as HubSession | null;
    if (!session || request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Expected a session socket\n", { status: 400 });

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [session.session]);
    const attachment: Attachment = { session: session.session, repoStream: session.repoStream, cursor: null };
    server.serializeAttachment(attachment);
    return new Response(null, { status: 101, webSocket: client, headers: { "sec-websocket-protocol": SUBPROTOCOL } });
  }

  /** Called after an event lands on this repository's stream. */
  async notify(): Promise<void> {
    await this.deliver();
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const frame = typeof message === "string" ? parseClientFrame(message) : null;
    if (!frame) return ws.close(1008, "Malformed frame");
    const attachment = ws.deserializeAttachment() as Attachment;

    if (frame.type === "ping") {
      ws.send(encodeFrame({ v: 1, type: "pong", id: frame.id }));
      await this.seen(attachment.session, "last_seen_at = ?");
      return;
    }
    if (frame.type !== "hello") return;

    const after = frame.after === null ? await this.sessionStart(attachment.session) : Number(frame.after);
    if (!Number.isSafeInteger(after)) return ws.close(1008, "Unknown cursor");
    ws.serializeAttachment({ ...attachment, cursor: after });
    await this.seen(attachment.session, "status = 'running', last_seen_at = ?");
    await this.deliver();
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const { session } = ws.deserializeAttachment() as Attachment;
    const stillOpen = this.ctx.getWebSockets(session).some((socket) => socket !== ws && socket.readyState === WebSocket.OPEN);
    if (!stillOpen) await this.env.DB.prepare("UPDATE agent_sessions SET status = 'stale' WHERE id = ? AND status = 'running'").bind(session).run();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  private async seen(session: string, set: string): Promise<void> {
    await this.env.DB.prepare(`UPDATE agent_sessions SET ${set} WHERE id = ? AND ended_at IS NULL`).bind(Math.floor(Date.now() / 1000), session).run();
  }

  private async sessionStart(session: string): Promise<number> {
    const id = await this.env.DB.prepare("SELECT id FROM events WHERE kind = 'session.started' AND session_id = ?").bind(session).first<number>("id");
    return id ?? 0;
  }

  private deliver(): Promise<void> {
    this.delivering = this.delivering.then(() => this.deliverPending()).catch((error) => console.error("repo hub delivery failed", error));
    return this.delivering;
  }

  private async deliverPending(): Promise<void> {
    const sockets = this.ctx.getWebSockets().filter((ws) => (ws.deserializeAttachment() as Attachment).cursor !== null);
    if (!sockets.length) return;
    const { repoStream } = sockets[0].deserializeAttachment() as Attachment;
    const sessions = [...new Set(sockets.map((ws) => (ws.deserializeAttachment() as Attachment).session))];
    const { results: tasks } = await this.env.DB.prepare("SELECT s.id, t.number FROM agent_sessions s LEFT JOIN tasks t ON t.id = s.task_id WHERE s.id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify(sessions))
      .all<{ id: string; number: number | null }>();
    const branchOf = new Map(tasks.map((row) => [row.id, row.number === null ? null : `refs/heads/${taskBranch(row.number)}`]));

    for (;;) {
      const from = Math.min(...sockets.map((ws) => (ws.deserializeAttachment() as Attachment).cursor!));
      const { results } = await this.env.DB.prepare(
        `SELECT e.id, e.kind, e.data, e.session_id, coalesce(s.runtime, u.name) AS actor FROM events e LEFT JOIN agent_sessions s ON s.id = e.session_id LEFT JOIN users u ON u.id = e.actor_id WHERE e.id > ? AND e.stream = ? AND e.kind IN (${DELIVERABLE_KINDS.map(() => "?").join(", ")}) ORDER BY e.id LIMIT ${REPLAY_BATCH}`,
      )
        .bind(from, repoStream, ...DELIVERABLE_KINDS)
        .all<DeliverableRow>();

      for (const ws of sockets) {
        const attachment = ws.deserializeAttachment() as Attachment;
        const fresh = results.filter((row) => row.id > attachment.cursor!);
        if (!fresh.length) continue;
        const recipient = { session: attachment.session, branchRef: branchOf.get(attachment.session) ?? null };
        const frames = fresh.flatMap((row) => framesFor(row, recipient));
        for (const frame of frames) ws.send(encodeFrame(frame));
        ws.serializeAttachment({ ...attachment, cursor: fresh[fresh.length - 1].id });
        if (frames.some((frame) => frame.type === "stop")) ws.close(1000, "Session ended");
      }
      if (results.length < REPLAY_BATCH) return;
    }
  }
}
