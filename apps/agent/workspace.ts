import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Delivery } from "@refs/protocol";

export interface SavedSession {
  readonly id: string;
  readonly token: string;
  readonly socket: string;
  readonly task: number | null;
  readonly branch: string | null;
  readonly after: string | null;
}

export interface Remote {
  readonly url: string;
  readonly origin: string;
  readonly repo: string;
}

export function git(root: string, args: readonly string[], input?: string): string {
  return execFileSync("git", args, { cwd: root, input, encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, stdio: ["pipe", "pipe", "ignore"] }).trim();
}

export function workspaceRoot(cwd: string): string {
  try {
    return git(cwd, ["rev-parse", "--show-toplevel"]);
  } catch {
    return cwd;
  }
}

function stateDir(root: string): string {
  const dir = join(root, ".refs");
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, ".gitignore"), "*\n");
  }
  return dir;
}

export function readSession(root: string): SavedSession | null {
  try {
    return JSON.parse(readFileSync(join(stateDir(root), "session.json"), "utf8"));
  } catch {
    return null;
  }
}

export function writeSession(root: string, session: SavedSession): void {
  writeFileSync(join(stateDir(root), "session.json"), JSON.stringify(session, null, 2), { mode: 0o600 });
}

export function clearSession(root: string): void {
  rmSync(join(stateDir(root), "session.json"), { force: true });
}

export function spool(root: string, deliveries: readonly Delivery[]): void {
  if (deliveries.length) appendFileSync(join(stateDir(root), "inbox.jsonl"), deliveries.map((delivery) => JSON.stringify(delivery) + "\n").join(""));
}

/** Takes every spooled delivery, oldest first. The rename makes this safe against a concurrent `spool`. */
export function takeInbox(root: string): Delivery[] {
  const inbox = join(stateDir(root), "inbox.jsonl");
  const taken = `${inbox}.${process.pid}.${Date.now()}`;
  try {
    renameSync(inbox, taken);
  } catch {
    return [];
  }
  const lines = readFileSync(taken, "utf8").split("\n").filter(Boolean);
  rmSync(taken, { force: true });
  return lines.map((line) => JSON.parse(line) as Delivery);
}

export function countInbox(root: string): number {
  try {
    return readFileSync(join(stateDir(root), "inbox.jsonl"), "utf8").split("\n").filter(Boolean).length;
  } catch {
    return 0;
  }
}

export function originRemote(root: string): Remote | null {
  let url: string;
  try {
    url = git(root, ["remote", "get-url", "origin"]);
  } catch {
    return null;
  }
  const match = url.match(/^(https?:\/\/[^/]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/);
  return match ? { url, origin: match[1], repo: match[2] } : null;
}

/** The human's personal access token: `REFS_TOKEN`, or whatever git's credential helper holds for the origin. */
export function personalToken(root: string, remote: Remote): string | null {
  if (process.env.REFS_TOKEN) return process.env.REFS_TOKEN;
  const { protocol, host, pathname } = new URL(remote.url);
  try {
    const filled = git(root, ["credential", "fill"], `protocol=${protocol.slice(0, -1)}\nhost=${host}\npath=${pathname.slice(1)}\n\n`);
    return filled.match(/^password=(.+)$/m)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** Makes git authenticate to the origin as the session, or restores the human's credentials when `token` is null. */
export function useSessionToken(root: string, remote: Remote, token: string | null): void {
  const key = `http.${remote.url}.extraHeader`;
  if (token) git(root, ["config", "--local", key, `Authorization: Bearer ${token}`]);
  else {
    try {
      git(root, ["config", "--local", "--unset-all", key]);
    } catch {}
  }
}
