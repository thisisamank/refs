import { Badge } from "@cloudflare/kumo/components/badge";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { Input } from "@cloudflare/kumo/components/input";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { ChatCircleIcon, CheckCircleIcon, GitBranchIcon, GitDiffIcon, GitCommitIcon, PathIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { MAX_TITLE_LENGTH, pullLink, refsErrorCode } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { parseDecisions } from "@refs/protocol";
import { useEffect, useState } from "react";
import { Outlet, data, useFetcher, useLocation } from "react-router";
import { AppLink } from "../components/link";
import type { Route } from "./+types/pull-layout";
import { PermissionRequests } from "../components/permission-requests";
import { PullStatusBadge } from "../components/pull-status";
import { failed, formText, found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ loaderData, params }) => [{ title: loaderData ? `${loaderData.pull.title} · Pull request #${params.number} · ${fullName(params)} · refs` : "Pull request · refs" }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const [changes, permissions] = await Promise.all([
    pull.changes().catch((error: unknown) => {
      if (refsErrorCode(error) === "not_found") return null;
      throw error;
    }),
    pull.permissions(),
  ]);
  const summary = changes && { ...changes, files: changes.files.map((file) => ({ ...file, before: null, after: null })) };
  return { pull: pull.detail, changes: summary, permissions, now: Math.floor(Date.now() / 1000) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "permission") {
    const outcome = await repo.decidePermission(formText(form, "session"), formText(form, "request"), formText(form, "behavior") === "allow" ? "allow" : "deny");
    return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
  }
  if (intent !== "title") return data({ intent, error: "Unknown action." }, { status: 400 });
  const outcome = await pull.rename(formText(form, "title"));
  return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
}

function TitleEditor({ title, number, meta }: { title: string; number: number; meta: (edit: React.ReactNode) => React.ReactNode }) {
  const fetcher = useFetcher<typeof action>();
  const [editing, setEditing] = useState(false);
  const saving = fetcher.state !== "idle";
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && !fetcher.data.error) setEditing(false);
  }, [fetcher.state, fetcher.data]);

  if (!editing) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="m-0 min-w-0 text-3xl font-semibold break-words">
          {title} <span className="font-normal text-kumo-subtle">#{number}</span>
        </h1>
        {meta(
          <Button variant="secondary" icon={<PencilSimpleIcon />} onClick={() => setEditing(true)}>
            Edit title
          </Button>,
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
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
      {meta(null)}
    </div>
  );
}

type Tab = "reasoning" | "conversation" | "commits" | "files";

export default function PullLayout({ loaderData }: Route.ComponentProps) {
  const { pull, changes, permissions, now } = loaderData;
  const { pathname } = useLocation();
  const base = pullLink(pull.repo, pull.number);
  const current: Tab = pathname.endsWith("/reasoning") ? "reasoning" : pathname.endsWith("/commits") ? "commits" : pathname.endsWith("/files") ? "files" : "conversation";
  const hrefs: Record<Tab, string> = { reasoning: `${base}/reasoning`, conversation: base, commits: `${base}/commits`, files: `${base}/files` };
  const commits = changes?.commits.length ?? 0;
  const decisions = changes?.commits.reduce((total, commit) => total + parseDecisions(commit.message ?? "", commit.hash).decisions.length, 0) ?? 0;
  const branch = (name: string) => <code className="rounded bg-kumo-recessed px-1.5 py-0.5 text-sm text-kumo-link">{name}</code>;
  const tab = (value: Tab, icon: React.ReactNode, label: string, count: number) => ({
    value,
    label: (
      <span className="flex items-center gap-2">
        {icon}
        {label}
        <Badge variant="secondary">{count}</Badge>
      </span>
    ),
    nativeButton: false,
    render: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <AppLink {...props} href={hrefs[value]} />,
  });
  const meta = (edit: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-3 text-kumo-subtle">
      <PullStatusBadge status={pull.status} />
      <span className="min-w-0">
        <span className="font-medium text-kumo-default">{pull.author.name}</span> {pull.status === "merged" ? "merged" : pull.status === "open" ? "wants to merge" : "proposed"} {commits} {commits === 1 ? "commit" : "commits"} into {branch(pull.base)} from {branch(pull.head)}
        {pull.status !== "open" && pull.closedAt ? ` · ${pull.status} ${formatAgo(pull.closedAt, now)}` : ""}
        {changes && (
          <span className="ml-2 font-mono text-sm whitespace-nowrap tabular-nums">
            <span className="text-kumo-success">+{changes.additions}</span> <span className="text-kumo-danger">−{changes.deletions}</span>
          </span>
        )}
      </span>
      {pull.branchedFrom && (
        <a href={`${pullLink(pull.repo, pull.branchedFrom.number)}/reasoning#${pull.branchedFrom.commit}`} className="flex items-center gap-1 text-sm text-kumo-link">
          <GitBranchIcon size={14} />
          branched from {pull.branchedFrom.title} #{pull.branchedFrom.number} at <code>{pull.branchedFrom.commit.slice(0, 7)}</code>
        </a>
      )}
      <span className="flex items-center gap-2 sm:ml-auto">
        {edit}
        {pull.status === "open" && changes && (
          <LinkButton variant="primary" icon={<CheckCircleIcon />} href={`${hrefs.files}#review`}>
            Review changes
          </LinkButton>
        )}
      </span>
    </div>
  );

  return (
    <>
      <div className="mb-6">
        <TitleEditor title={pull.title} number={pull.number} meta={meta} />
      </div>
      {permissions.length > 0 && (
        <div className="mb-6">
          <PermissionRequests requests={permissions} now={now} />
        </div>
      )}
      <div className="mb-6 overflow-x-auto border-b border-kumo-line">
        <Tabs
          variant="underline"
          listClassName="border-b-0 pb-0"
          value={current}
          tabs={[
            tab("reasoning", <PathIcon size={16} />, "Reasoning", decisions),
            tab("conversation", <ChatCircleIcon size={16} />, "Conversation", pull.comments),
            tab("commits", <GitCommitIcon size={16} />, "Commits", commits),
            tab("files", <GitDiffIcon size={16} />, "Files changed", changes?.files.length ?? 0),
          ]}
        />
      </div>
      <Outlet />
    </>
  );
}
