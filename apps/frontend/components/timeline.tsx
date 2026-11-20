import { GearIcon } from "@phosphor-icons/react";
import type { Attribution, OnlineAgent } from "@refs/backend/contract";
import { AgentAvatar, Avatar, Button, cn } from "@refs/design-system";

type AvatarSize = "xs" | "sm" | "base";

export function human(name: string): Attribution {
  return { actor: { kind: "human", id: "", name } };
}

/** Who opened a pull request: the agent, acting for its author, or the author alone. */
export function openerOf(pull: { readonly author: { readonly name: string }; readonly agent: string | null }): Attribution {
  return pull.agent ? { actor: { kind: "agent", id: "", name: pull.agent, runtime: pull.agent }, onBehalfOf: { id: "", name: pull.author.name } } : human(pull.author.name);
}

/** A small actor mark and name, for list rows and headers. */
export function Opener({ by }: { by: Attribution }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <ActorMark by={by} size="xs" />
      <ActorName by={by} />
    </span>
  );
}

export function isAgent(by: Attribution): boolean {
  return by.actor.kind === "agent" || by.onBehalfOf !== undefined;
}

/** A person is a filled cobalt roundel; an agent is a hollow porcelain ring. */
export function ActorMark({ by, size = "sm" }: { by: Attribution; size?: AvatarSize }) {
  return isAgent(by) ? <AgentAvatar name={by.actor.name} size={size} /> : <Avatar name={by.actor.name} size={size} />;
}

/** "claude-code for Aman": the runtime in medium weight, the person it acts for muted. */
export function ActorName({ by }: { by: Attribution }) {
  return (
    <span className="min-w-0">
      <span className={cn("text-ink", isAgent(by) ? "font-medium" : "font-semibold")}>{by.actor.name}</span>
      {by.onBehalfOf && <span className="font-normal text-muted"> for {by.onBehalfOf.name}</span>}
    </span>
  );
}

export function AgentName({ agent }: { agent: Pick<OnlineAgent, "runtime" | "onBehalfOf"> }) {
  return (
    <span className="min-w-0">
      <span className="font-medium text-ink">{agent.runtime}</span>
      <span className="font-normal text-muted"> for {agent.onBehalfOf.name}</span>
    </span>
  );
}

export function Who({ by }: { by: Attribution }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <ActorMark by={by} />
      <ActorName by={by} />
    </span>
  );
}

type MarkerTone = "human" | "agent" | "event";

const MARKER: Record<MarkerTone, string> = {
  human: "bg-accent",
  agent: "bg-ground shadow-[inset_0_0_0_1.5px_var(--porcelain)]",
  event: "bg-line",
};

export function toneOf(by: Attribution): MarkerTone {
  return isAgent(by) ? "agent" : "human";
}

/** A vertical hairline; each row hangs a station mark on it. */
export function Timeline({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-w-0 flex-col gap-3">
      <span aria-hidden="true" className="absolute top-3 bottom-3 left-[3px] w-px bg-hairline" />
      {children}
    </div>
  );
}

export function TimelineRow({ tone, offset = "top-3.5", children, className }: { tone: MarkerTone; offset?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative min-w-0 pl-6", className)}>
      <span aria-hidden="true" className={cn("absolute left-0 size-[7px] rounded-full ring-4 ring-ground", offset, MARKER[tone])} />
      {children}
    </div>
  );
}

/** An event: one quiet line on the timeline. */
export function EventLine({ by, icon, children }: { by: Attribution; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <TimelineRow tone="event" offset="top-[13px]">
      <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 py-1 text-[13px] text-muted [&_svg]:shrink-0">
        <span className="flex size-4 items-center justify-center text-faint">{icon}</span>
        <ActorMark by={by} size="xs" />
        <ActorName by={by} />
        {children}
      </p>
    </TimelineRow>
  );
}

/** A field of a page's side column: a signage label, an optional control, and the value. */
export function Field({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 py-3 text-[13px] shadow-[inset_0_-1px_0_var(--hairline)] first:pt-0 last:shadow-none">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h2 className="sign m-0 text-faint">{label}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function GearButton({ label }: { label: string }) {
  return (
    <Button variant="ghost" size="sm" shape="square" className="hit-area -my-1 -mr-1.5 size-6" aria-label={label}>
      <GearIcon size={14} />
    </Button>
  );
}
