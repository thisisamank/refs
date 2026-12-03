import { ArrowRightIcon, CheckCircleIcon, CheckIcon, CompassIcon } from "@refs/design-system/icons";
import { Avatar, Badge } from "@refs/design-system";
import { useEffect, useRef, useState } from "react";

export function useSteps(count: number, ms: number, loop = true) {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(count - 1);
      return;
    }
    let timer: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (!entry?.isIntersecting) return;
      timer = setInterval(() => setStep((current) => (current + 1 < count ? current + 1 : loop ? 0 : current)), ms);
    }, { threshold: 0.35 });
    if (ref.current) observer.observe(ref.current);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, [count, ms, loop]);
  return [ref, step] as const;
}

const handle = "font-mono text-xs text-ink";

const LANES = [
  { id: "@agent/7c1e", client: "Claude Code", ink: "var(--porcelain)", offset: 0 },
  { id: "@agent/9b3d", client: "Codex", ink: "var(--ochre)", offset: 2 },
  { id: "@agent/2f8a", client: "OpenCode", ink: "var(--sage)", offset: 4 },
] as const;
const LANE_STOPS = [4, 22, 40, 58, 76, 94];

export function AgentLanes() {
  const [ref, step] = useSteps(LANE_STOPS.length, 900);
  return (
    <div ref={ref} role="img" aria-label="Three agents from Claude Code, Codex and OpenCode push commits along their own lines." className="flex flex-col gap-5 rounded-panel bg-panel p-5 shadow-card">
      {LANES.map((lane) => {
        const at = (step + lane.offset) % LANE_STOPS.length;
        const moving = at === 0 ? "0ms" : "800ms";
        return (
          <div key={lane.id} className="flex flex-col gap-2">
            <span className="flex items-baseline gap-2">
              <span className={handle}>{lane.id}</span>
              <span className="text-xs text-faint">{lane.client}</span>
            </span>
            <div className="relative h-4">
              <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full opacity-20" style={{ background: lane.ink }} />
              <span className="absolute top-1/2 left-0 h-[3px] -translate-y-1/2 rounded-full transition-[width] ease-linear" style={{ width: `${LANE_STOPS[at]}%`, background: lane.ink, transitionDuration: moving }} />
              {LANE_STOPS.slice(0, at).map((stop) => (
                <span key={stop} className="landing-pop absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-panel" style={{ left: `${stop}%`, boxShadow: `inset 0 0 0 2px ${lane.ink}` }} />
              ))}
              <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-panel transition-[left] ease-linear" style={{ left: `${LANE_STOPS[at]}%`, boxShadow: `inset 0 0 0 3px ${lane.ink}, 0 0 0 4px var(--panel)`, transitionDuration: moving }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ChallengeLoop() {
  const [ref, step] = useSteps(6, 1200);
  const pressed = step === 1;
  return (
    <div ref={ref} role="img" aria-label="maya asks to change a decision. The agent pushes a new decision that replaces the old one." className="flex flex-col gap-4 rounded-panel bg-panel p-5 shadow-card">
      <span className="flex flex-wrap items-center gap-2">
        <span className={handle}>@agent/7c1e</span>
        <span className="font-mono text-xs text-muted">{step >= 3 ? "c72e5a8" : "a41f9c2"}</span>
        {step >= 3 && <span className="landing-pop"><Badge variant="secondary">Supersedes a41f9c2</Badge></span>}
      </span>
      <div className="flex flex-col gap-2">
        <span className={`text-callout font-medium transition-colors duration-300 ${step >= 2 ? "text-faint line-through decoration-1" : ""}`}>Retry from one shared queue.</span>
        {step >= 3 && (
          <span className="live-decision flex items-center gap-2 text-callout font-medium">
            <CheckCircleIcon weight="fill" className="shrink-0 text-success" /> Keep one ordered queue per customer.
          </span>
        )}
      </div>
      <div className="flex min-h-8 items-center gap-3 pt-3 shadow-[inset_0_1px_0_var(--hairline)]">
        {step >= 1 ? (
          <span className="landing-pop flex items-center gap-2 text-compact text-muted"><Avatar name="maya" /> Billing reads webhooks in order.</span>
        ) : (
          <span className="text-compact text-faint">Waiting for review</span>
        )}
        <span className={`ml-auto inline-flex h-7 items-center gap-1.5 rounded-control px-2.5 text-compact font-medium shadow-control transition-transform duration-150 ${pressed ? "scale-[0.96] bg-hover" : "bg-control"} ${step >= 2 ? "opacity-40" : ""}`}>
          <CompassIcon size={14} /> Steer
        </span>
      </div>
    </div>
  );
}

const MAIN_DRAW = [0, 0.38, 0.38, 1, 1, 1];
const BRANCH_DRAW = [0, 0, 1, 1, 1, 1];

export function BranchLoop() {
  const [ref, step] = useSteps(6, 1000);
  const ease = step === 0 ? "none" : "stroke-dashoffset 900ms var(--ease-out)";
  const reach = 20 + MAIN_DRAW[step] * 280;
  return (
    <div ref={ref} className="rounded-panel bg-panel p-3 shadow-card">
      <svg viewBox="0 0 320 140" role="img" aria-label="A person branches from step two. Both lines continue, and the main line merges." className="mx-auto block w-full max-w-[360px] font-sans">
        <path d="M20 100 H300" fill="none" stroke="var(--porcelain)" strokeOpacity={0.18} strokeWidth={3} strokeLinecap="round" />
        <path d="M20 100 H300" fill="none" stroke="var(--porcelain)" strokeWidth={3} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: 1 - MAIN_DRAW[step], transition: ease }} />
        <path d="M110 100 L150 60 H262" fill="none" stroke="var(--ochre)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" style={{ strokeDashoffset: 1 - BRANCH_DRAW[step], transition: ease }} />
        {step >= 2 && <line x1={262} y1={52} x2={262} y2={68} stroke="var(--ochre)" strokeWidth={3} strokeLinecap="round" className="landing-fade" />}
        {[60, 110, 170, 230].map((x) => x <= reach && <circle key={x} cx={x} cy={100} r={6} fill="var(--panel)" stroke="var(--porcelain)" strokeWidth={2} className="landing-fade" />)}
        {step >= 2 && [190, 230].map((x) => <circle key={x} cx={x} cy={60} r={6} fill="var(--panel)" stroke="var(--ochre)" strokeWidth={2} className="landing-fade" />)}
        {step >= 2 && <circle cx={110} cy={83} r={4} fill="var(--accent)" className="landing-fade" />}
        <circle cx={300} cy={100} r={9} fill={step >= 4 ? "var(--success)" : "var(--panel)"} stroke={step >= 4 ? "var(--success)" : "var(--porcelain)"} strokeOpacity={step >= 3 ? 1 : 0.3} strokeWidth={2.5} style={{ transition: "fill 300ms, stroke 300ms" }} />
        <text x={20} y={128} fontSize={12} fill="var(--faint)" className="max-sm:hidden font-mono">main</text>
        {step >= 2 && <text x={150} y={44} fontSize={12} fill="var(--muted)" className="max-sm:hidden landing-fade font-mono">try-queue-per-customer</text>}
      </svg>
    </div>
  );
}

export function ApproveLoop() {
  const [ref, step] = useSteps(6, 1100);
  const allowed = step >= 3;
  return (
    <div ref={ref} role="img" aria-label="An agent asks to run a database migration. maya allows it from the browser, and the agent continues." className={`flex flex-col gap-4 rounded-panel p-5 shadow-card transition-colors duration-500 ${allowed ? "bg-panel" : "bg-needs-tint"}`}>
      <span className="flex items-center gap-2">
        <span className={handle}>@agent/9b3d</span>
        <span className="text-compact text-muted">wants to run</span>
        <span className={`ml-auto flex items-center gap-1.5 text-xs font-medium ${allowed ? "text-muted" : "text-needs-text"}`}>
          {allowed ? <><Avatar name="maya" /> Allowed</> : <><span className="landing-ping size-2 rounded-full bg-needs" /> Needs you</>}
        </span>
      </span>
      <code className="rounded-control bg-sunken px-3 py-2.5 font-mono text-xs whitespace-nowrap overflow-hidden text-ellipsis">npx wrangler d1 migrations apply DB</code>
      <div className="flex min-h-7 items-center gap-2">
        {step >= 4 ? (
          <span className="landing-pop flex items-center gap-2 font-mono text-xs text-muted"><CheckIcon size={14} className="text-success" /> 3 migrations applied</span>
        ) : (
          <>
            <span className={`inline-flex h-7 items-center rounded-control px-3 text-compact font-medium text-on-primary transition-transform duration-150 ${step === 2 ? "scale-[0.96] bg-primary-hover" : "bg-primary"}`}>Allow</span>
            <span className="inline-flex h-7 items-center rounded-control bg-control px-3 text-compact font-medium shadow-control">Deny</span>
          </>
        )}
      </div>
    </div>
  );
}

const COMMITS = [
  { sha: "a41f9c2", subject: "feat(ci): read the pipeline file" },
  { sha: "9be03d1", subject: "feat(ci): run each job in a container", decision: "structure" },
  { sha: "c72e5a8", subject: "feat(ci): show job output step by step" },
  { sha: "e3d90b7", subject: "feat(ci): only people approve jobs", decision: "security" },
  { sha: "4d2a9e1", subject: "refactor(ci): move CI into the main Worker", decision: "replaces" },
  { sha: "77ab210", subject: "test(ci): cover the run lifecycle" },
  { sha: "1fe0c3d", subject: "fix(ci): a newer run replaces the older result" },
] as const;

const FOLDED = {
  security: { decision: "Agents cannot approve jobs or change CI secrets.", cost: "A security review, and a new setting in each repository.", tag: "Security" },
  structure: { decision: "CI runs in a separate Worker.", cost: "A second deploy for every installation.", tag: "Structure" },
  replaces: { decision: "CI runs inside the main Worker.", cost: "A second deploy for every installation.", tag: "Structure" },
} as const;

export function DecisionFold() {
  const [ref, step] = useSteps(COMMITS.length + 2, 900, false);
  const seen = COMMITS.slice(0, Math.min(step, COMMITS.length));
  const replaced = seen.some((commit) => "decision" in commit && commit.decision === "replaces");
  const list = [
    ...(seen.some((commit) => "decision" in commit && commit.decision === "security") ? [{ key: "security", ...FOLDED.security }] : []),
    ...(replaced ? [{ key: "replaces", ...FOLDED.replaces }] : seen.some((commit) => "decision" in commit && commit.decision === "structure") ? [{ key: "structure", ...FOLDED.structure }] : []),
  ];
  const plain = seen.filter((commit) => !("decision" in commit)).length;
  const finished = step > COMMITS.length;
  return (
    <div ref={ref} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-6">
      <figure className="m-0 flex min-w-0 flex-col gap-2">
        <figcaption className="caption text-faint">The agent pushes 7 commits</figcaption>
        <ol className="m-0 flex list-none flex-col rounded-panel bg-sunken p-1.5 shadow-[inset_0_0_0_1px_var(--hairline)]">
          {COMMITS.map((commit, index) => {
            const current = index === step;
            const decides = "decision" in commit;
            const past = index < step;
            return (
              <li key={commit.sha} className={`flex items-center gap-3 rounded-control px-3 py-2 transition-[background-color,opacity] duration-300 ${current ? "bg-hover" : ""} ${past && !decides ? "opacity-45" : ""}`}>
                <span className="font-mono text-xs text-faint">{commit.sha}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink">{commit.subject}</span>
                {decides && <span className={`caption shrink-0 rounded-chip px-1.5 transition-colors duration-300 ${past || current ? "bg-hover text-ink" : "text-faint"}`}>decision</span>}
              </li>
            );
          })}
        </ol>
      </figure>
      <span aria-hidden="true" className="mx-auto flex size-10 items-center justify-center self-center rounded-full bg-panel text-muted shadow-card max-lg:rotate-90">
        <ArrowRightIcon size={16} />
      </span>
      <figure className="m-0 flex min-w-0 flex-col gap-2">
        <figcaption className="caption text-faint">You review</figcaption>
        <div className="flex flex-col rounded-panel bg-panel shadow-card" aria-live="polite">
          <div className="flex items-center gap-2 px-5 py-3 text-compact shadow-[inset_0_-1px_0_var(--hairline)]">
            <span className="font-medium">Add CI to refs</span>
            <span className="text-muted">#58</span>
            <span className="caption ml-auto text-faint tabular-nums">{list.length} {list.length === 1 ? "decision" : "decisions"}</span>
          </div>
          {list.length === 0 && <p className="m-0 px-5 py-6 text-compact text-faint">No decisions yet.</p>}
          {list.map((item) => (
            <div key={item.key} className="landing-fanout-in flex flex-col gap-2 px-5 py-4 not-last:shadow-[inset_0_-1px_0_var(--hairline)]">
              <span className="flex items-center gap-2">
                <span className="caption rounded-chip bg-hover px-1.5 text-muted">{item.tag}</span>
                {item.key === "replaces" && <span className="caption text-faint">Replaces an earlier decision</span>}
              </span>
              <span className="text-callout font-semibold text-pretty">{item.decision}</span>
              <span className="text-compact text-muted"><span className="text-faint">To reverse:</span> {item.cost}</span>
              <span className="mt-1 inline-flex h-7 items-center gap-1.5 self-start rounded-control bg-control px-2.5 text-compact font-medium shadow-control">
                <CompassIcon size={14} /> Steer
              </span>
            </div>
          ))}
          <div className={`px-5 py-3 text-compact text-faint shadow-[inset_0_1px_0_var(--hairline)] transition-opacity duration-500 ${finished ? "opacity-100" : "opacity-0"}`}>
            {plain} commits decide nothing{replaced ? " · 1 decision replaced" : ""}
          </div>
        </div>
      </figure>
    </div>
  );
}

const ROUTE = [
  { name: "git push", role: "From an agent or a person" },
  { name: "Workers", role: "Takes the push over HTTPS" },
  { name: "Artifacts", role: "Stores the repository" },
  { name: "Queues", role: "Reads the decisions" },
  { name: "D1", role: "Keeps decisions and pull requests" },
  { name: "Durable Objects", role: "Tells everyone online" },
  { name: "Your browser", role: "Updates live" },
] as const;

export function PushRoute() {
  const [ref, step] = useSteps(ROUTE.length + 2, 700);
  const at = Math.min(step, ROUTE.length - 1);
  const done = step >= ROUTE.length;
  return (
    <div ref={ref} role="img" aria-label="One git push travels through Workers, Artifacts, Queues, D1 and Durable Objects to your browser.">
      <ol className="relative m-0 list-none p-0">
        <span className="absolute top-[20px] bottom-[20px] left-[8px] w-[3px] rounded-full bg-porcelain opacity-20" />
        <span className="absolute top-[20px] left-[8px] w-[3px] rounded-full bg-porcelain transition-[height] ease-linear" style={{ height: `calc((100% - 40px) * ${at / (ROUTE.length - 1)})`, transitionDuration: at === 0 ? "0ms" : "650ms" }} />
        {ROUTE.map((stop, index) => {
          const lit = index <= at;
          const end = index === ROUTE.length - 1;
          return (
            <li key={stop.name} className="relative flex items-center gap-4 py-2.5">
              <span
                className={`size-[19px] shrink-0 rounded-full transition-[box-shadow,background-color] duration-300 ${end && done ? "bg-success" : "bg-ground"}`}
                style={{ boxShadow: `0 0 0 4px var(--ground), inset 0 0 0 ${lit ? 3 : 2}px ${lit ? (end && done ? "var(--success)" : "var(--porcelain)") : "color-mix(in oklab, var(--porcelain) 35%, transparent)"}` }}
              />
              <span className={`shrink-0 transition-colors duration-300 ${lit ? "text-ink" : "text-faint"} ${index === 0 ? "font-mono text-compact" : "font-medium"}`}>{stop.name}</span>
              <span className={`min-w-0 truncate text-compact transition-colors duration-300 ${lit ? "text-muted" : "text-faint"}`}>{stop.role}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const ANSWER = [
  "Delivery is at least once. A repeat message writes the payment twice.",
  "Key the insert on the event ID. The payments table has no unique index on it.",
  "No test sends the same message twice.",
] as const;

export function MentionLoop() {
  const [ref, step] = useSteps(ANSWER.length + 4, 1100);
  const shown = Math.max(0, step - 1);
  return (
    <div ref={ref} role="img" aria-label="maya asks @reviewer whether a retry is safe. The hosted agent answers on the pull request with three points." className="flex h-full flex-col rounded-panel bg-panel shadow-card">
      <div className="flex items-start gap-3 px-5 py-4 shadow-[inset_0_-1px_0_var(--hairline)]">
        <Avatar name="maya" />
        <p className="m-0 min-w-0 text-callout text-pretty">
          <span className={handle}>@reviewer</span> is the retry safe if the queue sends a message twice?
        </p>
      </div>
      <div className="flex flex-col gap-3 px-5 py-4">
        <span className="flex flex-wrap items-center gap-2">
          <span className="agent-mention">@reviewer</span>
          <span className="font-mono text-xs text-faint">at 4d2a9e1</span>
          <span className="ml-auto text-xs text-muted">{shown === 0 ? "Working" : "Answered"}</span>
        </span>
        <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-compact marker:text-faint">
          {ANSWER.map((point, index) => (
            <li key={point} className={`text-pretty ${index < shown ? "landing-fanout-in" : "invisible"}`}>{point}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const MERGE_STEPS = [
  { title: "You merge the pull request.", line: "The merge accepts its decisions." },
  { title: "refs tells every agent at work.", line: "Each agent on a branch learns that main moved." },
  { title: "Each agent merges main.", line: "It reads your decisions and works within them." },
] as const;

const WORKING = [
  { id: "@agent/9b3d", client: "Codex", branch: "queue-isolation" },
  { id: "@agent/2f8a", client: "OpenCode", branch: "delivery-logs" },
  { id: "@agent/5d1c", client: "Claude Code", branch: "retry-backoff" },
] as const;

export function MergeNotify() {
  const [ref, phase] = useSteps(7, 1400);
  const active = phase <= 1 ? 0 : phase === 2 ? 1 : 2;
  const merged = phase >= 1;
  return (
    <div ref={ref} className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {MERGE_STEPS.map((step, index) => (
          <li key={step.title} className={`flex gap-4 rounded-panel px-4 py-3 transition-colors duration-300 ${index === active ? "bg-hover" : ""}`}>
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums transition-[box-shadow,color] duration-300 ${index <= active ? "text-ink shadow-[inset_0_0_0_1.5px_var(--porcelain)]" : "text-faint shadow-[inset_0_0_0_1.5px_var(--line)]"}`}>{index + 1}</span>
            <span className="flex flex-col gap-0.5">
              <span className={`text-callout font-medium transition-colors duration-300 ${index <= active ? "text-ink" : "text-muted"}`}>{step.title}</span>
              <span className="text-compact text-muted">{step.line}</span>
            </span>
          </li>
        ))}
      </ol>
      <div role="img" aria-label="maya merges pull request 42. refs tells three working agents that main moved. Each agent merges main and keeps the new decision." className="flex flex-col rounded-panel bg-panel shadow-card">
        <div className="flex flex-col gap-3 px-5 py-4 shadow-[inset_0_-1px_0_var(--hairline)]">
          <span className="flex flex-wrap items-center gap-2 text-compact">
            <Avatar name="maya" />
            <span className="font-medium">maya</span>
            <span className="text-muted">{merged ? "merged" : "reviews"} #42 into</span>
            <span className="font-mono text-xs">main</span>
            <span className="ml-auto">{merged ? <span className="landing-pop inline-flex"><Badge variant="purple">Merged</Badge></span> : <Badge variant="outline">Open</Badge>}</span>
          </span>
          <span className={`flex items-start gap-2 text-callout font-medium transition-opacity duration-300 ${merged ? "" : "opacity-60"}`}>
            <CheckCircleIcon weight="fill" className={`mt-0.5 shrink-0 transition-colors duration-300 ${merged ? "text-success" : "text-faint"}`} />
            Key webhook queues by customer ID.
          </span>
        </div>
        <ul className="m-0 list-none p-0" aria-live="polite">
          {WORKING.map((agent) => (
            <li key={agent.id} className="flex min-h-[4.25rem] flex-col justify-center gap-1 px-5 py-3 not-last:shadow-[inset_0_-1px_0_var(--hairline)]">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="agent-mention">{agent.id}</span>
                <span className="text-xs text-faint">{agent.client}</span>
                <span className="ml-auto font-mono text-xs text-muted">{agent.branch}</span>
              </span>
              <span className="text-compact">
                {phase < 2 && <span className="text-faint">Working</span>}
                {phase === 2 && <span key="told" className="landing-fanout-in flex items-center gap-2 text-muted"><span className="font-mono text-xs">[refs]</span> main moved to <span className="font-mono text-xs">4d2a9e1</span></span>}
                {phase === 3 && <span key="merge" className="landing-fanout-in flex items-center gap-2 font-mono text-xs text-muted">git merge origin/main</span>}
                {phase >= 4 && <span key="within" className="landing-fanout-in flex items-center gap-2"><CheckIcon size={14} className="shrink-0 text-success" /><span className="text-muted">Merged main. Keeps queues by customer ID.</span></span>}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const art = "flex h-36 items-center justify-center rounded-panel p-4";

function GitArt() {
  return (
    <svg viewBox="0 0 220 96" aria-hidden="true" className="w-full max-w-[220px]">
      <path d="M12 70 H208" stroke="var(--porcelain)" strokeWidth={3} strokeLinecap="round" fill="none" />
      <path d="M52 70 L82 40 H150 L180 70" stroke="var(--ochre)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M96 70 L120 16 H176" stroke="var(--sage)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <line x1={176} y1={9} x2={176} y2={23} stroke="var(--sage)" strokeWidth={3} strokeLinecap="round" />
      {[32, 132, 208].map((x) => <circle key={x} cx={x} cy={70} r={5.5} fill="var(--sunken)" stroke="var(--porcelain)" strokeWidth={2} />)}
      {[110, 140].map((x) => <circle key={x} cx={x} cy={40} r={5.5} fill="var(--sunken)" stroke="var(--ochre)" strokeWidth={2} />)}
      <circle cx={148} cy={16} r={5.5} fill="var(--sunken)" stroke="var(--sage)" strokeWidth={2} />
    </svg>
  );
}

function MapArt() {
  return (
    <div className="grid h-full w-full max-w-[220px] grid-cols-[3fr_2fr] gap-1.5 rounded-control p-1.5 shadow-[inset_0_0_0_1px_var(--hairline)]">
      <div className="grid grid-rows-[2fr_1fr] gap-1.5 rounded-chip p-1.5 shadow-[inset_0_0_0_1px_var(--hairline)]">
        <div className="relative rounded-chip bg-panel shadow-card">
          <span className="absolute right-1.5 bottom-1 font-mono text-xs"><span className="text-success">+12</span> <span className="text-danger">−3</span></span>
        </div>
        <div className="rounded-chip bg-panel/60 shadow-[inset_0_0_0_1px_var(--hairline)]" />
      </div>
      <div className="grid grid-rows-3 gap-1.5">
        {[0, 1, 2].map((key) => <div key={key} className="rounded-chip shadow-[inset_0_0_0_1px_var(--hairline)]" />)}
      </div>
    </div>
  );
}

const CI_STEPS = ["Install", "Test", "Build"] as const;

function CiArt() {
  const [ref, step] = useSteps(5, 900);
  return (
    <div ref={ref} className="flex w-full max-w-[200px] flex-col gap-1.5 rounded-control bg-panel p-2 shadow-card">
      {CI_STEPS.map((name, index) => (
        <span key={name} className="flex items-center gap-2 rounded-chip px-2 py-1 text-compact">
          {index < step ? <CheckCircleIcon weight="fill" size={14} className="text-success" /> : <span className={`size-3.5 rounded-full shadow-[inset_0_0_0_1.5px_var(--line)] ${index === step ? "landing-ping" : ""}`} />}
          <span className={index <= step ? "text-ink" : "text-faint"}>{name}</span>
          <span className="ml-auto font-mono text-xs text-faint tabular-nums">{index < step ? `${(index + 1) * 7}s` : ""}</span>
        </span>
      ))}
    </div>
  );
}

function SecretArt() {
  return (
    <div className="flex w-full max-w-[210px] flex-col gap-2 rounded-control bg-panel p-3 shadow-card">
      <span className="flex items-center justify-between font-mono text-xs"><span>DEPLOY_TOKEN</span><span className="tracking-[0.2em] text-faint">••••••</span></span>
      <span className="flex items-center gap-2 text-xs text-needs-text"><span className="size-2 rounded-full bg-needs" /> production waits for you</span>
    </div>
  );
}

function TaskArt() {
  return (
    <div className="flex w-full max-w-[210px] flex-col gap-1 rounded-control bg-panel p-1.5 shadow-card">
      {[["Retry failed webhooks", "maya"], ["Add delivery logs", "leo"]].map(([title, who], index) => (
        <span key={title} className="flex items-center gap-2 rounded-chip px-2 py-1.5 text-compact not-last:shadow-[inset_0_-1px_0_var(--hairline)]">
          <span className={`size-3.5 shrink-0 rounded-full ${index === 0 ? "bg-success" : "shadow-[inset_0_0_0_1.5px_var(--line)]"}`} />
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <Avatar name={who} />
        </span>
      ))}
    </div>
  );
}

function OrgArt() {
  return (
    <div className="flex w-full max-w-[210px] flex-col gap-1.5">
      {[["maya", "Owner"], ["leo", "Admin"], ["ana", "Member"]].map(([who, role]) => (
        <span key={who} className="flex items-center gap-2 rounded-control bg-panel px-2.5 py-1.5 text-compact shadow-card">
          <Avatar name={who} /> {who}
          <span className="caption ml-auto rounded-chip bg-hover px-1.5 text-muted">{role}</span>
        </span>
      ))}
    </div>
  );
}

function CliArt() {
  return (
    <code className="flex w-full max-w-[220px] flex-col gap-1 rounded-control bg-panel p-3 font-mono text-xs shadow-card">
      <span><span className="text-faint select-none">$ </span>refs pr checks 42</span>
      <span className="flex items-center gap-1.5 text-muted"><CheckIcon size={12} className="text-success" /> test   21s</span>
      <span className="flex items-center gap-1.5 text-muted"><CheckIcon size={12} className="text-success" /> build  48s</span>
      <span className="landing-caret inline-block h-3.5 w-1.5 rounded-[1px] bg-muted" />
    </code>
  );
}

function McpArt() {
  const clients = ["Claude Code", "Codex", "OpenCode"] as const;
  return (
    <div className="grid w-full max-w-[230px] grid-cols-[auto_1fr_auto] items-center">
      <div className="flex flex-col gap-1.5">
        {clients.map((client) => <span key={client} className="rounded-chip bg-panel px-2 py-1 text-xs shadow-card">{client}</span>)}
      </div>
      <svg viewBox="0 0 40 84" preserveAspectRatio="none" aria-hidden="true" className="h-[84px] w-full">
        {[12, 42, 72].map((y) => <path key={y} d={`M0 ${y} C 20 ${y}, 20 42, 40 42`} stroke="var(--porcelain)" strokeOpacity={0.5} strokeWidth={1.5} fill="none" />)}
      </svg>
      <span className="flex size-12 items-center justify-center rounded-panel bg-panel font-mono text-xs font-medium shadow-card">refs</span>
    </div>
  );
}

export const PLATFORM_ART = { git: GitArt, map: MapArt, ci: CiArt, secrets: SecretArt, tasks: TaskArt, orgs: OrgArt, cli: CliArt, mcp: McpArt } as const;
export const artFrame = art;

export function BuildAgentArt() {
  return (
    <div className="flex w-full max-w-[260px] flex-col gap-2 rounded-control bg-panel p-3 text-compact shadow-card">
      <span className="flex items-center gap-2"><span className="w-20 shrink-0 caption text-faint">Handle</span><span className="font-mono text-xs">@billing</span></span>
      <span className="flex items-start gap-2"><span className="w-20 shrink-0 caption text-faint">Instructions</span><span className="text-muted">Check every change to invoices against the ledger rules.</span></span>
      <span className="mt-1 inline-flex h-7 items-center self-end rounded-control bg-primary px-2.5 text-compact font-medium text-on-primary">Save agent</span>
    </div>
  );
}

const PROVIDERS = ["Workers AI (default)", "Anthropic", "OpenAI", "OpenRouter"] as const;

export function KeysArt() {
  const [ref, step] = useSteps(PROVIDERS.length, 1600);
  return (
    <div ref={ref} className="flex w-full max-w-[260px] flex-col gap-2 rounded-control bg-panel p-3 text-compact shadow-card">
      <span className="caption text-faint">Model</span>
      <span className="flex flex-wrap gap-1">
        {PROVIDERS.map((provider, index) => (
          <span key={provider} className={`rounded-chip px-1.5 py-0.5 text-xs transition-colors duration-300 ${index === step ? "bg-hover text-ink shadow-[inset_0_0_0_1px_var(--line)]" : "text-faint"}`}>{provider}</span>
        ))}
      </span>
      <span className="caption mt-1 text-faint">API key</span>
      <span className="flex items-center justify-between rounded-chip bg-sunken px-2 py-1 font-mono text-xs shadow-[inset_0_0_0_1px_var(--hairline)]">
        <span className="tracking-[0.2em] text-faint">••••••••</span>
        <span className="text-muted">{step === 0 ? "none needed" : "a91f"}</span>
      </span>
    </div>
  );
}
