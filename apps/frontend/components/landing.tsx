import {
  ArrowRightIcon,
  CaretRightIcon,
  CheckIcon,
  CopyIcon,
  GithubIcon,
} from "@refs/design-system/icons";
import { CodeGlobe, LinkButton, SwapIcon, ThemeMenu, Wordmark } from "@refs/design-system";
import { useEffect, useRef, useState } from "react";
import mergeLines from "../assets/merge-lines.webp";
import { AgentLanes, ApproveLoop, BranchLoop, ChallengeLoop, DecisionFold, MentionLoop, MergeNotify, PLATFORM_ART, PushRoute, artFrame, BuildAgentArt, KeysArt } from "./landing-scenes";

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
const GITHUB = "https://github.com/thisisamank/refs";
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

const CI_AGENT = ["jobs:", "  review:", "    agent: reviewer", "    prompt: Check error handling."] as const;

const PLATFORM = [
  { art: "git", title: "Git hosting", line: "Public and private repositories, forks and imports.", href: "/docs/git" },
  { art: "map", title: "Code map", line: "Zoom from folders to code, and see what calls a change.", href: "/docs/pull-requests#use-the-code-map" },
  { art: "ci", title: "CI", line: "Pipelines run in containers on each push and pull request.", href: "/docs/ci" },
  { art: "secrets", title: "Secrets and environments", line: "Sealed secrets. A deploy job waits for a person.", href: "/docs/ci#protect-deploys-with-environments" },
  { art: "tasks", title: "Tasks", line: "A plain tracker with labels, assignees and comments.", href: "/docs/tasks" },
  { art: "orgs", title: "Organizations", line: "Owner, admin and member roles. Invite by email.", href: "/docs/organizations" },
  { art: "cli", title: "refs CLI", line: "Pull requests, tasks and CI runs from the terminal.", href: "/docs/cli" },
  { art: "mcp", title: "MCP server", line: "Claude Code, Codex, OpenCode and any MCP client.", href: "/docs/connect-an-agent" },
] as const;

const CLIENTS = ["Claude Code", "Codex", "OpenCode", "Any MCP client"] as const;

function Stage({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`landing-stage rounded-sheet ${className}`}>{children}</div>;
}

const TILES = [
  { title: "See every agent at work.", line: "Each agent shows its person, its client and its branch.", scene: AgentLanes },
  { title: "Steer any decision.", line: "The agent answers with a decision that replaces the old one.", scene: ChallengeLoop },
  { title: "Branch from any step.", line: "Try a different path on a new branch, from any commit.", scene: BranchLoop },
  { title: "Approve before it runs.", line: "A tool request comes to your browser. Allow or deny it.", scene: ApproveLoop },
] as const;

function Hero() {
  return (
    <section className="relative isolate flex min-h-[calc(100svh-52px)] flex-col overflow-hidden">
      <div className="absolute inset-0 -z-10">
        <CodeGlobe glow className="landing-globe rise-in block size-full [--delay:250ms] [--rise:0px] [--rise-duration:1200ms]" />
      </div>
      <div className="mx-auto flex max-w-[1080px] flex-col items-center px-4 pt-20 pb-24 text-center md:px-8 md:pt-28">
        <h1 className="rise-in m-0 text-[clamp(3rem,10vw,6rem)] leading-[0.98] font-semibold tracking-[-0.04em] text-balance [--rise-duration:600ms] [--rise:16px]">
          Stop reading diffs.
          <br />
          <span className="text-muted">Start reading decisions.</span>
        </h1>
        <p className="rise-in m-0 mt-7 max-w-xl text-[clamp(1.125rem,2.2vw,1.5rem)] leading-snug text-muted text-pretty [--delay:110ms] [--rise:10px]">
          Your agents push thousands of lines. refs shows you the few choices that matter, so you can steer, branch or merge in minutes. Open source, and ready to deploy on your own Cloudflare account.
        </p>
        <div className="rise-in mt-9 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 [--delay:190ms] [--rise:10px]">
          <LinkButton variant="primary" size="lg" href="/signup" className="min-w-[11rem] justify-center">Try hosted refs</LinkButton>
          <a href="#deploy" className="inline-flex items-center gap-1.5 text-callout font-medium text-accent-text transition-colors duration-150 hover:text-accent-hover">
            Deploy your own <ArrowRightIcon size={14} />
          </a>
        </div>
        <ul aria-label="Works with" className="rise-in m-0 mt-10 flex list-none flex-wrap items-center justify-center gap-2 p-0 [--delay:260ms] [--rise:6px]">
          {CLIENTS.map((client) => (
            <li key={client} className="material-chrome rounded-full px-3 py-1 font-mono text-xs text-muted shadow-[inset_0_0_0_1px_var(--hairline)]">{client}</li>
          ))}
        </ul>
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
        <div className="ml-auto flex items-center gap-2">
          <LinkButton variant="ghost" href="/docs">Docs</LinkButton>
          <LinkButton variant="ghost" shape="square" href={GITHUB} aria-label="View refs on GitHub" icon={<GithubIcon />} />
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

      <main className="landing-rails">
        <Hero />

        <section id="reasoning" className="landing-band scroll-mt-20">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-40">
            <Statement title="Only the decisions that matter." line="Most commits decide nothing. An agent records a choice only when you could choose differently and it is expensive to undo. refs folds them into one short list." />
            <Stage className="scroll-reveal p-4 sm:p-8 lg:p-12">
              <DecisionFold />
            </Stage>
          </div>
        </section>

        <section id="agents" className="landing-band scroll-mt-20 bg-rail">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-40">
            <Statement title={<>Agents do the work.<br />You make the decisions.</>} />
            <ul className="landing-cells scroll-reveal m-0 list-none grid-cols-1 p-0 md:grid-cols-2">
              {TILES.map(({ title, line, scene: Scene }) => (
                <li key={title} className="flex min-w-0 flex-col gap-5 p-5 sm:p-8">
                  <span className="flex flex-col gap-1">
                    <h3 className="m-0 text-heading leading-tight font-semibold tracking-[-0.02em]">{title}</h3>
                    <span className="text-compact text-muted">{line}</span>
                  </span>
                  <Stage className="mt-auto p-4 sm:p-6">
                    <Scene />
                  </Stage>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="hosted-agents" className="landing-band scroll-mt-20">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-40">
            <Statement title="Agents on call." line="Six agents come built in, and you can build your own. Mention one on a pull request, and it answers in one short comment." />
            <Stage className="scroll-reveal p-4 sm:p-8 lg:p-12">
              <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] [&>*]:min-w-0">
                <MentionLoop />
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
            </Stage>
            <ul className="landing-cells scroll-reveal m-0 mt-4 list-none grid-cols-1 p-0 md:mt-5 lg:grid-cols-3">
              <li className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
                <span className="flex flex-col gap-1">
                  <h3 className="m-0 text-headline font-semibold">Build your own agent.</h3>
                  <span className="text-compact text-muted">Give it a handle and instructions, for one repository or for every repository in your organization.</span>
                </span>
                <Stage className={`${artFrame} mt-auto h-44`}><BuildAgentArt /></Stage>
              </li>
              <li className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
                <span className="flex flex-col gap-1">
                  <h3 className="m-0 text-headline font-semibold">Bring your own keys.</h3>
                  <span className="text-compact text-muted">Agents run on Workers AI by default. Add an Anthropic, OpenAI or OpenRouter key to use your model. refs stores it encrypted.</span>
                </span>
                <Stage className={`${artFrame} mt-auto h-44`}><KeysArt /></Stage>
              </li>
              <li className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
                <span className="flex flex-col gap-1">
                  <h3 className="m-0 text-headline font-semibold">Run one in CI.</h3>
                  <span className="text-compact text-muted">Add an agent job to your pipeline, and it reviews each pull request.</span>
                </span>
                <div className="mt-auto">
                  <Command parts={CI_AGENT} label="Copy CI agent job" lines prompt={false} />
                </div>
              </li>
            </ul>
          </div>
        </section>

        <section id="merge" className="landing-band scroll-mt-20 bg-rail">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-40">
            <Statement title="Merge once. Every agent knows." />
            <Stage className="scroll-reveal p-4 sm:p-8 lg:p-12">
              <MergeNotify />
            </Stage>
          </div>
        </section>

        <section id="platform" className="landing-band scroll-mt-20">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-40">
            <Statement title="Everything around the code." line="Hosting, CI, tasks and teams, in the same place as your agents." />
            <ul className="landing-cells scroll-reveal m-0 list-none grid-cols-1 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {PLATFORM.map(({ art, title, line, href }) => {
                const Art = PLATFORM_ART[art];
                return (
                  <li key={title}>
                    <a href={href} className="group flex h-full flex-col gap-4 p-4 transition-colors duration-150 hover:bg-hover">
                      <Stage className={artFrame}>
                        <Art />
                      </Stage>
                      <span className="flex flex-col gap-1 px-1 pb-1">
                        <span className="flex items-center gap-1 text-callout font-medium">
                          {title}
                          <CaretRightIcon size={14} className="text-faint transition-[color,translate] duration-150 group-hover:translate-x-0.5 group-hover:text-ink" />
                        </span>
                        <span className="text-compact text-muted text-pretty">{line}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section id="deploy" className="landing-band scroll-mt-12 bg-rail">
          <div className="mx-auto grid max-w-[1080px] items-center gap-14 px-4 py-28 md:px-8 md:py-40 lg:grid-cols-2 lg:gap-20 [&>*]:min-w-0">
            <div className="scroll-reveal flex flex-col items-start gap-6">
              <h2 className="m-0 text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-balance">Yours to run.</h2>
              <p className="m-0 max-w-md text-[clamp(1.125rem,2vw,1.375rem)] leading-snug text-muted text-pretty">Open source. Three commands put refs on your own Cloudflare account. Your code and its decisions stay with you.</p>
              <div className="mt-4 flex w-full max-w-md flex-col gap-3">
                <Command parts={DEPLOY} label="Copy deploy commands" lines />
                <LinkButton variant="secondary" href={SOURCE} className="self-start">View the source</LinkButton>
              </div>
            </div>
            <Stage className="scroll-reveal p-6 sm:p-10">
              <div className="rounded-panel bg-ground p-6 shadow-card">
                <PushRoute />
                <p className="m-0 mt-6 pt-5 text-compact text-muted shadow-[inset_0_1px_0_var(--hairline)]">
                  Also on Cloudflare: {STACK.join(", ")}.
                </p>
              </div>
            </Stage>
          </div>
        </section>

        <section id="start" className="landing-band scroll-mt-20">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-40">
            <Stage className="scroll-reveal px-6 pt-14 pb-40 text-center sm:px-12 md:pt-20 md:pb-56">
              <div aria-hidden="true" className="landing-art" style={{ "--art": `url(${mergeLines})` } as React.CSSProperties} />
              <h2 className="m-0 mx-auto max-w-3xl text-[clamp(2.25rem,5.5vw,4rem)] leading-[1.05] font-semibold tracking-[-0.04em] text-balance">
                Let agents write the code. Keep the decisions.
              </h2>
              <div className="mx-auto mt-12 grid max-w-lg grid-cols-1 gap-6 text-left">
                <div className="flex flex-col gap-2">
                  <span className="caption text-muted">Claude Code, OpenCode</span>
                  <Command parts={INSTALL_PARTS} label="Copy install command" />
                </div>
                <div className="flex flex-col gap-2">
                  <span className="caption text-muted">Codex, any MCP client</span>
                  <Command parts={[MCP]} label="Copy MCP URL" prompt={false} />
                </div>
              </div>
              <LinkButton variant="ghost" href="/signup" className="mt-8">Not sure yet? Try it at useref.dev</LinkButton>
            </Stage>
          </div>
        </section>

        <section id="docs" className="landing-band scroll-mt-20">
          <div className="mx-auto max-w-[1080px] px-4 py-28 md:px-8 md:py-32">
            <div className="scroll-reveal mb-8 flex flex-wrap items-end justify-between gap-4">
              <h2 className="m-0 text-[clamp(2rem,4.5vw,3rem)] leading-[1.05] font-semibold tracking-[-0.04em]">Read the docs.</h2>
              <a href="/docs" className="inline-flex items-center gap-1.5 text-callout font-medium text-accent-text transition-colors duration-150 hover:text-accent-hover">
                All docs <ArrowRightIcon size={14} />
              </a>
            </div>
            <ul className="landing-cells scroll-reveal m-0 list-none grid-cols-1 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {DOCS.map((doc) => (
                <li key={doc.href}>
                  <a href={doc.href} className="flex h-full flex-col gap-2 p-5 transition-colors duration-150 hover:bg-hover">
                    <span className="text-headline font-semibold">{doc.title}</span>
                    <span className="text-compact text-muted">{doc.line}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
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
          <a href={GITHUB} className="inline-flex items-center gap-1.5 transition-colors duration-150 hover:text-ink"><GithubIcon />GitHub</a>
          <a href="/signup" className="transition-colors duration-150 hover:text-ink">Hosted refs</a>
        </div>
      </footer>
    </div>
  );
}
