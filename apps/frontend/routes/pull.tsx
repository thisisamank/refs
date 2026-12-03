import { AgentAvatar, Ago, Banner, Button, InputArea, LayerCard } from "@refs/design-system";
import { GitMergeIcon, GitPullRequestIcon, TextAaIcon } from "@refs/design-system/icons";
import { MAX_BODY_LENGTH, pullLink, type Attribution, type MentionState, type OnlineAgent, type TimelineItem } from "@refs/backend/contract";
import { Fragment, useState } from "react";
import { Link, data, useFetcher, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull";
import type { loader as pullLoader } from "./pull-layout";
import { useLive } from "../components/live";
import { MentionStates, MentionTools, RUN_STATES, RunRows, agentsOn } from "../components/mentions";
import { MergeBox } from "../components/merge-box";
import { CI_STATE_LABEL, CiStatusIcon } from "../components/ci-status";
import { ReviewThreadCard, type ThreadComment } from "../components/review-thread";
import { THREAD_INTENTS, threadAction } from "../lib/threads";
import { failed, formText, found, signedIn, fullName } from "../lib/session";
import { useOnSuccess } from "../components/use-on-success";
import { ActorMark, ActorName, AgentName, EventLine, Field, Timeline, TimelineRow, openerOf, toneOf } from "../components/timeline";

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const refs = signedIn(context);
  const [timeline, agents, mentions, threads, mergeability, checks] = await Promise.all([
    pull.timeline(),
    repo.agents(),
    pull.mentions(),
    pull.threads(),
    pull.detail.status === "open" ? pull.mergeability() : null,
    repo.ci().runs({ pull: pull.detail.number, limit: 5 }),
  ]);
  return { timeline, agents, mentions, threads, mergeability, checks, canResolve: refs.viewer.agent === null && repo.summary.can.write };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "merge") {
    const outcome = await pull.merge();
    return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
  }
  if (THREAD_INTENTS.has(intent)) {
    const outcome = await threadAction(pull, intent, form);
    return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
  }
  if (intent !== "comment") return data({ intent, error: "Unknown action." }, { status: 400 });
  const then = formText(form, "toggle") === "1" ? (pull.detail.status === "open" ? "closed" : "open") : undefined;
  const outcome = await pull.comment(formText(form, "body"), then, formText(form, "assign") === "1");
  return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
}

function Comment({ by, verb, at, html, now, mentions = [] }: { by: Attribution; verb: string; at: number; html: string | null; now: number; mentions?: readonly MentionState[] }) {
  return (
    <TimelineRow tone={toneOf(by)}>
      <LayerCard>
        <LayerCard.Secondary className="font-normal">
          <ActorMark by={by} />
          <ActorName by={by} />
          <span>{verb}</span>
          <Ago at={at} now={now} />
        </LayerCard.Secondary>
        <LayerCard.Primary className="px-4 py-3">{html ? <article className="markdown" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="m-0 text-muted italic">No description provided.</p>}</LayerCard.Primary>
        <MentionStates mentions={mentions} />
      </LayerCard>
    </TimelineRow>
  );
}

function PullEvent({ event, now }: { event: Exclude<TimelineItem, { kind: "pull.commented" | "pull.opened" }>; now: number }) {
  const [icon, text] =
    event.kind === "pull.merged"
      ? [<GitMergeIcon size={14} className="text-success" />, <>merged commit <code className="font-mono text-xs">{event.data.head.slice(0, 7)}</code></>]
      : event.kind === "pull.closed"
        ? [<GitPullRequestIcon size={14} className="text-danger" />, "closed this"]
        : event.kind === "pull.reopened"
          ? [<GitPullRequestIcon size={14} className="text-success" />, "reopened this"]
          : event.kind === "pull.renamed"
            ? [<TextAaIcon size={14} />, <>changed the title from <s>{event.data.from}</s> to <span className="text-ink">{event.data.to}</span></>]
            : [null, null];
  if (!text) return null;
  return (
    <EventLine by={event.by} icon={icon}>
      <span>{text}</span>
      <Ago at={event.at} now={now} />
    </EventLine>
  );
}

function Composer({ status, agents }: { status: "open" | "closed" | "merged"; agents: readonly OnlineAgent[] }) {
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState("");
  const [round, setRound] = useState(0);
  const busy = fetcher.state !== "idle";
  useOnSuccess(fetcher, () => {
    setBody("");
    setRound((value) => value + 1);
  });
  const toggleLabel = status === "open" ? (body ? "Close with comment" : "Close pull request") : body ? "Reopen with comment" : "Reopen pull request";

  return (
    <TimelineRow tone="event">
      <LayerCard className="p-4">
        <fetcher.Form key={round} method="post" className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="comment" />
          <InputArea
            label="Add a comment"
            name="body"
            value={body}
            onValueChange={setBody}
            maxLength={MAX_BODY_LENGTH}
            rows={4}
            description="Markdown is supported. Mentioned agents receive it here, and can be assigned this pull request's branch."
          />
          <MentionTools agents={agents} body={body} onBody={setBody} canAssign={status === "open"} />
          {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
          <div className="flex flex-wrap justify-end gap-2">
            {status !== "merged" && (
              <Button type="submit" name="toggle" value="1" variant="secondary" icon={<GitPullRequestIcon size={16} />} loading={busy && fetcher.formData?.get("toggle") === "1"}>
                {toggleLabel}
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={!body.trim()} loading={busy && fetcher.formData?.get("toggle") !== "1"}>
              Comment
            </Button>
          </div>
        </fetcher.Form>
      </LayerCard>
    </TimelineRow>
  );
}

export default function PullConversation({ loaderData }: Route.ComponentProps) {
  const { timeline, agents, mentions, threads, mergeability, checks, canResolve } = loaderData;
  const threadById = new Map(threads.map((thread) => [thread.id, thread]));
  const threadComments = (thread: (typeof threads)[number]) => timeline.filter((event): event is ThreadComment => event.kind === "pull.commented" && event.data.thread === thread.id);
  const mentionsOf = (comment: string) => mentions.filter((mention) => mention.comment === comment && !RUN_STATES.has(mention.state));
  const runsOf = (comment: string) => mentions.filter((mention) => mention.comment === comment && RUN_STATES.has(mention.state));
  const { pull, now } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  const working = agentsOn(agents, pull.head);
  useLive(pull.repo);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <Timeline>
        <Comment by={openerOf(pull)} verb="opened this" at={pull.createdAt} html={pull.bodyHtml} now={now} />
        {timeline.map((event) =>
          event.kind === "pull.opened" ? null : event.kind === "pull.commented" && event.data.thread !== undefined ? (
            threadById.get(event.data.thread)?.comments[0] === event.id ? (
              <TimelineRow key={event.id} tone={toneOf(event.by)}>
                <ReviewThreadCard
                  thread={threadById.get(event.data.thread)!}
                  comments={threadComments(threadById.get(event.data.thread)!)}
                  pullBase={pullLink(pull.repo, pull.number)}
                  agents={agents}
                  canResolve={canResolve}
                  mentionsOf={(comment) => mentions.filter((mention) => mention.comment === comment)}
                  now={now}
                />
              </TimelineRow>
            ) : null
          ) : event.kind === "pull.commented" ? (
            <Fragment key={event.id}>
              <Comment by={event.by} verb="commented" at={event.at} html={event.data.html} now={now} mentions={mentionsOf(event.id)} />
              <RunRows mentions={runsOf(event.id)} />
            </Fragment>
          ) : (
            <PullEvent key={event.id} event={event as Exclude<TimelineItem, { kind: "pull.commented" | "pull.opened" }>} now={now} />
          ),
        )}
        {(mergeability || pull.status === "merged") && (
          <TimelineRow tone="event" offset="top-5">
            <MergeBox mergeability={mergeability} base={pull.base} head={pull.head} canMerge={canResolve} />
          </TimelineRow>
        )}
        <Composer status={pull.status} agents={agents} />
      </Timeline>
      <aside className="flex flex-col">
        <Field label="Checks">
          {checks.length ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {checks.map((run) => (
                <li key={run.id}>
                  <Link to={`/${pull.repo}/runs/${run.id}`} className="flex items-center gap-2 text-ink hover:text-accent-text">
                    <CiStatusIcon state={run.state} size={14} />
                    <span className="min-w-0 flex-1 truncate">{CI_STATE_LABEL[run.state]}</span>
                    <span className="font-mono text-xs text-faint">{run.sha.slice(0, 7)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-muted">No CI runs for this pull request.</span>
          )}
        </Field>
        <Field label="Agents">
          {working.length ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {working.map((agent) => (
                <li key={agent.session} className="flex items-start gap-2">
                  <AgentAvatar name={agent.runtime} size="xs" className="mt-0.5" />
                  <span className="flex min-w-0 flex-col leading-tight">
                    <AgentName agent={agent} />
                    {agent.machine && <span className="truncate text-xs text-faint">{agent.machine}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-muted">No agent is working on {pull.head}.</span>
          )}
        </Field>
      </aside>
    </div>
  );
}
