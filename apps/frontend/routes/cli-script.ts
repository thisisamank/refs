import cli from "../../cli/refs.mjs?raw";

let checksum: Promise<string> | undefined;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function loader() {
  checksum ??= sha256(cli);
  return new Response(cli, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "x-refs-sha256": await checksum } });
}
