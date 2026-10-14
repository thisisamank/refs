import { Banner } from "@cloudflare/kumo/components/banner";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Sidebar, useSidebar } from "@cloudflare/kumo/components/sidebar";
import { BuildingsIcon, CaretDownIcon, CaretUpDownIcon, CheckSquareIcon, GitBranchIcon, HourglassIcon, HouseIcon, KeyIcon, ListIcon, PlusIcon, TagIcon, UserIcon, UsersIcon } from "@phosphor-icons/react";
import type { NamespaceRef, Person } from "@refs/backend/contract";
import { useEffect } from "react";
import { Link } from "../provider";
import { Avatar, LogoMark, Wordmark } from "./brand";

function UserMenu({ user, showMembers, showWaitlist, onSignOut }: { user: Person; showMembers: boolean; showWaitlist: boolean; onSignOut: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <button type="button" aria-label={`Account menu for ${user.name}`} className="flex cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-kumo-brand focus-visible:outline-none">
            <Avatar name={user.name} size="base" />
          </button>
        }
      />
      <DropdownMenu.Content align="end" className="min-w-56">
        <div className="flex flex-col px-2 py-1.5">
          <span className="font-medium">{user.name}</span>
          <span className="text-sm text-kumo-subtle">{user.email}</span>
        </div>
        <DropdownMenu.Separator />
        <DropdownMenu.LinkItem href="/settings/tokens">Access tokens</DropdownMenu.LinkItem>
        {showMembers && <DropdownMenu.LinkItem href="/settings/members">Members</DropdownMenu.LinkItem>}
        {showWaitlist && <DropdownMenu.LinkItem href="/admin/waitlist">Waitlist</DropdownMenu.LinkItem>}
        <DropdownMenu.Separator />
        <DropdownMenu.Item variant="danger" onClick={onSignOut}>
          Sign out
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

function NamespaceSwitcher({ current, label, namespaces, onSwitch }: { current: string | null; label: string; namespaces: readonly NamespaceRef[]; onSwitch: (slug: string) => void }) {
  const kind = namespaces.find((namespace) => namespace.slug === current)?.kind;
  const button = (
    <Sidebar.MenuButton icon={kind === "org" ? BuildingsIcon : UserIcon} tooltip={label} className="font-semibold">
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {namespaces.length > 1 && <CaretUpDownIcon size={14} className="shrink-0 text-kumo-subtle" />}
    </Sidebar.MenuButton>
  );
  if (namespaces.length < 2) return button;
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger render={button} aria-label="Switch account or organization" />
      <DropdownMenu.Content align="start" className="min-w-60">
        {namespaces.map((namespace) => (
          <DropdownMenu.Item key={namespace.slug} onClick={() => onSwitch(namespace.slug)}>
            <span className="flex w-full items-center gap-2">
              {namespace.kind === "org" ? <BuildingsIcon size={16} className="text-kumo-subtle" /> : <UserIcon size={16} className="text-kumo-subtle" />}
              <span className={`flex-1 ${namespace.slug === current ? "font-semibold" : ""}`}>{namespace.name}</span>
              <span className="text-sm text-kumo-subtle">{namespace.kind === "user" ? "Personal" : "Organization"}</span>
            </span>
          </DropdownMenu.Item>
        ))}
        <DropdownMenu.Separator />
        <DropdownMenu.LinkItem href="/organizations/new" icon={<PlusIcon />}>
          New organization
        </DropdownMenu.LinkItem>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

function CreateMenu() {
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button variant="secondary" aria-label="Create new">
            <PlusIcon size={16} />
            <CaretDownIcon size={12} />
          </Button>
        }
      />
      <DropdownMenu.Content align="end" className="min-w-48">
        <DropdownMenu.LinkItem href="/new" icon={<GitBranchIcon />}>
          New repository
        </DropdownMenu.LinkItem>
        <DropdownMenu.LinkItem href="/tasks/new" icon={<CheckSquareIcon />}>
          New task
        </DropdownMenu.LinkItem>
        <DropdownMenu.LinkItem href="/organizations/new" icon={<BuildingsIcon />}>
          New organization
        </DropdownMenu.LinkItem>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

function NavigationProgress({ busy }: { busy: boolean }) {
  if (!busy) return null;
  return (
    <div role="progressbar" aria-label="Loading page" className="navigation-progress pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden">
      <div className="navigation-progress-bar h-full bg-kumo-brand" />
    </div>
  );
}

export interface Crumb {
  label: string;
  href: string;
}

export interface ShellState {
  org: string;
  namespace: string | null;
  namespaces: readonly NamespaceRef[];
  user: Person | null;
  showMembers: boolean;
  showLabels: boolean;
  showWaitlist: boolean;
  pathname: string;
  busy: boolean;
  onSignOut: () => void;
  onSwitchNamespace: (slug: string) => void;
}

function AppSidebar({ state }: { state: ShellState }) {
  const { pathname, namespace } = state;
  const home = namespace ? `/${namespace}` : "/";
  const inTasks = pathname === "/tasks" || pathname === "/tasks/new" || /^\/[^/]+\/[^/]+\/tasks(\/|$)/.test(pathname);
  const inSettings = pathname.startsWith("/settings/") || pathname === "/tasks/labels" || pathname.startsWith("/admin/");
  const inRepositories = !inTasks && !inSettings && pathname !== "/new" && pathname !== "/organizations/new" && (pathname === "/" || pathname === home || pathname.startsWith(`${home}/`));
  return (
    <Sidebar>
      <Sidebar.Header className="h-14 items-center justify-start px-4">
        <span className="group-data-[state=collapsed]/sidebar:hidden">
          <Wordmark />
        </span>
        <Link href="/" aria-label="refs home" className="hidden text-2xl text-kumo-default group-data-[state=collapsed]/sidebar:inline-flex">
          <LogoMark />
        </Link>
      </Sidebar.Header>
      <Sidebar.Content>
        <Sidebar.Group>
          <Sidebar.Menu>
            <NamespaceSwitcher current={namespace} label={state.org} namespaces={state.namespaces} onSwitch={state.onSwitchNamespace} />
          </Sidebar.Menu>
        </Sidebar.Group>
        <Sidebar.Group>
          <Sidebar.Menu>
            <Sidebar.MenuButton icon={HouseIcon} href={home} active={inRepositories} tooltip="Overview">
              Overview
            </Sidebar.MenuButton>
            <Sidebar.MenuButton icon={CheckSquareIcon} href="/tasks" active={inTasks} tooltip="Tasks">
              Tasks
            </Sidebar.MenuButton>
          </Sidebar.Menu>
        </Sidebar.Group>
        <Sidebar.Group>
          <Sidebar.GroupLabel>Settings</Sidebar.GroupLabel>
          <Sidebar.Menu>
            <Sidebar.MenuButton icon={KeyIcon} href="/settings/tokens" active={pathname === "/settings/tokens"} tooltip="Access tokens">
              Access tokens
            </Sidebar.MenuButton>
            {state.showMembers && (
              <Sidebar.MenuButton icon={UsersIcon} href="/settings/members" active={pathname === "/settings/members"} tooltip="Members">
                Members
              </Sidebar.MenuButton>
            )}
            {state.showLabels && (
              <Sidebar.MenuButton icon={TagIcon} href="/tasks/labels" active={pathname === "/tasks/labels"} tooltip="Labels">
                Labels
              </Sidebar.MenuButton>
            )}
            {state.showWaitlist && (
              <Sidebar.MenuButton icon={HourglassIcon} href="/admin/waitlist" active={pathname.startsWith("/admin/")} tooltip="Waitlist">
                Waitlist
              </Sidebar.MenuButton>
            )}
          </Sidebar.Menu>
        </Sidebar.Group>
      </Sidebar.Content>
      <Sidebar.Footer>
        <Sidebar.Trigger />
      </Sidebar.Footer>
    </Sidebar>
  );
}

function CloseOnNavigate({ pathname }: { pathname: string }) {
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);
  return null;
}

function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Location" className="flex min-w-0 items-center gap-1.5 text-base">
      {trail.map((crumb, i) => (
        <span key={crumb.href} className="flex min-w-0 items-center gap-1.5">
          {i > 0 && <span className="text-kumo-inactive">/</span>}
          <Link href={crumb.href} aria-current={i === trail.length - 1 ? "page" : undefined} className={`truncate hover:text-kumo-link ${i === trail.length - 1 ? "font-semibold text-kumo-default" : "text-kumo-subtle"}`}>
            {crumb.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}

export function AppShell({ state, crumbs = [], subnav, children }: { state: ShellState; crumbs?: Crumb[]; subnav?: React.ReactNode; children: React.ReactNode }) {
  const { user } = state;
  const trail: Crumb[] = [...(state.org ? [{ label: state.org, href: state.namespace ? `/${state.namespace}` : "/" }] : []), ...crumbs];
  if (!user) {
    return (
      <>
        <header className="sticky top-0 z-20 border-b border-kumo-line bg-kumo-base">
          <NavigationProgress busy={state.busy} />
          <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-4 sm:px-6">
            <Wordmark />
            {trail.length > 0 && <span aria-hidden="true" className="h-5 w-px bg-kumo-hairline" />}
            <Breadcrumbs trail={trail} />
            <LinkButton variant="secondary" href="/login" className="ml-auto">
              Sign in
            </LinkButton>
          </div>
          {subnav && (
            <div className="border-t border-kumo-line">
              <div className="mx-auto max-w-[1280px] px-4 sm:px-6">{subnav}</div>
            </div>
          )}
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">{children}</main>
      </>
    );
  }
  return (
    <Sidebar.Provider defaultOpen className="app-shell">
      <AppSidebar state={state} />
      <CloseOnNavigate pathname={state.pathname} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-kumo-line bg-kumo-base">
          <NavigationProgress busy={state.busy} />
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <Sidebar.Trigger className="app-shell-menu -ml-1.5" aria-label="Open navigation">
              <ListIcon size={20} />
            </Sidebar.Trigger>
            <Breadcrumbs trail={trail} />
            <div className="ml-auto flex items-center gap-2">
              <CreateMenu />
              <UserMenu user={user} showMembers={state.showMembers} showWaitlist={state.showWaitlist} onSignOut={state.onSignOut} />
            </div>
          </div>
          {subnav && <div className="px-4 sm:px-6">{subnav}</div>}
        </header>
        <main className="w-full max-w-[1328px] px-4 py-8 sm:px-6">{children}</main>
      </div>
    </Sidebar.Provider>
  );
}

export function PageHeader({ title, description, actions }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h1 className="m-0 text-3xl font-semibold">{title}</h1>
        {description && <p className="m-0 text-lg text-pretty text-kumo-subtle">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AuthPage({ subtitle, error, children }: { subtitle: string; error?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Wordmark large />
          <p className="m-0 text-lg text-kumo-subtle">{subtitle}</p>
        </div>
        {error && <Banner variant="error" description={error} />}
        <LayerCard className="p-6">{children}</LayerCard>
      </div>
    </main>
  );
}
