import { Button, LinkButton } from "../ui/button";
import { Badge, labelInk } from "../ui/feedback";
import { Checkbox, Input } from "../ui/form";
import { Tabs } from "../ui/navigation";
import { Popover } from "../ui/overlay";
import { Avatar } from "./brand";
import { Empty } from "./empty";
import { LayerCard } from "./surface";
import { ChatCircleIcon, CheckCircleIcon, CheckSquareIcon, GearIcon, PlusIcon, RecordIcon, TagIcon, XIcon } from "../icons";
import { LABEL_COLORS, taskLink, type Label, type LabelColor, type Page, type TaskCounts, type TaskStatus, type TaskSummary } from "@refs/backend/contract";
import { useEffect, useState } from "react";
import { Ago } from "./ago";
import { Link, useNavigate } from "../provider";

export function StatusIcon({ status, size = 16 }: { status: TaskStatus; size?: number }) {
  return status === "open" ? (
    <RecordIcon size={size} className="shrink-0 text-success" aria-label="Open" />
  ) : (
    <CheckCircleIcon size={size} className="shrink-0 text-muted" aria-label="Closed" />
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${status === "open" ? "text-success" : "text-muted"}`}>
      <StatusIcon status={status} size={14} />
      {status === "open" ? "Open" : "Closed"}
    </span>
  );
}

export function LabelBadge({ label, href }: { label: Pick<Label, "name" | "color">; href?: string }) {
  const badge = <Badge variant={label.color}>{label.name}</Badge>;
  return href ? (
    <Link href={href} className="inline-flex">
      {badge}
    </Link>
  ) : (
    badge
  );
}

/** Creates a label from the picker. Present only for people who may manage labels. */
export interface LabelCreation {
  readonly create: (name: string, color: LabelColor) => void;
  readonly pending: boolean;
  readonly error?: string;
}

function defaultColor(name: string): LabelColor {
  const hash = [...name].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
  return LABEL_COLORS[hash % (LABEL_COLORS.length - 1)];
}

/**
 * Picks the labels of a task. Type to filter the list; a name that no label has can be created in place and is
 * applied at once, so the reader never leaves the task to make a label.
 */
export function LabelPicker({ labels, selected, onToggle, onClose, creation, trigger }: { labels: readonly Label[]; selected: readonly string[]; onToggle: (id: string, checked: boolean) => void; onClose?: () => void; creation?: LabelCreation; trigger: React.ReactElement }) {
  const [query, setQuery] = useState("");
  const [color, setColor] = useState<LabelColor | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const name = query.trim();
  const same = (label: Label, text: string) => label.name.toLowerCase() === text.toLowerCase();
  const shown = labels.filter((label) => label.name.toLowerCase().includes(name.toLowerCase()));
  const canCreate = creation !== undefined && name.length > 0 && !labels.some((label) => same(label, name));
  const chosenColor = color ?? defaultColor(name);

  // The new label arrives with the next page data. Apply it then, and clear the field for the next one.
  useEffect(() => {
    const label = created === null ? undefined : labels.find((item) => same(item, created));
    if (!label) return;
    onToggle(label.id, true);
    setCreated(null);
    setQuery("");
    setColor(null);
  }, [labels, created]);

  const create = () => {
    if (!canCreate || creation.pending) return;
    setCreated(name);
    creation.create(name, chosenColor);
  };
  const onEnter = () => {
    if (canCreate) create();
    else if (shown.length === 1) onToggle(shown[0].id, !selected.includes(shown[0].id));
  };

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) return;
        setQuery("");
        setColor(null);
        onClose?.();
      }}
    >
      <Popover.Trigger render={trigger} />
      <Popover.Content align="start" className="flex w-72 max-w-[calc(100vw-2rem)] flex-col p-0">
        <div className="p-2 shadow-[inset_0_-1px_0_var(--hairline)]">
          <Input
            aria-label={creation ? "Filter or create a label" : "Filter labels"}
            placeholder={creation ? "Filter or create a label" : "Filter labels"}
            value={query}
            maxLength={50}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              onEnter();
            }}
          />
        </div>
        <div className="flex max-h-64 flex-col overflow-y-auto p-1">
          {shown.map((label) => (
            <Checkbox
              key={label.id}
              checked={selected.includes(label.id)}
              onCheckedChange={(checked) => onToggle(label.id, checked)}
              className="w-full rounded-control px-2 py-1.5 transition-colors duration-150 hover:bg-hover pointer-coarse:py-2.5"
              label={
                <span className="flex min-w-0 flex-col gap-0.5">
                  <LabelBadge label={label} />
                  {label.description && <span className="text-xs text-faint">{label.description}</span>}
                </span>
              }
            />
          ))}
          {shown.length === 0 && !canCreate && <p className="m-0 px-2 py-2 text-compact text-muted">{labels.length === 0 ? (creation ? "No labels yet. Type a name to create the first one." : "No labels yet.") : `No label matches "${name}".`}</p>}
          {canCreate && (
            <div className="flex flex-col gap-2 px-2 py-2">
              <div role="radiogroup" aria-label="Label color" className="flex items-center gap-1.5">
                {LABEL_COLORS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={option === chosenColor}
                    aria-label={option}
                    onClick={() => setColor(option)}
                    className="hit-area flex size-5 cursor-pointer items-center justify-center rounded-full transition-shadow duration-150 aria-checked:shadow-[0_0_0_1.5px_var(--ink)]"
                  >
                    <span className="size-3 rounded-full" style={{ background: labelInk(option) }} />
                  </button>
                ))}
              </div>
              <Button type="button" variant="secondary" size="sm" icon={<PlusIcon />} loading={creation.pending} onClick={create} className="justify-start">
                <span className="truncate">Create label "{name}"</span>
              </Button>
              {creation.error && !creation.pending && (
                <p role="alert" className="m-0 text-xs text-danger">
                  {creation.error}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="p-1 shadow-[inset_0_1px_0_var(--hairline)]">
          <Link href="/tasks/labels" className="flex items-center gap-2 rounded-control px-2 py-1.5 text-compact text-muted transition-colors duration-150 hover:bg-hover hover:text-ink">
            <GearIcon size={16} />
            Manage labels
          </Link>
        </div>
      </Popover.Content>
    </Popover>
  );
}

function listHref(base: string, params: Record<string, string | undefined>): string {
  const search = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])));
  const query = search.toString();
  return query ? `${base}?${query}` : base;
}

export function TaskList({
  page,
  counts,
  status,
  label,
  base,
  showRepo,
  newHref,
  now,
}: {
  page: Page<TaskSummary>;
  counts: TaskCounts;
  status: TaskStatus;
  label: string | null;
  base: string;
  showRepo: boolean;
  newHref: string;
  now: number;
}) {
  const navigate = useNavigate();
  const tasks = page.items;
  const stateParam = (value: TaskStatus) => (value === "closed" ? "closed" : undefined);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            variant="segmented"
            value={status}
            onValueChange={(value) => navigate(listHref(base, { state: stateParam(value as TaskStatus), label: label ?? undefined }))}
            tabs={[
              { value: "open", label: `${counts.open} Open` },
              { value: "closed", label: `${counts.closed} Closed` },
            ]}
          />
          {label && (
            <span className="flex items-center gap-1.5 text-compact text-muted">
              Label
              <Badge variant="secondary">{label}</Badge>
              <Link href={listHref(base, { state: stateParam(status) })} aria-label="Clear label filter" className="hit-area flex hover:text-accent-text">
                <XIcon size={14} />
              </Link>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <LinkButton variant="secondary" size="sm" href="/tasks/labels" icon={<TagIcon />}>
            Labels
          </LinkButton>
          <LinkButton variant="primary" size="sm" href={newHref} icon={<PlusIcon />}>
            New task
          </LinkButton>
        </div>
      </div>
      {tasks.length === 0 ? (
        <Empty
          icon={<CheckSquareIcon size={40} />}
          title={status === "open" ? "No open tasks" : "No closed tasks"}
          description={label ? `Nothing ${status} is labelled "${label}".` : status === "open" ? "Create a task to track work." : "Closed tasks show up here."}
          contents={
            status === "open" && !label && (
              <LinkButton variant="secondary" href={newHref} icon={<PlusIcon />}>
                New task
              </LinkButton>
            )
          }
        />
      ) : (
        <LayerCard>
          <ul className="m-0 list-none p-0">
            {tasks.map((task) => (
              <li key={`${task.repo}#${task.number}`} className="flex items-start gap-3 px-4 py-2.5 shadow-[inset_0_-1px_0_var(--hairline)] transition-colors duration-150 last:shadow-none hover:bg-hover/50">
                <span className="mt-[3px]">
                  <StatusIcon status={task.status} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={taskLink(task.repo, task.number)} className="text-base font-medium text-ink hover:text-accent-text">
                      {task.title}
                    </Link>
                    {task.labels.map((item) => (
                      <LabelBadge key={item.id} label={item} href={listHref(base, { state: stateParam(status), label: item.name })} />
                    ))}
                  </div>
                  <span className="text-xs text-muted">
                    {showRepo && (
                      <>
                        <Link href={`/${task.repo}/tasks`} className="hover:text-accent-text">
                          {task.repo}
                        </Link>{" "}
                      </>
                    )}
                    <span className="tabular-nums">#{task.number}</span> {task.status === "open" ? "opened" : "closed"} <Ago at={task.status === "open" ? task.createdAt : (task.closedAt ?? task.createdAt)} now={now} /> by {task.author.name}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-compact text-muted">
                  {task.assignee && (
                    <span className="flex items-center gap-1.5">
                      <Avatar name={task.assignee.name} size="xs" />
                      <span className="hidden sm:inline">{task.assignee.name}</span>
                    </span>
                  )}
                  {task.comments > 0 && (
                    <Link href={taskLink(task.repo, task.number)} className="flex items-center gap-1 tabular-nums hover:text-accent-text" aria-label={`${task.comments} comments`}>
                      <ChatCircleIcon size={14} /> {task.comments}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </LayerCard>
      )}
      {page.next && <p className="m-0 text-compact text-muted">Showing the {tasks.length} most recent tasks.</p>}
    </div>
  );
}

