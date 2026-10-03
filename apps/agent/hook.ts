import type { Delivery } from "@refs/protocol";
import { takeInbox, workspaceRoot } from "./workspace.ts";

function short(sha: string | null): string {
  return sha ? sha.slice(0, 7) : "nothing";
}

export function describeDelivery(delivery: Delivery): string {
  switch (delivery.type) {
    case "event": {
      const who = delivery.by.session ? `Agent ${delivery.by.actor} (session ${delivery.by.session})` : `${delivery.by.actor} (human)`;
      const range = `${delivery.from ?? "origin/HEAD"}..${delivery.to}`;
      return `${who} pushed ${delivery.ref.replace("refs/heads/", "")} ${short(delivery.from)} → ${short(delivery.to)}. Before your next push: run \`git pull --rebase\`, read the decision records in \`git log ${range}\`, and treat every active decision as a constraint on your work.`;
    }
    case "problem":
      return `Your commit ${short(delivery.commit)} has an invalid decision record, so it was not indexed: ${delivery.message} Fix it with a follow-up commit that carries a corrected record.`;
    case "instruction":
      return `Instruction from ${delivery.by.person}: ${delivery.body}`;
    case "stop":
      return `Your refs session was stopped: ${delivery.reason} Commit your work locally, do not push, and stop.`;
  }
}

export function describeDeliveries(deliveries: readonly Delivery[]): string {
  return ["[refs] Updates for your task:", ...deliveries.map((delivery) => `- ${describeDelivery(delivery)}`)].join("\n");
}

/** Claude Code hook: hands spooled deliveries to the agent as additional context, or prints nothing when there are none. */
export function runHook(stdin: string): string {
  const input = JSON.parse(stdin || "{}") as { hook_event_name?: string; cwd?: string };
  const deliveries = takeInbox(workspaceRoot(input.cwd ?? process.cwd()));
  if (!deliveries.length) return "";
  return JSON.stringify({ hookSpecificOutput: { hookEventName: input.hook_event_name ?? "PostToolUse", additionalContext: describeDeliveries(deliveries) } });
}
