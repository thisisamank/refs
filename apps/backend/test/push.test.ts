import assert from "node:assert/strict";
import { test } from "node:test";
import { parseReceiveCommands } from "../git.ts";

function pkt(line: string): string {
  return (line.length + 4).toString(16).padStart(4, "0") + line;
}

const a = "a".repeat(40);
const b = "b".repeat(40);
const zero = "0".repeat(40);

test("reads ref updates up to the flush packet", () => {
  const body = pkt(`${a} ${b} refs/heads/main\0report-status side-band-64k\n`) + pkt(`${zero} ${a} refs/heads/new\n`) + pkt(`${b} ${zero} refs/tags/old\n`) + "0000PACK...";
  assert.deepEqual(parseReceiveCommands(new TextEncoder().encode(body)), [
    { ref: "refs/heads/main", from: a, to: b },
    { ref: "refs/heads/new", from: null, to: a },
    { ref: "refs/tags/old", from: b, to: null },
  ]);
});

test("asks for more bytes when the command list is cut off", () => {
  const body = pkt(`${a} ${b} refs/heads/main\n`).slice(0, 30);
  assert.equal(parseReceiveCommands(new TextEncoder().encode(body)), null);
});
