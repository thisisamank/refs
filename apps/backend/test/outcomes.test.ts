import assert from "node:assert/strict";
import { test } from "node:test";
import { firstInvalid } from "../outcomes.ts";

test("firstInvalid reports the first failed field in the order given, or nothing when all pass", () => {
  assert.deepEqual(firstInvalid({ title: undefined, body: "Too long." }), { ok: false, problem: { code: "invalid", message: "Too long.", field: "body" } });
  assert.deepEqual(firstInvalid({ title: "Empty.", body: "Too long." })?.problem.field, "title");
  assert.equal(firstInvalid({ title: undefined, body: undefined }), null);
});
