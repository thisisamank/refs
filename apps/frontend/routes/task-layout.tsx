import { Badge } from "@cloudflare/kumo/components/badge";
import { Button } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { ChatCircleIcon, GitDiffIcon, GitCommitIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { MAX_TITLE_LENGTH, refsErrorCode, taskLink } from "@refs/backend/contract";
import { StatusBadge, formatAgo } from "@refs/design-system";
import { useEffect, useState } from "react";
import { Outlet, data, redirect, useFetcher, useLocation, useNavigate } from "react-router";
import type { Route } from "./+types/task-layout";
import { failed, formText, found, signedIn } from "../lib/session";

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  const { detail } = task;
  if (detail.repo !== params.repo || String(detail.number) !== params.number) {
    const tab = new URL(request.url).pathname.slice(`/${params.repo}/tasks/${params.number}`.length);
    throw redirect(`${taskLink(detail.repo, detail.number)}${tab}`);
  }
  const repo = await found(refs.repo(detail.repo));
  const changes = await repo.taskChanges(detail.number).catch((error: unknown) => {
    if (refsErrorCode(error) === "not_found") return null;
    throw error;
  });
  return { task: detail, changes, now: Math.floor(Date.now() / 1000) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent !== "title") return data({ intent, error: "Unknown action." }, { status: 400 });
  const outcome = await task.rename(formText(form, "title"));
  return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
}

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

type Tab = "conversation" | "commits" | "files";

export default function TaskLayout({ loaderData }: Route.ComponentProps) {
  const { task, changes, now } = loaderData;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const base = taskLink(task.repo, task.number);
  const current: Tab = pathname.endsWith("/commits") ? "commits" : pathname.endsWith("/files") ? "files" : "conversation";
  const hrefs: Record<Tab, string> = { conversation: base, commits: `${base}/commits`, files: `${base}/files` };
  const tab = (icon: React.ReactNode, label: string, count: number) => (
    <span className="flex items-center gap-2">
      {icon}
      {label}
      <Badge variant="secondary">{count}</Badge>
    </span>
  );

  return (
    <>
      <div className="mb-6 flex flex-col gap-3">
        <TitleEditor title={task.title} number={task.number} />
        <div className="flex flex-wrap items-center gap-2 text-kumo-subtle">
          <StatusBadge status={task.status} />
          <span>
            <span className="font-medium text-kumo-default">{task.author.name}</span> opened this {formatAgo(task.createdAt, now)}
            {changes && (
              <>
                {" · "}
                {changes.commits.length} {changes.commits.length === 1 ? "commit" : "commits"} on <code className="rounded bg-kumo-recessed px-1.5 py-0.5 text-sm">tasks/{task.number}</code>
              </>
            )}
          </span>
        </div>
      </div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 border-b border-kumo-line">
        <Tabs
          variant="underline"
          listClassName="border-b-0 pb-0"
          value={current}
          tabs={[
            { value: "conversation", label: tab(<ChatCircleIcon size={16} />, "Conversation", task.comments) },
            { value: "commits", label: tab(<GitCommitIcon size={16} />, "Commits", changes?.commits.length ?? 0) },
            { value: "files", label: tab(<GitDiffIcon size={16} />, "Files changed", changes?.files.length ?? 0) },
          ]}
          onValueChange={(value) => navigate(hrefs[value as Tab])}
        />
        {changes && (
          <span className="pb-2 font-mono text-sm tabular-nums">
            <span className="text-kumo-success">+{changes.additions}</span> <span className="text-kumo-danger">−{changes.deletions}</span>
          </span>
        )}
      </div>
      <Outlet />
    </>
  );
}
