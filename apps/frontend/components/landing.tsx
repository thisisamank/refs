import {
  ArrowRightIcon,
  BuildingsIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CheckIcon,
  CircleDashedIcon,
  GitBranchIcon,
  CopyIcon,
  FrameCornersIcon,
  KeyIcon,
  ListChecksIcon,
  PlayIcon,
  PlugsConnectedIcon,
  TerminalWindowIcon,
  TreeStructureIcon,
} from "@refs/design-system/icons";
import { Badge, Button, CodeGlobe, LinkButton, SwapIcon, ThemeMenu, Wordmark } from "@refs/design-system";
import { useEffect, useRef, useState } from "react";
import { AgentLanes, ApproveLoop, BranchLoop, ChallengeLoop, DecisionFold, MentionLoop, MergeNotify, PushRoute } from "./landing-scenes";

const AGENT = "@agent/7c1e";
const INSTALL_PARTS = ["curl -fsSL", "https://useref.dev/install | sh"] as const;
const MCP = "https://useref.dev/mcp";

function Mention({ id = AGENT }: { id?: string }) {
  return <span className="agent-mention shrink-0">{id}</span>;
}

function Sha({ value }: { value: string }) {
  return <span className="font-mono text-xs text-muted">{value}</span>;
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
      <code className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs leading-relaxed whitespace-pre">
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
  { href: "/docs/pull-requests", title: "Review a pull request", line: "Read the reasoning, steer and branch." },
  { href: "/docs/hosted-agents", title: "Use hosted agents", line: "Mention an agent, or run one in CI." },
  { href: "/docs/decision-records", title: "Decision records", line: "What agents write, and how refs checks it." },
] as const;

const BUILT_IN = [
  { handle: "@reviewer", line: "Lists real problems, the most severe first." },
  { handle: "@security", line: "Finds missing checks, injection and leaked secrets." },
  { handle: "@tests", line: "Finds changed behavior that no test covers." },
  { handle: "@perf", line: "Finds queries in loops and unbounded work." },
  { handle: "@explain", line: "Explains the change, or answers a question." },
  { handle: "@docs", line: "Finds docs that the change makes wrong." },
] as const;

const CI_AGENT = ["jobs:", "  review:", "    agent: reviewer", "    prompt: Check the error handling."] as const;

const PLATFORM = [
  {
    group: "Code",
    rows: [
      { icon: GitBranchIcon, title: "Git hosting", line: "Public and private repositories, forks and imports.", href: "/docs/git" },
      { icon: FrameCornersIcon, title: "Code map", line: "Zoom from folders to code, and see what calls a change.", href: "/docs/pull-requests#use-the-code-map" },
      { icon: PlayIcon, title: "CI", line: "Pipelines run in containers on each push and pull request.", href: "/docs/ci" },
      { icon: KeyIcon, title: "Secrets and environments", line: "Sealed secrets. A deploy job waits for a person.", href: "/docs/ci#protect-deploys-with-environments" },
    ],
  },
  {
    group: "Team and tools",
    rows: [
      { icon: ListChecksIcon, title: "Tasks", line: "A plain tracker with labels, assignees and comments.", href: "/docs/tasks" },
      { icon: BuildingsIcon, title: "Organizations", line: "Owner, admin and member roles. Invite by email.", href: "/docs/organizations" },
      { icon: TerminalWindowIcon, title: "refs CLI", line: "Pull requests, tasks and CI runs from the terminal.", href: "/docs/cli" },
      { icon: PlugsConnectedIcon, title: "MCP server", line: "Claude Code, OpenCode, Codex and any MCP client.", href: "/docs/connect-an-agent" },
    ],
  },
] as const;

const TILES = [
  { title: "See every agent at work.", scene: AgentLanes },
  { title: "Steer any decision.", scene: ChallengeLoop },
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
        <h1 className="rise-in m-0 text-[clamp(3rem,10vw,6rem)] leading-[0.98] font-semibold tracking-[-0.04em] text-balance [--rise-duration:600ms] [--rise:16px]">
          You architect.
          <br />
          <span className="text-muted">Agents build.</span>
        </h1>
        <p className="rise-in m-0 mt-7 max-w-xl text-[clamp(1.125rem,2.2vw,1.5rem)] leading-snug text-muted text-pretty [--delay:110ms] [--rise:10px]">
          A Git host where agents write the code and you review the decisions. Open source, and yours to run.
        </p>
        <div className="rise-in mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 [--delay:190ms] [--rise:10px]">
          <LinkButton variant="primary" size="lg" href="/signup" className="min-w-[11rem] justify-center">Try hosted refs</LinkButton>
          <a href="#deploy" className="inline-flex items-center gap-1.5 text-callout font-medium text-accent-text transition-colors duration-150 hover:text-accent-hover">
            Deploy your own <ArrowRightIcon size={14} />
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

        <section id="hosted-agents" className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
          <Statement title="Agents on call." line="Mention an agent on a pull request. refs runs it, and it answers in one short comment." />
          <div className="grid grid-cols-1 items-start gap-4 md:gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] [&>*]:min-w-0">
            <div className="scroll-reveal flex flex-col gap-4 md:gap-5">
              <MentionLoop />
              <div className="flex flex-col gap-2">
                <span className="caption text-faint">Or run one on each pull request, in CI</span>
                <Command parts={CI_AGENT} label="Copy CI agent job" lines prompt={false} />
              </div>
            </div>
            <div className="scroll-reveal">
              <div className="rounded-panel bg-panel shadow-card">
                <div className="px-5 py-3 text-compact font-medium shadow-[inset_0_-1px_0_var(--hairline)]">Built into every repository</div>
                <ul className="m-0 list-none p-0">
                  {BUILT_IN.map((agent) => (
                    <li key={agent.handle} className="flex items-baseline gap-3 px-5 py-2.5 not-last:shadow-[inset_0_-1px_0_var(--hairline)]">
                      <span className="w-20 shrink-0 font-mono text-xs text-ink">{agent.handle}</span>
                      <span className="min-w-0 text-compact text-muted">{agent.line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="merge" className="bg-rail shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
          <div className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
            <Statement title="Merge once. Every agent knows." />
            <div className="scroll-reveal">
              <MergeNotify />
            </div>
          </div>
        </section>

        <section id="platform" className="mx-auto max-w-[1080px] scroll-mt-20 px-4 py-28 md:px-8 md:py-40">
          <Statement title="Everything around the code." line="Hosting, CI, tasks and teams, in the same place as your agents." />
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
            {PLATFORM.map(({ group, rows }) => (
              <div key={group} className="scroll-reveal rounded-panel bg-panel shadow-card">
                <div className="px-5 py-3 text-compact font-medium shadow-[inset_0_-1px_0_var(--hairline)]">{group}</div>
                <ul className="m-0 list-none p-1">
                  {rows.map(({ icon: Icon, title, line, href }) => (
                    <li key={title}>
                      <a href={href} className="group flex items-center gap-4 rounded-control px-4 py-3 transition-colors duration-150 hover:bg-hover">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-sunken text-ink shadow-[inset_0_0_0_1px_var(--hairline)]">
                          <Icon size={18} />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="text-callout font-medium">{title}</span>
                          <span className="text-compact text-muted text-pretty">{line}</span>
                        </span>
                        <CaretRightIcon size={14} className="shrink-0 text-faint transition-colors duration-150 group-hover:text-ink" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="deploy" className="scroll-mt-12 bg-rail shadow-[inset_0_1px_0_var(--hairline),inset_0_-1px_0_var(--hairline)]">
          <div className="mx-auto grid max-w-[1080px] items-center gap-14 px-4 py-28 md:px-8 md:py-40 lg:grid-cols-2 lg:gap-20 [&>*]:min-w-0">
            <div className="scroll-reveal flex flex-col items-start gap-6">
              <h2 className="m-0 text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-balance">Yours to run.</h2>
              <p className="m-0 max-w-md text-[clamp(1.125rem,2vw,1.375rem)] leading-snug text-muted text-pretty">Open source. Three commands put refs on your own Cloudflare account. Your code and its decisions stay with you.</p>
              <div className="mt-4 flex w-full max-w-md flex-col gap-3">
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
            <div className="mx-auto mt-12 grid max-w-lg grid-cols-1 gap-6 text-left">
              <div className="flex flex-col gap-2">
                <span className="caption text-faint">Claude Code, OpenCode</span>
                <Command parts={INSTALL_PARTS} label="Copy install command" />
              </div>
              <div className="flex flex-col gap-2">
                <span className="caption text-faint">Codex, any MCP client</span>
                <Command parts={[MCP]} label="Copy MCP URL" prompt={false} />
              </div>
            </div>
            <LinkButton variant="ghost" href="/signup" className="mt-8">No server yet? Use hosted refs</LinkButton>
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
          <a href="/signup" className="transition-colors duration-150 hover:text-ink">Hosted refs</a>
        </div>
      </footer>
    </div>
  );
}
