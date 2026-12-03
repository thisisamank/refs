import { Badge, Banner, Button, Empty, Input, InputArea, LayerCard, LinkButton } from "@refs/design-system";
import { AgentAvatar, Ago } from "@refs/design-system";
import { ArrowBendDownRightIcon, CaretDownIcon, CompassIcon, FileCodeIcon, GitBranchIcon, QuestionIcon, RecordIcon, WarningIcon } from "@refs/design-system/icons";
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, pullLink, type CommitSummary, type OnlineAgent, type ReviewThread } from "@refs/backend/contract";

import { narrative, netDecisions, parseDecisions, type DecisionRecord } from "@refs/protocol";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { data, redirect, useFetcher, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull-reasoning";
import type { loader as pullLoader } from "./pull-layout";
import { useLive } from "../components/live";
import { CommitMark } from "../components/commit-mark";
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
          description="Steer: the agent answers here, and this closes when it pushes a decision that supersedes this one. Try on a new branch: a new branch redoes this commit with its own pull request, and this one stays as it is."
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

function BranchFrom({ commit, title }: { commit: string; title: string }) {
  const short = commit.slice(0, 7);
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
          <h2 className="m-0 text-lg font-semibold">
            Branch from <code className="font-mono">{short}</code>
          </h2>
          <p className="m-0 text-sm text-muted">A new branch continues from this commit, with its own pull request. This pull request stays as it is.</p>
          <Input label="Title" name="title" defaultValue={`${title}: another path from ${short}`.slice(0, MAX_TITLE_LENGTH)} maxLength={MAX_TITLE_LENGTH} required />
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

const ROW = "shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none";
const ROW_BUTTON = "flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-hover";

function Caret({ open }: { open: boolean }) {
  return <CaretDownIcon aria-hidden="true" className={`mt-0.5 shrink-0 text-faint ${open ? "rotate-180" : ""}`} />;
}

function plural(count: number, one: string): string {
  return `${count} ${count === 1 ? one : `${one}s`}`;
}

function Flags({ steps }: { steps: readonly Step[] }) {
  const first = (test: (step: Step) => boolean) => steps.find(test)?.commit.hash;
  const broken = (step: Step) => step.problems.length > 0;
  const items = [
    { count: steps.filter(unexplained).length, label: "unexplained change", step: first(unexplained), tone: "text-caution" },
    { count: steps.filter(broken).length, label: "unreadable record", step: first(broken), tone: "text-danger" },
  ].filter((item) => item.count > 0);
  return (
    <span className="flex flex-wrap gap-x-3 font-normal tabular-nums">
      {items.map((item) => (
        <a key={item.label} href={`#${item.step}`} className={`${item.tone} underline-offset-4 hover:underline`}>
          {plural(item.count, item.label)}
        </a>
      ))}
    </span>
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
    <div className="flex max-w-[72ch] flex-col gap-2.5 text-compact leading-relaxed text-ink">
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

function Author({ commit }: { commit: CommitSummary }) {
  return commit.pushedBy && isAgent(commit.pushedBy) ? <Opener by={commit.pushedBy} /> : commit.author;
}

interface Judged {
  readonly record: DecisionRecord;
  readonly before: string;
  readonly commit: CommitSummary;
}

function JudgedDecision({ judged, open, steered, onToggle }: { judged: Judged; open: boolean; steered: boolean; onToggle: () => void }) {
  const { record, before, commit } = judged;
  const short = commit.hash.slice(0, 7);
  const { now } = useContext(SteeringContext)!;
  const [draft, setDraft] = useState<string | null>(null);
  const notTaken = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];
  const touches = [...record.affectedComponents, ...record.evidence];
  return (
    <li id={record.decisionId} className={`scroll-mt-24 ${ROW}`}>
      <button type="button" aria-expanded={open} onClick={onToggle} className={ROW_BUTTON}>
        <RecordIcon aria-hidden="true" className={`mt-0.5 shrink-0 ${open ? "text-ink" : "text-faint"}`} />
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
          <span className={`min-w-0 flex-1 text-base leading-snug text-pretty text-ink ${open ? "font-semibold" : "font-medium"}`}>{record.decision}</span>
          <span className="flex shrink-0 gap-3 text-xs text-faint tabular-nums">
            {record.assumptions.length > 0 && <span className="text-caution">{plural(record.assumptions.length, "assumption")}</span>}
            {steered && <span className="text-accent-text">Steered</span>}
            <span className="font-mono">{short}</span>
          </span>
        </span>
        <Caret open={open} />
      </button>
      <div className={open ? "flex flex-col gap-4 px-4 pt-1 pb-4 sm:pl-11" : "hidden"}>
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
                      <span>{name}</span>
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
              <span className="font-mono text-xs text-muted">{touches.join(", ")}</span>
            </Field>
          )}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="text-xs text-muted">
            <Author commit={commit} /> ·{" "}
            <a href={`#${commit.hash}`} className="font-mono underline-offset-4 hover:text-ink hover:underline">
              {short}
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
    </li>
  );
}

function Decisions({ judged, status, files, open, steered, onToggle }: { judged: readonly Judged[]; status: "open" | "closed" | "merged"; files: string; open: string | null; steered: ReadonlySet<string | null>; onToggle: (id: string) => void }) {
  const count = plural(judged.length, "decision");
  return (
    <LayerCard id="decisions" className="scroll-mt-24">
      <LayerCard.Secondary>
        <h2 className="m-0 text-compact font-medium tabular-nums">{judged.length === 0 ? "Decisions" : status === "merged" ? `${count} accepted at merge` : status === "open" ? `${count} to judge` : count}</h2>
      </LayerCard.Secondary>
      {judged.length === 0 ? (
        <LayerCard.Primary className="items-start gap-3 py-5">
          <div className="flex flex-col gap-1">
            <p className="m-0 text-base font-medium text-ink">No decision needs your judgement</p>
            <p className="m-0 max-w-[60ch] text-compact text-muted">No commit on this branch records a choice for you to make. Read the commits below, or review the code.</p>
          </div>
          <LinkButton href={files} variant="secondary" size="sm" icon={<FileCodeIcon />}>
            Review the files
          </LinkButton>
        </LayerCard.Primary>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {judged.map((item) => (
            <JudgedDecision key={item.record.decisionId} judged={item} open={open === item.record.decisionId} steered={steered.has(item.record.decisionId)} onToggle={() => onToggle(item.record.decisionId)} />
          ))}
        </ol>
      )}
    </LayerCard>
  );
}

/** A decision inside its step: one line that leads back to the decision in the list above. */
function CommitDecision({ record, listed, supersededIn }: { record: DecisionRecord; listed: boolean; supersededIn: string | undefined }) {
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
        <a href={`#${supersededIn}`} className="shrink-0">
          <Badge variant="secondary">Reconsidered in {supersededIn.slice(0, 7)}</Badge>
        </a>
      )}
    </li>
  );
}

function CommitRow({ step, open, listed, supersededIn, onToggle }: { step: Step; open: boolean; listed: ReadonlySet<string>; supersededIn: ReadonlyMap<string, string>; onToggle: () => void }) {
  const { now, canResolve } = useContext(SteeringContext)!;
  const { pull } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  const { commit, story, decisions, problems } = step;
  const files = commit.files ?? [];
  const agent = commit.pushedBy !== undefined && commit.pushedBy !== null && isAgent(commit.pushedBy);
  return (
    <li id={commit.hash} className={`group/commit scroll-mt-24 ${ROW}`}>
      <div className="relative flex items-center gap-3 py-2.5 pr-4 pl-12 hover:bg-hover">
        <CommitMark agent={agent} decisions={decisions.length} />
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-w-0 flex-1 cursor-pointer flex-col text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent-hover">
          <span className={`max-w-full font-medium text-ink ${open ? "" : "truncate"}`}>{commit.title}</span>
          <span className="flex max-w-full flex-wrap items-center gap-x-1.5 text-compact text-muted">
            <Author commit={commit} /> committed <Ago at={commit.committedAt} now={now} />
            {unexplained(step) && <span className="text-caution">· No reason given</span>}
            {problems.length > 0 && <span className="text-danger">· Unreadable record</span>}
          </span>
        </button>
        <a href={`/${pull.repo}/commit/${commit.hash}`} className="relative z-1 shrink-0 rounded-chip bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink shadow-[inset_0_0_0_1px_var(--hairline)] hover:text-accent-text">
          {commit.hash.slice(0, 7)}
        </a>
        <Caret open={open} />
      </div>
      {open && (
        <div className="relative flex min-w-0 flex-col gap-3.5 pt-1 pr-4 pb-4 pl-12">
          <span aria-hidden className="absolute top-0 bottom-0 left-[22px] w-0.5 bg-porcelain/45 group-last/commit:hidden" />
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
                <CommitDecision key={record.decisionId} record={record} listed={listed.has(record.decisionId)} supersededIn={supersededIn.get(record.decisionId)} />
              ))}
            </ul>
          )}
          {files.length > 0 && (
            <details className="text-compact">
              <summary className="w-fit cursor-pointer text-muted select-none hover:text-ink">{plural(files.length, "file")} changed</summary>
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
          {canResolve && (
            <div className="-ml-2">
              <BranchFrom commit={commit.hash} title={pull.title} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function OnThisLine({ agents, branches }: { agents: readonly OnlineAgent[]; branches: Steering["branches"] }) {
  return (
    <aside className="flex flex-col gap-5 xl:sticky xl:top-24 xl:self-start">
      <section className="flex flex-col gap-2">
        <h2 className="caption m-0 text-faint">Agents on this branch</h2>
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
          <h2 className="caption m-0 text-faint">Branches from this pull request</h2>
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
  const { pull, changes, now } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  useLive(pull.repo);
  const commits = changes?.commits ?? [];
  const steps: Step[] = commits.map((commit) => {
    const parsed = parseDecisions(commit.message ?? "", commit.hash);
    return { commit, story: narrative(commit.message ?? ""), decisions: parsed.decisions, problems: parsed.problems.map((problem) => problem.message) };
  });
  const judged: Judged[] = netDecisions(steps.flatMap((step, index) => step.decisions.map((record) => ({ record, before: index === 0 ? (changes?.base ?? "") : steps[index - 1].commit.hash, commit: step.commit }))));
  const [openDecision, setOpenDecision] = useState<string | null>(judged.length === 1 ? judged[0].record.decisionId : null);
  const [openCommit, setOpenCommit] = useState<string | null>(null);
  const follow = (id: string) => {
    if (commits.some((commit) => commit.hash === id)) setOpenCommit(id);
    else if (judged.some(({ record }) => record.decisionId === id)) setOpenDecision(id);
  };
  useEffect(() => follow(decodeURIComponent(location.hash.slice(1))), []);
  if (!changes || !steps.length)
    return (
      <Empty icon={<ArrowBendDownRightIcon size={40} />} title="No reasoning yet" description={changes ? `${pull.base} already contains every commit on ${pull.head}.` : `The ${pull.head} branch no longer exists.`} />
    );

  const supersededIn = new Map<string, string>();
  steps.forEach((step) => step.decisions.forEach((record) => record.supersedes.forEach((id) => supersededIn.set(id, step.commit.hash))));
  const steering: Steering = {
    ...loaderData,
    revision: changes.head,
    base: pullLink(pull.repo, pull.number),
    now,
    onBranch: agentsOn(loaderData.agents, pull.head),
  };
  const steered = new Set(loaderData.threads.map((thread) => thread.decision));
  const listed = new Set(judged.map(({ record }) => record.decisionId));
  const followLink = (event: React.MouseEvent) => {
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (href?.startsWith("#")) follow(decodeURIComponent(href.slice(1)));
  };

  return (
    <SteeringContext.Provider value={steering}>
      <div onClick={followLink} className={`grid gap-10 ${steering.onBranch.length || loaderData.branches.length ? "xl:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}>
        <div className="flex w-full max-w-[60rem] min-w-0 flex-col gap-3">
          <Decisions judged={judged} status={pull.status} files={`${steering.base}/files`} open={openDecision} steered={steered} onToggle={(id) => setOpenDecision((current) => (current === id ? null : id))} />
          <LayerCard className="mt-5">
            <LayerCard.Secondary className="flex-wrap justify-between gap-x-4 gap-y-0.5">
              <h2 className="m-0 text-compact font-medium tabular-nums">{plural(steps.length, "commit")}</h2>
              <Flags steps={steps} />
            </LayerCard.Secondary>
            <ol className="m-0 flex list-none flex-col p-0">
              {steps.map((step) => (
                <CommitRow key={step.commit.hash} step={step} open={openCommit === step.commit.hash} listed={listed} supersededIn={supersededIn} onToggle={() => setOpenCommit((current) => (current === step.commit.hash ? null : step.commit.hash))} />
              ))}
            </ol>
          </LayerCard>
        </div>
        {(steering.onBranch.length > 0 || loaderData.branches.length > 0) && <OnThisLine agents={steering.onBranch} branches={loaderData.branches} />}
      </div>
    </SteeringContext.Provider>
  );
}
