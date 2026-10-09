import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { GitMergeIcon, GitPullRequestIcon, PencilSimpleIcon, TextAaIcon } from "@phosphor-icons/react";
import { MAX_BODY_LENGTH, pullLink, taskLink, type MentionState, type OnlineAgent, type TimelineItem } from "@refs/backend/contract";
import { Avatar, formatAgo } from "@refs/design-system";
import { Fragment, useEffect, useState } from "react";
import { Link, data, useFetcher, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull";
import type { loader as pullLoader } from "./pull-layout";
import { useLive } from "../components/live";
import { MentionStates, MentionTools, RUN_STATES, RunRows, agentLabel, agentsOn } from "../components/mentions";
import { MergeBox } from "../components/merge-box";
import { ReviewThreadCard, type ThreadComment } from "../components/review-thread";
import { THREAD_INTENTS, threadAction } from "../lib/threads";
import { failed, formText, found, signedIn, fullName } from "../lib/session";

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const refs = signedIn(context);
  const [timeline, agents, mentions, threads, mergeability] = await Promise.all([
    pull.timeline(),
    repo.agents(),
    pull.mentions(),
    pull.threads(),
    pull.detail.status === "open" ? pull.mergeability() : null,
  ]);
  return { timeline, agents, mentions, threads, mergeability, canResolve: refs.viewer.agent === null && repo.summary.can.write };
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

function actorName(by: TimelineItem["by"]): string {
  return by.onBehalfOf ? `${by.actor.name} for ${by.onBehalfOf.name}` : by.actor.name;
}

function Comment({ author, verb, at, html, now, mentions = [] }: { author: string; verb: string; at: number; html: string | null; now: number; mentions?: readonly MentionState[] }) {
  return (
    <div className="relative flex gap-3">
      <span className="relative z-1 mt-1 hidden sm:block">
        <Avatar name={author} size="base" />
      </span>
      <LayerCard className="min-w-0 flex-1">
        <LayerCard.Secondary className="font-normal">
          <span className="font-semibold text-kumo-default">{author}</span> {verb} {formatAgo(at, now)}
        </LayerCard.Secondary>
        <LayerCard.Primary className="px-5 py-4">{html ? <article className="markdown" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="m-0 text-kumo-subtle italic">No description provided.</p>}</LayerCard.Primary>
        <MentionStates mentions={mentions} />
      </LayerCard>
    </div>
  );
}

function EventRow({ event, now }: { event: Exclude<TimelineItem, { kind: "pull.commented" | "pull.opened" }>; now: number }) {
  const [icon, text] =
    event.kind === "pull.merged"
      ? [<GitMergeIcon size={16} className="text-[var(--color-kumo-badge-purple)]" />, <>merged commit <code className="text-xs">{event.data.head.slice(0, 7)}</code></>]
      : event.kind === "pull.closed"
        ? [<GitPullRequestIcon size={16} className="text-kumo-danger" />, "closed this"]
        : event.kind === "pull.reopened"
          ? [<GitPullRequestIcon size={16} className="text-kumo-success" />, "reopened this"]
          : event.kind === "pull.renamed"
            ? [<TextAaIcon size={16} />, <>changed the title from <s>{event.data.from}</s> to {event.data.to}</>]
            : [null, null];
  if (!text) return null;
  return (
    <div className="relative flex items-center gap-3 py-1 text-sm text-kumo-subtle sm:pl-[52px]">
      <span className="relative z-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-kumo-recessed ring-4 ring-kumo-canvas">{icon}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-1">
        <Avatar name={event.by.actor.name} />
        <span className="font-semibold text-kumo-default">{actorName(event.by)}</span> {text} {formatAgo(event.at, now)}
      </span>
    </div>
  );
}

function Composer({ status, agents, task }: { status: "open" | "closed" | "merged"; agents: readonly OnlineAgent[]; task: number | null }) {
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState("");
  const [round, setRound] = useState(0);
  const busy = fetcher.state !== "idle";
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error) {
      setBody("");
      setRound((value) => value + 1);
    }
  }, [fetcher.state, fetcher.data]);
  const toggleLabel = status === "open" ? (body ? "Close with comment" : "Close pull request") : body ? "Reopen with comment" : "Reopen pull request";

  return (
    <div className="relative flex gap-3">
      <span className="relative z-1 mt-1 hidden sm:block">
        <span className="flex size-8 items-center justify-center rounded-full bg-kumo-recessed ring-4 ring-kumo-canvas">
          <PencilSimpleIcon size={16} className="text-kumo-subtle" />
        </span>
      </span>
      <LayerCard className="min-w-0 flex-1 p-4">
        <fetcher.Form key={round} method="post" className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="comment" />
          <InputArea
            label="Add a comment"
            name="body"
            value={body}
            onValueChange={setBody}
            maxLength={MAX_BODY_LENGTH}
            rows={5}
            description={task === null ? "Markdown is supported. Mentioned agents receive it here." : `Markdown is supported. Mentioned agents receive it here, and can be assigned task #${task}.`}
          />
          <MentionTools agents={agents} body={body} onBody={setBody} canAssign={status === "open" && task !== null} />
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
    </div>
  );
}

function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-b border-kumo-hairline pb-4 last:border-b-0">
      <h2 className="m-0 text-sm font-semibold text-kumo-subtle">{title}</h2>
      {children}
    </section>
  );
}

export default function PullConversation({ loaderData }: Route.ComponentProps) {
  const { timeline, agents, mentions, threads, mergeability, canResolve } = loaderData;
  const threadById = new Map(threads.map((thread) => [thread.id, thread]));
  const threadComments = (thread: (typeof threads)[number]) => timeline.filter((event): event is ThreadComment => event.kind === "pull.commented" && event.data.thread === thread.id);
  const mentionsOf = (comment: string) => mentions.filter((mention) => mention.comment === comment && !RUN_STATES.has(mention.state));
  const runsOf = (comment: string) => mentions.filter((mention) => mention.comment === comment && RUN_STATES.has(mention.state));
  const { pull, now } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  const working = agentsOn(agents, { branch: pull.head, task: pull.task?.number ?? null });
  useLive(pull.repo);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="relative flex flex-col gap-4">
        <span aria-hidden="true" className="absolute top-0 bottom-0 left-4 hidden w-0.5 bg-kumo-hairline sm:block" />
        <Comment author={pull.author.name} verb="opened this" at={pull.createdAt} html={pull.bodyHtml} now={now} />
        {timeline.map((event) =>
          event.kind === "pull.opened" ? null : event.kind === "pull.commented" && event.data.thread !== undefined ? (
            threadById.get(event.data.thread)?.comments[0] === event.id ? (
              <div key={event.id} className="relative flex gap-3">
                <span className="relative z-1 mt-1 hidden sm:block">
                  <Avatar name={event.by.actor.name} size="base" />
                </span>
                <ReviewThreadCard
                  thread={threadById.get(event.data.thread)!}
                  comments={threadComments(threadById.get(event.data.thread)!)}
                  pullBase={pullLink(pull.repo, pull.number)}
                  agents={agents}
                  task={pull.task?.number ?? null}
                  canResolve={canResolve}
                  mentionsOf={(comment) => mentions.filter((mention) => mention.comment === comment)}
                  now={now}
                />
              </div>
            ) : null
          ) : event.kind === "pull.commented" ? (
            <Fragment key={event.id}>
              <Comment author={actorName(event.by)} verb="commented" at={event.at} html={event.data.html} now={now} mentions={mentionsOf(event.id)} />
              <RunRows mentions={runsOf(event.id)} />
            </Fragment>
          ) : (
            <EventRow key={event.id} event={event as Exclude<TimelineItem, { kind: "pull.commented" | "pull.opened" }>} now={now} />
          ),
        )}
        {mergeability && (
          <div className="relative flex gap-3">
            <span className="relative z-1 mt-1 hidden sm:block">
              <span className="flex size-8 items-center justify-center rounded-full bg-kumo-recessed ring-4 ring-kumo-canvas">
                <GitMergeIcon size={16} className="text-kumo-subtle" />
              </span>
            </span>
            <MergeBox mergeability={mergeability} base={pull.base} head={pull.head} canMerge={canResolve} />
          </div>
        )}
        <Composer status={pull.status} agents={agents} task={pull.task?.number ?? null} />
      </div>
      <aside className="flex flex-col gap-4">
        <SidebarSection title="Task">
          {pull.task ? (
            <Link to={taskLink(pull.repo, pull.task.number)} className="text-sm text-kumo-link">
              #{pull.task.number} {pull.task.title}
            </Link>
          ) : (
            <span className="text-sm text-kumo-subtle">Not linked to a task</span>
          )}
        </SidebarSection>
        <SidebarSection title="Branches">
          <span className="font-mono text-sm">
            {pull.head} → {pull.base}
          </span>
        </SidebarSection>
        <SidebarSection title="Agents">
          {working.length ? (
            working.map((agent) => (
              <span key={agent.session} className="flex items-center gap-2 text-sm">
                <span className="size-2 shrink-0 rounded-full bg-kumo-success" aria-hidden /> {agentLabel(agent)}
              </span>
            ))
          ) : (
            <span className="text-sm text-kumo-subtle">No agent is working on {pull.head}.</span>
          )}
        </SidebarSection>
      </aside>
    </div>
  );
}
