export type GitService = "git-upload-pack" | "git-receive-pack";

export interface GitRoute {
  repo: string;
  service: GitService;
  suffix: string;
}

const SERVICES = new Set<string>(["git-upload-pack", "git-receive-pack"]);
const FORWARDED_REQUEST_HEADERS = ["content-type", "accept", "git-protocol", "content-encoding", "user-agent"];
const FORWARDED_RESPONSE_HEADERS = ["content-type", "cache-control", "expires", "pragma"];
const TOKEN_TTL_SECONDS = 600;

export function parseGitRoute(method: string, url: URL): GitRoute | null {
  const match = url.pathname.match(/^\/([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)\.git(\/info\/refs|\/git-upload-pack|\/git-receive-pack)$/);
  if (!match) return null;
  const [, repo, suffix] = match;

  if (suffix === "/info/refs") {
    const service = url.searchParams.get("service");
    if (method !== "GET" || !service || !SERVICES.has(service)) return null;
    return { repo, service: service as GitService, suffix };
  }
  if (method !== "POST") return null;
  return { repo, service: suffix.slice(1) as GitService, suffix };
}

export function scopeFor(service: GitService): "read" | "write" {
  return service === "git-receive-pack" ? "write" : "read";
}

export async function proxyGit(request: Request, artifacts: Artifacts, artifactsName: string, route: GitRoute): Promise<Response> {
  let remote: string;
  let token: string;
  try {
    using repo = await artifacts.get(artifactsName);
    const [info, minted] = await Promise.all([repo.info(), repo.createToken(scopeFor(route.service), TOKEN_TTL_SECONDS)]);
    remote = info.remote;
    token = minted.plaintext;
  } catch (error) {
    console.error("artifacts lookup failed", artifactsName, error);
    return new Response("Repository not found\n", { status: 404 });
  }

  const headers = new Headers({ authorization: `Bearer ${token}` });
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const upstream = await fetch(remote + route.suffix + new URL(request.url).search, {
    method: request.method,
    headers,
    body: request.method === "POST" ? request.body : undefined,
  });

  const responseHeaders = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export interface Refs {
  head: string | null;
  branches: Map<string, string>;
  tags: Map<string, string>;
}

export async function readRefs(repo: ArtifactsRepo): Promise<Refs> {
  const [info, token] = await Promise.all([repo.info(), repo.createToken("read", 60)]);
  const response = await fetch(`${info.remote}/info/refs?service=git-upload-pack`, {
    headers: { authorization: `Bearer ${token.plaintext}` },
  });
  if (!response.ok) throw new Error(`ref advertisement failed with ${response.status}`);
  return parseRefAdvertisement(new Uint8Array(await response.arrayBuffer()));
}

export function parseRefAdvertisement(bytes: Uint8Array): Refs {
  const decoder = new TextDecoder();
  const refs: Refs = { head: null, branches: new Map(), tags: new Map() };

  for (let offset = 0; offset + 4 <= bytes.length; ) {
    const length = parseInt(decoder.decode(bytes.subarray(offset, offset + 4)), 16);
    if (Number.isNaN(length)) break;
    if (length < 4) {
      offset += 4;
      continue;
    }
    const line = decoder.decode(bytes.subarray(offset + 4, offset + length)).replace(/\n$/, "");
    offset += length;

    const [ref, capabilities] = line.split("\0");
    const symref = capabilities?.match(/(?:^| )symref=HEAD:refs\/heads\/(\S+)/);
    if (symref) refs.head = symref[1];

    const match = ref.match(/^([0-9a-f]{40}) refs\/(heads|tags)\/(.+)$/);
    if (!match || match[3].endsWith("^{}")) continue;
    (match[2] === "heads" ? refs.branches : refs.tags).set(match[3], match[1]);
  }
  return refs;
}

export interface RefUpdate {
  ref: string;
  from: string | null;
  to: string | null;
}

const ZERO_ID = "0".repeat(40);

export interface ReceiveCommands {
  updates: RefUpdate[];
  capabilities: string[];
}

/** Parses the command list at the start of a receive-pack request. Returns null until the flush packet has been seen. */
export function parseReceiveCommands(bytes: Uint8Array): ReceiveCommands | null {
  const decoder = new TextDecoder();
  const commands: ReceiveCommands = { updates: [], capabilities: [] };
  for (let offset = 0; offset + 4 <= bytes.length; ) {
    const length = parseInt(decoder.decode(bytes.subarray(offset, offset + 4)), 16);
    if (Number.isNaN(length)) return commands;
    if (length === 0) return commands;
    if (offset + length > bytes.length) return null;
    const [command, capabilities] = decoder.decode(bytes.subarray(offset + 4, offset + length)).replace(/\n$/, "").split("\0");
    if (capabilities !== undefined && !commands.updates.length) commands.capabilities = capabilities.split(" ").filter(Boolean);
    offset += length;
    const match = command.match(/^([0-9a-f]{40}) ([0-9a-f]{40}) (refs\/\S+)$/);
    if (match) commands.updates.push({ ref: match[3], from: match[1] === ZERO_ID ? null : match[1], to: match[2] === ZERO_ID ? null : match[2] });
  }
  return null;
}

const MAX_COMMAND_BYTES = 64 * 1024;

/** Reads just enough of a receive-pack body to see its ref updates, then releases the stream. */
export async function readReceiveCommands(body: ReadableStream<Uint8Array>): Promise<ReceiveCommands> {
  const reader = body.getReader();
  let buffered = new Uint8Array(0);
  try {
    while (buffered.length < MAX_COMMAND_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      const next = new Uint8Array(buffered.length + value.length);
      next.set(buffered);
      next.set(value, buffered.length);
      buffered = next;
      const commands = parseReceiveCommands(buffered);
      if (commands) return commands;
    }
    return parseReceiveCommands(buffered) ?? { updates: [], capabilities: [] };
  } finally {
    await reader.cancel().catch(() => {});
  }
}

const encoder = new TextEncoder();

function pktLine(payload: Uint8Array): Uint8Array<ArrayBuffer> {
  const line = new Uint8Array(payload.length + 4);
  line.set(encoder.encode((payload.length + 4).toString(16).padStart(4, "0")));
  line.set(payload, 4);
  return line;
}

/**
 * Answers a receive-pack request without forwarding it: every ref is reported as rejected, with
 * `reasons` naming why. Git prints each reason next to its ref, so the pusher can act on it.
 */
export function rejectPush(commands: ReceiveCommands, reasons: ReadonlyMap<string, string>): Response {
  const status = [
    pktLine(encoder.encode("unpack ok\n")),
    ...commands.updates.map((update) => pktLine(encoder.encode(`ng ${update.ref} ${reasons.get(update.ref) ?? "rejected with the other refs in this push"}\n`))),
    encoder.encode("0000"),
  ];
  const sideband = commands.capabilities.includes("side-band-64k") || commands.capabilities.includes("side-band");
  const chunks = sideband ? [...status.map((chunk) => pktLine(new Uint8Array([1, ...chunk]))), encoder.encode("0000")] : status;
  return new Response(new Blob(chunks), { headers: { "content-type": "application/x-git-receive-pack-result", "cache-control": "no-cache" } });
}
