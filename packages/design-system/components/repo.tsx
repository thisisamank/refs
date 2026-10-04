import { Badge } from "@cloudflare/kumo/components/badge";
import { Breadcrumbs } from "@cloudflare/kumo/components/breadcrumbs";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { ClipboardText } from "@cloudflare/kumo/components/clipboard-text";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Popover } from "@cloudflare/kumo/components/popover";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import {
  ArrowClockwiseIcon,
  BookOpenIcon,
  CalendarIcon,
  CaretDownIcon,
  CheckSquareIcon,
  ClockCounterClockwiseIcon,
  CodeIcon,
  CubeIcon,
  FileIcon,
  FolderIcon,
  GearIcon,
  GitBranchIcon,
  GitForkIcon,
  GitPullRequestIcon,
  HourglassIcon,
  TagIcon,
} from "@phosphor-icons/react";
import { isCommitHash, repoLink, taskLink, type CommitSummary, type LastChanges, type OnlineAgent, type RefList, type RepoSummary, type Tree, type TreeEntry } from "@refs/backend/contract";
import { formatAgo, formatDate } from "../format";
import { Link, useNavigate } from "../provider";
import { Avatar } from "./brand";

export type RepoTab = "code" | "tasks" | "pulls" | "settings";

export function RepoTabs({ repo, current, signedIn }: { repo: RepoSummary; current: RepoTab; signedIn: boolean }) {
  const navigate = useNavigate();
  const hrefs: Record<RepoTab, string> = { code: `/${repo.name}`, tasks: `/${repo.name}/tasks`, pulls: `/${repo.name}/pulls`, settings: `/${repo.name}/settings` };
  const tab = (icon: React.ReactNode, label: string, count?: number) => (
    <span className="flex items-center gap-2">
      {icon}
      {label}
      {count ? <Badge variant="secondary">{count}</Badge> : null}
    </span>
  );
  const tabs = [
    { value: "code", label: tab(<CodeIcon size={16} />, "Code") },
    ...(signedIn
      ? [
          { value: "tasks", label: tab(<CheckSquareIcon size={16} />, "Tasks", repo.openTasks) },
          { value: "pulls", label: tab(<GitPullRequestIcon size={16} />, "Pull requests", repo.openPulls) },
        ]
      : []),
    ...(repo.can.admin ? [{ value: "settings", label: tab(<GearIcon size={16} />, "Settings") }] : []),
  ];
  return (
    <Tabs
      variant="underline"
      listClassName="border-b-0 pb-0"
      value={current}
      tabs={tabs}
      onValueChange={(value) => navigate(hrefs[value as RepoTab])}
    />
  );
}

export function RepoTitle({ repo, signedIn }: { repo: RepoSummary; signedIn: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-kumo-hairline pb-6">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-kumo-recessed text-kumo-subtle">
          <CubeIcon size={20} />
        </span>
        <Link href={`/${repo.name}`} className="truncate text-2xl font-semibold hover:text-kumo-link">
          {repo.name}
        </Link>
        <Badge variant="outline">{repo.visibility === "public" ? "Public" : "Private"}</Badge>
      </div>
      {signedIn && (
        <LinkButton variant="secondary" href={`/${repo.name}/fork`} icon={<GitForkIcon />}>
          Fork <Badge variant="secondary">{repo.forks}</Badge>
        </LinkButton>
      )}
    </div>
  );
}

function AboutRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-kumo-subtle">
      <span className="flex w-4 shrink-0 justify-center">{icon}</span>
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

export function About({ repo, branches, tags, hasReadme, agents }: { repo: RepoSummary; branches: number; tags: number; hasReadme: boolean; agents: readonly OnlineAgent[] }) {
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return (
    <aside className="flex flex-col gap-4">
      <h2 className="m-0 text-lg font-semibold">About</h2>
      <p className={`m-0 leading-relaxed ${repo.description ? "" : "text-kumo-subtle italic"}`}>{repo.description || "No description provided."}</p>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
        {repo.origin?.kind === "fork" && repo.origin.repo && (
          <AboutRow icon={<GitForkIcon size={16} />}>
            Forked from{" "}
            <Link href={`/${repo.origin.repo}`} className="text-kumo-link">
              {repo.origin.repo}
            </Link>
          </AboutRow>
        )}
        {repo.origin?.kind === "import" && (
          <AboutRow icon={<CubeIcon size={16} />}>
            Imported from <span className="font-mono">{repo.origin.url.replace(/^https:\/\//, "")}</span>
          </AboutRow>
        )}
        {hasReadme && <AboutRow icon={<BookOpenIcon size={16} />}>Readme</AboutRow>}
        <AboutRow icon={<GitBranchIcon size={16} />}>{plural(branches, "branch", "branches")}</AboutRow>
        <AboutRow icon={<TagIcon size={16} />}>{plural(tags, "tag", "tags")}</AboutRow>
        <AboutRow icon={<GitForkIcon size={16} />}>{plural(repo.forks, "fork", "forks")}</AboutRow>
        <AboutRow icon={<CheckSquareIcon size={16} />}>{plural(repo.openTasks, "open task", "open tasks")}</AboutRow>
        <AboutRow icon={<CalendarIcon size={16} />}>Created {formatDate(repo.createdAt)}</AboutRow>
      </ul>
      <AgentsOnline repo={repo.name} agents={agents} />
    </aside>
  );
}

function AgentsOnline({ repo, agents }: { repo: string; agents: readonly OnlineAgent[] }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-kumo-line pt-4">
      <h3 className="m-0 text-sm font-semibold">
        Agents online <span className="font-normal text-kumo-subtle">{agents.length}</span>
      </h3>
      {agents.length === 0 ? (
        <p className="m-0 text-sm text-kumo-subtle">No agents are connected right now.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0 text-sm">
          {agents.map((agent) => (
            <li key={agent.session} className="flex items-start gap-2.5">
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-kumo-success" aria-hidden />
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">
                  {agent.runtime} <span className="font-normal text-kumo-subtle">· {[agent.machine, agent.session.slice(0, 4)].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="truncate text-kumo-subtle">
                  for {agent.onBehalfOf.name} ·{" "}
                  {agent.task ? (
                    <Link href={taskLink(repo, agent.task.number)} className="text-kumo-link" title={agent.task.title}>
                      #{agent.task.number} {agent.task.title}
                    </Link>
                  ) : (
                    "idle"
                  )}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function refLabel(ref: string): string {
  return isCommitHash(ref) ? ref.slice(0, 7) : ref;
}

export function BranchPicker({ repo, refs, current }: { repo: string; refs: RefList; current: string }) {
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button variant="secondary" icon={<GitBranchIcon />}>
            <span className="max-w-48 truncate font-mono text-sm">{refLabel(current)}</span>
            <CaretDownIcon size={12} />
          </Button>
        }
      />
      <DropdownMenu.Content align="start" className="max-h-96 min-w-64 overflow-y-auto">
        <div className="px-2 py-1.5 text-sm font-semibold text-kumo-subtle">Branches</div>
        {refs.branches.map((name) => (
          <DropdownMenu.LinkItem key={`b:${name}`} href={repoLink(repo, "tree", name)} icon={<GitBranchIcon />}>
            <span className={`flex flex-1 items-center justify-between gap-3 font-mono text-sm ${name === current ? "font-semibold" : ""}`}>
              {name}
              {name === refs.defaultRef && <Badge variant="secondary">default</Badge>}
            </span>
          </DropdownMenu.LinkItem>
        ))}
        {refs.tags.length > 0 && (
          <>
            <DropdownMenu.Separator />
            <div className="px-2 py-1.5 text-sm font-semibold text-kumo-subtle">Tags</div>
            {refs.tags.map((name) => (
              <DropdownMenu.LinkItem key={`t:${name}`} href={repoLink(repo, "tree", name)} icon={<TagIcon />}>
                <span className={`font-mono text-sm ${name === current ? "font-semibold" : ""}`}>{name}</span>
              </DropdownMenu.LinkItem>
            ))}
          </>
        )}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

export function PathBreadcrumbs({ repo, current, path }: { repo: string; current: string; path: readonly string[] }) {
  return (
    <Breadcrumbs className="min-w-0">
      <Breadcrumbs.Link href={repoLink(repo, "tree", current)}>{repo}</Breadcrumbs.Link>
      {path.map((segment, i) => (
        <span key={i} className="contents">
          <Breadcrumbs.Separator />
          {i === path.length - 1 ? (
            <Breadcrumbs.Current>{segment}</Breadcrumbs.Current>
          ) : (
            <Breadcrumbs.Link href={repoLink(repo, "tree", current, path.slice(0, i + 1))}>{segment}</Breadcrumbs.Link>
          )}
        </span>
      ))}
    </Breadcrumbs>
  );
}

export function CloneMenu({ url }: { url: string }) {
  return (
    <Popover>
      <Popover.Trigger
        render={
          <Button variant="primary">
            Code <CaretDownIcon size={12} />
          </Button>
        }
      />
      <Popover.Content align="end" className="w-[420px] max-w-[calc(100vw-32px)]">
        <Popover.Title>Clone with HTTPS</Popover.Title>
        <div className="my-3">
          <ClipboardText text={url} size="base" />
        </div>
        <Popover.Description>
          Use an{" "}
          <Link href="/settings/tokens" className="text-kumo-link">
            access token
          </Link>{" "}
          as the password.
        </Popover.Description>
      </Popover.Content>
    </Popover>
  );
}

export function CommitBar({ repo, current, commit, now }: { repo: string; current: string; commit: CommitSummary; now: number }) {
  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar name={commit.author} />
        <span className="shrink-0 font-semibold text-kumo-default">{commit.author}</span>
        <Link href={repoLink(repo, "tree", commit.hash)} className="truncate font-normal text-kumo-subtle hover:text-kumo-link">
          {commit.title}
        </Link>
      </div>
      <div className="flex shrink-0 items-center gap-4 text-sm font-normal text-kumo-subtle">
        <span className="hidden sm:inline">
          <Link href={repoLink(repo, "tree", commit.hash)} className="font-mono hover:text-kumo-link">
            {commit.hash.slice(0, 7)}
          </Link>
          <span aria-hidden="true"> · </span>
          {formatAgo(commit.committedAt, now)}
        </span>
        <Link href={repoLink(repo, "commits", current)} className="flex items-center gap-1.5 font-medium text-kumo-default hover:text-kumo-link">
          <ClockCounterClockwiseIcon size={16} /> History
        </Link>
      </div>
    </div>
  );
}

function EntryIcon({ type }: { type: TreeEntry["type"] }) {
  if (type === "tree") return <FolderIcon size={18} weight="fill" className="shrink-0 text-kumo-brand" />;
  if (type === "gitlink") return <CubeIcon size={18} className="shrink-0 text-kumo-subtle" />;
  return <FileIcon size={18} className="shrink-0 text-kumo-subtle" />;
}

const ROW = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-kumo-hairline px-4 py-2.5 last:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_9rem]";

export function FileList({ repo, current, path, tree, now, last }: { repo: string; current: string; path: readonly string[]; tree: Tree; now: number; last?: LastChanges }) {
  return (
    <LayerCard>
      <LayerCard.Secondary>
        <CommitBar repo={repo} current={current} commit={tree.commit} now={now} />
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-0 p-0">
        <ul className="m-0 list-none p-0 text-base">
          {path.length > 0 && (
            <li className={ROW}>
              <Link href={repoLink(repo, "tree", current, path.slice(0, -1))} className="flex items-center gap-3 text-kumo-subtle hover:text-kumo-link">
                <FolderIcon size={18} className="shrink-0" /> ..
              </Link>
            </li>
          )}
          {tree.entries.map((entry) => {
            const change = last?.changes[entry.name];
            return (
              <li key={entry.name} className={ROW}>
                {entry.type === "gitlink" ? (
                  <span className="flex min-w-0 items-center gap-3">
                    <EntryIcon type={entry.type} /> <span className="truncate">{entry.name}</span>
                  </span>
                ) : (
                  <Link href={repoLink(repo, entry.type === "tree" ? "tree" : "blob", current, [...path, entry.name])} className="flex min-w-0 items-center gap-3 hover:text-kumo-link hover:underline">
                    <EntryIcon type={entry.type} /> <span className="truncate">{entry.name}</span>
                  </Link>
                )}
                <span className="hidden min-w-0 truncate text-kumo-subtle sm:block">
                  {change ? (
                    <Link href={repoLink(repo, "tree", change.hash)} className="hover:text-kumo-link hover:underline">
                      {change.title}
                    </Link>
                  ) : last ? null : (
                    <span className="inline-block h-3 w-40 animate-pulse rounded bg-kumo-recessed align-middle" />
                  )}
                </span>
                <span className="text-right text-sm whitespace-nowrap text-kumo-subtle">{change ? formatAgo(change.committedAt, last.asOf) : null}</span>
              </li>
            );
          })}
        </ul>
      </LayerCard.Primary>
    </LayerCard>
  );
}

export function Readme({ readme }: { readme: NonNullable<Tree["readme"]> }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <BookOpenIcon size={16} /> {readme.name}
      </LayerCard.Secondary>
      <LayerCard.Primary className="px-8 py-6">
        <article className="markdown" dangerouslySetInnerHTML={{ __html: readme.html }} />
      </LayerCard.Primary>
    </LayerCard>
  );
}

export function TreeView({
  repo,
  cloneUrl,
  refs,
  current,
  path,
  tree,
  now,
  last,
}: {
  repo: string;
  cloneUrl: string;
  refs: RefList;
  current: string;
  path: readonly string[];
  tree: Tree;
  now: number;
  last?: LastChanges;
}) {
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <BranchPicker repo={repo} refs={refs} current={current} />
          {path.length > 0 ? (
            <PathBreadcrumbs repo={repo} current={current} path={path} />
          ) : (
            <div className="hidden items-center gap-4 text-sm text-kumo-subtle md:flex">
              <span className="flex items-center gap-1.5">
                <GitBranchIcon size={16} /> <span className="font-semibold text-kumo-default">{refs.branches.length}</span> {plural(refs.branches.length, "branch", "branches").replace(/^\d+ /, "")}
              </span>
              <span className="flex items-center gap-1.5">
                <TagIcon size={16} /> <span className="font-semibold text-kumo-default">{refs.tags.length}</span> {plural(refs.tags.length, "tag", "tags").replace(/^\d+ /, "")}
              </span>
            </div>
          )}
        </div>
        <CloneMenu url={cloneUrl} />
      </div>
      <FileList repo={repo} current={current} path={path} tree={tree} now={now} last={last} />
      {tree.readme && <Readme readme={tree.readme} />}
    </div>
  );
}

export function QuickSetup({ repo, cloneUrl }: { repo: string; cloneUrl: string }) {
  return (
    <LayerCard>
      <LayerCard.Secondary>Quick setup</LayerCard.Secondary>
      <LayerCard.Primary className="gap-5 p-6">
        <ClipboardText text={cloneUrl} size="base" />
        <section className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-semibold">Create a new repository on the command line</h3>
          <pre className="m-0 overflow-x-auto rounded-lg bg-kumo-recessed px-4 py-3 font-mono text-sm leading-relaxed">{`echo "# ${repo}" >> README.md
git init -b main
git add README.md
git commit -m "first commit"
git remote add origin ${cloneUrl}
git push -u origin main`}</pre>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-semibold">Push an existing repository from the command line</h3>
          <pre className="m-0 overflow-x-auto rounded-lg bg-kumo-recessed px-4 py-3 font-mono text-sm leading-relaxed">{`git remote add origin ${cloneUrl}
git push -u origin main`}</pre>
        </section>
        <p className="m-0 text-sm text-kumo-subtle">
          Use an{" "}
          <Link href="/settings/tokens" className="text-kumo-link">
            access token
          </Link>{" "}
          as the password when Git asks.
        </p>
      </LayerCard.Primary>
    </LayerCard>
  );
}

export function Preparing({ repo }: { repo: string }) {
  return (
    <Empty
      icon={<HourglassIcon size={40} className="text-kumo-subtle" />}
      title="This repository is being prepared"
      description="Copying history can take a moment for large repositories."
      contents={
        <LinkButton variant="secondary" href={`/${repo}`} icon={<ArrowClockwiseIcon />}>
          Refresh
        </LinkButton>
      }
    />
  );
}
