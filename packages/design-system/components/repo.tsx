import { Button, LinkButton } from "../ui/button";
import { Badge, ClipboardText } from "../ui/feedback";
import { Breadcrumbs, TabCount, Tabs } from "../ui/navigation";
import { DropdownMenu, Popover, Tooltip } from "../ui/overlay";
import { Empty } from "./empty";
import { LayerCard } from "./surface";
import {
  ArrowClockwiseIcon,
  BookOpenIcon,
  CalendarIcon,
  CaretDownIcon,
  ClockCounterClockwiseIcon,
  CubeIcon,
  FileIcon,
  FolderIcon,
  GitBranchIcon,
  GitForkIcon,
  HourglassIcon,
  TagIcon,
} from "../icons";
import { isCommitHash, repoLink, type CommitCheck, type CommitSummary, type LastChanges, type OnlineAgent, type RefList, type RepoSummary, type Tree, type TreeEntry } from "@refs/backend/contract";
import { formatDate } from "../format";
import { Link } from "../provider";
import { AgentAvatar, Avatar } from "./brand";
import { Ago } from "./ago";

export type RepoTab = "code" | "map" | "tasks" | "pulls" | "agents" | "runs" | "settings";

export function RepoTabs({ repo, current, signedIn }: { repo: RepoSummary; current: RepoTab; signedIn: boolean }) {
  const hrefs: Record<RepoTab, string> = { code: `/${repo.name}`, map: `/${repo.name}/map`, tasks: `/${repo.name}/tasks`, pulls: `/${repo.name}/pulls`, agents: `/${repo.name}/agents`, runs: `/${repo.name}/runs`, settings: `/${repo.name}/settings` };
  const tab = (value: RepoTab, label: string, count?: number) => ({
    value,
    label: (
      <span className="flex items-center gap-1.5">
        {label}
        {count ? <TabCount>{count}</TabCount> : null}
      </span>
    ),
    nativeButton: false,
    render: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <Link {...props} href={hrefs[value]} />,
  });
  const tabs = [
    tab("code", "Code"),
    tab("map", "Map"),
    ...(signedIn ? [tab("tasks", "Tasks", repo.openTasks), tab("pulls", "Pull requests", repo.openPulls)] : []),
    ...(signedIn && repo.can.write ? [tab("agents", "Agents")] : []),
    tab("runs", "Runs"),
    ...(repo.can.admin ? [tab("settings", "Settings")] : []),
  ];
  return <Tabs variant="underline" listClassName="shadow-none" value={current} tabs={tabs} />;
}

export function RepoTitle({ repo, signedIn }: { repo: RepoSummary; signedIn: boolean }) {
  const slash = repo.name.indexOf("/");
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="m-0 min-w-0 truncate text-heading leading-tight font-semibold tracking-[-0.02em]">
          <span className="font-normal text-muted">{repo.name.slice(0, slash + 1)}</span>
          <Link href={`/${repo.name}`} className="text-ink hover:text-accent-text">
            {repo.name.slice(slash + 1)}
          </Link>
        </h1>
        <Badge variant="outline">{repo.visibility === "public" ? "Public" : "Private"}</Badge>
      </div>
      {signedIn && (
        <LinkButton variant="secondary" href={`/${repo.name}/fork`} icon={<GitForkIcon />}>
          Fork <TabCount>{repo.forks}</TabCount>
        </LinkButton>
      )}
    </div>
  );
}

function AboutRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-muted">
      <span className="flex w-4 shrink-0 justify-center text-faint">{icon}</span>
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}

export function About({ repo, agents }: { repo: RepoSummary; agents: readonly OnlineAgent[] }) {
  return (
    <aside className="flex flex-col gap-4">
      <LayerCard>
        <LayerCard.Secondary>About</LayerCard.Secondary>
        <LayerCard.Primary className="gap-3">
          {repo.description && <p className="m-0 text-compact leading-relaxed text-ink">{repo.description}</p>}
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-compact tabular-nums">
            {repo.origin?.kind === "fork" && repo.origin.repo && (
              <AboutRow icon={<GitForkIcon size={14} />}>
                Forked from{" "}
                <Link href={`/${repo.origin.repo}`} className="text-accent-text">
                  {repo.origin.repo}
                </Link>
              </AboutRow>
            )}
            {repo.origin?.kind === "import" && (
              <AboutRow icon={<CubeIcon size={14} />}>
                Imported from <span className="font-mono">{repo.origin.url.replace(/^https:\/\//, "")}</span>
              </AboutRow>
            )}
            <AboutRow icon={<CalendarIcon size={14} />}>Created {formatDate(repo.createdAt)}</AboutRow>
          </ul>
        </LayerCard.Primary>
      </LayerCard>
      <AgentsOnline repo={repo.name} agents={agents} />
    </aside>
  );
}

function AgentsOnline({ repo, agents }: { repo: string; agents: readonly OnlineAgent[] }) {
  return (
    <LayerCard>
      <LayerCard.Secondary>
        Agents online <span className="font-normal text-faint tabular-nums">{agents.length}</span>
      </LayerCard.Secondary>
      {agents.length === 0 ? (
        <p className="m-0 px-4 py-3 text-compact text-muted">No agents are connected right now.</p>
      ) : (
        <ul className="m-0 list-none p-0 text-compact">
          {agents.map((agent) => (
            <li key={agent.session} className="flex items-center gap-2.5 px-4 py-2.5 shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none">
              <AgentAvatar name={agent.runtime} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate">
                  <span className="font-medium">{agent.runtime}</span> <span className="text-muted">for {agent.onBehalfOf.name}</span>
                </span>
                <span className="truncate text-muted">
                  {agent.branch ? <span className="font-mono text-xs">{agent.branch}</span> : "idle"}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </LayerCard>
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
        <DropdownMenu.Label>Branches</DropdownMenu.Label>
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
            <DropdownMenu.Label>Tags</DropdownMenu.Label>
            {refs.tags.map((name) => (
              <DropdownMenu.LinkItem key={`t:${name}`} href={repoLink(repo, "tree", name)} icon={<TagIcon />}>
                <span className={`font-mono text-sm ${name === current ? "font-semibold" : ""}`}>{name}</span>
              </DropdownMenu.LinkItem>
            ))}
          </>
        )}
        <DropdownMenu.Separator />
        <DropdownMenu.LinkItem href={`/${repo}/branches`}>View all branches</DropdownMenu.LinkItem>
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
          <Link href="/settings/tokens" className="text-accent-text">
            access token
          </Link>{" "}
          as the password.
        </Popover.Description>
      </Popover.Content>
    </Popover>
  );
}

const CHECK_DOT: Record<CommitCheck["state"], string> = { succeeded: "bg-success", running: "bg-needs", failed: "bg-danger" };

function CheckDot({ check }: { check: CommitCheck }) {
  return (
    <Tooltip content={check.label} render={<Link href={check.href} aria-label={check.label} />} className="hit-area relative inline-flex size-2 shrink-0 rounded-full">
      <span className={`size-2 rounded-full ${CHECK_DOT[check.state]}`} />
    </Tooltip>
  );
}

export function CommitBar({ repo, current, commit, now, check }: { repo: string; current: string; commit: CommitSummary; now: number; check?: CommitCheck | null }) {
  const agent = commit.pushedBy?.actor.kind === "agent";
  return (
    <div className="flex w-full min-w-0 items-center justify-between gap-4 font-normal">
      <div className="flex min-w-0 items-center gap-2.5">
        {agent ? <AgentAvatar name={commit.author} /> : <Avatar name={commit.author} />}
        <span className="shrink-0 font-semibold text-ink">{commit.author}</span>
        <Link href={repoLink(repo, "tree", commit.hash)} className="truncate text-muted hover:text-accent-text">
          {commit.title}
        </Link>
      </div>
      <div className="flex shrink-0 items-center gap-4 text-compact text-muted">
        {check && <CheckDot check={check} />}
        <span className="hidden sm:inline">
          <Link href={repoLink(repo, "tree", commit.hash)} className="font-mono text-xs hover:text-accent-text">
            {commit.hash.slice(0, 7)}
          </Link>
          <span aria-hidden="true"> · </span>
          <Ago at={commit.committedAt} now={now} />
        </span>
        <Link href={repoLink(repo, "commits", current)} className="flex items-center gap-1.5 font-medium text-ink hover:text-accent-text">
          <ClockCounterClockwiseIcon size={14} /> History
        </Link>
      </div>
    </div>
  );
}

function EntryIcon({ type }: { type: TreeEntry["type"] }) {
  if (type === "tree") return <FolderIcon size={16} weight="fill" className="shrink-0 text-faint" />;
  if (type === "gitlink") return <CubeIcon size={16} className="shrink-0 text-muted" />;
  return <FileIcon size={16} className="shrink-0 text-faint" />;
}

const ROW = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-2 text-compact shadow-[inset_0_-1px_0_var(--hairline)] last:shadow-none sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_7rem] hover:bg-hover transition-colors duration-150";

export function FileList({ repo, current, path, tree, now, last, check }: { repo: string; current: string; path: readonly string[]; tree: Tree; now: number; last?: LastChanges; check?: CommitCheck | null }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="py-2">
        <CommitBar repo={repo} current={current} commit={tree.commit} now={now} check={check} />
      </LayerCard.Secondary>
      <ul className="m-0 list-none p-0">
        {path.length > 0 && (
          <li className={ROW}>
            <Link href={repoLink(repo, "tree", current, path.slice(0, -1))} className="flex items-center gap-3 text-muted hover:text-accent-text">
              <FolderIcon size={16} className="shrink-0" /> ..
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
                <Link href={repoLink(repo, entry.type === "tree" ? "tree" : "blob", current, [...path, entry.name])} className="flex min-w-0 items-center gap-3 text-ink hover:text-accent-text">
                  <EntryIcon type={entry.type} /> <span className="truncate">{entry.name}</span>
                </Link>
              )}
              <span className="hidden min-w-0 truncate text-muted sm:block">
                {change ? (
                  <Link href={repoLink(repo, "tree", change.hash)} className="arrive hover:text-accent-text">
                    {change.title}
                  </Link>
                ) : last ? null : (
                  <span className="shimmer inline-block h-2.5 w-40 rounded-full align-middle" />
                )}
              </span>
              <span className="text-right whitespace-nowrap text-muted">{change ? <span className="arrive"><Ago at={change.committedAt} now={last.asOf} /></span> : null}</span>
            </li>
          );
        })}
      </ul>
    </LayerCard>
  );
}

export function Readme({ readme }: { readme: NonNullable<Tree["readme"]> }) {
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex items-center gap-2">
        <BookOpenIcon size={16} /> {readme.name}
      </LayerCard.Secondary>
      <LayerCard.Primary className="px-6 py-5 sm:px-8 sm:py-6">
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
  check,
}: {
  repo: string;
  cloneUrl: string;
  refs: RefList;
  current: string;
  path: readonly string[];
  tree: Tree;
  now: number;
  last?: LastChanges;
  check?: CommitCheck | null;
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
            <div className="hidden items-center gap-4 text-compact text-muted tabular-nums md:flex">
              <Link href={`/${repo}/branches`} className="flex items-center gap-1.5 rounded-chip hover:text-ink">
                <GitBranchIcon size={16} /> <span className="font-semibold text-ink">{refs.branches.length}</span> {plural(refs.branches.length, "branch", "branches").replace(/^\d+ /, "")}
              </Link>
              <span className="flex items-center gap-1.5">
                <TagIcon size={16} /> <span className="font-semibold text-ink">{refs.tags.length}</span> {plural(refs.tags.length, "tag", "tags").replace(/^\d+ /, "")}
              </span>
            </div>
          )}
        </div>
        <CloneMenu url={cloneUrl} />
      </div>
      <FileList repo={repo} current={current} path={path} tree={tree} now={now} last={last} check={check} />
      {tree.readme && <Readme readme={tree.readme} />}
    </div>
  );
}

export function QuickSetup({ repo, cloneUrl }: { repo: string; cloneUrl: string }) {
  return (
    <LayerCard>
      <LayerCard.Secondary>Quick setup</LayerCard.Secondary>
      <LayerCard.Primary className="gap-5 p-5">
        <ClipboardText text={cloneUrl} size="base" />
        <section className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-semibold">Create a new repository on the command line</h3>
          <pre className="m-0 overflow-x-auto rounded-control bg-sunken px-4 py-3 font-mono text-compact leading-relaxed shadow-[inset_0_0_0_1px_var(--hairline)]">{`echo "# ${repo}" >> README.md
git init -b main
git add README.md
git commit -m "first commit"
git remote add origin ${cloneUrl}
git push -u origin main`}</pre>
        </section>
        <section className="flex flex-col gap-2">
          <h3 className="m-0 text-base font-semibold">Push an existing repository from the command line</h3>
          <pre className="m-0 overflow-x-auto rounded-control bg-sunken px-4 py-3 font-mono text-compact leading-relaxed shadow-[inset_0_0_0_1px_var(--hairline)]">{`git remote add origin ${cloneUrl}
git push -u origin main`}</pre>
        </section>
        <p className="m-0 text-sm text-muted">
          Use an{" "}
          <Link href="/settings/tokens" className="text-accent-text">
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
      icon={<HourglassIcon size={40} />}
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
