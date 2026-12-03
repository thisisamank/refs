import { Ago, Badge, Banner, Button, LayerCard, LineBadge } from "@refs/design-system";
import { ArrowClockwiseIcon, ShieldWarningIcon, StopCircleIcon } from "@refs/design-system/icons";
import type { CiJob } from "@refs/backend/contract";
import { useEffect, useRef, useState } from "react";
import { Form, Link, data, redirect, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/repo-run";
import { CI_ENDED, CI_STATE_LABEL, CiStatusIcon, duration, triggerText } from "../components/ci-status";
import { failed, formText, found, fullName, nowSeconds, refs } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Run · ${fullName(params)} · refs` }];

function pickJob(jobs: readonly CiJob[], wanted: string | null): string | null {
  if (wanted && jobs.some((job) => job.name === wanted)) return wanted;
  const order = ["running", "waiting_approval", "failed", "timed_out", "queued"];
  for (const state of order) {
    const found = jobs.find((job) => job.state === state);
    if (found) return found.name;
  }
  return jobs[0]?.name ?? null;
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const ci = repo.ci();
  const run = await found(ci.run(params.id));
  const job = pickJob(run.jobs, new URL(request.url).searchParams.get("job"));
  const log = job ? await ci.logs(run.id, job) : { text: "", seq: 0 };
  return { repo: repo.summary.name, run, job, log, canRun: ci.canRun, canApprove: ci.canApprove, now: nowSeconds() };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const ci = repo.ci();
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "rerun") {
    const outcome = await ci.start(formText(form, "branch"));
    if (!outcome.ok) return failed(outcome.problem, { intent });
    throw redirect(`/${repo.summary.name}/runs/${outcome.value.runId}`);
  }
  const outcome = intent === "cancel" ? await ci.cancel(params.id) : intent === "approved" || intent === "rejected" ? await ci.decide(params.id, formText(form, "job"), intent) : null;
  if (!outcome) return data({ intent, error: "Unknown action." }, { status: 400 });
  return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
}

function useRunStream(repo: string, runId: string, live: boolean, job: string | null, initial: { text: string; seq: number }) {
  const [text, setText] = useState(initial.text);
  const revalidator = useRevalidator();
  const revalidate = useRef(revalidator.revalidate);
  revalidate.current = revalidator.revalidate;
  useEffect(() => setText(initial.text), [initial.text, job]);
  useEffect(() => {
    if (!live) return;
    const source = new EventSource(`/${repo}/runs/${runId}/events`);
    let timer: ReturnType<typeof setTimeout> | null = null;
    source.addEventListener("log", (event) => {
      const line = JSON.parse((event as MessageEvent<string>).data) as { seq: number; job: string; text: string };
      if (line.job === job && line.seq > initial.seq) setText((current) => current + line.text);
    });
    source.addEventListener("status", () => {
      timer ??= setTimeout(() => {
        timer = null;
        void revalidate.current();
      }, 500);
    });
    return () => {
      source.close();
      if (timer) clearTimeout(timer);
    };
  }, [repo, runId, live, job, initial.seq]);
  return text;
}

function JobRow({ job, selected, href, canApprove, now }: { job: CiJob; selected: boolean; href: string; canApprove: boolean; now: number }) {
  const navigation = useNavigation();
  const deciding = navigation.state === "submitting" && navigation.formData?.get("job") === job.name ? navigation.formData.get("intent") : null;
  return (
    <li className={`flex flex-col gap-2 px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none ${selected ? "bg-control" : "hover:bg-hover"}`}>
      <Link to={href} replace preventScrollReset className="flex items-center gap-2.5 text-ink" aria-current={selected ? "true" : undefined}>
        <CiStatusIcon state={job.state} />
        <span className="min-w-0 flex-1 truncate font-medium">{job.name}</span>
        <span className="shrink-0 text-xs text-faint tabular-nums">{duration(job.startedAt, job.endedAt, now)}</span>
      </Link>
      <span className="flex flex-wrap items-center gap-1.5 pl-6.5 text-xs text-muted">
        <span className="font-mono">{job.image}</span>
        {job.environment && <Badge variant="outline">{job.environment}</Badge>}
        <span>{CI_STATE_LABEL[job.state]}</span>
      </span>
      {job.reason && <span className="pl-6.5 text-xs text-muted">{job.reason}</span>}
      {job.state === "waiting_approval" && canApprove && (
        <Form method="post" className="flex gap-2 pl-6.5">
          <input type="hidden" name="job" value={job.name} />
          <Button type="submit" name="intent" value="approved" variant="primary" size="sm" loading={deciding === "approved"}>
            Approve
          </Button>
          <Button type="submit" name="intent" value="rejected" variant="secondary" size="sm" loading={deciding === "rejected"}>
            Reject
          </Button>
        </Form>
      )}
    </li>
  );
}

function LogView({ text, live, job }: { text: string; live: boolean; job: CiJob | null }) {
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const element = box.current;
    if (element && live && element.scrollHeight - element.scrollTop - element.clientHeight < 80) element.scrollTop = element.scrollHeight;
  }, [text, live]);
  if (!job) return null;
  const empty = job.state === "pending" || job.state === "queued" || job.state === "waiting_approval" || job.state === "waiting_image" || job.state === "skipped";
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <CiStatusIcon state={job.state} size={14} />
        <span className="font-medium text-ink">{job.name}</span>
        {job.failedStep !== null && job.failedStep > 0 && <span className="text-muted">failed at step {job.failedStep}: {job.steps[job.failedStep - 1]}</span>}
      </LayerCard.Secondary>
      {text ? (
        <pre ref={box} className="m-0 max-h-[70vh] overflow-y-auto bg-sunken px-4 py-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-ink">
          {text}
        </pre>
      ) : (
        <p className="m-0 px-4 py-6 text-compact text-muted">{empty ? "This job has no output yet. It starts when the jobs it needs finish." : "This job wrote no output."}</p>
      )}
    </LayerCard>
  );
}

export default function RepoRun({ loaderData, actionData }: Route.ComponentProps) {
  const { repo, run, job, log, canRun, canApprove, now } = loaderData;
  const live = !CI_ENDED.has(run.state);
  const text = useRunStream(repo, run.id, live, job, log);
  const navigation = useNavigation();
  const busy = (intent: string) => navigation.state === "submitting" && navigation.formData?.get("intent") === intent;
  const selected = run.jobs.find((candidate) => candidate.name === job) ?? null;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="m-0 flex items-center gap-2.5 text-title font-semibold tracking-[-0.022em]">
            <CiStatusIcon state={run.state} size={22} />
            {triggerText(run)}
          </h1>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-muted">
            <span>{CI_STATE_LABEL[run.state]}</span>
            <LineBadge name={run.branch} />
            <Link to={`/${repo}/commit/${run.sha}`} className="font-mono text-xs hover:text-accent-text">
              {run.sha.slice(0, 7)}
            </Link>
            {run.pull !== null && (
              <Link to={`/${repo}/pulls/${run.pull}`} className="hover:text-accent-text">
                #{run.pull}
              </Link>
            )}
            <span>
              started <Ago at={run.createdAt} now={now} />
            </span>
            {run.actor.name && <span>by {run.actor.kind === "agent" ? `${run.actor.name}'s agent` : run.actor.name}</span>}
          </span>
        </div>
        {canRun && (
          <div className="flex gap-2">
            {live ? (
              <Form method="post">
                <Button type="submit" name="intent" value="cancel" variant="secondary" icon={<StopCircleIcon />} loading={busy("cancel")}>
                  Cancel run
                </Button>
              </Form>
            ) : (
              <Form method="post">
                <input type="hidden" name="branch" value={run.branch} />
                <Button type="submit" name="intent" value="rerun" variant="secondary" icon={<ArrowClockwiseIcon />} loading={busy("rerun")}>
                  Run {run.branch} again
                </Button>
              </Form>
            )}
          </div>
        )}
      </div>
      {actionData?.error && <Banner variant="error" description={actionData.error} />}
      {!run.trusted && (
        <Banner
          title="This run is untrusted"
          description={
            <span className="flex items-start gap-2">
              <ShieldWarningIcon size={16} className="mt-px shrink-0 text-caution" aria-hidden />
              {run.trustReason} Its jobs get no secrets, and each deploy waits for a person.
            </span>
          }
        />
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <LayerCard>
          <LayerCard.Secondary>Jobs</LayerCard.Secondary>
          <ul className="m-0 list-none p-0">
            {run.jobs.map((candidate) => (
              <JobRow key={candidate.name} job={candidate} selected={candidate.name === job} href={`/${repo}/runs/${run.id}?job=${encodeURIComponent(candidate.name)}`} canApprove={canApprove} now={now} />
            ))}
          </ul>
        </LayerCard>
        <LogView text={text} live={live} job={selected} />
      </div>
    </div>
  );
}
