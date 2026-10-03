import { encodeFrame, HEARTBEAT_SECONDS, parseServerFrame, PROTOCOL_VERSION, type ClientFrame, type ServerFrame } from "./wire.ts";

export const SUBPROTOCOL = "refs.v1";

/** The `Sec-WebSocket-Protocol` values a session sends: the protocol, then its token. */
export function socketProtocols(token: string): string[] {
  return [SUBPROTOCOL, `bearer.${token}`];
}

/** Reads the session token from a `Sec-WebSocket-Protocol` header, or null when the client did not offer this protocol. */
export function tokenFromProtocols(header: string | null): string | null {
  const offered = (header ?? "").split(",").map((value) => value.trim());
  if (!offered.includes(SUBPROTOCOL)) return null;
  const bearer = offered.find((value) => value.startsWith("bearer."));
  return bearer ? bearer.slice("bearer.".length) || null : null;
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function newDecisionId(now = Date.now()): string {
  let time = "";
  for (let rest = now, i = 0; i < 10; i++, rest = Math.floor(rest / 32)) time = CROCKFORD[rest % 32] + time;
  const random = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => CROCKFORD[byte % 32]).join("");
  return `DEC-${time}${random}`;
}

export type Delivery = Extract<ServerFrame, { type: "event" | "problem" | "instruction" | "stop" }>;

interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "open" | "close", listener: () => void): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}

export interface SessionClientOptions {
  readonly url: string;
  readonly token: string;
  /** The last event this session has already handed to its agent, to resume after a restart. */
  readonly after?: string | null;
  readonly connect?: (url: string, protocols: string[]) => Socket;
  /** Called after each new delivery is buffered, so the holder can drain without polling. */
  readonly onDelivery?: () => void;
}

/**
 * Holds one session's socket: heartbeats, reconnects with replay, and buffers deliveries until the
 * agent's hook drains them. A delivery is acked only once drained, so a crash before that replays it.
 */
export class SessionClient {
  private socket: Socket | null = null;
  private buffer: Delivery[] = [];
  private after: string | null;
  private retry = 1;
  private sequence = 0;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private stopped = false;
  private readonly connectSocket: (url: string, protocols: string[]) => Socket;
  private readonly options: SessionClientOptions;

  constructor(options: SessionClientOptions) {
    this.options = options;
    this.after = options.after ?? null;
    this.connectSocket = options.connect ?? ((url, protocols) => new WebSocket(url, protocols) as unknown as Socket);
  }

  get online(): boolean {
    return this.socket !== null && this.heartbeat !== null;
  }

  get ended(): boolean {
    return this.stopped;
  }

  connect(): void {
    if (this.stopped) return;
    const socket = this.connectSocket(this.options.url, socketProtocols(this.options.token));
    this.socket = socket;
    socket.addEventListener("open", () => {
      this.retry = 1;
      this.send({ v: PROTOCOL_VERSION, type: "hello", id: this.nextId(), after: this.after });
      this.heartbeat = setInterval(() => this.send({ v: PROTOCOL_VERSION, type: "ping", id: this.nextId() }), HEARTBEAT_SECONDS * 1000);
    });
    socket.addEventListener("message", ({ data }) => this.receive(typeof data === "string" ? data : ""));
    socket.addEventListener("close", () => {
      this.clearHeartbeat();
      if (this.socket !== socket) return;
      this.socket = null;
      if (this.stopped) return;
      setTimeout(() => this.connect(), this.retry * 1000);
      this.retry = Math.min(this.retry * 2, 30);
    });
  }

  /** Hands every buffered delivery to the caller in arrival order and acks them. */
  drain(): Delivery[] {
    const drained = this.buffer;
    this.buffer = [];
    for (const frame of drained) {
      this.send({ v: PROTOCOL_VERSION, type: "ack", id: this.nextId(), of: frame.id });
      if (frame.type !== "stop") this.after = frame.id;
    }
    return drained;
  }

  close(): void {
    this.stopped = true;
    this.clearHeartbeat();
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, "session ended");
  }

  private receive(text: string): void {
    const frame = parseServerFrame(text);
    if (!frame || frame.type === "pong") return;
    if (this.buffer.some((buffered) => buffered.id === frame.id)) return;
    this.buffer.push(frame);
    if (frame.type === "stop") {
      this.stopped = true;
      this.clearHeartbeat();
    }
    this.options.onDelivery?.();
  }

  private send(frame: ClientFrame): void {
    this.socket?.send(encodeFrame(frame));
  }

  private nextId(): string {
    return String(++this.sequence);
  }

  private clearHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }
}
