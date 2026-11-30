import { AtIcon, CheckCircleIcon, CircleNotchIcon, ClockIcon, ShieldWarningIcon, WarningCircleIcon } from "@refs/design-system/icons";
import type { MentionState, OnlineAgent } from "@refs/backend/contract";
import { AgentAvatar, Ago, Button, Checkbox, DropdownMenu } from "@refs/design-system";
import { useState } from "react";
import { AgentName, TimelineRow } from "./timeline";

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
              <AgentAvatar name={agent.runtime} size="xs" />
              <AgentName agent={agent} />
              <span className="ml-1 text-xs text-faint">
                {agent.task ? `#${agent.task.number}` : "idle"} · active <Ago at={agent.lastSeen} now={Math.floor(Date.now() / 1000)} />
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
    <TimelineRow key={index} tone="event" offset="top-[13px]">
      <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 py-1 text-compact text-muted [overflow-wrap:anywhere]">
        <MentionIcon state={mention.state} />
        <AgentAvatar name={mention.agent} size="xs" />
        <span className="min-w-0">
          {MENTION_TEXT[mention.state](mention.agent)}
          {mention.reason && `: ${mention.reason}`}
        </span>
      </p>
    </TimelineRow>
  ));
}

function MentionIcon({ state }: { state: MentionState["state"] }) {
  if (state === "delivered" || state === "answered") return <CheckCircleIcon size={14} className="text-success" />;
  if (state === "approval") return <ShieldWarningIcon size={14} />;
  if (state === "failed") return <WarningCircleIcon size={14} className="text-danger" />;
  if (state === "working") return <CircleNotchIcon size={14} className="animate-spin" />;
  return <ClockIcon size={14} />;
}

export function MentionStates({ mentions }: { mentions: readonly MentionState[] }) {
  if (!mentions.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 px-4 py-2.5 text-compact text-muted shadow-[inset_0_1px_0_var(--hairline)]">
      {mentions.map((mention, index) => (
        <li key={index} className="flex items-center gap-2">
          <MentionIcon state={mention.state} />
          {MENTION_TEXT[mention.state](mention.agent)}
        </li>
      ))}
    </ul>
  );
}
