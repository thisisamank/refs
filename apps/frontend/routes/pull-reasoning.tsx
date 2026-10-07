import { Badge } from "@cloudflare/kumo/components/badge";
import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { Input, InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ArrowBendDownRightIcon, CompassIcon, GitBranchIcon, QuestionIcon, WarningIcon } from "@phosphor-icons/react";
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, pullLink, type CommitSummary, type OnlineAgent, type ReviewThread } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { narrative, parseDecisions, type DecisionRecord } from "@refs/protocol";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { data, redirect, useFetcher, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull-reasoning";
import type { loader as pullLoader } from "./pull-layout";
import { useLive } from "../components/live";
import { PullStatusBadge } from "../components/pull-status";
import { MentionTools, RUN_STATES } from "../components/mentions";
import { ReviewThreadCard, type ThreadComment } from "../components/review-thread";
import { THREAD_INTENTS, threadAction } from "../lib/threads";
import { failed, formText, found, signedIn, fullName } from "../lib/session";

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
  task: number | null;
  base: string;
  now: number;
  onTask: readonly OnlineAgent[];
};
const SteeringContext = createContext<Steering | null>(null);

function Steer({ record, before, draft, onDraft }: { record: DecisionRecord; before: string; draft: string | null; onDraft: (draft: string | null) => void }) {
  const { agents, revision, task, onTask, canResolve } = useContext(SteeringContext)!;
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState("");
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (draft === null) return;
    const mention = onTask.map((agent) => `@agent/${agent.session}`).join(" ");
    setBody(`${mention}${mention ? " " : ""}${draft}`);
    area.current?.querySelector("textarea")?.focus();
  }, [draft]);
  useEffect(() => {
    if (fetcher.data && !fetcher.data.error) onDraft(null);
  }, [fetcher.data]);
  if (draft === null) return null;

  return (
    <fetcher.Form method="post" className="flex flex-col gap-3 rounded-lg border border-kumo-brand bg-kumo-elevated p-4">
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
          description={
            task === null
              ? "Link a task to this pull request to reach its agents, or try it on a new branch."
              : "Steer: the agent answers here, and this closes when it pushes a decision that supersedes this one. Try on a new branch: a new task redoes this step on its own branch, and this one stays as it is."
          }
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
        <Button type="submit" name="intent" value="steer" variant="primary" icon={<CompassIcon size={16} />} disabled={!body.trim() || task === null} loading={fetcher.state !== "idle" && fetcher.formData?.get("intent") === "steer"}>
          Steer
        </Button>
      </div>
    </fetcher.Form>
  );
}

function BranchFrom({ commit, step, title }: { commit: string; step: number; title: string }) {
  const { agents, onTask } = useContext(SteeringContext)!;
  const fetcher = useFetcher<typeof action>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [body, setBody] = useState("");
  const open = () => {
    setBody(onTask.map((agent) => `@agent/${agent.session} `).join(""));
    dialog.current?.showModal();
  };

  return (
    <>
      <Button type="button" variant="ghost" size="sm" icon={<GitBranchIcon />} onClick={open}>
        Branch from here
      </Button>
      <dialog ref={dialog} className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-kumo-line bg-kumo-base p-0 text-kumo-default backdrop:bg-black/40">
        <fetcher.Form method="post" className="flex flex-col gap-3 p-5">
          <input type="hidden" name="intent" value="branch" />
          <input type="hidden" name="from" value={commit} />
          <h2 className="m-0 text-lg font-semibold">Branch from step {step}</h2>
          <p className="m-0 text-sm text-kumo-subtle">A new task continues from this step on its own branch, with its own pull request. This pull request stays as it is.</p>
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
          <GitBranchIcon className="text-kumo-subtle" />
          <span className="text-kumo-subtle">Branched into</span>
          <a href={`${pullLink(pull.repo, pull.number)}/reasoning`} className="font-medium text-kumo-link">
            {pull.title} #{pull.number}
          </a>
          <PullStatusBadge status={pull.status} />
        </li>
      ))}
    </ul>
  );
}

function Threads({ decision }: { decision: string }) {
  const { threads, comments, agents, mentions, canResolve, task, base, now } = useContext(SteeringContext)!;
  return threads
    .filter((thread) => thread.decision === decision)
    .map((thread: ReviewThread) => (
      <ReviewThreadCard
        key={thread.id}
        thread={thread}
        comments={comments.filter((comment) => comment.data.thread === thread.id)}
        pullBase={base}
        agents={agents}
        task={task}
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
    { count: live.length, one: "decision", many: "decisions", step: first((step) => step.decisions.length > 0) },
    { count: assumptions, one: "assumption to check", many: "assumptions to check", step: first((step) => step.decisions.some((record) => record.assumptions.length > 0 && !supersededIn.has(record.decisionId))) },
    { count: steps.filter(unexplained).length, one: "unexplained change", many: "unexplained changes", step: first(unexplained) },
    { count: steps.filter((step) => step.problems.length > 0).length, one: "unreadable record", many: "unreadable records", step: first((step) => step.problems.length > 0) },
  ].filter((item) => item.count > 0);
  return (
    <p className="m-0 mb-6 text-sm text-kumo-subtle">
      {steps.length} {steps.length === 1 ? "step" : "steps"}, oldest first
      {items.map((item) => (
        <span key={item.one}>
          {" · "}
          <a href={`#step-${item.step}`} className="text-kumo-default underline-offset-4 hover:text-kumo-link hover:underline">
            {item.count} {item.count === 1 ? item.one : item.many}
          </a>
        </span>
      ))}
    </p>
  );
}

function Pick({ label, onPick }: { label: string; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} className="shrink-0 cursor-pointer text-sm text-kumo-link opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100">
      {label}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-kumo-subtle max-sm:-mb-2">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </>
  );
}

function Decision({ record, before, supersededIn }: { record: DecisionRecord; before: string; supersededIn: number | undefined }) {
  const [draft, setDraft] = useState<string | null>(null);
  const notTaken = [...new Set([...record.alternativesConsidered, ...Object.keys(record.rejected)])];
  const superseded = supersededIn !== undefined;
  const touches = [...record.affectedComponents, ...record.evidence];
  return (
    <div id={record.decisionId} className="flex scroll-mt-20 flex-col gap-3">
      <LayerCard className={superseded ? "opacity-60" : ""}>
        <LayerCard.Secondary className="flex items-start justify-between gap-3 font-normal">
          <p className={`m-0 font-semibold text-kumo-default ${superseded ? "line-through" : ""}`}>{record.decision}</p>
          {superseded ? (
            <a href={`#step-${supersededIn}`} className="shrink-0">
              <Badge variant="secondary">Reconsidered in step {supersededIn}</Badge>
            </a>
          ) : (
            draft === null && (
              <Button type="button" variant="secondary" size="sm" icon={<CompassIcon size={16} />} onClick={() => setDraft("")} className="shrink-0">
                Steer
              </Button>
            )
          )}
        </LayerCard.Secondary>
        <LayerCard.Primary>
          <dl className="m-0 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[6.5rem_minmax(0,1fr)]">
            <Field label="Why">
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {record.reason.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </Field>
            {record.assumptions.length > 0 && (
              <Field label="Assumes">
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {record.assumptions.map((assumption) => (
                    <li key={assumption} className="group flex items-baseline justify-between gap-3">
                      <span>{assumption}</span>
                      {!superseded && <Pick label="Challenge" onPick={() => setDraft(`This assumption doesn't hold: "${assumption}". `)} />}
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
                      <span>
                        <span className="font-medium">{name}</span>
                        {record.rejected[name] && <span className="text-kumo-subtle"> — {record.rejected[name]}</span>}
                      </span>
                      {!superseded && <Pick label="Take this path" onPick={() => setDraft(`Go with ${name} instead. `)} />}
                    </li>
                  ))}
                </ul>
              </Field>
            )}
            {touches.length > 0 && (
              <Field label="Touches">
                <span className="flex flex-wrap gap-1.5">
                  {touches.map((item) => (
                    <code key={item} className="rounded bg-kumo-recessed px-1.5 py-0.5 text-xs">
                      {item}
                    </code>
                  ))}
                </span>
              </Field>
            )}
          </dl>
        </LayerCard.Primary>
      </LayerCard>
      <Steer record={record} before={before} draft={draft} onDraft={setDraft} />
      <Threads decision={record.decisionId} />
    </div>
  );
}

export default function PullReasoning({ loaderData }: Route.ComponentProps) {
  const { pull, changes, now } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  useLive(pull.repo);
  if (!changes?.commits.length)
    return (
      <Empty icon={<ArrowBendDownRightIcon size={40} className="text-kumo-subtle" />} title="No reasoning yet" description={changes ? `${pull.base} already contains every commit on ${pull.head}.` : `The ${pull.head} branch no longer exists.`} />
    );

  const steps: Step[] = changes.commits.map((commit) => {
    const parsed = parseDecisions(commit.message ?? "", commit.hash);
    return { commit, story: narrative(commit.message ?? ""), decisions: parsed.decisions, problems: parsed.problems.map((problem) => problem.message) };
  });
  const supersededIn = new Map<string, number>();
  steps.forEach((step, index) => step.decisions.forEach((record) => record.supersedes.forEach((id) => supersededIn.set(id, index + 1))));

  const task = pull.task?.number ?? null;
  const steering: Steering = {
    ...loaderData,
    revision: changes.head,
    task,
    base: pullLink(pull.repo, pull.number),
    now,
    onTask: loaderData.agents.filter((agent) => task !== null && agent.task?.number === task),
  };

  return (
    <SteeringContext.Provider value={steering}>
      <Summary steps={steps} supersededIn={supersededIn} />
      {steering.branches.some((branch) => branch.commit === changes.base) && (
        <div className="mb-6">
          <Branches commit={changes.base} />
        </div>
      )}
      <ol className="m-0 flex list-none flex-col p-0">
        {steps.map((step, index) => {
          const { commit, story, decisions, problems } = step;
          const files = commit.files ?? [];
          const last = index === steps.length - 1;
          return (
            <li key={commit.hash} id={`step-${index + 1}`} className="relative grid scroll-mt-20 grid-cols-[2rem_minmax(0,1fr)] gap-x-4">
              <span id={commit.hash} className="absolute -top-20" />
              <span className="flex flex-col items-center">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-kumo-line bg-kumo-base text-sm font-semibold tabular-nums">{index + 1}</span>
                {!last && <span aria-hidden="true" className="w-px flex-1 bg-kumo-line" />}
              </span>
              <div className={`flex min-w-0 flex-col gap-3 ${last ? "" : "pb-10"}`}>
                <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="m-0 text-base font-semibold">{commit.title}</h3>
                  <span className="text-sm text-kumo-subtle">
                    {commit.author} · {formatAgo(commit.committedAt, now)} ·{" "}
                    <a href={`/${pull.repo}/commit/${commit.hash}`} className="font-mono hover:text-kumo-link">
                      {commit.hash.slice(0, 7)}
                    </a>
                  </span>
                  {loaderData.canResolve && (
                    <span className="-ml-2 sm:ml-auto">
                      <BranchFrom commit={commit.hash} step={index + 1} title={pull.title} />
                    </span>
                  )}
                </div>
                {story && <p className="m-0 max-w-[72ch] text-sm leading-relaxed whitespace-pre-line text-kumo-strong">{story}</p>}
                {unexplained(step) && (
                  <p className="m-0 flex items-center gap-1.5 text-sm text-kumo-warning">
                    <QuestionIcon className="shrink-0" />
                    This commit changes code without saying why.
                  </p>
                )}
                {problems.map((problem) => (
                  <p key={problem} className="m-0 flex items-start gap-1.5 text-sm text-kumo-warning">
                    <WarningIcon className="mt-0.5 shrink-0" />
                    <span>
                      A decision record here could not be read. <span className="text-kumo-subtle">{problem}</span>
                    </span>
                  </p>
                ))}
                {decisions.map((record) => (
                  <Decision key={record.decisionId} record={record} before={index === 0 ? changes.base : steps[index - 1].commit.hash} supersededIn={supersededIn.get(record.decisionId)} />
                ))}
                {files.length > 0 && (
                  <details className="text-sm">
                    <summary className="w-fit cursor-pointer text-kumo-subtle select-none hover:text-kumo-default">
                      {files.length} {files.length === 1 ? "file" : "files"} changed
                    </summary>
                    <ul className="m-0 mt-2 flex list-none flex-col gap-0.5 p-0 font-mono text-xs">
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
    </SteeringContext.Provider>
  );
}
