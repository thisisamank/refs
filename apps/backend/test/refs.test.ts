import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRefAdvertisement } from "../git.ts";

function pkt(line: string): string {
  return (new TextEncoder().encode(line).length + 4).toString(16).padStart(4, "0") + line;
}

const a = "a".repeat(40);
const b = "b".repeat(40);
const c = "c".repeat(40);

test("parses branches, tags and HEAD from a v0 advertisement", () => {
  const body =
    pkt("# service=git-upload-pack\n") +
    "0000" +
    pkt(`${a} HEAD\0multi_ack symref=HEAD:refs/heads/main agent=git/2\n`) +
    pkt(`${a} refs/heads/main\n`) +
    pkt(`${b} refs/heads/feature/ünïcode\n`) +
    pkt(`${c} refs/tags/v1.0\n`) +
    pkt(`${a} refs/tags/v1.0^{}\n`) +
    "0000";
  const refs = parseRefAdvertisement(new TextEncoder().encode(body));
  assert.equal(refs.head, "main");
  assert.deepEqual([...refs.branches], [["main", a], ["feature/ünïcode", b]]);
  assert.deepEqual([...refs.tags], [["v1.0", c]]);
});

test("returns no refs for an empty repository", () => {
  const body = pkt("# service=git-upload-pack\n") + "0000" + pkt(`${"0".repeat(40)} capabilities^{}\0report-status\n`) + "0000";
  const refs = parseRefAdvertisement(new TextEncoder().encode(body));
  assert.equal(refs.head, null);
  assert.equal(refs.branches.size, 0);
});
