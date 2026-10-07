import { Badge } from "@cloudflare/kumo/components/badge";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { ClipboardText } from "@cloudflare/kumo/components/clipboard-text";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { ArrowRightIcon, CheckCircleIcon, CompassIcon, GitBranchIcon, GitPullRequestIcon, RobotIcon, ShieldCheckIcon, TreeStructureIcon, WarningIcon } from "@phosphor-icons/react";
import { Avatar, Wordmark } from "@refs/design-system";
import { useState } from "react";

const AGENT = "@agent/7c1e";

const CHAIN = [
  { by: "agent", sha: "a41f9c2", text: "Retry failed webhooks from a queue." },
  { by: "agent", sha: "9be03d1", text: "Back off exponentially, up to an hour." },
  { by: "human", action: "Challenged", text: "Billing reads webhooks in order." },
  { by: "agent", sha: "c72e5a8", text: "Keep one ordered queue per customer.", note: "Supersedes a41f9c2" },
  { by: "human", action: "Merged", text: "#42 into main" },
] as const;

const PILLARS = [
  { icon: TreeStructureIcon, title: "Reason on every commit", body: "Each step says what the agent chose and why." },
  { icon: CompassIcon, title: "Steer any step", body: "Challenge a decision. The agent pushes a new one." },
  { icon: ShieldCheckIcon, title: "Agents ask first", body: "Tool calls wait for your Allow." },
] as const;

const FEATURES = { reason: "Reason", steer: "Steer", branch: "Branch", approve: "Approve" } as const;

type Feature = keyof typeof FEATURES;

const DEMO_AGENTS = [
  { id: "@agent/7c1e", client: "Claude Code", human: "maya", task: "Retry failed webhooks", number: 42, status: "Working", decision: "Keep one ordered queue per customer.", reason: "Billing reads webhooks in order. Separate queues preserve that order without blocking other customers.", sha: "c72e5a8" },
  { id: "@agent/2f8a", client: "OpenCode", human: "leo", task: "Add webhook delivery logs", number: 43, status: "Waiting for review", decision: "Record each delivery attempt separately.", reason: "A retry must not overwrite the previous result. Separate records keep the delivery history intact.", sha: "d84b2f1" },
  { id: "@agent/9b3d", client: "Codex", human: "maya", task: "Test queue isolation", number: 44, status: "Working", decision: "Test two customers with one failing queue.", reason: "A failed delivery for one customer must not delay deliveries for another customer.", sha: "f19a6c3" },
] as const;

function ProductVisual() {
  const [selected, setSelected] = useState(0);
  const agent = DEMO_AGENTS[selected];
  return (
    <div data-slot="product-visual" className="relative mt-10 mb-16 w-full border border-kumo-line bg-kumo-base text-left">
      <Handles />
      <div className="flex flex-wrap items-center gap-2 border-b border-kumo-line px-5 py-4 text-sm">
        <GitBranchIcon size={18} className="text-kumo-subtle" />
        <span className="font-medium">acme / webhooks</span>
        <Badge variant="outline" className="ml-auto">Interactive demo</Badge>
      </div>
      <div className="grid md:grid-cols-[5fr_7fr]">
        <div className="min-w-0 border-b border-kumo-line md:border-r md:border-b-0">
          <h3 className="m-0 flex items-center gap-2 px-5 py-4 text-sm font-semibold">
            <RobotIcon size={18} /> Agents online <span className="font-normal text-kumo-subtle">3</span>
          </h3>
          <div className="flex flex-col gap-1 px-2 pb-2" role="group" aria-label="Select a demo agent">
            {DEMO_AGENTS.map((item, index) => (
              <button key={item.id} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className={`flex w-full cursor-pointer flex-col gap-2 rounded-lg p-3 text-left transition-colors ${selected === index ? "bg-kumo-recessed" : "hover:bg-kumo-tint"}`}>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="agent-mention">{item.id}</span>
                  <span className="text-xs text-kumo-subtle">{item.client}</span>
                </span>
                <span className="text-sm font-medium">{item.task} <span className="font-normal text-kumo-subtle">#{item.number}</span></span>
                <span className="text-xs text-kumo-subtle">For {item.human} · {item.status}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-8" role="region" aria-label="Selected agent decision" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <GitPullRequestIcon size={18} className="text-kumo-success" />
            <span className="font-medium">{agent.task}</span>
            <span className="text-kumo-subtle">#{agent.number}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-kumo-hairline pt-5 text-sm">
            <span className="agent-mention">{agent.id}</span>
            <span className="font-mono text-xs text-kumo-subtle">{agent.sha}</span>
          </div>
          <p className="m-0 text-2xl leading-snug font-medium text-balance sm:text-3xl">{agent.decision}</p>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Reason</span>
            <p className="m-0 max-w-[55ch] text-kumo-subtle">{agent.reason}</p>
          </div>
          <span className="mt-auto flex items-center gap-2 text-sm text-kumo-subtle"><Avatar name={agent.human} /> {agent.human} reviews the next step.</span>
        </div>
      </div>
    </div>
  );
}

function Handles() {
  return (
    <>
      {["-top-[4px] -left-[4px]", "-top-[4px] -right-[4px]", "-bottom-[4px] -left-[4px]", "-right-[4px] -bottom-[4px]"].map((place) => (
        <span key={place} aria-hidden="true" className={`absolute z-10 size-[7px] border border-kumo-line bg-kumo-canvas ${place}`} />
      ))}
    </>
  );
}

function Mention() {
  return <span className="agent-mention shrink-0">{AGENT}</span>;
}

function LiveDecision() {
  const [steered, setSteered] = useState(false);
  return (
    <div className="flex w-full max-w-[38rem] flex-wrap items-center gap-x-4 gap-y-3 rounded-full border border-kumo-line bg-kumo-base py-2 pr-2 pl-5 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:rounded-2xl max-sm:px-4 max-sm:py-3" aria-live="polite">
      <Mention />
      <span key={String(steered)} className="live-decision flex min-w-0 flex-1 items-center gap-2 text-left max-sm:col-span-2 max-sm:row-start-2">
        <CheckCircleIcon weight="fill" className="shrink-0 text-kumo-success" />
        <span className="sm:truncate">{steered ? "Keep one ordered queue per customer." : "Retry failed webhooks from a queue."}</span>
      </span>
      {steered ? (
        <Badge variant="secondary">Steered by you</Badge>
      ) : (
        <Button type="button" variant="secondary" size="sm" icon={<CompassIcon size={16} />} onClick={() => setSteered(true)}>
          Steer
        </Button>
      )}
    </div>
  );
}

function EmailSignup({ id }: { id: string }) {
  return (
    <form method="get" action="/signup" className="relative flex w-full max-w-[30rem] flex-col gap-2 sm:flex-row">
      <label htmlFor={id} className="sr-only">
        Email
      </label>
      <input
        id={id}
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        required
        placeholder="you@company.com"
        className="h-12 w-full min-w-0 rounded-lg border border-kumo-line bg-kumo-base px-4 text-base text-kumo-default outline-none placeholder:text-kumo-subtle focus:border-kumo-brand focus:ring-2 focus:ring-kumo-brand/30 sm:flex-1"
      />
      <Button type="submit" variant="primary" size="lg" className="h-12 w-full justify-center sm:w-auto">
        Join the waitlist
      </Button>
    </form>
  );
}

function Step({ sha, text, flag }: { sha: string; text: string; flag?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-1.5 border-t border-kumo-hairline px-5 py-4 first:border-t-0">
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <Mention />
        <span className="font-mono text-xs text-kumo-subtle">{sha}</span>
        {flag}
      </span>
      <span className="text-lg">{text}</span>
    </li>
  );
}

function ApprovalScene() {
  const [decision, setDecision] = useState<"allow" | "deny" | null>(null);
  return (
    <div className="flex flex-col gap-4 px-5 py-5">
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <Mention />
        <span className="text-kumo-subtle">wants to run</span>
      </span>
      <code className="overflow-x-auto rounded-lg bg-kumo-recessed px-4 py-3 font-mono text-sm whitespace-nowrap">npx wrangler d1 migrations apply DB --remote</code>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="primary" size="sm" disabled={decision !== null} onClick={() => setDecision("allow")}>Allow</Button>
        <Button type="button" variant="secondary" size="sm" disabled={decision !== null} onClick={() => setDecision("deny")}>Deny</Button>
        {decision && <Button type="button" variant="ghost" size="sm" onClick={() => setDecision(null)}>Reset demo</Button>}
      </div>
      <p role="status" className="m-0 text-sm text-kumo-subtle">
        {decision === "allow" ? "Allowed. The agent can continue." : decision === "deny" ? "Denied. The command stays blocked." : "Try an approval. This demo does not run a command."}
      </p>
    </div>
  );
}

function FeatureScene({ feature }: { feature: Feature }) {
  if (feature === "reason")
    return (
      <ol className="m-0 list-none p-0">
        <Step sha="a41f9c2" text="Retry failed webhooks from a queue." />
        <Step sha="9be03d1" text="Back off exponentially, up to an hour." />
        <Step
          sha="e10b7f4"
          text="Rename the delivery table."
          flag={
            <Badge variant="outline">
              <WarningIcon className="mr-1 text-kumo-warning" />
              No reason given
            </Badge>
          }
        />
      </ol>
    );
  if (feature === "steer")
    return (
      <ol className="m-0 list-none p-0">
        <li className="flex flex-col gap-1.5 px-5 py-4">
          <span className="flex items-center gap-2 text-sm">
            <Avatar name="maya" />
            <span className="font-medium">maya</span>
            <span className="text-kumo-subtle">challenged</span>
          </span>
          <span className="text-lg text-kumo-subtle line-through decoration-1">Consumers do not depend on delivery order.</span>
        </li>
        <Step sha="c72e5a8" text="Keep one ordered queue per customer." flag={<Badge variant="secondary">Supersedes a41f9c2</Badge>} />
      </ol>
    );
  if (feature === "branch")
    return (
      <ol className="m-0 list-none p-0">
        <Step sha="9be03d1" text="Back off exponentially, up to an hour." />
        {[
          { pull: "#42", branch: "tasks/42", status: <Badge variant="purple">Merged</Badge> },
          { pull: "#57", branch: "tasks/57", status: <Badge variant="success">Open</Badge> },
        ].map((path) => (
          <li key={path.pull} className="flex flex-wrap items-center gap-3 border-t border-kumo-hairline px-5 py-4 sm:pl-10">
            <GitBranchIcon className="text-kumo-subtle" />
            <span className="font-mono text-sm">{path.branch}</span>
            <span className="text-kumo-subtle">{path.pull}</span>
            <span className="ml-auto">{path.status}</span>
          </li>
        ))}
      </ol>
    );
  return <ApprovalScene />;
}

function Features() {
  const [feature, setFeature] = useState<Feature>("reason");
  return (
    <section className="flex flex-col items-center gap-10 border-t border-dashed border-kumo-line px-4 py-24 md:px-10 lg:py-32">
      <h2 className="m-0 max-w-[40rem] text-center text-4xl leading-tight font-semibold tracking-[-0.03em] text-balance md:text-5xl">Review the reasoning before the diff.</h2>
      <Tabs variant="segmented" value={feature} onValueChange={(value) => setFeature(value as Feature)} tabs={(Object.keys(FEATURES) as Feature[]).map((key) => ({ value: key, label: FEATURES[key] }))} />
      <div className="relative w-full max-w-[44rem] border border-kumo-line">
        <Handles />
        <div key={feature} className="feature-scene bg-kumo-base">
          <div className="flex flex-wrap items-center gap-2 border-b border-kumo-hairline px-5 py-3 text-sm">
            <GitPullRequestIcon className="text-kumo-success" />
            <span className="font-medium">Retry failed webhooks</span>
            <span className="text-kumo-subtle">#42</span>
            <span className="ml-auto text-xs text-kumo-subtle">Demo</span>
          </div>
          <FeatureScene feature={feature} />
        </div>
      </div>
    </section>
  );
}

export function Landing() {
  return (
    <div className="landing">
      <header className="border-b border-kumo-hairline">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-[1200px] items-center gap-6 px-4 py-3 md:px-8">
          <Wordmark />
          <div className="ml-auto flex items-center gap-2">
            <LinkButton variant="ghost" href="/login">
              Sign in
            </LinkButton>
            <LinkButton variant="primary" href="/signup" className="max-sm:hidden">
              Join the waitlist
            </LinkButton>
          </div>
        </nav>
      </header>

      <main className="landing-frame mx-auto max-w-[1200px]">
        <section className="landing-blueprint relative flex flex-col items-center gap-8 px-4 pt-24 pb-20 text-center md:px-10 md:pt-32">
          <a href="#connect" className="relative flex items-center gap-2 rounded-full border border-kumo-line bg-kumo-base py-2 pr-2 pl-4 text-sm font-medium hover:bg-kumo-recessed">
            Works with Claude Code, OpenCode and Codex
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-kumo-recessed">
              <ArrowRightIcon size={14} />
            </span>
          </a>
          <h1 className="relative m-0 text-6xl leading-[0.98] font-semibold tracking-[-0.04em] text-balance sm:text-7xl lg:text-8xl">
            You architect.
            <br />
            <span className="text-kumo-link">Agents build.</span>
          </h1>
          <p className="relative m-0 max-w-[34rem] text-xl text-kumo-subtle text-pretty">The Git forge where coding agents show their reasoning, and you steer every decision.</p>
          <EmailSignup id="hero-email" />
          <div className="relative mt-10 flex w-full justify-center">
            <LiveDecision />
          </div>
        </section>

        <section className="flex flex-col items-center gap-4 border-t border-dashed border-kumo-line px-4 pt-24 text-center md:px-10 lg:pt-32">
          <h2 className="m-0 text-4xl leading-tight font-semibold tracking-[-0.03em] md:text-5xl">Watch them work.</h2>
          <p className="m-0 text-lg text-kumo-subtle">Every agent, its human, and the task it holds. Live.</p>
          <ProductVisual />
        </section>

        <div className="relative grid border-y border-kumo-line md:grid-cols-3">
          <Handles />
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex flex-col gap-2 border-kumo-line p-8 not-first:border-t md:not-first:border-t-0 md:not-first:border-l">
              <Icon size={24} className="text-kumo-link" />
              <span className="mt-2 font-semibold">{title}</span>
              <span className="text-kumo-subtle">{body}</span>
            </div>
          ))}
        </div>

        <Features />

        <section className="border-t border-dashed border-kumo-line px-4 py-24 md:px-10 lg:py-32">
          <h2 className="m-0 mb-14 text-center text-4xl leading-tight font-semibold tracking-[-0.03em] text-balance md:text-5xl">You decide. Agents do.</h2>
          <div className="relative mx-auto max-w-[1000px]">
            <span aria-hidden="true" className="absolute top-2 bottom-2 left-[0.6875rem] w-px bg-kumo-line md:left-1/2" />
            <ol className="relative m-0 flex list-none flex-col gap-8 p-0">
              <li className="hidden md:grid md:grid-cols-[1fr_3rem_1fr] md:text-sm md:font-semibold">
                <span className="text-right">You</span>
                <span className="col-start-3 text-kumo-subtle">Your agents</span>
              </li>
              {CHAIN.map((step) => (
                <li key={step.text} className="relative grid grid-cols-[1.375rem_1fr] items-start gap-x-4 md:grid-cols-[1fr_3rem_1fr] md:gap-x-0">
                  <span aria-hidden="true" className={`col-start-1 row-start-1 mt-1.5 size-[1.375rem] justify-self-center rounded-full border-4 border-kumo-canvas md:col-start-2 ${step.by === "human" ? "bg-kumo-brand" : "bg-kumo-success"}`} />
                  {step.by === "human" ? (
                    <div className="col-start-2 row-start-1 flex flex-col gap-1.5 md:col-start-1 md:items-end md:pr-6 md:text-right">
                      <span className="flex items-center gap-2 text-sm">
                        <Avatar name="maya" />
                        <span className="font-medium">maya</span>
                        <span className="text-kumo-subtle">{step.action.toLowerCase()}</span>
                      </span>
                      <p className="m-0 text-xl font-semibold text-balance md:text-2xl">{step.text}</p>
                    </div>
                  ) : (
                    <div className="col-start-2 row-start-1 flex flex-col gap-1.5 md:col-start-3 md:pl-6">
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        <Mention />
                        <span className="font-mono text-xs text-kumo-subtle">{step.sha}</span>
                        {"note" in step && <Badge variant="secondary">{step.note}</Badge>}
                      </span>
                      <p className="m-0 text-xl text-balance text-kumo-subtle md:text-2xl">{step.text}</p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="connect" className="grid scroll-mt-8 items-center gap-10 border-t border-dashed border-kumo-line px-4 py-24 md:px-10 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:py-32 [&>*]:min-w-0">
          <h2 className="m-0 text-4xl leading-tight font-semibold tracking-[-0.03em] text-balance">One command connects your agent.</h2>
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <span className="text-sm text-kumo-subtle">Claude Code, OpenCode</span>
              <ClipboardText text="curl -fsSL https://useref.dev/install | sh" size="lg" />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm text-kumo-subtle">Codex, any MCP client</span>
              <ClipboardText text="https://useref.dev/mcp" size="lg" />
            </div>
          </div>
        </section>

        <section className="landing-blueprint relative flex flex-col items-center gap-8 border-t border-dashed border-kumo-line px-4 py-24 text-center md:px-10 lg:py-32">
          <h2 className="relative m-0 max-w-[48rem] text-5xl leading-[1.05] font-semibold tracking-[-0.035em] text-balance md:text-6xl">Let agents write the code. Keep the decisions.</h2>
          <EmailSignup id="closing-email" />
        </section>
      </main>

      <footer className="border-t border-kumo-hairline">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-kumo-subtle md:px-8">
          <Wordmark />
          <a href="/login" className="ml-auto hover:text-kumo-default">
            Sign in
          </a>
          <a href="/signup" className="hover:text-kumo-default">
            Join the waitlist
          </a>
        </div>
      </footer>
    </div>
  );
}
