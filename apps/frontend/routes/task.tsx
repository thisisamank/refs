import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, NONE } from "@refs/backend/contract";
import { Banner } from "@cloudflare/kumo/components/banner";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { Checkbox } from "@cloudflare/kumo/components/checkbox";
import { Dialog } from "@cloudflare/kumo/components/dialog";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { Input, InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import {
  ArrowsLeftRightIcon,
  AtIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  ClockIcon,
  DotsThreeIcon,
  GearIcon,
  GitDiffIcon,
  PencilSimpleIcon,
  RecordIcon,
  ShieldWarningIcon,
  TagIcon,
  TextAaIcon,
  TrashIcon,
  UserCircleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Fragment, useEffect, useState } from "react";
import { Link, data, redirect, useFetcher } from "react-router";
import type { Route } from "./+types/task";
import { taskLink, type Choice, type Label, type MentionState, type OnlineAgent, type Outcome, type TaskStatus, type TimelineItem } from "@refs/backend/contract";
import { Avatar } from "@refs/design-system";
import { LabelBadge, LabelPicker, StatusBadge, StatusIcon } from "@refs/design-system";
import { formatAgo, formatDate } from "@refs/design-system";
import { useLive } from "../components/live";
import { PermissionRequests } from "../components/permission-requests";
import { failed, formList, formText, found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: loaderData ? `${loaderData.task.title} · ${loaderData.task.repo}#${loaderData.task.number} · refs` : "Task · refs" }];

function opposite(status: TaskStatus): TaskStatus {
  return status === "open" ? "closed" : "open";
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  const { detail } = task;
  if (detail.repo !== params.repo || String(detail.number) !== params.number) throw redirect(taskLink(detail.repo, detail.number));
  const repo = await refs.repo(detail.repo);
  const [timeline, choices, agents, mentions, permissions] = await Promise.all([task.timeline(), refs.taskChoices(), repo.agents(), task.mentions(), task.permissions()]);
  return { task: detail, timeline, choices, agents, mentions, permissions, now: Math.floor(Date.now() / 1000) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  const respond = (outcome: Outcome<unknown>) => (outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent }));

  switch (intent) {
    case "comment": {
      const body = formText(form, "body");
      const then = formText(form, "toggle") === "1" ? opposite(task.detail.status) : undefined;
      return respond(await (!body && then ? task.setStatus(then) : task.comment(body, then, formText(form, "assign") === "1")));
    }
    case "title":
      return respond(await task.rename(formText(form, "title")));
    case "description":
      return respond(await task.describe(formText(form, "body"), formText(form, "assign") === "1"));
    case "assignee": {
      const assignee = formText(form, "assignee");
      return respond(await task.assign(assignee && assignee !== NONE ? assignee : null));
    }
    case "repo": {
      const outcome = await task.transfer(formText(form, "repo"));
      if (outcome.ok) throw redirect(taskLink(outcome.value.repo, outcome.value.number));
      return respond(outcome);
    }
    case "labels":
      return respond(await task.setLabels(formList(form, "label")));
    case "permission": {
      const repo = await refs.repo(task.detail.repo);
      return respond(await repo.decidePermission(formText(form, "session"), formText(form, "request"), formText(form, "behavior") === "allow" ? "allow" : "deny"));
    }
    case "edit-comment":
      return respond(await found(task.editComment(formText(form, "comment"), formText(form, "body"))));
    case "delete-comment":
      return respond(await found(task.deleteComment(formText(form, "comment"))));
    default:
      return data({ intent, error: "Unknown action." }, { status: 400 });
  }
}

type Event = Exclude<TimelineItem, { kind: "task.commented" | "task.opened" }>;

function TitleEditor({ title, number }: { title: string; number: number }) {
  const fetcher = useFetcher<typeof action>();
  const [editing, setEditing] = useState(false);
  const saving = fetcher.state !== "idle";
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error) setEditing(false);
  }, [fetcher.state, fetcher.data]);

  if (!editing) {
    return (
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="m-0 min-w-0 text-3xl font-semibold break-words">
          {title} <span className="font-normal text-kumo-subtle">#{number}</span>
        </h1>
        <Button variant="secondary" icon={<PencilSimpleIcon />} onClick={() => setEditing(true)}>
          Edit title
        </Button>
      </div>
    );
  }
  return (
    <fetcher.Form method="post" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="intent" value="title" />
      <div className="min-w-72 flex-1">
        <Input key={title} aria-label="Title" name="title" defaultValue={title} maxLength={MAX_TITLE_LENGTH} required autoFocus size="lg" />
      </div>
      <Button type="submit" variant="primary" loading={saving}>
        Save
      </Button>
      <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      {fetcher.data?.error && <p className="m-0 w-full text-sm text-kumo-danger">{fetcher.data.error}</p>}
    </fetcher.Form>
  );
}

function agentLabel(agent: OnlineAgent): string {
  return [agent.runtime, agent.onBehalfOf.name, agent.machine, agent.session.slice(0, 4)].filter(Boolean).join(" · ");
}

function MentionTools({ agents, body, onBody, canAssign }: { agents: readonly OnlineAgent[]; body: string; onBody: (body: string) => void; canAssign: boolean }) {
  const [assign, setAssign] = useState(false);
  const mentioned = agents.filter((agent) => body.includes(`@agent/${agent.session}`));
  const insert = (agent: OnlineAgent) => onBody(`${body}${body && !/\s$/.test(body) ? " " : ""}@agent/${agent.session} `);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <Button type="button" variant="secondary" size="sm" icon={<AtIcon size={16} />} disabled={agents.length === 0} title={agents.length ? undefined : "No agents are online on this repository"}>
              Mention agent
            </Button>
          }
        />
        <DropdownMenu.Content align="start">
          {agents.map((agent) => (
            <DropdownMenu.Item key={agent.session} onClick={() => insert(agent)}>
              {agentLabel(agent)}
              <span className="ml-2 text-kumo-subtle">
                {agent.task ? `#${agent.task.number}` : "idle"} · active {formatAgo(agent.lastSeen, Math.floor(Date.now() / 1000))}
              </span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu>
      {canAssign && mentioned.length > 0 && (
        <Checkbox label={`Assign this task to ${mentioned.map(agentLabel).join(", ")}`} checked={assign} onCheckedChange={(checked) => setAssign(checked === true)} />
      )}
      <input type="hidden" name="assign" value={canAssign && assign && mentioned.length > 0 ? "1" : ""} />
    </div>
  );
}

const MENTION_TEXT: Record<MentionState["state"], (agent: string) => string> = {
  delivered: (agent) => `Delivered to ${agent}`,
  waiting: (agent) => `Waiting for ${agent}: it picks this up at its next prompt or tool call`,
  offline: (agent) => `${agent} went offline before picking this up`,
  working: (agent) => `A sub-agent of ${agent} is working on this`,
  approval: (agent) => `A sub-agent of ${agent} is waiting for approval`,
  answered: (agent) => `A sub-agent of ${agent} answered this`,
  failed: (agent) => `A sub-agent of ${agent} couldn't finish this`,
};

const RUN_STATES: ReadonlySet<MentionState["state"]> = new Set(["working", "approval", "answered", "failed"]);

function RunRows({ mentions }: { mentions: readonly MentionState[] }) {
  return mentions.map((mention, index) => (
    <div key={index} className="relative flex items-center gap-3 py-1 text-sm text-kumo-subtle sm:pl-[52px]">
      <span className="relative z-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-kumo-recessed ring-4 ring-kumo-canvas">
        <MentionIcon state={mention.state} />
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {MENTION_TEXT[mention.state](mention.agent)}
        {mention.reason && `: ${mention.reason}`}
      </span>
    </div>
  ));
}

function MentionIcon({ state }: { state: MentionState["state"] }) {
  if (state === "delivered" || state === "answered") return <CheckCircleIcon size={16} className="text-kumo-success" />;
  if (state === "approval") return <ShieldWarningIcon size={16} className="text-kumo-warning" />;
  if (state === "failed") return <WarningCircleIcon size={16} className="text-kumo-danger" />;
  if (state === "working") return <CircleNotchIcon size={16} className="animate-spin" />;
  return <ClockIcon size={16} />;
}

function MentionStates({ mentions }: { mentions: readonly MentionState[] }) {
  if (!mentions.length) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 border-t border-kumo-hairline px-5 py-2.5 text-sm text-kumo-subtle">
      {mentions.map((mention, index) => (
        <li key={index} className="flex items-center gap-2">
          <MentionIcon state={mention.state} />
          {MENTION_TEXT[mention.state](mention.agent)}
        </li>
      ))}
    </ul>
  );
}

function MarkdownEditor({
  intent,
  body: initial,
  commentId,
  onDone,
  submit,
  agents,
  canAssign,
}: {
  intent: string;
  body: string;
  commentId?: string;
  onDone: () => void;
  submit: string;
  agents: readonly OnlineAgent[];
  canAssign: boolean;
}) {
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState(initial);
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error) onDone();
  }, [fetcher.state, fetcher.data]);
  return (
    <fetcher.Form method="post" className="flex flex-col gap-3">
      <input type="hidden" name="intent" value={intent} />
      {commentId !== undefined && <input type="hidden" name="comment" value={commentId} />}
      <InputArea aria-label="Markdown" name="body" value={body} onValueChange={setBody} maxLength={MAX_BODY_LENGTH} rows={8} autoFocus />
      <MentionTools agents={agents} body={body} onBody={setBody} canAssign={canAssign} />
      {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={fetcher.state !== "idle"}>
          {submit}
        </Button>
      </div>
    </fetcher.Form>
  );
}

function DeleteComment({ commentId, open, onOpenChange }: { commentId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog size="sm" className="p-6">
        <Dialog.Title className="m-0 text-lg font-semibold">Delete comment?</Dialog.Title>
        <Dialog.Description className="mt-2 mb-5 text-kumo-subtle">This can't be undone.</Dialog.Description>
        <fetcher.Form method="post" className="flex justify-end gap-2">
          <input type="hidden" name="intent" value="delete-comment" />
          <input type="hidden" name="comment" value={commentId} />
          <Dialog.Close render={(props) => <Button {...props} variant="secondary">Cancel</Button>} />
          <Button type="submit" variant="destructive" loading={fetcher.state !== "idle"}>
            Delete
          </Button>
        </fetcher.Form>
      </Dialog>
    </Dialog.Root>
  );
}

function CommentCard({
  author,
  verb,
  at,
  edited,
  html,
  body,
  now: current,
  editIntent,
  commentId,
  canEdit,
  canDelete,
  emptyText,
  agents,
  mentions,
  canAssign = false,
}: {
  author: string;
  verb: string;
  at: number;
  edited: boolean;
  html: string | null;
  body: string;
  now: number;
  editIntent: string;
  commentId?: string;
  canEdit: boolean;
  canDelete: boolean;
  emptyText?: string;
  agents: readonly OnlineAgent[];
  mentions: readonly MentionState[];
  canAssign?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <div className="relative flex gap-3">
      <span className="relative z-1 mt-1 hidden sm:block">
        <Avatar name={author} size="base" />
      </span>
      <LayerCard className="min-w-0 flex-1">
        <LayerCard.Secondary className="flex items-center justify-between gap-3 font-normal">
          <span className="min-w-0 truncate">
            <span className="font-semibold text-kumo-default">{author}</span> {verb} {formatAgo(at, current)}
            {edited && <span className="text-kumo-subtle"> · edited</span>}
          </span>
          {(canEdit || canDelete) && (
            <DropdownMenu>
              <DropdownMenu.Trigger
                render={
                  <Button variant="ghost" size="sm" shape="square" aria-label="Comment actions">
                    <DotsThreeIcon size={18} weight="bold" />
                  </Button>
                }
              />
              <DropdownMenu.Content align="end">
                {canEdit && (
                  <DropdownMenu.Item icon={<PencilSimpleIcon />} onClick={() => setEditing(true)}>
                    Edit
                  </DropdownMenu.Item>
                )}
                {canDelete && (
                  <DropdownMenu.Item variant="danger" icon={<TrashIcon />} onClick={() => setDeleting(true)}>
                    Delete
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu>
          )}
        </LayerCard.Secondary>
        <LayerCard.Primary className="px-5 py-4">
          {editing ? (
            <MarkdownEditor intent={editIntent} body={body} commentId={commentId} onDone={() => setEditing(false)} submit="Save" agents={agents} canAssign={canAssign} />
          ) : html ? (
            <article className="markdown" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="m-0 text-kumo-subtle italic">{emptyText}</p>
          )}
        </LayerCard.Primary>
        <MentionStates mentions={mentions} />
      </LayerCard>
      {commentId !== undefined && canDelete && <DeleteComment commentId={commentId} open={deleting} onOpenChange={setDeleting} />}
    </div>
  );
}

function eventIcon(kind: Event["kind"]) {
  switch (kind) {
    case "task.closed":
      return <CheckCircleIcon size={16} weight="fill" className="text-kumo-subtle" />;
    case "task.reopened":
      return <RecordIcon size={16} className="text-kumo-success" />;
    case "task.assigned":
    case "task.unassigned":
      return <UserCircleIcon size={16} />;
    case "task.transferred":
      return <ArrowsLeftRightIcon size={16} />;
    case "task.labeled":
    case "task.unlabeled":
      return <TagIcon size={16} />;
    default:
      return <TextAaIcon size={16} />;
  }
}

function EventDescription({ event }: { event: Event }) {
  switch (event.kind) {
    case "task.closed":
      return <>closed this</>;
    case "task.reopened":
      return <>reopened this</>;
    case "task.assigned":
      return (
        <>
          assigned <span className="font-medium text-kumo-default">{event.data.assignee.name}</span>
        </>
      );
    case "task.unassigned":
      return (
        <>
          unassigned <span className="font-medium text-kumo-default">{event.data.assignee.name}</span>
        </>
      );
    case "task.transferred":
      return (
        <>
          transferred this from <span className="font-medium text-kumo-default">{event.data.from.repo}</span> to{" "}
          <span className="font-medium text-kumo-default">{event.data.to.repo}</span>
        </>
      );
    case "task.labeled":
      return (
        <>
          added <LabelBadge label={event.data.label} />
        </>
      );
    case "task.unlabeled":
      return (
        <>
          removed <LabelBadge label={event.data.label} />
        </>
      );
    case "task.renamed":
      return (
        <>
          changed the title <span className="line-through">{event.data.from}</span> <span className="font-medium text-kumo-default">{event.data.to}</span>
        </>
      );
    default:
      return null;
  }
}

function actorName(by: TimelineItem["by"]): string {
  return by.onBehalfOf ? `${by.actor.name} for ${by.onBehalfOf.name}` : by.actor.name;
}

function EventRow({ event, now: current }: { event: Event; now: number }) {
  return (
    <div className="relative flex items-center gap-3 py-1 text-sm text-kumo-subtle sm:pl-[52px]">
      <span className="relative z-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-kumo-recessed ring-4 ring-kumo-canvas">{eventIcon(event.kind)}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-1">
        <Avatar name={event.by.actor.name} />
        <span className="font-semibold text-kumo-default">{actorName(event.by)}</span> <EventDescription event={event} /> {formatAgo(event.at, current)}
      </span>
    </div>
  );
}

function Composer({ status, agents }: { status: "open" | "closed"; agents: readonly OnlineAgent[] }) {
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState("");
  const [round, setRound] = useState(0);
  const busy = fetcher.state !== "idle";
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error && fetcher.data.intent === "comment") {
      setBody("");
      setRound((value) => value + 1);
    }
  }, [fetcher.state, fetcher.data]);
  const toggleLabel = status === "open" ? (body ? "Close with comment" : "Close task") : body ? "Reopen with comment" : "Reopen task";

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
          <InputArea label="Add a comment" name="body" value={body} onValueChange={setBody} maxLength={MAX_BODY_LENGTH} rows={5} description="Markdown is supported. Mention an online agent to send it this comment." />
          <MentionTools agents={agents} body={body} onBody={setBody} canAssign={status === "open"} />
          {fetcher.data?.intent === "comment" && fetcher.data.error && <Banner variant="error" description={fetcher.data.error} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="submit" name="toggle" value="1" variant="secondary" icon={<StatusIcon status={status === "open" ? "closed" : "open"} size={16} />} loading={busy && fetcher.formData?.get("toggle") === "1"}>
              {toggleLabel}
            </Button>
            <Button type="submit" variant="primary" disabled={!body.trim()} loading={busy && fetcher.formData?.get("toggle") !== "1"}>
              Comment
            </Button>
          </div>
        </fetcher.Form>
      </LayerCard>
    </div>
  );
}

function SidebarSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-b border-kumo-hairline pb-4 last:border-b-0">
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-sm font-semibold text-kumo-subtle">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function settingsTrigger(label: string) {
  return (
    <Button variant="ghost" size="sm" shape="square" aria-label={label}>
      <GearIcon size={16} />
    </Button>
  );
}

function SinglePicker({ intent, field, label, options, current, empty }: { intent: string; field: string; label: string; options: readonly Choice[]; current: string | null; empty?: string }) {
  const fetcher = useFetcher<typeof action>();
  const pending = fetcher.formData?.get(field);
  const value = typeof pending === "string" ? pending : (current ?? NONE);
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger render={settingsTrigger(label)} />
      <DropdownMenu.Content align="end" className="max-h-96 min-w-56 overflow-y-auto">
        <div className="px-2 py-1.5 text-sm font-semibold text-kumo-subtle">{label}</div>
        <DropdownMenu.RadioGroup value={value} onValueChange={(next) => fetcher.submit({ intent, [field]: String(next) }, { method: "post" })}>
          {empty && <DropdownMenu.RadioItem value={NONE}>{empty}</DropdownMenu.RadioItem>}
          {options.map((option) => (
            <DropdownMenu.RadioItem key={option.id} value={option.id}>
              {option.name}
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

function LabelsSection({ repo, all, current }: { repo: string; all: readonly Label[]; current: readonly Label[] }) {
  const fetcher = useFetcher<typeof action>();
  const [selected, setSelected] = useState(current.map((label) => label.id));
  useEffect(() => setSelected(current.map((label) => label.id)), [current.map((label) => label.id).join()]);
  const save = () => {
    const before = current.map((label) => label.id).sort().join();
    if (before === [...selected].sort().join()) return;
    const form = new FormData();
    form.set("intent", "labels");
    for (const id of selected) form.append("label", id);
    fetcher.submit(form, { method: "post" });
  };
  const shown = all.filter((label) => selected.includes(label.id));
  return (
    <SidebarSection title="Labels" action={<LabelPicker labels={all} selected={selected} onToggle={(id, checked) => setSelected((previous) => (checked ? [...new Set([...previous, id])] : previous.filter((value) => value !== id)))} onClose={save} trigger={settingsTrigger("Edit labels")} />}>
      {shown.length ? (
        <div className="flex flex-wrap gap-1.5">
          {shown.map((label) => (
            <LabelBadge key={label.id} label={label} href={`/${repo}/tasks?label=${encodeURIComponent(label.name)}`} />
          ))}
        </div>
      ) : (
        <span className="text-sm text-kumo-subtle">None yet</span>
      )}
    </SidebarSection>
  );
}

export default function TaskPage({ loaderData }: Route.ComponentProps) {
  const { task, timeline, choices, agents, mentions, permissions, now: current } = loaderData;
  useLive(task.repo, task.number);
  const mentionsOf = (comment: string | null) => mentions.filter((mention) => mention.comment === comment && !RUN_STATES.has(mention.state));
  const runsOf = (comment: string | null) => mentions.filter((mention) => mention.comment === comment && RUN_STATES.has(mention.state));
  const working = agents.filter((agent) => agent.task?.number === task.number);

  return (
    <>
      <div className="mb-8 flex flex-col gap-3 border-b border-kumo-line pb-6">
        <TitleEditor title={task.title} number={task.number} />
        <div className="flex flex-wrap items-center gap-2 text-kumo-subtle">
          <StatusBadge status={task.status} />
          <span>
            <span className="font-medium text-kumo-default">{task.author.name}</span> opened this {formatAgo(task.createdAt, current)}
            {task.comments > 0 && ` · ${task.comments} ${task.comments === 1 ? "comment" : "comments"}`}
          </span>
        </div>
        <div>
          <LinkButton variant="secondary" icon={<GitDiffIcon />} href={`${taskLink(task.repo, task.number)}/changes`}>
            Review changes
          </LinkButton>
        </div>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="relative flex flex-col gap-4">
          <span aria-hidden="true" className="absolute top-0 bottom-0 left-4 hidden w-0.5 bg-kumo-hairline sm:block" />
          <CommentCard
            author={task.author.name}
            verb="opened this"
            at={task.createdAt}
            edited={task.updatedAt > task.createdAt && task.body !== ""}
            html={task.bodyHtml}
            body={task.body}
            now={current}
            editIntent="description"
            canEdit
            canDelete={false}
            emptyText="No description provided."
            agents={agents}
            mentions={mentionsOf(null)}
            canAssign={task.status === "open"}
          />
          <RunRows mentions={runsOf(null)} />
          {timeline.map((event) =>
            event.kind === "task.opened" ? null : event.kind === "task.commented" ? (
              <Fragment key={event.id}>
                <CommentCard
                  author={actorName(event.by)}
                  verb="commented"
                  at={event.at}
                  edited={event.data.editedAt !== null}
                  html={event.data.html}
                  body={event.data.body}
                  now={current}
                  editIntent="edit-comment"
                  commentId={event.id}
                  canEdit={event.can?.edit ?? false}
                  canDelete={event.can?.delete ?? false}
                  agents={agents}
                  mentions={mentionsOf(event.id)}
                />
                <RunRows mentions={runsOf(event.id)} />
              </Fragment>
            ) : (
              <EventRow key={event.id} event={event} now={current} />
            ),
          )}
          <PermissionRequests requests={permissions} now={current} timeline />
          <Composer status={task.status} agents={agents} />
        </div>
        <aside className="flex flex-col gap-4">
          <SidebarSection title="Assignee" action={<SinglePicker intent="assignee" field="assignee" label="Assign to" options={choices.people} current={task.assignee?.id ?? null} empty="Unassigned" />}>
            {task.assignee ? (
              <span className="flex items-center gap-2">
                <Avatar name={task.assignee.name} /> {task.assignee.name}
              </span>
            ) : (
              <span className="text-sm text-kumo-subtle">No one assigned</span>
            )}
          </SidebarSection>
          <SidebarSection title="Agents">
            {working.length ? (
              working.map((agent) => (
                <span key={agent.session} className="flex items-center gap-2 text-sm">
                  <span className="size-2 shrink-0 rounded-full bg-kumo-success" aria-hidden /> {agentLabel(agent)}
                </span>
              ))
            ) : (
              <span className="text-sm text-kumo-subtle">No agent is working on this. Mention one and assign the task.</span>
            )}
          </SidebarSection>
          <LabelsSection repo={task.repo} all={choices.labels} current={task.labels} />
          <SidebarSection title="Repository" action={<SinglePicker intent="repo" field="repo" label="Transfer to repository" options={choices.repos} current={task.repo} />}>
            <Link to={`/${task.repo}`} className="text-kumo-link">
              {task.repo}
            </Link>
          </SidebarSection>
          <SidebarSection title="Details">
            <span className="text-sm text-kumo-subtle">Opened {formatDate(task.createdAt)}</span>
            {task.status === "closed" && task.closedAt && <span className="text-sm text-kumo-subtle">Closed {formatDate(task.closedAt)}</span>}
          </SidebarSection>
        </aside>
      </div>
    </>
  );
}
