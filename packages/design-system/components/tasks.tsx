import { Badge } from "@cloudflare/kumo/components/badge";
import { LinkButton } from "@cloudflare/kumo/components/button";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { ChatCircleIcon, CheckCircleIcon, CheckSquareIcon, GearIcon, PlusIcon, RecordIcon, TagIcon, XIcon } from "@phosphor-icons/react";
import { taskLink, type Label, type Page, type TaskCounts, type TaskStatus, type TaskSummary } from "@refs/backend/contract";
import { formatAgo } from "../format";
import { Link, useNavigate } from "../provider";

export function StatusIcon({ status, size = 18 }: { status: TaskStatus; size?: number }) {
  return status === "open" ? (
    <RecordIcon size={size} className="shrink-0 text-kumo-success" aria-label="Open" />
  ) : (
    <CheckCircleIcon size={size} className="shrink-0 text-kumo-subtle" aria-label="Closed" />
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <Badge variant={status === "open" ? "success" : "secondary"}>
      <StatusIcon status={status} size={14} /> {status === "open" ? "Open" : "Closed"}
    </Badge>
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
        <div className="px-2 py-1.5 text-sm font-semibold text-kumo-subtle">Apply labels</div>
        {labels.length === 0 && <p className="m-0 px-2 py-1.5 text-sm text-kumo-subtle">No labels yet.</p>}
        {labels.map((label) => (
          <DropdownMenu.CheckboxItem
            key={label.id}
            closeOnClick={false}
            checked={selected.includes(label.id)}
            onCheckedChange={(checked) => onToggle(label.id, checked)}
          >
            <span className="flex flex-col gap-0.5">
              <LabelBadge label={label} />
              {label.description && <span className="text-xs text-kumo-subtle">{label.description}</span>}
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
            <span className="flex items-center gap-1.5 text-sm text-kumo-subtle">
              Label
              <Badge variant="secondary">{label}</Badge>
              <Link href={listHref(base, { state: stateParam(status) })} aria-label="Clear label filter" className="flex hover:text-kumo-link">
                <XIcon size={14} />
              </Link>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <LinkButton variant="secondary" href="/tasks/labels" icon={<TagIcon />}>
            Labels
          </LinkButton>
          <LinkButton variant="primary" href={newHref} icon={<PlusIcon />}>
            New task
          </LinkButton>
        </div>
      </div>
      {tasks.length === 0 ? (
        <Empty
          icon={<CheckSquareIcon size={40} className="text-kumo-subtle" />}
          title={status === "open" ? "No open tasks" : "No closed tasks"}
          description={label ? `Nothing ${status} is labelled "${label}".` : status === "open" ? "Create a task to track work." : "Closed tasks show up here."}
        />
      ) : (
        <LayerCard>
          <LayerCard.Primary className="gap-0 p-0">
            <ul className="m-0 list-none p-0">
              {tasks.map((task) => (
                <li key={`${task.repo}#${task.number}`} className="flex items-start gap-3 border-b border-kumo-hairline px-4 py-3.5 last:border-b-0">
                  <span className="mt-0.5">
                    <StatusIcon status={task.status} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={taskLink(task.repo, task.number)} className="font-semibold hover:text-kumo-link">
                        {task.title}
                      </Link>
                      {task.labels.map((item) => (
                        <LabelBadge key={item.id} label={item} href={listHref(base, { state: stateParam(status), label: item.name })} />
                      ))}
                    </div>
                    <span className="text-sm text-kumo-subtle">
                      {showRepo && (
                        <>
                          <Link href={`/${task.repo}/tasks`} className="hover:text-kumo-link">
                            {task.repo}
                          </Link>{" "}
                        </>
                      )}
                      #{task.number} {task.status === "open" ? `opened ${formatAgo(task.createdAt, now)}` : `closed ${formatAgo(task.closedAt ?? task.createdAt, now)}`} by {task.author.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-sm text-kumo-subtle">
                    {task.assignee && <span className="hidden sm:inline">{task.assignee.name}</span>}
                    {task.comments > 0 && (
                      <Link href={taskLink(task.repo, task.number)} className="flex items-center gap-1 hover:text-kumo-link" aria-label={`${task.comments} comments`}>
                        <ChatCircleIcon size={16} /> {task.comments}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </LayerCard.Primary>
        </LayerCard>
      )}
      {page.next && <p className="m-0 text-sm text-kumo-subtle">Showing the {tasks.length} most recent tasks.</p>}
    </div>
  );
}

