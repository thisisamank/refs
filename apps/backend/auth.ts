import { MIN_PASSWORD_LENGTH, SESSION_COOKIE } from "./contract/limits.ts";

export type Role = "owner" | "admin" | "member";

export interface User {
  id: string;
  email: string;
  name: string;
}

export { SESSION_COOKIE };
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

const PBKDF2_ITERATIONS = 100_000;
const DUMMY_PASSWORD_HASH = `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${"00".repeat(16)}$${"00".repeat(32)}`;
const encoder = new TextEncoder();

type WorkersSubtleCrypto = SubtleCrypto & { timingSafeEqual(a: ArrayBufferView, b: ArrayBufferView): boolean };

export function now(): number {
  return Math.floor(Date.now() / 1000);
}

function hex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(value.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

export function randomToken(bytes = 32): string {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${hex(salt)}$${hex(hash)}`;
}

export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  const [scheme, iterations, salt, expected] = (stored ?? DUMMY_PASSWORD_HASH).split("$");
  if (scheme !== "pbkdf2-sha256") return false;
  const actual = await pbkdf2(password, fromHex(salt), Number(iterations));
  const wanted = fromHex(expected);
  return stored !== undefined && actual.length === wanted.length && (crypto.subtle as WorkersSubtleCrypto).timingSafeEqual(actual, wanted);
}

export async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomToken();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()),
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), userId, now() + SESSION_TTL_SECONDS),
  ]);
  return token;
}

export async function sessionUser(db: D1Database, token: string): Promise<User | null> {
  return db
    .prepare("SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'")
    .bind(await sha256(token), now())
    .first<User>();
}

export async function deleteSession(db: D1Database, token: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
}

export async function createAccessToken(db: D1Database, userId: string, name: string): Promise<string> {
  const token = `refs_${randomToken(20)}`;
  await db
    .prepare("INSERT INTO access_tokens (id, user_id, name, token_hash, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, name, await sha256(token), now())
    .run();
  return token;
}

export async function accessTokenUser(db: D1Database, token: string): Promise<(User & { token_id: string }) | null> {
  return db
    .prepare("SELECT u.id, u.email, u.name, t.id AS token_id FROM access_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND u.status = 'active'")
    .bind(await sha256(token))
    .first();
}

export const AGENT_TOKEN_PREFIX = "refs_agent_";
export const AGENT_SESSION_TTL_SECONDS = 60 * 60 * 12;

export interface AgentSessionRow {
  id: string;
  runtime: string;
  expires_at: number;
  task_id: number | null;
  task_number: number | null;
  /** The one branch the session may push, or null while it has none. */
  branch: string | null;
  repo_id: string;
  repo_name: string;
  user_id: string;
  email: string;
  name: string;
}

export async function createAgentSession(db: D1Database, input: { userId: string; repoId: string; taskId: number | null; runtime: string; mcpSession: string; clientSession: string | null; machine: string | null; parent: string | null; grantId: string | null }): Promise<{ id: string; token: string; expiresAt: number; insert: D1PreparedStatement }> {
  const id = crypto.randomUUID();
  const token = `${AGENT_TOKEN_PREFIX}${randomToken(20)}`;
  const at = now();
  const expiresAt = at + AGENT_SESSION_TTL_SECONDS;
  const insert = db
    .prepare("INSERT INTO agent_sessions (id, token_hash, user_id, repo_id, task_id, runtime, created_at, expires_at, last_seen_at, mcp_session, client_session, machine, parent_session, grant_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, await sha256(token), input.userId, input.repoId, input.taskId, input.runtime, at, expiresAt, at, input.mcpSession, input.clientSession, input.machine, input.parent, input.grantId);
  return { id, token, expiresAt, insert };
}

/** Replaces a session's git token, so only the newest copy works. */
export async function rotateAgentToken(db: D1Database, sessionId: string): Promise<string> {
  const token = `${AGENT_TOKEN_PREFIX}${randomToken(20)}`;
  await db.prepare("UPDATE agent_sessions SET token_hash = ? WHERE id = ? AND ended_at IS NULL").bind(await sha256(token), sessionId).run();
  return token;
}

const SELECT_AGENT_SESSION =
  "SELECT s.id, s.runtime, s.expires_at, s.task_id, t.number AS task_number, s.branch, r.id AS repo_id, (SELECT slug FROM namespaces WHERE id = r.namespace_id) || '/' || r.name AS repo_name, u.id AS user_id, u.email, u.name FROM agent_sessions s JOIN users u ON u.id = s.user_id JOIN repos r ON r.id = s.repo_id LEFT JOIN tasks t ON t.id = s.task_id AND t.repo_id = s.repo_id";

export async function agentSession(db: D1Database, token: string): Promise<AgentSessionRow | null> {
  return db.prepare(`${SELECT_AGENT_SESSION} WHERE s.token_hash = ? AND s.ended_at IS NULL AND s.expires_at > ? AND u.status = 'active'`).bind(await sha256(token), now()).first<AgentSessionRow>();
}

/** A session by id, live or ended, for attributing work it started before it ended. */
export async function agentSessionById(db: D1Database, id: string): Promise<AgentSessionRow | null> {
  return db.prepare(`${SELECT_AGENT_SESSION} WHERE s.id = ?`).bind(id).first<AgentSessionRow>();
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

export function accountError(name: string, password: ReturnType<FormData["get"]>): string | undefined {
  if (!name || name.length > 64) return "Name must be 1–64 characters.";
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
}

export async function pendingInvite(db: D1Database, token: string): Promise<{ email: string; role: Role; namespace_id: string } | null> {
  return db
    .prepare("SELECT email, role, namespace_id FROM invitations WHERE token_hash = ? AND status = 'pending' AND expires_at > ?")
    .bind(await sha256(token), now())
    .first();
}
