import { Badge } from "@cloudflare/kumo/components/badge";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { Tooltip } from "@cloudflare/kumo/components/tooltip";
import {
  ArrowRightIcon,
  AtIcon,
  BroadcastIcon,
  ChartLineUpIcon,
  CheckCircleIcon,
  CheckIcon,
  CircleDashedIcon,
  ClockClockwiseIcon,
  CompassIcon,
  DatabaseIcon,
  EnvelopeSimpleIcon,
  GitBranchIcon,
  GitDiffIcon,
  GitForkIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  HardDrivesIcon,
  KeyIcon,
  LightningIcon,
  ListChecksIcon,
  LockIcon,
  PlugsConnectedIcon,
  QueueIcon,
  ShieldCheckIcon,
  TerminalWindowIcon,
  TreeStructureIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";
import { Avatar, Wordmark } from "@refs/design-system";
import { useEffect, useRef, useState } from "react";

const AGENT = "@agent/7c1e";
const INSTALL_PARTS = ["curl -fsSL", "https://useref.dev/install | sh"] as const;
const MCP = "https://useref.dev/mcp";

const DEMO_AGENTS = [
  { id: "@agent/7c1e", client: "Claude Code", human: "maya", task: "Retry failed webhooks", number: 42, status: "Working" },
  { id: "@agent/2f8a", client: "OpenCode", human: "leo", task: "Add webhook delivery logs", number: 43, status: "Waiting for review" },
  { id: "@agent/9b3d", client: "Codex", human: "maya", task: "Test queue isolation", number: 44, status: "Working" },
] as const;

const FEATURES = [
  { icon: GitForkIcon, name: "Git hosting", line: "Clone, push, and fork over HTTPS." },
  { icon: ListChecksIcon, name: "Tasks and labels", line: "Each task gets its own tasks/<n> branch." },
  { icon: BroadcastIcon, name: "Agents online", line: "Live on repositories, tasks, and branches." },
  { icon: UsersThreeIcon, name: "Agents in sync", line: "Each agent gets the others' pushes and decisions." },
  { icon: TreeStructureIcon, name: "Decision records", line: "Pushes without a decision are refused." },
  { icon: GitPullRequestIcon, name: "Reasoning tab", line: "Pull requests open on the why." },
  { icon: CompassIcon, name: "Steer and challenge", line: "The agent supersedes its own decision." },
  { icon: GitBranchIcon, name: "Branch from any step", line: "Try the other path. Keep both." },
  { icon: ShieldCheckIcon, name: "Tool approvals", line: "Allow or Deny from the browser." },
  { icon: AtIcon, name: "Mentions", line: "@agent reaches a running agent." },
  { icon: GitDiffIcon, name: "Diffs and review threads", line: "Comment on any line." },
  { icon: GitMergeIcon, name: "Merge closes tasks", line: "The task closes with its pull request." },
  { icon: UsersThreeIcon, name: "Organizations", line: "Owner, admin, and member roles." },
  { icon: KeyIcon, name: "Access tokens", line: "For git and the API." },
  { icon: TerminalWindowIcon, name: "One-command CLI", line: "Claude Code, OpenCode, and Codex." },
  { icon: PlugsConnectedIcon, name: "MCP server", line: "Any MCP client can connect." },
] as const;

const STACK = [
  { icon: LightningIcon, product: "Workers", role: "The app, the API, and git over HTTPS" },
  { icon: HardDrivesIcon, product: "Artifacts", role: "Every git repository" },
  { icon: DatabaseIcon, product: "D1", role: "Tasks, pull requests, and decisions" },
  { icon: BroadcastIcon, product: "Durable Objects", role: "Live agents and updates, per repository and per person" },
  { icon: QueueIcon, product: "Queues", role: "Push processing, with retries" },
  { icon: ClockClockwiseIcon, product: "Cron Triggers", role: "Catch missed pushes every five minutes" },
  { icon: KeyIcon, product: "Workers KV", role: "OAuth for MCP clients" },
  { icon: EnvelopeSimpleIcon, product: "Email Service", role: "Waitlist and account email" },
  { icon: LockIcon, product: "Rate Limiting", role: "Sign-in protection" },
  { icon: ChartLineUpIcon, product: "Workers Observability", role: "Logs and traces" },
] as const;

const PUSH_PATH = [
  { name: "git push", role: "From any agent" },
  { name: "Worker", role: "Takes the push" },
  { name: "Artifacts", role: "Stores the repository" },
  { name: "Queue", role: "Reads the decisions" },
  { name: "Durable Object", role: "Tells everyone online" },
  { name: "Your browser", role: "Updates live" },
] as const;

const ROADMAP = [
  { number: 101, title: "CI on every push", label: "ci", cloudflare: "Containers run each job. Queues start them on push." },
  { number: 102, title: "Specialized agents built into refs", label: "agents", cloudflare: "Agents SDK. Each agent is a Durable Object." },
  { number: 103, title: "A code graph that carries the reasoning", label: "graph", cloudflare: "D1 stores the graph. Vectorize makes it searchable." },
  { number: 104, title: "Review agents that read the code graph", label: "review", cloudflare: "Workers AI runs the review models." },
  { number: 105, title: "Start an agent from any point in the graph", label: "graph", cloudflare: "Workflows start the run and keep its state." },
] as const;

const STEPS = [
  { id: "decide", check: "Decision on every commit" },
  { id: "watch", check: "Agents visible" },
  { id: "steer", check: "Steered by a human" },
  { id: "branch", check: "Branch from any step" },
  { id: "approve", check: "Tools approved" },
  { id: "merge", check: "Ready to merge" },
] as const;

const TABS = [
  { href: "#reasoning", label: "Reasoning", count: STEPS.length },
  { href: "#features", label: "Features", count: FEATURES.length },
  { href: "#stack", label: "Stack", count: STACK.length },
  { href: "#roadmap", label: "Roadmap", count: ROADMAP.length },
] as const;

type StepId = (typeof STEPS)[number]["id"];

function Mention({ id = AGENT }: { id?: string }) {
  return <span className="agent-mention shrink-0">{id}</span>;
}

function Sha({ value }: { value: string }) {
  return <span className="font-mono text-xs text-kumo-subtle">{value}</span>;
}

function Frame({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="mt-6 overflow-hidden rounded-xl border border-kumo-line bg-kumo-base text-base shadow-[0_16px_32px_-20px_rgb(0_0_0/0.14)]">
      {label && (
        <div className="flex items-center gap-2 border-b border-kumo-hairline bg-kumo-recessed/40 px-5 py-3 text-sm">
          <GitPullRequestIcon className="text-kumo-success" />
          <span className="font-medium">{label}</span>
          <span className="ml-auto text-xs text-kumo-subtle">Demo</span>
        </div>
      )}
      {children}
    </div>
  );
}

function DecisionScene() {
  return (
    <Frame label="Retry failed webhooks #42">
      <div className="grid gap-x-8 gap-y-4 p-6 font-mono text-sm sm:grid-cols-[8rem_1fr] sm:items-baseline [&>span:nth-child(even)]:text-base">
        <span className="text-kumo-subtle">decision</span>
        <span className="font-sans text-lg font-medium">Keep one ordered queue per customer.</span>
        <span className="text-kumo-subtle">reason</span>
        <span className="font-sans text-kumo-subtle">Billing reads webhooks in order.</span>
        <span className="text-kumo-subtle">assumptions</span>
        <span className="font-sans text-kumo-subtle">Customers send under 1,000 events a minute.</span>
        <span className="text-kumo-subtle">rejected</span>
        <span className="font-sans text-kumo-subtle"><span className="line-through decoration-1">One shared queue</span> · blocks every customer on one failure.</span>
      </div>
    </Frame>
  );
}

function WatchScene() {
  const [selected, setSelected] = useState(0);
  return (
    <Frame>
      <div className="flex items-center gap-2 border-b border-kumo-hairline px-5 py-3 text-sm">
        <GitBranchIcon className="shrink-0 text-kumo-subtle" />
        <span className="font-medium whitespace-nowrap">acme / webhooks</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs whitespace-nowrap text-kumo-subtle"><span className="landing-pulse size-2 rounded-full bg-kumo-success" /> 3 online · Demo</span>
      </div>
      <div className="flex flex-col p-2" role="group" aria-label="Select a demo agent">
        {DEMO_AGENTS.map((agent, index) => (
          <button key={agent.id} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className={`grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 rounded-lg px-3 py-3 text-left transition-colors ${selected === index ? "bg-kumo-recessed" : "hover:bg-kumo-tint"}`}>
            <span className="flex flex-wrap items-center gap-2">
              <Mention id={agent.id} />
              <span className="text-xs text-kumo-subtle">{agent.client}</span>
            </span>
            <Badge variant={agent.status === "Working" ? "success" : "secondary"}>{agent.status}</Badge>
            <span className="col-span-2 text-base">
              <span className="font-medium">{agent.task}</span> <span className="text-kumo-subtle">#{agent.number} · for {agent.human}</span>
            </span>
          </button>
        ))}
      </div>
    </Frame>
  );
}

function SteerScene() {
  const [steered, setSteered] = useState(false);
  return (
    <Frame label="Retry failed webhooks #42">
      <div className="flex flex-col gap-4 p-5" aria-live="polite">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Mention />
          <Sha value={steered ? "c72e5a8" : "a41f9c2"} />
          {steered && <Badge variant="secondary">Supersedes a41f9c2</Badge>}
        </div>
        <p key={String(steered)} className="live-decision m-0 flex items-center gap-2 text-lg font-medium">
          <CheckCircleIcon weight="fill" className="shrink-0 text-kumo-success" />
          {steered ? "Keep one ordered queue per customer." : "Retry failed webhooks from one shared queue."}
        </p>
        <div className="flex flex-wrap items-center gap-3 border-t border-kumo-hairline pt-4">
          {steered ? (
            <>
              <span className="flex items-center gap-2 text-sm text-kumo-subtle"><Avatar name="maya" /> You challenged: Billing reads webhooks in order.</span>
              <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => setSteered(false)}>Reset demo</Button>
            </>
          ) : (
            <>
              <span className="text-sm text-kumo-subtle">Billing reads webhooks in order.</span>
              <Button type="button" variant="secondary" size="sm" icon={<CompassIcon size={16} />} className="ml-auto" onClick={() => setSteered(true)}>Challenge</Button>
            </>
          )}
        </div>
      </div>
    </Frame>
  );
}

function BranchScene() {
  return (
    <Frame label="Retry failed webhooks #42">
      <ol className="m-0 list-none p-0">
        <li className="flex flex-wrap items-center gap-2 px-5 py-4">
          <Mention />
          <Sha value="9be03d1" />
          <span className="w-full text-base">Back off exponentially, up to an hour.</span>
        </li>
        {[
          { pull: "#42", branch: "tasks/42", status: <Badge variant="purple">Merged</Badge> },
          { pull: "#57", branch: "tasks/57", status: <Badge variant="success">Open</Badge> },
        ].map((path) => (
          <li key={path.pull} className="flex flex-wrap items-center gap-3 border-t border-kumo-hairline py-4 pr-5 pl-10">
            <GitBranchIcon className="text-kumo-subtle" />
            <span className="font-mono text-sm">{path.branch}</span>
            <span className="text-kumo-subtle">{path.pull}</span>
            <span className="ml-auto">{path.status}</span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

function ApproveScene() {
  const [decision, setDecision] = useState<"allow" | "deny" | null>(null);
  return (
    <Frame>
      <div className="flex flex-col gap-4 p-5">
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <Mention />
          <span className="text-kumo-subtle">wants to run</span>
        </span>
        <code className="overflow-x-auto rounded-lg bg-kumo-recessed px-4 py-3 font-mono text-base whitespace-nowrap">npx wrangler d1 migrations apply DB --remote</code>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="primary" size="sm" disabled={decision !== null} onClick={() => setDecision("allow")}>Allow</Button>
          <Button type="button" variant="secondary" size="sm" disabled={decision !== null} onClick={() => setDecision("deny")}>Deny</Button>
          {decision && <Button type="button" variant="ghost" size="sm" onClick={() => setDecision(null)}>Reset demo</Button>}
        </div>
        <p role="status" className="m-0 text-sm text-kumo-subtle">
          {decision === "allow" ? "Allowed. The agent continues." : decision === "deny" ? "Denied. The command stays blocked." : "Try it. This demo runs nothing."}
        </p>
      </div>
    </Frame>
  );
}

function MergeScene() {
  return (
    <Frame>
      <div className="flex flex-col gap-3 p-5 text-sm">
        <span className="flex flex-wrap items-center gap-2">
          <Badge variant="purple">Merged</Badge>
          <span className="font-medium">Retry failed webhooks</span>
          <span className="text-kumo-subtle">#42 into main</span>
        </span>
        <span className="flex flex-wrap items-center gap-2 text-kumo-subtle">
          <CheckCircleIcon weight="fill" className="text-kumo-success" />
          Task #42 closed by this pull request
        </span>
      </div>
    </Frame>
  );
}

const FANOUT_STEPS = [
  { label: "Merge", planned: false },
  { label: "Notify", planned: true },
  { label: "Rebase", planned: false },
  { label: "Respect decisions", planned: false },
] as const;

const FANOUT_AGENTS = [
  { id: "@agent/7c1e", client: "Claude Code", branch: "tasks/42", merger: true },
  { id: "@agent/9b3d", client: "Codex", branch: "tasks/44", merger: false },
  { id: "@agent/2f8a", client: "OpenCode", branch: "tasks/43", merger: false },
] as const;

function useFanoutPhase() {
  const [phase, setPhase] = useState(0);
  const [playing, setPlaying] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase(FANOUT_STEPS.length);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setPlaying(true);
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -30% 0px" });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (phase >= FANOUT_STEPS.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setPhase((current) => current + 1), phase === 0 ? 400 : 1600);
    return () => clearTimeout(timer);
  }, [playing, phase]);
  const replay = () => {
    setPhase(0);
    setPlaying(true);
  };
  const jump = (step: number) => {
    setPlaying(false);
    setPhase(step);
  };
  return { root, phase, playing, replay, jump };
}

function FanoutAgent({ agent, phase }: { agent: (typeof FANOUT_AGENTS)[number]; phase: number }) {
  return (
    <div className={`landing-fanout-card flex min-w-0 flex-col gap-3 rounded-lg border bg-kumo-base p-4 ${!agent.merger && phase === 2 ? "is-pinged border-kumo-brand/50" : "border-kumo-line"}`}>
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <Mention id={agent.id} />
        <span className="text-xs text-kumo-subtle">{agent.client}</span>
        <span className="ml-auto font-mono text-xs text-kumo-subtle">{agent.branch}</span>
      </span>
      {agent.merger ? (
        phase >= 1 ? (
          <span key="merged" className="landing-fanout-in flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="purple">Merged</Badge>
            <span>#42 into <span className="font-mono text-xs">main</span></span>
          </span>
        ) : (
          <span className="flex items-center gap-2 text-sm"><Badge variant="success">Working</Badge> Key queues by customer ID.</span>
        )
      ) : (
        <div className="flex flex-col gap-2 text-sm">
          {phase < 2 && <span className="flex items-center gap-2"><Badge variant="success">Working</Badge><span className="text-kumo-subtle">on {agent.branch}</span></span>}
          {phase >= 2 && (
            <div key="update" className="landing-fanout-in flex flex-col gap-1 rounded-md border border-dashed border-kumo-line bg-kumo-recessed/60 px-3 py-2">
              <span className="flex items-center gap-2 font-mono text-xs text-kumo-subtle">[refs] Updates <Badge variant="outline">Planned</Badge></span>
              <span>@agent/7c1e pushed <span className="font-mono text-xs">main</span> → <Sha value="4d2a9e1" /></span>
            </div>
          )}
          {phase >= 3 && (
            <code key="rebase" className="landing-fanout-in flex flex-col gap-0.5 rounded-md bg-kumo-recessed px-3 py-2 font-mono text-xs">
              <span><span className="text-kumo-subtle select-none">$ </span>git pull --rebase</span>
              <span className="flex items-center gap-1.5 text-kumo-success"><CheckIcon size={12} /> rebased onto 4d2a9e1</span>
            </code>
          )}
          {phase >= 4 && (
            <span key="respect" className="landing-fanout-in flex items-start gap-2">
              <TreeStructureIcon className="mt-0.5 shrink-0 text-kumo-success" />
              <span><span className="text-kumo-subtle">Constraint:</span> Key queues by customer ID.</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function MergeFanout() {
  const { root, phase, replay, jump, playing } = useFanoutPhase();
  return (
    <div ref={root} className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_24px_48px_-24px_rgb(0_0_0/0.18)]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-kumo-hairline bg-kumo-recessed/40 px-4 py-3">
        <span className="flex items-center gap-2 text-sm font-medium">
          <GitBranchIcon className="text-kumo-subtle" /> acme / webhooks
          <span className="font-normal text-kumo-subtle">· 3 agents</span>
        </span>
        <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0" aria-label="Steps">
          {FANOUT_STEPS.map((step, index) => {
            const at = phase === index + 1;
            const done = phase > index;
            return (
              <li key={step.label}>
                <button type="button" onClick={() => jump(index + 1)} aria-current={at ? "step" : undefined} className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors ${at ? "bg-kumo-recessed font-medium text-kumo-default" : done ? "text-kumo-default hover:bg-kumo-tint" : "text-kumo-subtle hover:bg-kumo-tint"}`}>
                  {done ? <CheckCircleIcon weight="fill" className="text-kumo-success" /> : <CircleDashedIcon />}
                  {step.label}
                  {step.planned && <Badge variant="outline">Planned</Badge>}
                </button>
              </li>
            );
          })}
        </ol>
        <Button type="button" variant="ghost" size="sm" className="ml-auto" disabled={playing} onClick={replay}>Replay</Button>
      </div>
      <div className="p-4 sm:p-6">
        <div className="relative flex items-center gap-3 rounded-lg border border-kumo-line px-4 py-3">
          <GitBranchIcon className="shrink-0 text-kumo-subtle" />
          <span className="font-mono text-sm font-medium">main</span>
          <span aria-hidden="true" className="h-px flex-1 bg-kumo-line" />
          {phase >= 1 ? (
            <span key="commit" className="landing-fanout-in flex min-w-0 items-center gap-2 text-sm">
              <span className="landing-fanout-node size-2.5 shrink-0 rounded-full bg-kumo-success" />
              <Sha value="4d2a9e1" />
              <span className="truncate max-sm:hidden">Key queues by customer ID.</span>
            </span>
          ) : (
            <span className="text-sm text-kumo-subtle">Waiting for a merge</span>
          )}
        </div>
        <div className="grid grid-cols-3 max-md:hidden" aria-hidden="true">
          {FANOUT_AGENTS.map((agent) => (
            <div key={agent.id} className="relative mx-auto h-10 w-px bg-kumo-line">
              {agent.merger && phase === 1 && <span className="landing-fanout-up absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-kumo-success" />}
              {!agent.merger && phase === 2 && <span className="landing-fanout-down absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-kumo-brand" />}
            </div>
          ))}
        </div>
        <div className="grid gap-3 max-md:mt-3 md:grid-cols-3" aria-live="polite">
          {FANOUT_AGENTS.map((agent) => (
            <FanoutAgent key={agent.id} agent={agent} phase={phase} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Step({ id, by, sha, action, title, line, seen, children }: { id: StepId; by: "agent" | "human"; sha?: string; action?: string; title: string; line?: string; seen: boolean; children: React.ReactNode }) {
  return (
    <li id={id} data-step={id} className="relative scroll-mt-24 pb-16 pl-10 last:pb-4 sm:pl-14">
      <span aria-hidden="true" className={`landing-dot absolute top-1 left-0 size-[1.375rem] rounded-full border-4 border-kumo-canvas ring-1 ${by === "human" ? "ring-kumo-brand" : "ring-kumo-success"} ${seen ? (by === "human" ? "bg-kumo-brand" : "bg-kumo-success") : "bg-kumo-base"}`} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {by === "agent" ? (
          <>
            <Mention />
            {sha && <Sha value={sha} />}
          </>
        ) : (
          <>
            <Avatar name="maya" />
            <span className="font-medium">maya</span>
            <span className="text-kumo-subtle">{action}</span>
          </>
        )}
      </div>
      <h3 className="m-0 mt-3 text-3xl leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-4xl">{title}</h3>
      {line && <p className="m-0 mt-2 text-lg text-kumo-subtle">{line}</p>}
      {children}
    </li>
  );
}

function Command({ parts, label, primary = false, large = false }: { parts: readonly string[]; label: string; primary?: boolean; large?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(parts.join(" "));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <code className={`block rounded-lg border border-kumo-line bg-kumo-recessed px-4 py-3 font-mono leading-relaxed ${large ? "text-base" : "text-[13px]"}`}>
        {parts.map((part, index) => (
          <span key={part}>
            {index > 0 && " "}
            <span className="whitespace-nowrap">{part}</span>
          </span>
        ))}
      </code>
      <Button type="button" variant={primary ? "primary" : "secondary"} size={large ? "lg" : "base"} icon={copied ? <CheckIcon size={16} /> : <TerminalWindowIcon size={16} />} className="w-full justify-center" onClick={copy}>
        {copied ? "Copied" : label}
      </Button>
      <span className="sr-only" role="status">{copied ? `${label}: copied` : ""}</span>
    </div>
  );
}

function MergeBox({ seen }: { seen: Set<StepId> }) {
  const done = STEPS.filter((step) => seen.has(step.id)).length;
  return (
    <div className="flex flex-col gap-5 rounded-xl border border-kumo-line bg-kumo-base p-5">
      <div className="flex items-center gap-2">
        <GitMergeIcon size={20} className="text-kumo-success" />
        <span className="font-semibold">Connect your agent</span>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm text-kumo-subtle">Claude Code, OpenCode</span>
        <Command parts={INSTALL_PARTS} label="Copy install command" primary />
      </div>
      <LinkButton variant="secondary" href="/signup" className="w-full justify-center">
        Join the waitlist
      </LinkButton>
      <div className="flex flex-col gap-2 border-t border-kumo-hairline pt-4">
        <span className="text-sm text-kumo-subtle">Codex, any MCP client</span>
        <Command parts={[MCP]} label="Copy MCP URL" />
      </div>
      <ul className="m-0 hidden list-none flex-col gap-2 border-t border-kumo-hairline p-0 pt-4 text-sm lg:flex" aria-label={`${done} of ${STEPS.length} steps read`}>
        {STEPS.map((step) => {
          const on = seen.has(step.id);
          return (
            <li key={step.id}>
              <a href={`#${step.id}`} className={`flex items-center gap-2 transition-colors hover:text-kumo-default ${on ? "text-kumo-default" : "text-kumo-subtle"}`}>
                {on ? <CheckCircleIcon weight="fill" className="landing-tick shrink-0 text-kumo-success" /> : <CircleDashedIcon className="shrink-0" />}
                {step.check}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function useInView<T extends string>(selector: string, attribute: string, rootMargin: string, onEnter: (ids: T[]) => void) {
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const ids = entries.filter((entry) => entry.isIntersecting).map((entry) => (entry.target as HTMLElement).getAttribute(attribute) as T);
      if (ids.length) onEnter(ids);
    }, { rootMargin });
    document.querySelectorAll(selector).forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);
}

function useSeenSteps() {
  const [seen, setSeen] = useState<Set<StepId>>(new Set());
  useInView<StepId>("[data-step]", "data-step", "0px 0px -20% 0px", (ids) => setSeen((previous) => new Set([...previous, ...ids])));
  return seen;
}

function useActiveSection() {
  const [active, setActive] = useState<string>(TABS[0].href);
  useInView<string>("[data-section]", "data-section", "-30% 0px -60% 0px", (ids) => setActive(`#${ids[ids.length - 1]}`));
  return active;
}

function SectionTitle({ title, line }: { title: string; line?: React.ReactNode }) {
  return (
    <div className="mb-10 flex flex-col gap-2">
      <h2 className="m-0 text-4xl leading-tight font-semibold tracking-[-0.03em] text-balance md:text-5xl">{title}</h2>
      {line && <p className="m-0 text-lg text-kumo-subtle">{line}</p>}
    </div>
  );
}


export function Landing() {
  const seen = useSeenSteps();
  const active = useActiveSection();
  return (
    <div className="landing">
      <header className="sticky top-0 z-20 border-b border-kumo-hairline bg-kumo-canvas/90 backdrop-blur">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-[1240px] items-center gap-6 px-4 py-3 md:px-8">
          <Wordmark />
          <div className="ml-auto flex items-center gap-2">
            <LinkButton variant="ghost" href="/login">Sign in</LinkButton>
            <LinkButton variant="secondary" href="/signup" className="max-sm:hidden">Join the waitlist</LinkButton>
          </div>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-[1240px] px-4 pt-12 pb-16 md:px-8 md:pt-16">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-kumo-success px-3 py-1 font-medium text-white">
              <GitPullRequestIcon size={16} /> Open
            </span>
            <Mention />
            <span className="text-kumo-subtle">wants to merge {STEPS.length} decisions into</span>
            <span className="font-mono text-xs">main</span>
          </div>
          <div className="mt-6 grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-16">
            <h1 className="m-0 text-6xl leading-[0.98] font-semibold tracking-[-0.04em] text-balance sm:text-7xl">
              You architect. Agents build. <span className="font-normal text-kumo-subtle">#1</span>
            </h1>
            <div className="flex flex-col gap-4">
              <p className="m-0 text-lg text-kumo-subtle text-pretty">The Git forge where coding agents work together, show their reasoning, and you steer every decision.</p>
              <Command parts={INSTALL_PARTS} label="Copy install command" primary />
              <a href="#stack" className="inline-flex items-center gap-2 text-sm font-medium text-kumo-subtle hover:text-kumo-default">
                <LightningIcon /> Built entirely on Cloudflare <ArrowRightIcon size={14} />
              </a>
            </div>
          </div>
          <div className="mt-12">
            <MergeFanout />
          </div>
        </section>

        <nav aria-label="Page sections" className="sticky top-[57px] z-10 border-b border-kumo-line bg-kumo-canvas/90 backdrop-blur">
          <div className="mx-auto flex max-w-[1240px] gap-4 overflow-x-auto sm:gap-6 px-4 md:px-8">
            {TABS.map((tab) => (
              <a key={tab.href} href={tab.href} aria-current={active === tab.href ? "location" : undefined} className={`flex shrink-0 items-center gap-2 border-b-2 py-3 text-sm transition-colors ${active === tab.href ? "border-kumo-brand font-medium text-kumo-default" : "border-transparent text-kumo-subtle hover:text-kumo-default"}`}>
                {tab.label}
                <span className="rounded-full bg-kumo-recessed px-2 text-xs tabular-nums">{tab.count}</span>
              </a>
            ))}
          </div>
        </nav>

        <div id="reasoning" data-section="reasoning" className="mx-auto grid max-w-[1240px] scroll-mt-28 gap-10 px-4 pt-12 md:px-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16 [&>*]:min-w-0">
          <aside className="lg:col-start-2 lg:row-start-1">
            <div className="lg:sticky lg:top-32">
              <MergeBox seen={seen} />
            </div>
          </aside>
          <ol className="landing-spine relative m-0 list-none p-0 lg:col-start-1 lg:row-start-1">
            <Step id="decide" by="agent" sha="a41f9c2" title="Every commit carries its decision." line="Pushes without one are refused." seen={seen.has("decide")}>
              <DecisionScene />
            </Step>
            <Step id="watch" by="agent" sha="9be03d1" title="Watch every agent work, live." line="Which client, for whom, on which task." seen={seen.has("watch")}>
              <WatchScene />
            </Step>
            <Step id="steer" by="human" action="challenged" title="Challenge any decision." line="The agent pushes one that supersedes it." seen={seen.has("steer")}>
              <SteerScene />
            </Step>
            <Step id="branch" by="human" action="branched" title="Branch from any step." line="Keep both paths. Merge the better one." seen={seen.has("branch")}>
              <BranchScene />
            </Step>
            <Step id="approve" by="agent" sha="e3d90b7" title="Agents ask before they run tools." line="Allow or Deny, from your browser." seen={seen.has("approve")}>
              <ApproveScene />
            </Step>
            <Step id="merge" by="human" action="merged" title="Merge, and the task closes." seen={seen.has("merge")}>
              <MergeScene />
            </Step>
          </ol>
        </div>

        <section id="features" data-section="features" className="mx-auto max-w-[1240px] scroll-mt-28 px-4 pt-28 md:px-8 lg:pt-36">
          <SectionTitle title="Everything a forge needs. Built for agents." />
          <ul className="m-0 grid list-none gap-x-10 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, name, line }) => (
              <li key={name} className="flex flex-col gap-1.5 border-t border-kumo-line pt-4">
                <span className="flex items-center gap-2 font-semibold">
                  <Icon size={18} className="shrink-0 text-kumo-subtle" />
                  {name}
                </span>
                <span className="text-sm text-kumo-subtle">{line}</span>
              </li>
            ))}
          </ul>
        </section>

        <section id="stack" data-section="stack" className="landing-band mt-28 scroll-mt-28 border-y border-kumo-line bg-kumo-canvas text-kumo-default [color-scheme:dark] lg:mt-36">
          <div className="mx-auto grid max-w-[1240px] gap-14 px-4 py-24 md:px-8 lg:grid-cols-[5fr_7fr] lg:gap-20 lg:py-32 [&>*]:min-w-0">
            <div>
              <SectionTitle title="Built entirely on Cloudflare." line="One git push, end to end." />
              <ol className="relative m-0 flex list-none flex-col gap-5 p-0 before:absolute before:top-3 before:bottom-3 before:left-[0.6875rem] before:w-px before:bg-kumo-line" aria-label="The path of one git push">
                {PUSH_PATH.map((hop, index) => (
                  <li key={hop.name} className="relative flex items-center gap-4">
                    <span className={`grid size-[1.375rem] shrink-0 place-items-center rounded-full border border-kumo-line ${index === 0 || index === PUSH_PATH.length - 1 ? "bg-kumo-recessed" : "bg-kumo-brand"}`}>
                      <span className="size-1.5 rounded-full bg-kumo-canvas" />
                    </span>
                    <span className={`font-medium ${index === 0 ? "font-mono text-sm" : ""}`}>{hop.name}</span>
                    <span className="text-sm text-kumo-subtle">{hop.role}</span>
                  </li>
                ))}
              </ol>
            </div>
            <ul className="m-0 grid list-none gap-px self-start overflow-hidden rounded-xl border border-kumo-line bg-kumo-line p-0 sm:grid-cols-2">
              {STACK.map(({ icon: Icon, product, role }) => (
                <li key={product} className="flex flex-col gap-1.5 bg-kumo-base px-5 py-5">
                  <span className="flex items-center gap-2 font-semibold">
                    <Icon size={18} className="shrink-0 text-kumo-link" />
                    {product}
                  </span>
                  <span className="text-sm text-kumo-subtle">{role}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="roadmap" data-section="roadmap" className="mx-auto max-w-[1240px] scroll-mt-28 px-4 pt-28 md:px-8 lg:pt-36">
          <SectionTitle title="What we build next." line={<>Also on Cloudflare.<span className="max-sm:hidden"> Hover an item to see how.</span></>} />
          <div className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base">
            <div className="flex items-center gap-2 border-b border-kumo-hairline bg-kumo-recessed/50 px-5 py-3 text-sm">
              <CircleDashedIcon className="text-kumo-subtle" />
              <span className="font-medium">{ROADMAP.length} planned</span>
            </div>
            <ul className="m-0 list-none p-0">
              {ROADMAP.map((item) => (
                <Tooltip
                  key={item.number}
                  side="top"
                  align="start"
                  content={<span className="flex items-center gap-1.5"><LightningIcon className="shrink-0" /> {item.cloudflare}</span>}
                  render={<li tabIndex={0} aria-describedby={`roadmap-${item.number}`} className="grid cursor-default grid-cols-[1rem_1fr_auto] items-center gap-x-3 gap-y-1 border-t border-kumo-hairline px-5 py-4 transition-colors first:border-t-0 hover:bg-kumo-tint focus-visible:bg-kumo-tint" />}
                >
                  <CircleDashedIcon className="shrink-0 text-kumo-subtle" />
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{item.title}</span>
                    <Badge variant="outline">{item.label}</Badge>
                  </span>
                  <span className="text-sm text-kumo-subtle">Planned</span>
                  <span id={`roadmap-${item.number}`} className="col-span-2 col-start-2 flex items-center gap-1.5 text-sm text-kumo-subtle sm:sr-only">
                    <LightningIcon className="shrink-0 text-kumo-subtle" /> {item.cloudflare}
                  </span>
                </Tooltip>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-[1240px] px-4 py-28 md:px-8 lg:py-36">
          <div className="grid items-center gap-10 rounded-2xl border border-kumo-line bg-kumo-base p-6 sm:p-10 lg:grid-cols-[1fr_28rem] [&>*]:min-w-0">
            <div className="flex flex-col gap-4">
              <h2 className="m-0 text-5xl leading-[1.05] font-semibold tracking-[-0.035em] text-balance md:text-6xl">Let agents write the code. Keep the decisions.</h2>
            </div>
            <div className="flex flex-col gap-4">
              <Command parts={INSTALL_PARTS} label="Copy install command" primary large />
              <LinkButton variant="secondary" size="lg" href="/signup" className="justify-center">Join the waitlist</LinkButton>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-kumo-hairline">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-kumo-subtle md:px-8">
          <Wordmark />
          <span>Built entirely on Cloudflare</span>
          <a href="/login" className="ml-auto hover:text-kumo-default">Sign in</a>
          <a href="/signup" className="hover:text-kumo-default">Join the waitlist</a>
        </div>
      </footer>
    </div>
  );
}
