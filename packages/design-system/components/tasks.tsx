import { LinkButton } from "../ui/button";
import { Badge } from "../ui/feedback";
import { Tabs } from "../ui/navigation";
import { DropdownMenu } from "../ui/overlay";
import { Avatar } from "./brand";
import { Empty } from "./empty";
import { LayerCard } from "./surface";
import { ChatCircleIcon, CheckCircleIcon, CheckSquareIcon, GearIcon, PlusIcon, RecordIcon, TagIcon, XIcon } from "@phosphor-icons/react";
import { taskLink, type Label, type Page, type TaskCounts, type TaskStatus, type TaskSummary } from "@refs/backend/contract";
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

export function LabelPicker({ labels, selected, onToggle, onClose, trigger }: { labels: readonly Label[]; selected: readonly string[]; onToggle: (id: string, checked: boolean) => void; onClose?: () => void; trigger: React.ReactElement }) {
  return (
    <DropdownMenu onOpenChange={(open) => !open && onClose?.()}>
      <DropdownMenu.Trigger render={trigger} />
      <DropdownMenu.Content align="end" className="max-h-96 min-w-64 overflow-y-auto">
        <div className="sign px-2 py-1.5 text-faint">Apply labels</div>
        {labels.length === 0 && <p className="m-0 px-2 py-1.5 text-[13px] text-muted">No labels yet.</p>}
        {labels.map((label) => (
          <DropdownMenu.CheckboxItem
            key={label.id}
            closeOnClick={false}
            checked={selected.includes(label.id)}
            onCheckedChange={(checked) => onToggle(label.id, checked)}
          >
            <span className="flex flex-col gap-0.5">
              <LabelBadge label={label} />
              {label.description && <span className="text-xs text-faint">{label.description}</span>}
            </span>
          </DropdownMenu.CheckboxItem>
        ))}
        <DropdownMenu.Separator />
        <DropdownMenu.LinkItem href="/tasks/labels" icon={<GearIcon />}>
          Manage labels
        </DropdownMenu.LinkItem>
      </DropdownMenu.Content>
    </DropdownMenu>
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
            <span className="flex items-center gap-1.5 text-[13px] text-muted">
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
                    <Link href={taskLink(task.repo, task.number)} className="text-[14px] font-medium text-ink hover:text-accent-text">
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
                <div className="flex shrink-0 items-center gap-3 text-[13px] text-muted">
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
      {page.next && <p className="m-0 text-[13px] text-muted">Showing the {tasks.length} most recent tasks.</p>}
    </div>
  );
}

