import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Input, InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { ArrowLeftIcon, GitPullRequestIcon } from "@phosphor-icons/react";
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH, pullLink, refsErrorCode } from "@refs/backend/contract";
import { Form, redirect, useSubmit } from "react-router";
import type { Route } from "./+types/repo-compare";
import { DiffView } from "../components/diff-view";
import { failed, formText, found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Open a pull request · ${fullName(params)} · refs` }];

function taskOf(branch: string): number | null {
  const match = /^tasks\/(\d+)$/.exec(branch);
  return match ? Number(match[1]) : null;
}

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const search = new URL(request.url).searchParams;
  const repo = await found(signedIn(context).repo(fullName(params)));
  const refs = await found(repo.refs());
  const base = search.get("base") || refs.defaultRef || refs.branches[0] || "";
  const head = search.get("head") || "";
  let changes = null;
  let problem: string | null = null;
  if (base && head && base !== head) {
    changes = await repo.compare(base, head).catch((error: unknown) => {
      if (refsErrorCode(error) !== "not_found") throw error;
      problem = (error as Error).message.replace(/^refs:not_found /, "");
      return null;
    });
  }
  return { repo: fullName(params), branches: refs.branches, base, head, changes, problem, task: taskOf(head) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const form = await request.formData();
  const task = formText(form, "task");
  const outcome = await repo.openPull({ title: formText(form, "title"), body: formText(form, "body"), base: formText(form, "base"), head: formText(form, "head"), task: task ? Number(task) : null });
  return outcome.ok ? redirect(`${pullLink(fullName(params), outcome.value.number)}/reasoning`) : failed(outcome.problem, {});
}

function BranchSelect({ name, label, value, branches }: { name: string; label: string; value: string; branches: readonly string[] }) {
  return (
    <label className="flex min-w-48 flex-col gap-1.5 text-sm font-medium">
      {label}
      <select name={name} defaultValue={value} className="h-9 rounded-lg border border-kumo-line bg-kumo-control px-3 font-mono font-normal text-kumo-default">
        {!value && <option value="">Choose a branch</option>}
        {branches.map((branch) => (
          <option key={branch} value={branch}>
            {branch}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function RepoCompare({ loaderData, actionData }: Route.ComponentProps) {
  const { branches, base, head, changes, problem, task } = loaderData;
  const submit = useSubmit();
  const empty = changes !== null && changes.commits.length === 0;
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="m-0 text-2xl font-semibold">Open a pull request</h1>
        <p className="mt-1 mb-0 text-kumo-subtle">Choose the branch to merge and the branch it merges into.</p>
      </header>
      <Form method="get" onChange={(event) => submit(event.currentTarget)} className="flex flex-wrap items-end gap-3 rounded-lg border border-kumo-line p-4">
        <BranchSelect name="base" label="Base" value={base} branches={branches} />
        <ArrowLeftIcon size={18} className="mb-2.5 text-kumo-subtle" />
        <BranchSelect name="head" label="Compare" value={head} branches={branches} />
      </Form>

      {problem && <Banner variant="error" description={problem} />}
      {base && head && base === head && <Banner variant="error" description="Choose two different branches." />}
      {empty && <Banner description={`There isn't anything to compare: ${base} already contains every commit on ${head}.`} />}

      {changes && !empty && (
        <>
          <LayerCard>
            <LayerCard.Primary>
              <Form method="post" className="flex flex-col gap-4">
                <input type="hidden" name="base" value={base} />
                <input type="hidden" name="head" value={head} />
                <Input label="Title" name="title" defaultValue={changes.commits.length === 1 ? changes.commits[0].title : ""} maxLength={MAX_TITLE_LENGTH} required autoFocus />
                <InputArea label="Description" name="body" rows={6} maxLength={MAX_BODY_LENGTH} description="Markdown is supported." />
                <Input label="Task" name="task" type="number" min={1} defaultValue={task ?? ""} description="The task this pull request works on, if any." className="max-w-40" />
                {actionData?.error && <Banner variant="error" description={actionData.error} />}
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" icon={<GitPullRequestIcon />}>
                    Create pull request
                  </Button>
                </div>
              </Form>
            </LayerCard.Primary>
          </LayerCard>
          <p className="m-0 text-sm text-kumo-subtle">
            {changes.commits.length} {changes.commits.length === 1 ? "commit" : "commits"} · {changes.files.length} {changes.files.length === 1 ? "file" : "files"} changed ·{" "}
            <span className="font-mono">
              <span className="text-kumo-success">+{changes.additions}</span> <span className="text-kumo-danger">−{changes.deletions}</span>
            </span>
          </p>
          <DiffView changes={changes} />
        </>
      )}
    </div>
  );
}
