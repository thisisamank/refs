import { GitBranchIcon } from "@refs/design-system/icons";
import { pullLink, refsErrorCode } from "@refs/backend/contract";
import { Ago, LineBadge, TabCount, Tabs } from "@refs/design-system";
import { netDecisions, parseDecisions } from "@refs/protocol";
import { Outlet, data } from "react-router";
import { PendingView, under, useIntendedPath } from "../components/pending";
import { AppLink } from "../components/link";
import type { Route } from "./+types/pull-layout";
import { PermissionRequests } from "../components/permission-requests";
import { PullStatusIcon, STATUS_LABEL } from "../components/pull-status";
import { Opener, openerOf } from "../components/timeline";
import { failed, formText, found, signedIn, fullName, nowSeconds } from "../lib/session";
import { TitleEditor } from "../components/title-editor";
import { FinishReview } from "../components/finish-review";
import { decidePermission } from "../lib/permissions";

export const meta: Route.MetaFunction = ({ loaderData, params }) => [{ title: loaderData ? `${loaderData.pull.title} · Pull request #${params.number} · ${fullName(params)} · refs` : "Pull request · refs" }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const repo = await found(refs.repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const [changes, permissions, hosted] = await Promise.all([
    pull.changes().catch((error: unknown) => {
      if (refsErrorCode(error) === "not_found") return null;
      throw error;
    }),
    pull.permissions(),
    repo.hostedAgents().then((agents) => agents.list()).catch(() => []),
  ]);
  const summary = changes && { ...changes, files: changes.files.map((file) => ({ ...file, before: null, after: null })) };
  const hostedAgents = hosted.filter((agent) => !agent.replaced).map(({ handle, description, scope, model }) => ({ handle, description, scope, model: model ? `${model.provider} · ${model.model}` : null }));
  return { pull: pull.detail, changes: summary, permissions, hostedAgents, human: refs.viewer.agent === null, now: nowSeconds() };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "permission") {
    const outcome = await decidePermission(repo, form);
    return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
  }
  if (intent !== "title") return data({ intent, error: "Unknown action." }, { status: 400 });
  const outcome = await pull.rename(formText(form, "title"));
  return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
}

type Tab = "reasoning" | "conversation" | "map" | "files";

const STATUS_TEXT = { open: "text-success", merged: "text-success", closed: "text-danger" } as const;

export default function PullLayout({ loaderData }: Route.ComponentProps) {
  const { pull, changes, permissions, human, now } = loaderData;
  const pathname = useIntendedPath();
  const base = pullLink(pull.repo, pull.number);
  const current: Tab = pathname.endsWith("/reasoning") ? "reasoning" : pathname.endsWith("/files") ? "files" : pathname.endsWith("/map") ? "map" : "conversation";
  const hrefs: Record<Tab, string> = { reasoning: `${base}/reasoning`, conversation: base, map: `${base}/map`, files: `${base}/files` };
  const commits = changes?.commits.length ?? 0;
  const decisions = netDecisions(changes?.commits.flatMap((commit) => parseDecisions(commit.message ?? "", commit.hash).decisions.map((record) => ({ record }))) ?? []).length;
  const branch = (name: string) => <LineBadge name={name} main={name === pull.base} />;
  const tab = (value: Tab, label: string, count: number) => ({
    value,
    label: (
      <>
        {label}
        {count > 0 && <TabCount>{count}</TabCount>}
      </>
    ),
    nativeButton: false,
    render: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <AppLink {...props} href={hrefs[value]} />,
  });
  const meta = (edit: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-compact text-muted">
      <span className={`inline-flex items-center gap-1 font-medium ${STATUS_TEXT[pull.status]}`}>
        <PullStatusIcon status={pull.status} size={14} />
        {STATUS_LABEL[pull.status]}
      </span>
      <span aria-hidden className="text-faint">·</span>
      <Opener by={openerOf(pull)} />
      <span>
        {pull.status === "merged" ? "merged" : "wants to merge"} {commits} {commits === 1 ? "commit" : "commits"} into
      </span>
      {branch(pull.base)}
      <span>from</span>
      {branch(pull.head)}
      {pull.status !== "open" && pull.closedAt && (
        <span>
          <Ago at={pull.closedAt} now={now} />
        </span>
      )}
      {changes && (
        <span className="font-mono text-xs whitespace-nowrap tabular-nums">
          <span className="text-success">+{changes.additions}</span> <span className="text-danger">−{changes.deletions}</span>
        </span>
      )}
      {pull.branchedFrom && (
        <AppLink href={`${pullLink(pull.repo, pull.branchedFrom.number)}/reasoning#${pull.branchedFrom.commit}`} className="flex items-center gap-1 text-accent-text hover:underline">
          <GitBranchIcon size={14} />
          from #{pull.branchedFrom.number} at <code className="font-mono text-xs">{pull.branchedFrom.commit.slice(0, 7)}</code>
        </AppLink>
      )}
      <span className="flex items-center gap-2 sm:ml-auto">
        {edit}
        {human && pull.status === "open" && changes && (
<FinishReview action={hrefs.files} revision={changes.head} />
        )}
      </span>
    </div>
  );

  return (
    <>
      <div className="mb-4">
        <TitleEditor title={pull.title} number={pull.number} meta={meta} />
      </div>
      {permissions.length > 0 && (
        <div className="mb-4">
          <PermissionRequests requests={permissions} now={now} />
        </div>
      )}
      <div className="mb-5">
        <Tabs variant="underline" value={current} tabs={[tab("reasoning", "Reasoning", decisions), tab("conversation", "Conversation", pull.comments), tab("map", "Map", 0), tab("files", "Files", changes?.files.length ?? 0)]} />
      </div>
      <PendingView kind="section" covers={(to) => under(to, base)}>
        <Outlet />
      </PendingView>
    </>
  );
}
