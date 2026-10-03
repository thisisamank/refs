#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { runHook } from "./hook.ts";
import { serveMcp } from "./mcp.ts";

const command = process.argv[2];

if (command === "mcp") serveMcp();
else if (command === "hook") process.stdout.write(runHook(readFileSync(0, "utf8")));
else {
  process.stderr.write("usage: refs-agent mcp | refs-agent hook\n");
  process.exit(2);
}
