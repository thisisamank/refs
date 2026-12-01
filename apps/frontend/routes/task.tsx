import { MAX_BODY_LENGTH, NONE } from "@refs/backend/contract";
import { Ago, Avatar, Banner, Button, Dialog, DropdownMenu, InputArea, LayerCard } from "@refs/design-system";
import {
  ArrowsLeftRightIcon,
  CheckCircleIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  RecordIcon,
  TagIcon,
  TextAaIcon,
  TrashIcon,
  UserCircleIcon,
} from "@refs/design-system/icons";
import { useEffect, useState } from "react";
import { Link, data, redirect, useFetcher } from "react-router";
import type { Route } from "./+types/task";
import { pullLink, taskLink, type Attribution, type Choice, type Label, type Outcome, type TaskStatus, type TimelineItem } from "@refs/backend/contract";
import { LabelBadge, LabelPicker, StatusBadge, StatusIcon } from "@refs/design-system";
import { useLive } from "../components/live";
import { failed, formList, formText, found, signedIn, fullName, nowSeconds } from "../lib/session";
import { TitleEditor } from "../components/title-editor";
import { useOnSuccess } from "../components/use-on-success";
import { useLabelCreation } from "../components/label-creation";
import { ActorMark, ActorName, EventLine, Field, GearButton, Timeline, TimelineRow, human, toneOf } from "../components/timeline";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: loaderData ? `${loaderData.task.title} · ${loaderData.task.repo}#${loaderData.task.number} · refs` : "Task · refs" }];

function opposite(status: TaskStatus): TaskStatus {
  return status === "open" ? "closed" : "open";
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(fullName(params), Number(params.number)));
  const { detail } = task;
  if (detail.repo !== fullName(params) || String(detail.number) !== params.number) throw redirect(taskLink(detail.repo, detail.number));
  const [timeline, choices] = await Promise.all([task.timeline(), refs.taskChoices()]);
  return { task: detail, timeline, choices, now: nowSeconds() };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(fullName(params), Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  const respond = (outcome: Outcome<unknown>) => (outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent }));

  switch (intent) {
    case "comment": {
      const body = formText(form, "body");
      const then = formText(form, "toggle") === "1" ? opposite(task.detail.status) : undefined;
      return respond(await (!body && then ? task.setStatus(then) : task.comment(body, then)));
    }
    case "title":
      return respond(await task.rename(formText(form, "title")));
    case "description":
      return respond(await task.describe(formText(form, "body")));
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
    case "edit-comment":
      return respond(await found(task.editComment(formText(form, "comment"), formText(form, "body"))));
    case "delete-comment":
      return respond(await found(task.deleteComment(formText(form, "comment"))));
    default:
      return data({ intent, error: "Unknown action." }, { status: 400 });
  }
}

type Event = Exclude<TimelineItem, { kind: "task.commented" | "task.opened" }>;

function MarkdownEditor({
  intent,
  body: initial,
  commentId,
  onDone,
  submit,
}: {
  intent: string;
  body: string;
  commentId?: string;
  onDone: () => void;
  submit: string;
}) {
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState(initial);
  useOnSuccess(fetcher, onDone);
  return (
    <fetcher.Form method="post" className="flex flex-col gap-3">
      <input type="hidden" name="intent" value={intent} />
      {commentId !== undefined && <input type="hidden" name="comment" value={commentId} />}
      <InputArea aria-label="Markdown" name="body" value={body} onValueChange={setBody} maxLength={MAX_BODY_LENGTH} rows={8} autoFocus />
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
        <Dialog.Description className="mt-2 mb-5 text-muted">This can't be undone.</Dialog.Description>
        <fetcher.Form method="post" className="flex justify-end gap-2">
          <input type="hidden" name="intent" value="delete-comment" />
          <input type="hidden" name="comment" value={commentId} />
          <Dialog.Close render={(props) => <Button {...props} variant="secondary">Cancel</Button>} />
          <Button type="submit" variant="primary" loading={fetcher.state !== "idle"}>
            Delete
          </Button>
        </fetcher.Form>
      </Dialog>
    </Dialog.Root>
  );
}

function CommentCard({
  by,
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
}: {
  by: Attribution;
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
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <TimelineRow tone={toneOf(by)}>
      <LayerCard>
        <LayerCard.Secondary className="flex items-center justify-between gap-3 py-1.5 font-normal">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 py-1">
            <ActorMark by={by} />
            <ActorName by={by} />
            <span>{verb}</span>
            <Ago at={at} now={current} />
            {edited && <span className="text-faint">· edited</span>}
          </span>
          {(canEdit || canDelete) && (
            <DropdownMenu>
              <DropdownMenu.Trigger
                render={
                  <Button variant="ghost" size="sm" shape="square" className="hit-area" aria-label="Comment actions">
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
        <LayerCard.Primary className="px-4 py-3">
          {editing ? (
            <MarkdownEditor intent={editIntent} body={body} commentId={commentId} onDone={() => setEditing(false)} submit="Save" />
          ) : html ? (
            <article className="markdown" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="m-0 text-muted italic">{emptyText}</p>
          )}
        </LayerCard.Primary>
      </LayerCard>
      {commentId !== undefined && canDelete && <DeleteComment commentId={commentId} open={deleting} onOpenChange={setDeleting} />}
    </TimelineRow>
  );
}

function eventIcon(kind: Event["kind"]) {
  switch (kind) {
    case "task.closed":
      return <CheckCircleIcon size={14} weight="fill" />;
    case "task.reopened":
      return <RecordIcon size={14} className="text-success" />;
    case "task.assigned":
    case "task.unassigned":
      return <UserCircleIcon size={14} />;
    case "task.transferred":
      return <ArrowsLeftRightIcon size={14} />;
    case "task.labeled":
    case "task.unlabeled":
      return <TagIcon size={14} />;
    default:
      return <TextAaIcon size={14} />;
  }
}

function EventDescription({ event, repo }: { event: Event; repo: string }) {
  switch (event.kind) {
    case "task.closed":
      return event.data.pull ? (
        <>
          closed this by merging{" "}
          <Link to={pullLink(repo, event.data.pull)} className="font-medium text-accent-text">
            #{event.data.pull}
          </Link>
        </>
      ) : (
        <>closed this</>
      );
    case "task.reopened":
      return <>reopened this</>;
    case "task.assigned":
      return (
        <>
          assigned <span className="font-medium text-ink">{event.data.assignee.name}</span>
        </>
      );
    case "task.unassigned":
      return (
        <>
          unassigned <span className="font-medium text-ink">{event.data.assignee.name}</span>
        </>
      );
    case "task.transferred":
      return (
        <>
          transferred this from <span className="font-medium text-ink">{event.data.from.repo}</span> to{" "}
          <span className="font-medium text-ink">{event.data.to.repo}</span>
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
          changed the title <span className="line-through">{event.data.from}</span> <span className="font-medium text-ink">{event.data.to}</span>
        </>
      );
    default:
      return null;
  }
}

function TaskEvent({ event, repo, now: current }: { event: Event; repo: string; now: number }) {
  return (
    <EventLine by={event.by} icon={eventIcon(event.kind)}>
      <span className="min-w-0">
        <EventDescription event={event} repo={repo} />
      </span>
      <Ago at={event.at} now={current} />
    </EventLine>
  );
}

function Composer({ status }: { status: "open" | "closed" }) {
  const fetcher = useFetcher<typeof action>();
  const [body, setBody] = useState("");
  const [round, setRound] = useState(0);
  const busy = fetcher.state !== "idle";
  useOnSuccess(fetcher, (answer) => {
    if (answer.intent !== "comment") return;
    setBody("");
    setRound((value) => value + 1);
  });
  const toggleLabel = status === "open" ? (body ? "Close with comment" : "Close task") : body ? "Reopen with comment" : "Reopen task";

  return (
    <TimelineRow tone="event">
      <LayerCard className="p-4">
        <fetcher.Form key={round} method="post" className="flex flex-col gap-3">
          <input type="hidden" name="intent" value="comment" />
          <InputArea label="Add a comment" name="body" value={body} onValueChange={setBody} maxLength={MAX_BODY_LENGTH} rows={4} description="Markdown is supported." />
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
    </TimelineRow>
  );
}

function settingsTrigger(label: string) {
  return <GearButton label={label} />;
}

function SinglePicker({ intent, field, label, options, current, empty }: { intent: string; field: string; label: string; options: readonly Choice[]; current: string | null; empty?: string }) {
  const fetcher = useFetcher<typeof action>();
  const pending = fetcher.formData?.get(field);
  const value = typeof pending === "string" ? pending : (current ?? NONE);
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger render={settingsTrigger(label)} />
      <DropdownMenu.Content align="end" className="max-h-96 min-w-56 overflow-y-auto">
        <div className="caption px-2 py-1.5 text-faint">{label}</div>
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
  const creation = useLabelCreation();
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
    <Field label="Labels" action={<LabelPicker labels={all} selected={selected} creation={creation} onToggle={(id, checked) => setSelected((previous) => (checked ? [...new Set([...previous, id])] : previous.filter((value) => value !== id)))} onClose={save} trigger={settingsTrigger("Edit labels")} />}>
      {shown.length ? (
        <div className="flex flex-wrap gap-1.5">
          {shown.map((label) => (
            <LabelBadge key={label.id} label={label} href={`/${repo}/tasks?label=${encodeURIComponent(label.name)}`} />
          ))}
        </div>
      ) : (
        <span className="text-muted">None yet</span>
      )}
    </Field>
  );
}

export default function TaskPage({ loaderData }: Route.ComponentProps) {
  const { task, timeline, choices, now: current } = loaderData;
  useLive(task.repo, task.number);

  return (
    <>
      <div className="mb-5 pb-5 shadow-[inset_0_-1px_0_var(--hairline)]">
        <TitleEditor
          title={task.title}
          number={task.number}
          meta={(edit) => (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 text-compact text-muted">
              <StatusBadge status={task.status} />
              <span aria-hidden className="text-faint">·</span>
              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <Avatar name={task.author.name} size="xs" />
                <span className="font-medium text-ink">{task.author.name}</span> opened this <Ago at={task.createdAt} now={current} />
                {task.comments > 0 && <span className="tabular-nums">· {task.comments} {task.comments === 1 ? "comment" : "comments"}</span>}
              </span>
              {edit && <span className="sm:ml-auto">{edit}</span>}
            </div>
          )}
        />
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Timeline>
          <CommentCard
            by={human(task.author.name)}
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
          />
          {timeline.map((event) =>
            event.kind === "task.opened" ? null : event.kind === "task.commented" ? (
              <CommentCard
                key={event.id}
                by={event.by}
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
              />
            ) : (
              <TaskEvent key={event.id} event={event} repo={task.repo} now={current} />
            ),
          )}
          <Composer status={task.status} />
        </Timeline>
        <aside className="flex flex-col">
          <Field label="Assignee" action={<SinglePicker intent="assignee" field="assignee" label="Assign to" options={choices.people} current={task.assignee?.id ?? null} empty="Unassigned" />}>
            {task.assignee ? (
              <span className="flex items-center gap-2">
                <Avatar name={task.assignee.name} size="xs" /> {task.assignee.name}
              </span>
            ) : (
              <span className="text-muted">No one assigned</span>
            )}
          </Field>
          <LabelsSection repo={task.repo} all={choices.labels} current={task.labels} />
          <Field label="Repository" action={<SinglePicker intent="repo" field="repo" label="Transfer to repository" options={choices.repos} current={task.repo} />}>
            <Link to={`/${task.repo}`} className="text-accent-text hover:underline">
              {task.repo}
            </Link>
          </Field>
        </aside>
      </div>
    </>
  );
}
