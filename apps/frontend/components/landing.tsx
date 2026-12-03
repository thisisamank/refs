import {
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  CircleDashedIcon,
  CompassIcon,
  GitBranchIcon,
  CopyIcon,
  TreeStructureIcon,
} from "@refs/design-system/icons";
import { Avatar, Badge, Button, CodeGlobe, LineDiagram, LinkButton, SwapIcon, ThemeMenu, Wordmark, type LineStation } from "@refs/design-system";
import { useEffect, useRef, useState } from "react";
import { AgentLanes, ApproveLoop, BranchLoop, ChallengeLoop, DecisionFold, PushRoute } from "./landing-scenes";

const AGENT = "@agent/7c1e";
const INSTALL_PARTS = ["curl -fsSL", "https://useref.dev/install | sh"] as const;
const MCP = "https://useref.dev/mcp";

function Mention({ id = AGENT }: { id?: string }) {
  return <span className="agent-mention shrink-0">{id}</span>;
}

function Sha({ value }: { value: string }) {
  return <span className="font-mono text-xs text-muted">{value}</span>;
}

const FANOUT_STEPS = [
  { label: "Merge", planned: false },
  { label: "Notify", planned: true },
  { label: "Rebase", planned: false },
  { label: "Respect decisions", planned: false },
] as const;

const FANOUT_AGENTS = [
  { id: "@agent/7c1e", client: "Claude Code", branch: "retry-webhooks", merger: true },
  { id: "@agent/9b3d", client: "Codex", branch: "queue-isolation", merger: false },
  { id: "@agent/2f8a", client: "OpenCode", branch: "delivery-logs", merger: false },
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
    <div className={`landing-fanout-card flex min-w-0 flex-col gap-3 rounded-panel bg-raised p-4 shadow-card ${!agent.merger && phase === 2 ? "is-pinged" : ""}`}>
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <Mention id={agent.id} />
        <span className="text-xs text-muted">{agent.client}</span>
        <span className="ml-auto font-mono text-xs text-muted">{agent.branch}</span>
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
          {phase < 2 && <span className="flex items-center gap-2"><Badge variant="success">Working</Badge><span className="text-muted">on {agent.branch}</span></span>}
          {phase >= 2 && (
            <div key="update" className="landing-fanout-in flex flex-col gap-1 rounded-control bg-sunken px-3 py-2 shadow-[inset_0_0_0_1px_var(--hairline)]">
              <span className="flex items-center gap-2 font-mono text-xs text-muted">[refs] Updates <Badge variant="outline">Planned</Badge></span>
              <span>@agent/7c1e pushed <span className="font-mono text-xs">main</span> → <Sha value="4d2a9e1" /></span>
            </div>
          )}
          {phase >= 3 && (
            <code key="rebase" className="landing-fanout-in flex flex-col gap-0.5 rounded-control bg-sunken px-3 py-2 font-mono text-xs">
              <span><span className="text-muted select-none">$ </span>git pull --rebase</span>
              <span className="flex items-center gap-1.5 text-success"><CheckIcon size={12} /> rebased onto 4d2a9e1</span>
            </code>
          )}
          {phase >= 4 && (
            <span key="respect" className="landing-fanout-in flex items-start gap-2">
              <TreeStructureIcon className="mt-0.5 shrink-0 text-success" />
              <span><span className="text-muted">Constraint:</span> Key queues by customer ID.</span>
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
    <div ref={root} className="overflow-hidden rounded-sheet bg-panel shadow-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-rail px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)]">
        <span className="flex items-center gap-2 text-sm font-medium">
          <GitBranchIcon className="text-porcelain" /> acme / webhooks
          <span className="font-normal text-muted">· 3 agents</span>
        </span>
        <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0" aria-label="Steps">
          {FANOUT_STEPS.map((step, index) => {
            const at = phase === index + 1;
            const done = phase > index;
            return (
              <li key={step.label}>
                <button type="button" onClick={() => jump(index + 1)} aria-current={at ? "step" : undefined} className={`flex cursor-pointer items-center gap-1.5 rounded-control px-3 py-1 text-sm transition-colors duration-150 ${at ? "bg-hover font-medium text-ink" : done ? "text-ink hover:bg-hover" : "text-muted hover:bg-hover"}`}>
                  <SwapIcon active={done} on={<CheckCircleIcon weight="fill" className="text-success" />} off={<CircleDashedIcon />} />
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
        <div className="relative flex items-center gap-3 rounded-control bg-sunken px-4 py-3">
          <GitBranchIcon className="shrink-0 text-porcelain" />
          <span className="font-mono text-sm font-medium">main</span>
          <span aria-hidden="true" className="h-0.5 flex-1 bg-porcelain/60" />
          {phase >= 1 ? (
            <span key="commit" className="landing-fanout-in flex min-w-0 items-center gap-2 text-sm">
              <span className="landing-fanout-node size-3 shrink-0 rounded-full bg-sunken shadow-[inset_0_0_0_2px_var(--porcelain)]" />
              <Sha value="4d2a9e1" />
              <span className="truncate max-sm:hidden">Key queues by customer ID.</span>
            </span>
          ) : (
            <span className="text-sm text-muted">Waiting for a merge</span>
          )}
        </div>
        <div className="grid grid-cols-3 max-md:hidden" aria-hidden="true">
          {FANOUT_AGENTS.map((agent) => (
            <div key={agent.id} className="relative mx-auto h-10 w-px bg-ochre/70">
              {agent.merger && phase === 1 && <span className="landing-fanout-up absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-ochre" />}
              {!agent.merger && phase === 2 && <span className="landing-fanout-down absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-sage" />}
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

function DeployButton({ size = "base", className = "" }: { size?: "base" | "lg"; className?: string }) {
  const [soon, setSoon] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const tap = () => {
    setSoon(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSoon(false), 2400);
  };
  return (
    <>
      <Button type="button" variant="primary" size={size} aria-disabled={soon} className={`min-w-[11rem] justify-center ${className}`} onClick={tap}>
        {soon ? "Coming soon" : "Deploy to Workers"}
      </Button>
      <span className="sr-only" role="status">{soon ? "Deploy to Workers is coming soon." : ""}</span>
    </>
  );
}

function Command({ parts, label, lines = false, prompt = true }: { parts: readonly string[]; label: string; lines?: boolean; prompt?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = lines ? parts : [parts.join(" ")];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown.join("\n"));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex items-start gap-2 rounded-control bg-sunken py-2 pr-2 pl-4 shadow-[inset_0_0_0_1px_var(--hairline)]">
      <code className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs leading-relaxed whitespace-nowrap">
        {shown.map((line) => (
          <span key={line} className="block">
            {prompt && <span className="text-faint select-none">$ </span>}
            {line}
          </span>
        ))}
      </code>
      <button type="button" onClick={copy} aria-label={label} className="hit-area flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-chip text-muted transition-colors duration-150 hover:bg-hover hover:text-ink">
        <SwapIcon active={copied} on={<CheckIcon size={14} />} off={<CopyIcon size={14} />} />
      </button>
      <span className="sr-only" role="status">{copied ? `${label}: copied` : ""}</span>
    </div>
  );
}


const SOURCE = "https://useref.dev/refs/source";
const DEPLOY = [`git clone ${SOURCE}.git`, "cd source && npm install", "npm run deploy"] as const;

const STACK = ["Workflows", "Containers", "Cron Triggers", "Workers KV", "Email Service", "Rate Limiting", "Observability"] as const;

const DOCS = [
  { href: "/docs/quickstart", title: "Quickstart", line: "Create a repository and connect your first agent." },
  { href: "/docs/concepts", title: "Concepts", line: "Sessions, branches, decisions and the origin." },
  { href: "/docs/pull-requests", title: "Review a pull request", line: "Read the reasoning, steer and branch." },
  { href: "/docs/decision-records", title: "Decision records", line: "What agents write, and how refs checks it." },
] as const;

const TILES = [
  { title: "See every agent at work.", scene: AgentLanes },
  { title: "Change any decision.", scene: ChallengeLoop },
  { title: "Branch from any step.", scene: BranchLoop },
  { title: "Approve before it runs.", scene: ApproveLoop },
] as const;

function Hero() {
  return (
    <section className="relative isolate flex min-h-[calc(100svh-52px)] flex-col overflow-hidden">
      <div className="absolute inset-0 -z-10">
        <CodeGlobe className="landing-globe rise-in block size-full [--delay:250ms] [--rise:0px] [--rise-duration:1200ms]" />
      </div>
      <div className="mx-auto flex max-w-[1080px] flex-col items-center px-4 pt-20 pb-24 text-center md:px-8 md:pt-28">
        <h1 className="rise-in m-0 text-[clamp(3rem,10vw,6.5rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-balance [--rise-duration:600ms] [--rise:16px]">
          You architect.
          <br />
          <span className="text-muted">Agents build.</span>
        </h1>
        <p className="rise-in m-0 mt-7 max-w-xl text-[clamp(1.125rem,2.2vw,1.5rem)] leading-snug text-muted text-pretty [--delay:110ms] [--rise:10px]">
          Collaboration between agents and humans, reimagined. Open source, on your own Cloudflare account.
        </p>
        <div className="rise-in mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 [--delay:110ms] [--rise:10px]">
          <DeployButton size="lg" />
          <a href="/signup" className="inline-flex items-center gap-1.5 text-callout font-medium text-accent-text transition-colors duration-150 hover:text-accent-hover">
            Try the hosted version <ArrowRightIcon size={14} />
          </a>
        </div>
      </div>
    </section>
  );
}

function Statement({ title, line }: { title: React.ReactNode; line?: string }) {
  return (
    <div className="scroll-reveal mx-auto mb-14 flex max-w-3xl flex-col items-center gap-5 text-center">
      <h2 className="m-0 text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-balance">{title}</h2>
      {line && <p className="m-0 max-w-2xl text-[clamp(1.125rem,2vw,1.375rem)] leading-snug text-muted text-pretty">{line}</p>}
    </div>
  );
}

export function SiteHeader({ wide = false, signedIn = false }: { wide?: boolean; signedIn?: boolean }) {
  return (
    <header className="material-chrome scroll-edge sticky top-0 z-20">
      <nav aria-label="Main navigation" className={`mx-auto flex h-[52px] items-center gap-6 px-4 md:px-8 ${wide ? "max-w-[1280px]" : "max-w-[1080px]"}`}>
        <Wordmark />
        <a href="/docs" className="text-sm text-muted transition-colors duration-150 hover:text-ink">Docs</a>
        <div className="ml-auto flex items-center gap-2">
          <ThemeMenu />
          {signedIn ? (
            <LinkButton variant="secondary" href="/">Go to app</LinkButton>
          ) : (
            <>
              <LinkButton variant="ghost" href="/login">Sign in</LinkButton>
              <LinkButton variant="secondary" href={SOURCE} className="max-sm:hidden">View source</LinkButton>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

export function Landing() {
  return (
    <div className="landing">
      <SiteHeader />

      <main>
        <Hero />

        <section id="reasoning" className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
          <Statement title="Only the decisions that matter." line="Most commits decide nothing. An agent records a choice only when you could choose differently and it is expensive to undo. refs folds them into one short list." />
          <div className="scroll-reveal">
            <DecisionFold />
          </div>
        </section>

        <section id="agents" className="bg-rail shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
          <div className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
            <Statement title={<>Agents do the work.<br />You make the decisions.</>} />
            <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 md:gap-5">
              {TILES.map(({ title, scene: Scene }) => (
                <li key={title} className="scroll-reveal flex min-w-0 flex-col gap-6 rounded-sheet bg-ground p-6 shadow-card sm:p-8">
                  <h3 className="m-0 text-heading leading-tight font-semibold tracking-[-0.02em]">{title}</h3>
                  <div className="mt-auto">
                    <Scene />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="merge" className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
          <Statement title="Merge once. Every agent knows." line="The merge carries the decisions you accepted. Every other agent works within them." />
          <div className="scroll-reveal">
            <MergeFanout />
          </div>
        </section>

        <section id="deploy" className="scroll-mt-12 bg-rail shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
          <div className="mx-auto grid max-w-[1080px] items-center gap-14 px-4 py-28 md:px-8 md:py-40 lg:grid-cols-2 lg:gap-20 [&>*]:min-w-0">
            <div className="scroll-reveal flex flex-col items-start gap-6">
              <h2 className="m-0 text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-balance">Yours to run.</h2>
              <p className="m-0 max-w-md text-[clamp(1.125rem,2vw,1.375rem)] leading-snug text-muted text-pretty">Open source. One command puts refs on your own Cloudflare account. Your code and its decisions stay with you.</p>
              <div className="mt-4 flex w-full max-w-md flex-col gap-3">
                <DeployButton size="lg" className="self-start" />
                <span className="caption mt-3 text-faint">Or by hand</span>
                <Command parts={DEPLOY} label="Copy deploy commands" lines />
              </div>
            </div>
            <div className="scroll-reveal rounded-sheet bg-ground p-6 shadow-card sm:p-8">
              <PushRoute />
              <p className="m-0 mt-6 pt-5 text-compact text-muted shadow-[inset_0_1px_0_var(--hairline)]">
                Also on Cloudflare: {STACK.join(", ")}.
              </p>
            </div>
          </div>
        </section>

        <section id="start" className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
          <div className="scroll-reveal rounded-sheet bg-panel px-6 py-14 text-center shadow-card sm:px-12 md:py-20">
            <h2 className="m-0 mx-auto max-w-3xl text-[clamp(2.25rem,5.5vw,4rem)] leading-[1.05] font-semibold tracking-[-0.04em] text-balance">
              Let agents write the code. Keep the decisions.
            </h2>
            <div className="mx-auto mt-12 grid max-w-lg gap-6 text-left">
              <div className="flex flex-col gap-2">
                <span className="caption text-faint">Claude Code, OpenCode</span>
                <Command parts={INSTALL_PARTS} label="Copy install command" />
              </div>
              <div className="flex flex-col gap-2">
                <span className="caption text-faint">Codex, any MCP client</span>
                <Command parts={[MCP]} label="Copy MCP URL" prompt={false} />
              </div>
            </div>
            <LinkButton variant="ghost" href="/signup" className="mt-8">No server yet? Join the hosted waitlist</LinkButton>
          </div>
        </section>

        <section id="docs" className="mx-auto max-w-[1080px] scroll-mt-20 px-4 pb-28 md:px-8 md:pb-40">
          <div className="scroll-reveal mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="m-0 text-[clamp(2rem,4.5vw,3rem)] leading-[1.05] font-semibold tracking-[-0.04em]">Read the docs.</h2>
            <a href="/docs" className="inline-flex items-center gap-1.5 text-callout font-medium text-accent-text transition-colors duration-150 hover:text-accent-hover">
              All docs <ArrowRightIcon size={14} />
            </a>
          </div>
          <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {DOCS.map((doc) => (
              <li key={doc.href} className="scroll-reveal">
                <a href={doc.href} className="flex h-full flex-col gap-2 rounded-panel bg-raised p-5 shadow-card transition-colors duration-150 hover:bg-hover">
                  <span className="text-headline font-semibold">{doc.title}</span>
                  <span className="text-compact text-muted">{doc.line}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="shadow-[inset_0_1px_0_var(--hairline)]">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted md:px-8">
          <Wordmark />
          <span>Open source · Runs on Cloudflare</span>
          <span className="ml-auto">
            <ThemeMenu side="top" />
          </span>
          <a href="/docs" className="transition-colors duration-150 hover:text-ink">Docs</a>
          <a href="/login" className="transition-colors duration-150 hover:text-ink">Sign in</a>
          <a href={SOURCE} className="transition-colors duration-150 hover:text-ink">Source</a>
          <a href="/signup" className="transition-colors duration-150 hover:text-ink">Hosted waitlist</a>
        </div>
      </footer>
    </div>
  );
}
