import { AtIcon, CheckCircleIcon, CircleNotchIcon, ClockIcon, ShieldWarningIcon, WarningCircleIcon } from "@refs/design-system/icons";
import type { MentionState, OnlineAgent } from "@refs/backend/contract";
import { AgentAvatar, Ago, Badge, Button, Checkbox, DropdownMenu, HoverCard } from "@refs/design-system";
import { useState } from "react";
import { useParams, useRouteLoaderData } from "react-router";
import { AppLink } from "./link";
import { AgentName, TimelineRow } from "./timeline";

export function agentLabel(agent: OnlineAgent): string {
  return [agent.runtime, agent.onBehalfOf.name, agent.machine, agent.session.slice(0, 4)].filter(Boolean).join(" · ");
}

/** The agents working on a branch. */
export function agentsOn(agents: readonly OnlineAgent[], branch: string): OnlineAgent[] {
  return agents.filter((agent) => agent.branch === branch);
}

export function MentionTools({ agents, body, onBody, canAssign }: { agents: readonly OnlineAgent[]; body: string; onBody: (body: string) => void; canAssign: boolean }) {
  const [assign, setAssign] = useState(false);
  const hosted = useHostedAgents();
  const mentioned = agents.filter((agent) => body.includes(`@agent/${agent.session}`));
  const insert = (token: string) => onBody(`${body}${body && !/\s$/.test(body) ? " " : ""}${token} `);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <Button type="button" variant="secondary" size="sm" icon={<AtIcon size={16} />}>
              Mention agent
            </Button>
          }
        />
        <DropdownMenu.Content align="start">
          {hosted.map((agent) => (
            <DropdownMenu.Item key={agent.handle} onClick={() => insert(`@${agent.handle}`)}>
              <AgentAvatar name={agent.handle} size="xs" />
              <span>@{agent.handle}</span>
              {agent.description && <span className="ml-1 max-w-64 truncate text-xs text-faint">{agent.description}</span>}
            </DropdownMenu.Item>
          ))}
          {agents.map((agent) => (
            <DropdownMenu.Item key={agent.session} onClick={() => insert(`@agent/${agent.session}`)}>
              <AgentAvatar name={agent.runtime} size="xs" />
              <AgentName agent={agent} />
              <span className="ml-1 text-xs text-faint">
                {agent.branch ?? "idle"} · active <Ago at={agent.lastSeen} now={Math.floor(Date.now() / 1000)} />
              </span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu>
      {canAssign && mentioned.length > 0 && (
        <Checkbox label={`Hand this branch to ${mentioned.map(agentLabel).join(", ")}`} checked={assign} onCheckedChange={(checked) => setAssign(checked === true)} />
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

type HostedProfile = { handle: string; description: string; scope: "builtin" | "namespace" | "repo"; model: string | null };

function useHostedAgents(): HostedProfile[] {
  return useRouteLoaderData<{ hostedAgents: HostedProfile[] }>("routes/pull-layout")?.hostedAgents ?? [];
}

const SCOPE_LABEL: Record<HostedProfile["scope"], string> = { builtin: "Built in", namespace: "Shared", repo: "This repository" };

const HOSTED_TEXT: Partial<Record<MentionState["state"], string>> = { working: "is working on this", answered: "answered this", failed: "couldn't finish this" };

export function RunRows({ mentions }: { mentions: readonly MentionState[] }) {
  return mentions.map((mention, index) => (
    <TimelineRow key={index} tone="event" offset="top-[13px]">
      <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 py-1 text-compact text-muted [overflow-wrap:anywhere]">
        <MentionIcon state={mention.state} />
        {mention.hosted ? (
          <>
            <HostedAgentChip mention={mention} hosted={mention.hosted} />
            <span className="min-w-0">
              {HOSTED_TEXT[mention.state] ?? MENTION_TEXT[mention.state]("").trim()}
              {mention.reason && `: ${mention.reason}`}
            </span>
          </>
        ) : (
          <>
            <AgentAvatar name={mention.agent} size="xs" />
            <span className="min-w-0">
              {MENTION_TEXT[mention.state](mention.agent)}
              {mention.reason && `: ${mention.reason}`}
            </span>
          </>
        )}
      </p>
    </TimelineRow>
  ));
}

function HostedAgentChip({ mention, hosted }: { mention: MentionState; hosted: NonNullable<MentionState["hosted"]> }) {
  const params = useParams();
  const profile = useHostedAgents().find((agent) => agent.handle === hosted.handle);
  const href = `/${params.ns}/${params.repo}/agents?run=${hosted.session}`;
  const now = Math.floor(Date.now() / 1000);
  return (
    <HoverCard
      render={
        <AppLink href={href} className="-mx-1 inline-flex items-center gap-1.5 rounded-chip px-1 font-medium text-ink transition-colors hover:bg-hover focus-visible:bg-hover motion-reduce:transition-none">
          <AgentAvatar name={hosted.handle} size="xs" />@{hosted.handle}
        </AppLink>
      }
    >
      <div className="flex flex-col gap-3 text-compact">
        <div className="flex items-center gap-2.5">
          <AgentAvatar name={hosted.handle} size="base" />
          <div className="flex min-w-0 flex-col">
            <span className="font-semibold text-ink">@{hosted.handle}</span>
            <span className="text-xs text-muted">{profile?.model ?? "GLM-5.3 on Workers AI"}</span>
          </div>
          {profile && (
            <Badge variant="outline" className="ml-auto">
              {SCOPE_LABEL[profile.scope]}
            </Badge>
          )}
        </div>
        {profile?.description && <p className="m-0 text-muted">{profile.description}</p>}
        <div className="flex flex-col gap-1 rounded-control bg-sunken p-2.5">
          <span className="flex items-center gap-1.5 font-medium text-ink">
            <MentionIcon state={mention.state} />
            {RUN_STATE_LABEL[mention.state] ?? "Waiting"}
            <span className="ml-auto text-xs font-normal text-faint">
              <Ago at={hosted.startedAt} now={now} />
            </span>
          </span>
          {mention.state === "working" && (
            <span className="text-xs text-muted [overflow-wrap:anywhere]">
              {hosted.lastStep ? `Step ${hosted.lastStep.step}: ${hosted.lastStep.tools.length ? hosted.lastStep.tools.join(" · ") : "writing the answer"}` : "Reading the pull request"}
            </span>
          )}
          {mention.state === "failed" && mention.reason && <span className="text-xs text-muted">{mention.reason}</span>}
        </div>
        <span className="text-xs text-accent-text">{mention.state === "working" ? "Click to watch its steps" : "Click to see its steps"}</span>
      </div>
    </HoverCard>
  );
}

const RUN_STATE_LABEL: Partial<Record<MentionState["state"], string>> = { working: "Working", approval: "Waiting for approval", answered: "Answered", failed: "Didn't finish" };

function MentionIcon({ state }: { state: MentionState["state"] }) {
  if (state === "delivered" || state === "answered") return <CheckCircleIcon size={14} className="text-success" />;
  if (state === "approval") return <ShieldWarningIcon size={14} />;
  if (state === "failed") return <WarningCircleIcon size={14} className="text-danger" />;
  if (state === "working") return <CircleNotchIcon size={14} className="animate-spin motion-reduce:animate-none" />;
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
