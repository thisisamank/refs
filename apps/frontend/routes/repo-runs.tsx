import { Ago, Banner, Button, Empty, LayerCard, LineBadge, Select } from "@refs/design-system";
import { ListChecksIcon, PlayIcon } from "@refs/design-system/icons";
import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/repo-runs";
import { CiStatusIcon, CI_STATE_LABEL, duration, triggerText } from "../components/ci-status";
import { failed, formText, found, fullName, nowSeconds, refs } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Runs · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const ci = repo.ci();
  const [runs, branches] = await Promise.all([ci.runs(), ci.canRun ? repo.refs().then((list) => ({ all: list.branches, main: list.defaultRef })).catch(() => null) : null]);
  return { repo: repo.summary.name, runs, branches, canRun: ci.canRun, now: nowSeconds() };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const form = await request.formData();
  const outcome = await repo.ci().start(formText(form, "branch"));
  if (!outcome.ok) return failed(outcome.problem, {});
  throw redirect(`/${repo.summary.name}/runs/${outcome.value.runId}`);
}

function StartRun({ branches, main }: { branches: readonly string[]; main: string | null }) {
  const submitting = useNavigation().state === "submitting";
  return (
    <Form method="post" className="flex flex-wrap items-end gap-2">
      <Select label="Branch" name="branch" defaultValue={main ?? branches[0]} items={Object.fromEntries(branches.map((branch) => [branch, branch]))} className="w-56" />
      <Button type="submit" variant="primary" icon={<PlayIcon />} loading={submitting}>
        Start run
      </Button>
    </Form>
  );
}

export default function RepoRuns({ loaderData, actionData }: Route.ComponentProps) {
  const { repo, runs, branches, canRun, now } = loaderData;
  return (
    <div className="flex flex-col gap-4">
      {actionData?.error && <Banner variant="error" description={actionData.error} />}
      {canRun && branches && branches.all.length > 0 && (
        <LayerCard className="p-4">
          <StartRun branches={branches.all} main={branches.main} />
        </LayerCard>
      )}
      {runs.length === 0 ? (
        <LayerCard>
          <Empty
            icon={<ListChecksIcon size={40} />}
            title="No runs yet"
            description={
              <>
                Add <code className="font-mono">.refs/ci.yml</code> to a branch. Each push, pull request or start by hand then runs its jobs here.
              </>
            }
          />
        </LayerCard>
      ) : (
        <LayerCard>
          <ul className="m-0 list-none p-0">
            {runs.map((run) => (
              <li key={run.id} className="flex items-start gap-3 px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)] transition-colors duration-150 last:shadow-none hover:bg-hover">
                <span className="mt-0.5">
                  <CiStatusIcon state={run.state} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <Link to={`/${repo}/runs/${run.id}`} className="font-semibold text-ink hover:text-accent-text">
                      {triggerText(run)}
                    </Link>
                    <span className="font-mono text-xs text-faint">{run.sha.slice(0, 7)}</span>
                    <span className="text-compact text-muted">{CI_STATE_LABEL[run.state]}</span>
                  </div>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-muted">
                    <LineBadge name={run.branch} />
                    {run.actor.name && <span>{run.actor.kind === "agent" ? `${run.actor.name}'s agent` : run.actor.name}</span>}
                    <Ago at={run.createdAt} now={now} />
                    {!run.trusted && <span className="text-caution">Untrusted</span>}
                    {run.supersededBy && <span>Replaced by a newer push</span>}
                  </span>
                </div>
                <span className="shrink-0 text-compact text-faint tabular-nums">{duration(run.createdAt, run.endedAt, now)}</span>
              </li>
            ))}
          </ul>
        </LayerCard>
      )}
    </div>
  );
}
