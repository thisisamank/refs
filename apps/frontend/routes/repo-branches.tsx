import { AgentAvatar, Ago, Badge, Banner, Button, Dialog, Empty, Input, LayerCard } from "@refs/design-system";
import { GitBranchIcon, GitPullRequestIcon, TrashIcon } from "@refs/design-system/icons";
import { pullLink, repoLink, type BranchSummary } from "@refs/backend/contract";

import { useState } from "react";
import { Link, useFetcher } from "react-router";
import type { Route } from "./+types/repo-branches";
import { failed, formText, found, fullName, nowSeconds, refs } from "../lib/session";

const FILTER_FROM = 8;

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Branches · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  return { repo: fullName(params), canDelete: repo.summary.can.write, branches: await found(repo.branches()), now: nowSeconds() };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const outcome = await found(repo.deleteBranch(formText(await request.formData(), "name")));
  return outcome.ok ? { error: null } : failed(outcome.problem, {});
}

function DeleteBranch({ name }: { name: string }) {
  const fetcher = useFetcher<typeof action>();
  return (
    <Dialog.Root>
      <Dialog.Trigger
        render={(props) => (
          <Button {...props} variant="ghost" size="sm" shape="square" className="hit-area" aria-label={`Delete ${name}`}>
            <TrashIcon size={14} />
          </Button>
        )}
      />
      <Dialog size="sm" className="p-6">
        <Dialog.Title className="m-0 text-lg font-semibold wrap-anywhere">Delete {name}?</Dialog.Title>
        <Dialog.Description className="mt-2 mb-5 text-muted">Commits that are only on this branch are lost. Commits that are on another branch stay.</Dialog.Description>
        {fetcher.data?.error && <Banner variant="error" description={fetcher.data.error} className="mb-5" />}
        <fetcher.Form method="post" className="flex justify-end gap-2">
          <input type="hidden" name="name" value={name} />
          <Dialog.Close render={(props) => <Button {...props} variant="secondary">Cancel</Button>} />
          <Button type="submit" variant="destructive" loading={fetcher.state !== "idle"}>
            Delete branch
          </Button>
        </fetcher.Form>
      </Dialog>
    </Dialog.Root>
  );
}

function BranchRow({ repo, branch, canDelete, now }: { repo: string; branch: BranchSummary; canDelete: boolean; now: number }) {
  const free = !branch.isDefault && branch.pull === null && branch.agent === null;
  return (
    <li className="flex items-center gap-3 px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
      <GitBranchIcon size={16} className="shrink-0 text-muted" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link to={repoLink(repo, "tree", branch.name)} className="w-fit max-w-full truncate font-mono text-sm font-medium text-ink hover:text-accent-text">
          {branch.name}
        </Link>
        {branch.commit && (
          <span className="truncate text-compact text-muted">
            {branch.commit.title} · {branch.commit.author} · <Ago at={branch.commit.committedAt} now={now} />
          </span>
        )}
      </div>
      {branch.agent && (
        <span className="hidden shrink-0 items-center gap-1.5 text-compact text-muted sm:flex">
          <AgentAvatar name={branch.agent} /> {branch.agent} works here
        </span>
      )}
      {branch.pull !== null && (
        <Link to={pullLink(repo, branch.pull)} className="flex shrink-0 items-center gap-1.5 text-compact text-muted tabular-nums hover:text-ink">
          <GitPullRequestIcon size={14} aria-hidden="true" /> #{branch.pull}
        </Link>
      )}
      {branch.isDefault && <Badge variant="secondary">default</Badge>}
      {canDelete && free && <DeleteBranch name={branch.name} />}
    </li>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 text-compact font-medium text-muted">{title}</h2>
      {children}
    </section>
  );
}

export default function RepoBranches({ loaderData }: Route.ComponentProps) {
  const { repo, branches, canDelete, now } = loaderData;
  const [filter, setFilter] = useState("");
  const main = branches.find((branch) => branch.isDefault);
  const others = branches.filter((branch) => !branch.isDefault);
  const shown = others.filter((branch) => branch.name.toLowerCase().includes(filter.trim().toLowerCase()));

  if (branches.length === 0) {
    return (
      <Empty
        icon={<GitBranchIcon size={40} />}
        title="No branches yet"
        description="This repository has no commits. Push a commit to create the first branch."
        contents={
          <Link to={`/${repo}`} className="text-compact text-accent-text hover:underline">
            See how to push
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-heading font-semibold">Branches</h1>
      {main && (
        <Group title="Default">
          <LayerCard>
            <ul className="m-0 list-none p-0">
              <BranchRow repo={repo} branch={main} canDelete={canDelete} now={now} />
            </ul>
          </LayerCard>
        </Group>
      )}
      <Group title={others.length ? `Other branches · ${others.length}` : "Other branches"}>
        {others.length >= FILTER_FROM && <Input aria-label="Filter branches" placeholder="Filter branches" value={filter} onChange={(event) => setFilter(event.target.value)} />}
        {others.length === 0 ? (
          <LayerCard>
            <Empty size="sm" title="No other branches" description="A branch that you or an agent pushes shows here. Delete it here after its work is merged." />
          </LayerCard>
        ) : shown.length === 0 ? (
          <LayerCard>
            <Empty size="sm" title={`No branch matches "${filter.trim()}"`} contents={<Button variant="secondary" onClick={() => setFilter("")}>Clear the filter</Button>} />
          </LayerCard>
        ) : (
          <LayerCard>
            <ul className="m-0 list-none p-0">
              {shown.map((branch) => (
                <BranchRow key={branch.name} repo={repo} branch={branch} canDelete={canDelete} now={now} />
              ))}
            </ul>
          </LayerCard>
        )}
      </Group>
    </div>
  );
}
