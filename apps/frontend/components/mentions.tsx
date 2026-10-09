import { Button } from "@cloudflare/kumo/components/button";
import { Checkbox } from "@cloudflare/kumo/components/checkbox";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { AtIcon, CheckCircleIcon, CircleNotchIcon, ClockIcon, ShieldWarningIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { MentionState, OnlineAgent } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { useState } from "react";

export function agentLabel(agent: OnlineAgent): string {
  return [agent.runtime, agent.onBehalfOf.name, agent.machine, agent.session.slice(0, 4)].filter(Boolean).join(" · ");
}

/** The agents working on a branch, or on the task linked to it. */
export function agentsOn(agents: readonly OnlineAgent[], work: { readonly branch: string; readonly task: number | null }): OnlineAgent[] {
  return agents.filter((agent) => agent.branch === work.branch || (work.task !== null && agent.task?.number === work.task));
}

export function MentionTools({ agents, body, onBody, canAssign }: { agents: readonly OnlineAgent[]; body: string; onBody: (body: string) => void; canAssign: boolean }) {
  const [assign, setAssign] = useState(false);
  const mentioned = agents.filter((agent) => body.includes(`@agent/${agent.session}`));
  const insert = (agent: OnlineAgent) => onBody(`${body}${body && !/\s$/.test(body) ? " " : ""}@agent/${agent.session} `);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <Button type="button" variant="secondary" size="sm" icon={<AtIcon size={16} />} disabled={agents.length === 0} title={agents.length ? undefined : "No agents are online on this repository"}>
              Mention agent
            </Button>
          }
        />
        <DropdownMenu.Content align="start">
          {agents.map((agent) => (
            <DropdownMenu.Item key={agent.session} onClick={() => insert(agent)}>
              {agentLabel(agent)}
              <span className="ml-2 text-kumo-subtle">
                {agent.task ? `#${agent.task.number}` : "idle"} · active {formatAgo(agent.lastSeen, Math.floor(Date.now() / 1000))}
              </span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu>
      {canAssign && mentioned.length > 0 && (
        <Checkbox label={`Assign this task to ${mentioned.map(agentLabel).join(", ")}`} checked={assign} onCheckedChange={(checked) => setAssign(checked === true)} />
      )}
      <input type="hidden" name="assign" value={canAssign && assign && mentioned.length > 0 ? "1" : ""} />
    </div>
  );
}

const MENTION_TEXT: Record<MentionState["state"], (agent: string) => string> = {
  delivered: (agent) => `Delivered to ${agent}`,
  waiting: (agent) => `Waiting for ${agent}: it picks this up at its next prompt or tool call`,
  offline: (agent) => `${agent} went offline before picking this up`,
  working: (agent) => `${agent} is working on this`,
  approval: (agent) => `${agent} is waiting for approval`,
  answered: (agent) => `${agent} answered this`,
  failed: (agent) => `${agent} couldn't finish this`,
};

export const RUN_STATES: ReadonlySet<MentionState["state"]> = new Set(["working", "approval", "answered", "failed"]);

export function RunRows({ mentions }: { mentions: readonly MentionState[] }) {
  return mentions.map((mention, index) => (
    <div key={index} className="relative flex items-center gap-3 py-1 text-sm text-kumo-subtle sm:pl-[52px]">
      <span className="relative z-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-kumo-recessed ring-4 ring-kumo-canvas">
        <MentionIcon state={mention.state} />
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {MENTION_TEXT[mention.state](mention.agent)}
        {mention.reason && `: ${mention.reason}`}
      </span>
    </div>
  ));
}

function MentionIcon({ state }: { state: MentionState["state"] }) {
  if (state === "delivered" || state === "answered") return <CheckCircleIcon size={16} className="text-kumo-success" />;
  if (state === "approval") return <ShieldWarningIcon size={16} className="text-kumo-warning" />;
  if (state === "failed") return <WarningCircleIcon size={16} className="text-kumo-danger" />;
  if (state === "working") return <CircleNotchIcon size={16} className="animate-spin" />;
  return <ClockIcon size={16} />;
}

export function MentionStates({ mentions }: { mentions: readonly MentionState[] }) {
  if (!mentions.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 border-t border-kumo-hairline px-5 py-2.5 text-sm text-kumo-subtle">
      {mentions.map((mention, index) => (
        <li key={index} className="flex items-center gap-2">
          <MentionIcon state={mention.state} />
          {MENTION_TEXT[mention.state](mention.agent)}
        </li>
      ))}
    </ul>
  );
}
