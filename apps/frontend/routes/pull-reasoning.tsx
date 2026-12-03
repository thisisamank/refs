import { Badge, Banner, Button, Empty, Input, InputArea, LayerCard, LinkButton } from "@refs/design-system";
import { AgentAvatar, Ago, LineDiagram } from "@refs/design-system";
import { ArrowBendDownRightIcon, CaretDownIcon, CompassIcon, FileCodeIcon, GitBranchIcon, QuestionIcon, RecordIcon, WarningIcon } from "@refs/design-system/icons";
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, pullLink, type CommitSummary, type OnlineAgent, type ReviewThread } from "@refs/backend/contract";

import { narrative, netDecisions, parseDecisions, type DecisionRecord } from "@refs/protocol";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { data, redirect, useFetcher, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull-reasoning";
import type { loader as pullLoader } from "./pull-layout";
import { useLive } from "../components/live";
import { PullStatusIcon } from "../components/pull-status";
import { Opener, isAgent } from "../components/timeline";
import { MentionTools, RUN_STATES, agentsOn } from "../components/mentions";
import { ReviewThreadCard, type ThreadComment } from "../components/review-thread";
import { THREAD_INTENTS, threadAction } from "../lib/threads";
import { failed, formText, found, signedIn, fullName } from "../lib/session";
import { useOnSuccess } from "../components/use-on-success";

export const meta: Route.MetaFunction = ({ params }) => [
  {
    title: `Reasoning · Pull request #${params.number} · ${fullName(params)} · refs`,
  },
];

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const repo = await found(refs.repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const [timeline, agents, mentions, threads, branches] = await Promise.all([pull.timeline(), repo.agents(), pull.mentions(), pull.threads(), pull.branches()]);
  const comments = timeline.filter((event): event is ThreadComment => event.kind === "pull.commented" && event.data.thread !== undefined);
  return {
    comments,
    agents,
    mentions,
    branches,
    threads: threads.filter((thread) => thread.decision !== null),
    canResolve: refs.viewer.agent === null && repo.summary.can.write,
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (THREAD_INTENTS.has(intent)) {
    const outcome = await threadAction(pull, intent, form);
    return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
  }
  if (intent === "branch") {
    const outcome = await pull.branch({ from: formText(form, "from"), title: formText(form, "title"), instruction: formText(form, "body"), assign: formText(form, "assign") === "1" });
    return outcome.ok ? redirect(`${pullLink(fullName(params), outcome.value.pull)}/reasoning`) : failed(outcome.problem, { intent });
  }
  if (intent !== "steer") return data({ intent, error: "Unknown action." }, { status: 400 });
  const outcome = await pull.steer({
    revision: formText(form, "revision"),
    decision: formText(form, "decision"),
    body: formText(form, "body"),
    assign: formText(form, "assign") === "1",
  });
  return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
}

type Steering = Route.ComponentProps["loaderData"] & {
  revision: string;
  base: string;
  now: number;
  onBranch: readonly OnlineAgent[];
};
const SteeringContext = createContext<Steering | null>(null);

function Steer({ record, before, draft, onDraft }: { record: DecisionRecord; before: string; draft: string | null; onDraft: (draft: string | null) => void }) {
  const { agents, revision, onBranch, canResolve } = useContext(SteeringContext)!;
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState("");
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (draft === null) return;
    const mention = onBranch.map((agent) => `@agent/${agent.session}`).join(" ");
    setBody(`${mention}${mention ? " " : ""}${draft}`);
    area.current?.querySelector("textarea")?.focus();
  }, [draft]);
  useOnSuccess(fetcher, () => onDraft(null));
  if (draft === null) return null;

  return (
    <fetcher.Form method="post" className="reveal flex flex-col gap-3 rounded-panel bg-panel p-4 shadow-[0_0_0_1px_var(--accent-hover),0_0_0_4px_var(--accent-tint)]">
      <input type="hidden" name="decision" value={record.decisionId} />
      <input type="hidden" name="from" value={before} />
      <input type="hidden" name="title" value={`Instead of: ${record.decision}`.slice(0, MAX_TITLE_LENGTH)} />
      <input type="hidden" name="revision" value={revision} />
      <div ref={area}>
        <InputArea
          label="Steer from this decision"
          name="body"
          value={body}
          onValueChange={setBody}
          maxLength={MAX_BODY_LENGTH}
          rows={3}
          description="Steer: the agent answers here, and this closes when it pushes a decision that supersedes this one. Try on a new branch: a new branch redoes this step with its own pull request, and this one stays as it is."
        />
      </div>
      <MentionTools agents={agents} body={body} onBody={setBody} canAssign />
      {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => onDraft(null)}>
          Cancel
        </Button>
        {canResolve && (
          <Button type="submit" name="intent" value="branch" variant="secondary" icon={<GitBranchIcon size={16} />} disabled={!body.trim()} loading={fetcher.state !== "idle" && fetcher.formData?.get("intent") === "branch"}>
            Try on a new branch
          </Button>
        )}
        <Button type="submit" name="intent" value="steer" variant="primary" icon={<CompassIcon size={16} />} disabled={!body.trim()} loading={fetcher.state !== "idle" && fetcher.formData?.get("intent") === "steer"}>
          Steer
        </Button>
      </div>
    </fetcher.Form>
  );
}

function BranchFrom({ commit, step, title }: { commit: string; step: number; title: string }) {
  const { agents, onBranch } = useContext(SteeringContext)!;
  const fetcher = useFetcher<typeof action>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [body, setBody] = useState("");
  const open = () => {
    setBody(onBranch.map((agent) => `@agent/${agent.session} `).join(""));
    dialog.current?.showModal();
  };

  return (
    <>
      <Button type="button" variant="ghost" size="sm" icon={<GitBranchIcon />} onClick={open}>
        Branch from here…
      </Button>
      <dialog ref={dialog} className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-sheet bg-raised p-0 text-ink shadow-surface max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]">
        <fetcher.Form method="post" className="flex flex-col gap-3 p-5">
          <input type="hidden" name="intent" value="branch" />
          <input type="hidden" name="from" value={commit} />
          <h2 className="m-0 text-lg font-semibold">Branch from step {step}</h2>
          <p className="m-0 text-sm text-muted">A new branch continues from this step, with its own pull request. This pull request stays as it is.</p>
          <Input label="Title" name="title" defaultValue={`${title}: another path from step ${step}`.slice(0, MAX_TITLE_LENGTH)} maxLength={MAX_TITLE_LENGTH} required />
          <InputArea label="What should the agent try from here?" name="body" value={body} onValueChange={setBody} maxLength={MAX_BODY_LENGTH} rows={4} />
          <MentionTools agents={agents} body={body} onBody={setBody} canAssign />
          {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={<GitBranchIcon size={16} />} disabled={!body.trim()} loading={fetcher.state !== "idle"}>
              Branch
            </Button>
          </div>
        </fetcher.Form>
      </dialog>
    </>
  );
}

function Branches({ commit }: { commit: string }) {
  const { branches, base } = useContext(SteeringContext)!;
  const here = branches.filter((branch) => branch.commit === commit);
  if (!here.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
      {here.map(({ pull }) => (
        <li key={pull.number} className="flex flex-wrap items-center gap-2">
          <PullStatusIcon status={pull.status} size={14} />
          <span className="text-muted">Branched into</span>
          <a href={`${pullLink(pull.repo, pull.number)}/reasoning`} className="font-medium text-accent-text">
            {pull.title} #{pull.number}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Threads({ decision }: { decision: string }) {
  const { threads, comments, agents, mentions, canResolve, base, now } = useContext(SteeringContext)!;
  return threads
    .filter((thread) => thread.decision === decision)
    .map((thread: ReviewThread) => (
      <ReviewThreadCard
        key={thread.id}
        thread={thread}
        comments={comments.filter((comment) => comment.data.thread === thread.id)}
        pullBase={base}
        agents={agents}
        canResolve={canResolve}
        mentionsOf={(comment) => mentions.filter((mention) => mention.comment === comment && !RUN_STATES.has(mention.state))}
        now={now}
      />
    ));
}

interface Step {
  readonly commit: CommitSummary;
  readonly story: string;
  readonly decisions: readonly DecisionRecord[];
  readonly problems: readonly string[];
}

function unexplained(step: Step): boolean {
  return (step.commit.files?.length ?? 0) > 0 && !step.story && step.decisions.length === 0;
}

function Summary({ steps, supersededIn }: { steps: readonly Step[]; supersededIn: ReadonlyMap<string, number> }) {
  const first = (test: (step: Step) => boolean) => steps.findIndex(test) + 1;
  const live = steps.flatMap((step) => step.decisions).filter((record) => !supersededIn.has(record.decisionId));
  const assumptions = live.reduce((total, record) => total + record.assumptions.length, 0);
  const items = [
    { count: assumptions, one: "assumption to check", many: "assumptions to check", step: first((step) => step.decisions.some((record) => record.assumptions.length > 0 && !supersededIn.has(record.decisionId))), tone: "text-caution" },
    { count: steps.filter(unexplained).length, one: "unexplained change", many: "unexplained changes", step: first(unexplained), tone: "text-caution" },
    { count: steps.filter((step) => step.problems.length > 0).length, one: "unreadable record", many: "unreadable records", step: first((step) => step.problems.length > 0), tone: "text-danger" },
  ].filter((item) => item.count > 0);
  return (
    <p className="m-0 text-compact text-muted tabular-nums">
      Oldest first
      {items.map((item) => (
        <span key={item.one}>
          {" · "}
          <a href={`#step-${item.step}`} className={`${item.tone} underline-offset-4 hover:underline`}>
            {item.count} {item.count === 1 ? item.one : item.many}
          </a>
        </span>
      ))}
    </p>
  );
}

function Pick({ label, onPick }: { label: string; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="shrink-0 cursor-pointer text-compact text-accent-text opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100">
      {label}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="caption pt-0.5 text-faint max-sm:-mb-1.5">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </>
  );
}

/** A commit body as paragraphs and lists: hard-wrapped lines are joined, list items keep their own lines. */
function Prose({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((block) => block.split("\n"));
  return (
    <div className="flex max-w-[72ch] flex-col gap-2.5 text-base leading-relaxed text-ink">
      {blocks.map((lines, index) =>
        lines.every((line) => /^\s*[-*] /.test(line)) ? (
          <ul key={index} className="m-0 flex list-disc flex-col gap-1 pl-5 marker:text-faint">
            {lines.map((line) => (
              <li key={line}>{line.replace(/^\s*[-*] /, "")}</li>
            ))}
          </ul>
        ) : (
          <p key={index} className="m-0">
            {lines.join(" ")}
          </p>
        ),
      )}
    </div>
  );
}

interface Judged {
  readonly record: DecisionRecord;
  readonly step: number;
  readonly before: string;
  readonly commit: CommitSummary;
}

/** Rows past this one start closed, so a long list of decisions stays a list. */
const OPEN_ROWS = 5;

function JudgedDecision({ judged, open }: { judged: Judged; open: boolean }) {
  const { record, step, before, commit } = judged;
  const { now } = useContext(SteeringContext)!;
  const [draft, setDraft] = useState<string | null>(null);
  const notTaken = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];
  const touches = [...record.affectedComponents, ...record.evidence];
  return (
    <li id={record.decisionId} className="scroll-mt-24 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
      <details open={open} className="group/decision">
        <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-hover [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-muted tabular-nums shadow-[inset_0_0_0_1.5px_var(--porcelain)]">
            {step}
          </span>
          <span className="min-w-0 flex-1 self-center text-callout leading-snug font-semibold text-pretty text-ink">{record.decision}</span>
          <CaretDownIcon aria-hidden="true" className="mt-1.5 shrink-0 text-faint transition-transform duration-200 group-open/decision:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div className="flex flex-col gap-4 px-4 pb-4 sm:pl-14">
          <dl className="m-0 grid max-w-[72ch] gap-x-6 gap-y-2.5 text-compact leading-relaxed sm:grid-cols-[9rem_minmax(0,1fr)]">
            <Field label="Why">
              {record.reason.length === 1 ? (
                record.reason[0]
              ) : (
                <ul className="m-0 flex list-disc flex-col gap-1 pl-4 marker:text-faint">
                  {record.reason.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}
            </Field>
            {record.toReverse && <Field label="If this changes later">{record.toReverse}</Field>}
            {record.assumptions.length > 0 && (
              <Field label="Assumes">
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {record.assumptions.map((assumption) => (
                    <li key={assumption} className="group flex items-baseline justify-between gap-3">
                      <span className="text-caution">{assumption}</span>
                      <Pick label="Challenge" onPick={() => setDraft(`This assumption doesn't hold: "${assumption}". `)} />
                    </li>
                  ))}
                </ul>
              </Field>
            )}
            {notTaken.length > 0 && (
              <Field label="Not taken">
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {notTaken.map((name) => (
                    <li key={name} className="group flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 flex-col">
                        <span className="font-medium">{name}</span>
                        {record.rejected[name] && <span className="text-muted">{record.rejected[name]}</span>}
                      </span>
                      <Pick label="Take this path" onPick={() => setDraft(`Go with ${name} instead. `)} />
                    </li>
                  ))}
                </ul>
              </Field>
            )}
            {touches.length > 0 && (
              <Field label="Touches">
                <span className="flex flex-wrap gap-1.5">
                  {touches.map((item) => (
                    <code key={item} className="rounded-chip bg-sunken px-1.5 py-0.5 text-xs text-muted shadow-[inset_0_0_0_1px_var(--hairline)]">
                      {item}
                    </code>
                  ))}
                </span>
              </Field>
            )}
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="text-compact text-muted">
              {commit.pushedBy && isAgent(commit.pushedBy) ? <Opener by={commit.pushedBy} /> : commit.author} ·{" "}
              <a href={`#step-${step}`} className="underline-offset-4 hover:text-ink hover:underline">
                step {step}
              </a>{" "}
              · <Ago at={commit.committedAt} now={now} />
            </span>
            {draft === null && (
              <Button type="button" variant="secondary" size="sm" icon={<CompassIcon />} onClick={() => setDraft("")}>
                Steer
              </Button>
            )}
          </div>
          <Steer record={record} before={before} draft={draft} onDraft={setDraft} />
          <Threads decision={record.decisionId} />
        </div>
      </details>
    </li>
  );
}

function Decisions({ judged, status, files }: { judged: readonly Judged[]; status: "open" | "closed" | "merged"; files: string }) {
  const count = `${judged.length} ${judged.length === 1 ? "decision" : "decisions"}`;
  return (
    <LayerCard id="decisions" className="scroll-mt-24">
      <LayerCard.Secondary className="flex-wrap justify-between gap-x-4 gap-y-0.5">
        <h2 className="m-0 text-compact font-medium tabular-nums">{judged.length === 0 ? "Decisions" : status === "merged" ? `${count} accepted at merge` : status === "open" ? `${count} to judge` : count}</h2>
        {judged.length > 0 && status === "open" && <span className="font-normal text-muted">Steer a decision to change it. A merge accepts the others.</span>}
      </LayerCard.Secondary>
      {judged.length === 0 ? (
        <LayerCard.Primary className="items-start gap-3 py-5">
          <div className="flex flex-col gap-1">
            <p className="m-0 text-base font-medium text-ink">No decision needs your judgement</p>
            <p className="m-0 max-w-[60ch] text-compact text-muted">No commit on this branch records a choice for you to make. Read the steps below, or review the code.</p>
          </div>
          <LinkButton href={files} variant="secondary" size="sm" icon={<FileCodeIcon />}>
            Review the files
          </LinkButton>
        </LayerCard.Primary>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {judged.map((item, index) => (
            <JudgedDecision key={item.record.decisionId} judged={item} open={index < OPEN_ROWS} />
          ))}
        </ol>
      )}
    </LayerCard>
  );
}

/** A decision inside its step: one line that leads back to the decision in the list above. */
function StepDecision({ record, listed, supersededIn }: { record: DecisionRecord; listed: boolean; supersededIn: number | undefined }) {
  const superseded = supersededIn !== undefined;
  return (
    <li className="flex items-start gap-2 text-compact">
      <RecordIcon aria-hidden="true" className="mt-0.5 shrink-0 text-faint" />
      {listed ? (
        <a href={`#${record.decisionId}`} className="min-w-0 font-medium text-ink underline-offset-4 hover:underline">
          {record.decision}
        </a>
      ) : (
        <span className={`min-w-0 text-muted ${superseded ? "line-through decoration-faint" : ""}`}>{record.decision}</span>
      )}
      {superseded && (
        <a href={`#step-${supersededIn}`} className="shrink-0">
          <Badge variant="secondary">Reconsidered in step {supersededIn}</Badge>
        </a>
      )}
    </li>
  );
}

/** The step whose heading is nearest the top of the viewport, so the line diagram can mark where the reader is. */
function useCurrentStep(count: number): number {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    const elements = Array.from({ length: count }, (_, index) => document.getElementById(`step-${index + 1}`)).filter((element): element is HTMLElement => element !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).map((entry) => Number(entry.target.id.slice(5)) - 1);
        if (visible.length) setCurrent(Math.min(...visible));
      },
      { rootMargin: "-96px 0px -60% 0px" },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [count]);
  return current;
}

function OnThisLine({ agents, branches }: { agents: readonly OnlineAgent[]; branches: Steering["branches"] }) {
  return (
    <aside className="flex flex-col gap-5 xl:sticky xl:top-24 xl:self-start">
      <section className="flex flex-col gap-2">
        <h2 className="caption m-0 text-faint">On this line</h2>
        {agents.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {agents.map((agent) => (
              <li key={agent.session} className="flex items-start gap-2.5 text-compact">
                <AgentAvatar name={agent.runtime} size="xs" className="mt-0.5" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate font-medium">
                    {agent.runtime} <span className="font-normal text-muted">for {agent.onBehalfOf.name}</span>
                  </span>
                  <span className="truncate text-xs text-faint">{[agent.machine, agent.branch].filter(Boolean).join(" · ") || "idle"}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-compact text-muted">No agent is working on this branch now.</p>
        )}
      </section>
      {branches.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="caption m-0 text-faint">Branches from this line</h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-compact">
            {branches.map(({ pull }) => (
              <li key={pull.number} className="flex items-center gap-2">
                <GitBranchIcon className="shrink-0 text-ochre" />
                <a href={`${pullLink(pull.repo, pull.number)}/reasoning`} className="truncate text-accent-text hover:underline">
                  {pull.title} #{pull.number}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

export default function PullReasoning({ loaderData }: Route.ComponentProps) {
  const { pull, changes, now, permissions } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  useLive(pull.repo);
  const current = useCurrentStep(changes?.commits.length ?? 0);
  if (!changes?.commits.length)
    return (
      <Empty icon={<ArrowBendDownRightIcon size={40} />} title="No reasoning yet" description={changes ? `${pull.base} already contains every commit on ${pull.head}.` : `The ${pull.head} branch no longer exists.`} />
    );

  const steps: Step[] = changes.commits.map((commit) => {
    const parsed = parseDecisions(commit.message ?? "", commit.hash);
    return { commit, story: narrative(commit.message ?? ""), decisions: parsed.decisions, problems: parsed.problems.map((problem) => problem.message) };
  });
  const supersededIn = new Map<string, number>();
  steps.forEach((step, index) => step.decisions.forEach((record) => record.supersedes.forEach((id) => supersededIn.set(id, index + 1))));

  const steering: Steering = {
    ...loaderData,
    revision: changes.head,
    base: pullLink(pull.repo, pull.number),
    now,
    onBranch: agentsOn(loaderData.agents, pull.head),
  };
  const steered = new Set(loaderData.threads.map((thread) => thread.decision));
  const judged: Judged[] = netDecisions(steps.flatMap((step, index) => step.decisions.map((record) => ({ record, step: index + 1, before: index === 0 ? changes.base : steps[index - 1].commit.hash, commit: step.commit }))));
  const listed = new Set(judged.map(({ record }) => record.decisionId));
  const stations = steps.map((step, index) => ({
    key: step.commit.hash,
    href: `#step-${index + 1}`,
    title: step.commit.title,
    decisions: step.decisions.length,
    steered: step.decisions.some((record) => steered.has(record.decisionId)),
  }));
  const lines = loaderData.branches.map(({ commit, pull: branched }) => ({
    at: steps.findIndex((step) => step.commit.hash === commit),
    label: `${branched.title} #${branched.number}`,
    href: `${pullLink(branched.repo, branched.number)}/reasoning`,
  }));

  return (
    <SteeringContext.Provider value={steering}>
      <div className="flex flex-col gap-3">
        <LineDiagram stations={stations} branches={lines} base={pull.base} head={pull.head} status={pull.status} needsYou={permissions.some((request) => request.canDecide)} current={current} />
      </div>
      <div className={`mt-6 grid gap-10 ${steering.onBranch.length || loaderData.branches.length ? "xl:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}>
        <div className="flex w-full max-w-[60rem] min-w-0 flex-col">
          <Decisions judged={judged} status={pull.status} files={`${steering.base}/files`} />
          <div className="mt-10 mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="m-0 text-headline font-semibold tabular-nums">
              {steps.length} {steps.length === 1 ? "step" : "steps"}
            </h2>
            <Summary steps={steps} supersededIn={supersededIn} />
          </div>
          <ol className="m-0 flex min-w-0 list-none flex-col p-0">
            {steps.map((step, index) => {
              const { commit, story, decisions, problems } = step;
              const files = commit.files ?? [];
              const last = index === steps.length - 1;
              return (
                <li key={commit.hash} id={`step-${index + 1}`} className="group/step relative grid scroll-mt-24 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4">
                  <span id={commit.hash} className="absolute -top-24" />
                  <span className="flex flex-col items-center pt-1">
                    <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${index === current ? "text-ink shadow-[inset_0_0_0_3px_var(--porcelain)]" : "text-muted shadow-[inset_0_0_0_1.5px_var(--porcelain)]"}`}>{index + 1}</span>
                    {!last && <span aria-hidden="true" className="mt-1 w-0.5 flex-1 rounded-full bg-hairline" />}
                  </span>
                  <div className={`flex min-w-0 flex-col gap-3.5 ${last ? "" : "pb-12"}`}>
                    <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="m-0 text-headline leading-snug font-semibold">{commit.title}</h3>
                      <span className="text-compact text-muted">
                        {commit.pushedBy && isAgent(commit.pushedBy) ? <Opener by={commit.pushedBy} /> : commit.author} · <Ago at={commit.committedAt} now={now} /> ·{" "}
                        <a href={`/${pull.repo}/commit/${commit.hash}`} className="font-mono text-xs hover:text-accent-text">
                          {commit.hash.slice(0, 7)}
                        </a>
                      </span>
                      {loaderData.canResolve && (
                        <span className="-ml-2 transition-opacity duration-150 group-focus-within/step:opacity-100 sm:ml-auto [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/step:opacity-100">
                          <BranchFrom commit={commit.hash} step={index + 1} title={pull.title} />
                        </span>
                      )}
                    </div>
                    {story && <Prose text={story} />}
                    {unexplained(step) && (
                      <p className="m-0 flex items-center gap-1.5 text-compact text-caution">
                        <QuestionIcon className="shrink-0" />
                        This commit changes code without saying why.
                      </p>
                    )}
                    {problems.map((problem) => (
                      <p key={problem} className="m-0 flex items-start gap-1.5 text-compact text-danger">
                        <WarningIcon className="mt-0.5 shrink-0" />
                        <span>
                          A decision record here could not be read. <span className="text-muted">{problem}</span>
                        </span>
                      </p>
                    ))}
                    {decisions.length > 0 && (
                      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                        {decisions.map((record) => (
                          <StepDecision key={record.decisionId} record={record} listed={listed.has(record.decisionId)} supersededIn={supersededIn.get(record.decisionId)} />
                        ))}
                      </ul>
                    )}
                    {files.length > 0 && (
                      <details className="text-compact">
                        <summary className="w-fit cursor-pointer text-muted select-none hover:text-ink">
                          {files.length} {files.length === 1 ? "file" : "files"} changed
                        </summary>
                        <ul className="m-0 mt-2 flex list-none flex-col gap-0.5 p-0 font-mono text-xs text-muted">
                          {files.map((path) => (
                            <li key={path} className="truncate">
                              {path}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <Branches commit={commit.hash} />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        {(steering.onBranch.length > 0 || loaderData.branches.length > 0) && <OnThisLine agents={steering.onBranch} branches={loaderData.branches} />}
      </div>
    </SteeringContext.Provider>
  );
}
