import { Banner } from "@cloudflare/kumo/components/banner";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { DropdownMenu } from "@cloudflare/kumo/components/dropdown";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { BuildingsIcon, CaretDownIcon, CheckSquareIcon, GitBranchIcon, PlusIcon } from "@phosphor-icons/react";
import type { NamespaceRef, Person } from "@refs/backend/contract";
import { Link } from "../provider";
import { Avatar, Wordmark } from "./brand";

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
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <button type="button" aria-label="Switch account or organization" className="flex min-w-0 cursor-pointer items-center gap-1 rounded-md text-kumo-subtle hover:text-kumo-link focus-visible:ring-2 focus-visible:ring-kumo-brand focus-visible:outline-none">
            <span className="truncate">{label}</span>
            <CaretDownIcon size={12} />
          </button>
        }
      />
      <DropdownMenu.Content align="start" className="min-w-56">
        {namespaces.map((namespace) => (
          <DropdownMenu.Item key={namespace.slug} onClick={() => onSwitch(namespace.slug)}>
            <span className="flex w-full items-center justify-between gap-3">
              <span className={namespace.slug === current ? "font-semibold" : ""}>{namespace.name}</span>
              <span className="text-sm text-kumo-subtle">{namespace.kind === "user" ? "Personal" : "Organization"}</span>
            </span>
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

function navLinkClass(active: boolean): string {
  return `rounded-md px-2 py-1.5 text-base font-medium hover:bg-kumo-tint hover:text-kumo-default ${active ? "text-kumo-default" : "text-kumo-subtle"}`;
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

export type Section = "repositories" | "tasks";

export interface ShellState {
  org: string;
  namespace: string | null;
  namespaces: readonly NamespaceRef[];
  user: Person | null;
  showMembers: boolean;
  showWaitlist: boolean;
  section: Section | null;
  busy: boolean;
  onSignOut: () => void;
  onSwitchNamespace: (slug: string) => void;
}

export function AppShell({ state, crumbs = [], subnav, children }: { state: ShellState; crumbs?: Crumb[]; subnav?: React.ReactNode; children: React.ReactNode }) {
  const { user } = state;
  const trail: Crumb[] = [{ label: state.org, href: state.namespace ? `/${state.namespace}` : "/" }, ...crumbs];
  return (
    <>
      <header className={`sticky top-0 z-20 bg-kumo-base ${subnav ? "" : "border-b border-kumo-line"}`}>
        <NavigationProgress busy={state.busy} />
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-4 px-4 sm:px-6">
          <Wordmark />
          <span aria-hidden="true" className="h-5 w-px bg-kumo-hairline" />
          <nav aria-label="Location" className="flex min-w-0 items-center gap-1.5 text-base">
            {trail.map((crumb, i) => (
              <span key={crumb.href} className="flex min-w-0 items-center gap-1.5">
                {i > 0 && <span className="text-kumo-inactive">/</span>}
                {i === 0 && state.namespaces.length > 1 ? (
                  <NamespaceSwitcher current={state.namespace} label={crumb.label} namespaces={state.namespaces} onSwitch={state.onSwitchNamespace} />
                ) : (
                  <Link href={crumb.href} className={`truncate hover:text-kumo-link ${i === trail.length - 1 ? "font-semibold" : "text-kumo-subtle"}`}>
                    {crumb.label}
                  </Link>
                )}
              </span>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {user && (
              <nav className="mr-2 hidden items-center gap-1 md:flex">
                <Link className={navLinkClass(state.section === "repositories")} href="/">
                  Repositories
                </Link>
                <Link className={navLinkClass(state.section === "tasks")} href="/tasks">
                  Tasks
                </Link>
              </nav>
            )}
            {user ? (
              <>
                <CreateMenu />
                <UserMenu user={user} showMembers={state.showMembers} showWaitlist={state.showWaitlist} onSignOut={state.onSignOut} />
              </>
            ) : (
              <LinkButton variant="secondary" href="/login">
                Sign in
              </LinkButton>
            )}
          </div>
        </div>
        {subnav && (
          <div className="border-b border-kumo-line">
            <div className="mx-auto max-w-[1280px] px-4 sm:px-6">{subnav}</div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">{children}</main>
    </>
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
