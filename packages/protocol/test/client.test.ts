import assert from "node:assert/strict";
import { test } from "node:test";
import { DECISION_ID } from "../decision.ts";
import { newDecisionId, SessionClient, socketProtocols, tokenFromProtocols } from "../client.ts";

class FakeSocket {
  sent: Record<string, unknown>[] = [];
  closed = false;
  private listeners: Record<string, ((event: { data: unknown }) => void)[]> = {};
  readonly url: string;
  readonly protocols: string[];
  constructor(url: string, protocols: string[]) {
    this.url = url;
    this.protocols = protocols;
  }
  addEventListener(type: string, listener: (event: { data: unknown }) => void) {
    (this.listeners[type] ??= []).push(listener);
  }
  emit(type: string, data?: unknown) {
    for (const listener of this.listeners[type] ?? []) listener({ data: data === undefined ? undefined : JSON.stringify(data) });
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
    this.emit("close");
  }
}

const pushed = (id: string) => ({ v: 1, type: "event", id, event: "repo.pushed", ref: "refs/heads/tasks/52", from: "a", to: "b", by: { session: "s2", actor: "codex" } });

test("buffers deliveries, acks on drain and resumes after the last drained event", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const sockets: FakeSocket[] = [];
  const client = new SessionClient({ url: "wss://origin/s", token: "tok", connect: (url, protocols) => sockets[sockets.push(new FakeSocket(url, protocols)) - 1] });

  client.connect();
  sockets[0].emit("open");
  assert.deepEqual(sockets[0].protocols, ["refs.v1", "bearer.tok"]);
  assert.deepEqual(sockets[0].sent[0], { v: 1, type: "hello", id: "1", after: null });

  sockets[0].emit("message", pushed("40"));
  sockets[0].emit("message", pushed("40"));
  sockets[0].emit("message", { v: 1, type: "instruction", id: "41", body: "Use KV", by: { person: "aman" } });
  sockets[0].emit("message", "garbage");
  assert.deepEqual(
    client.drain().map((frame) => frame.id),
    ["40", "41"],
  );
  assert.deepEqual(
    sockets[0].sent.filter((frame) => frame.type === "ack").map((frame) => frame.of),
    ["40", "41"],
  );

  t.mock.timers.tick(30_000);
  assert.equal(sockets[0].sent.at(-1)!.type, "ping");

  sockets[0].emit("close");
  t.mock.timers.tick(1000);
  sockets[1].emit("open");
  assert.equal(sockets[1].sent[0].after, "41");
  client.close();
});

test("stop ends the session and prevents reconnecting", (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const sockets: FakeSocket[] = [];
  const client = new SessionClient({ url: "wss://origin/s", token: "tok", after: "7", connect: (url, protocols) => sockets[sockets.push(new FakeSocket(url, protocols)) - 1] });

  client.connect();
  sockets[0].emit("open");
  assert.equal(sockets[0].sent[0].after, "7");
  sockets[0].emit("message", { v: 1, type: "stop", id: "50", reason: "done" });
  assert.equal(client.ended, true);
  sockets[0].emit("close");
  t.mock.timers.tick(60_000);
  assert.equal(sockets.length, 1);
  assert.equal(client.drain()[0].type, "stop");
});

test("token travels in the subprotocol header", () => {
  assert.equal(tokenFromProtocols(socketProtocols("abc").join(", ")), "abc");
  assert.equal(tokenFromProtocols("bearer.abc"), null);
  assert.equal(tokenFromProtocols("refs.v1"), null);
  assert.equal(tokenFromProtocols(null), null);
});

test("decision ids are DEC- plus a time-ordered ULID", () => {
  const early = newDecisionId(1_700_000_000_000);
  const late = newDecisionId(1_800_000_000_000);
  assert.match(early, DECISION_ID);
  assert.ok(early < late);
});
