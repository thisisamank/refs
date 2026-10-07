import { Badge } from "@cloudflare/kumo/components/badge";
import { Button } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { ChatCircleIcon, GitBranchIcon, GitDiffIcon, GitCommitIcon, PathIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { MAX_TITLE_LENGTH, pullLink, refsErrorCode } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { parseDecisions } from "@refs/protocol";
import { useEffect, useState } from "react";
import { Outlet, data, useFetcher, useLocation, useNavigate } from "react-router";
import type { Route } from "./+types/pull-layout";
import { PullStatusBadge } from "../components/pull-status";
import { failed, formText, found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ loaderData, params }) => [{ title: loaderData ? `${loaderData.pull.title} · Pull request #${params.number} · ${fullName(params)} · refs` : "Pull request · refs" }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const changes = await pull.changes().catch((error: unknown) => {
    if (refsErrorCode(error) === "not_found") return null;
    throw error;
  });
  const summary = changes && { ...changes, files: changes.files.map((file) => ({ ...file, before: null, after: null })) };
  return { pull: pull.detail, changes: summary, now: Math.floor(Date.now() / 1000) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent !== "title") return data({ intent, error: "Unknown action." }, { status: 400 });
  const outcome = await pull.rename(formText(form, "title"));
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

type Tab = "reasoning" | "conversation" | "commits" | "files";

export default function PullLayout({ loaderData }: Route.ComponentProps) {
  const { pull, changes, now } = loaderData;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const base = pullLink(pull.repo, pull.number);
  const current: Tab = pathname.endsWith("/reasoning") ? "reasoning" : pathname.endsWith("/commits") ? "commits" : pathname.endsWith("/files") ? "files" : "conversation";
  const hrefs: Record<Tab, string> = { reasoning: `${base}/reasoning`, conversation: base, commits: `${base}/commits`, files: `${base}/files` };
  const commits = changes?.commits.length ?? 0;
  const decisions = changes?.commits.reduce((total, commit) => total + parseDecisions(commit.message ?? "").decisions.length, 0) ?? 0;
  const branch = (name: string) => <code className="rounded bg-kumo-recessed px-1.5 py-0.5 text-sm text-kumo-link">{name}</code>;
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
        <TitleEditor title={pull.title} number={pull.number} />
        <div className="flex flex-wrap items-center gap-2 text-kumo-subtle">
          <PullStatusBadge status={pull.status} />
          <span>
            <span className="font-medium text-kumo-default">{pull.author.name}</span> {pull.status === "merged" ? "merged" : pull.status === "open" ? "wants to merge" : "proposed"} {commits} {commits === 1 ? "commit" : "commits"} into {branch(pull.base)} from {branch(pull.head)}
            {pull.status !== "open" && pull.closedAt ? ` · ${pull.status} ${formatAgo(pull.closedAt, now)}` : ""}
          </span>
          {pull.branchedFrom && (
            <a href={`${pullLink(pull.repo, pull.branchedFrom.number)}/reasoning#${pull.branchedFrom.commit}`} className="flex items-center gap-1 text-sm text-kumo-link">
              <GitBranchIcon size={14} />
              branched from {pull.branchedFrom.title} #{pull.branchedFrom.number} at <code>{pull.branchedFrom.commit.slice(0, 7)}</code>
            </a>
          )}
        </div>
      </div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 border-b border-kumo-line">
        <Tabs
          variant="underline"
          listClassName="border-b-0 pb-0"
          value={current}
          tabs={[
            { value: "reasoning", label: tab(<PathIcon size={16} />, "Reasoning", decisions) },
            { value: "conversation", label: tab(<ChatCircleIcon size={16} />, "Conversation", pull.comments) },
            { value: "commits", label: tab(<GitCommitIcon size={16} />, "Commits", commits) },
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
