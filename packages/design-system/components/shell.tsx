import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { BuildingsIcon, CaretUpDownIcon, CheckSquareIcon, GitBranchIcon, HourglassIcon, HouseIcon, KeyIcon, ListIcon, PlusIcon, TagIcon, UserIcon, UsersIcon, XIcon } from "@phosphor-icons/react";
import type { NamespaceRef, Person } from "@refs/backend/contract";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Link } from "../provider";
import { Button, LinkButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Banner } from "../ui/feedback";
import { DropdownMenu } from "../ui/overlay";
import { Avatar, LogoMark, Wordmark } from "./brand";
import { LayerCard } from "./surface";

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

type Icon = ComponentType<{ size?: number; weight?: "regular" | "fill"; className?: string }>;

function RailLink({ href, icon: Glyph, active, children }: { href: string; icon: Icon; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-8 items-center gap-2.5 rounded-control px-2.5 text-[13px] transition-colors duration-150",
        active ? "bg-raised font-medium text-ink" : "text-muted hover:bg-hover hover:text-ink",
      )}
    >
      {active && <span aria-hidden className="absolute top-1/2 -left-3 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent-hover" />}
      <Glyph size={16} weight={active ? "fill" : "regular"} className={active ? "text-ink" : "text-faint"} />
      {children}
    </Link>
  );
}

function NamespaceSwitcher({ current, label, namespaces, onSwitch }: { current: string | null; label: string; namespaces: readonly NamespaceRef[]; onSwitch: (slug: string) => void }) {
  const kind = namespaces.find((namespace) => namespace.slug === current)?.kind;
  const Glyph = kind === "org" ? BuildingsIcon : UserIcon;
  const face = (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-control bg-raised text-muted">
        <Glyph size={14} />
      </span>
      <span className="flex min-w-0 flex-col text-left leading-tight">
        <span className="truncate text-[13px] font-semibold text-ink">{label}</span>
        <span className="text-[11px] text-faint">{kind === "org" ? "Organization" : "Personal"}</span>
      </span>
    </span>
  );
  if (namespaces.length < 2) return <div className="flex items-center px-1 py-1.5">{face}</div>;
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger aria-label="Switch account or organization" className="flex w-full cursor-pointer items-center gap-2 rounded-control px-1 py-1.5 transition-colors hover:bg-hover">
        {face}
        <CaretUpDownIcon size={14} className="shrink-0 text-faint" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="start" className="min-w-60">
        {namespaces.map((namespace) => (
          <DropdownMenu.Item key={namespace.slug} icon={namespace.kind === "org" ? <BuildingsIcon /> : <UserIcon />} onClick={() => onSwitch(namespace.slug)}>
            <span className={cn("flex-1", namespace.slug === current && "font-semibold")}>{namespace.name}</span>
            <span className="text-xs text-faint">{namespace.kind === "user" ? "Personal" : "Organization"}</span>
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

function Rail({ state }: { state: ShellState }) {
  const { pathname, namespace } = state;
  const home = namespace ? `/${namespace}` : "/";
  const inTasks = pathname === "/tasks" || pathname === "/tasks/new" || /^\/[^/]+\/[^/]+\/tasks(\/|$)/.test(pathname);
  const inSettings = pathname.startsWith("/settings/") || pathname === "/tasks/labels" || pathname.startsWith("/admin/");
  const inOverview = pathname === "/" || pathname === home;
  return (
    <div className="flex h-full flex-col gap-5 px-3 py-4">
      <div className="px-2">
        <Wordmark />
      </div>
      <NamespaceSwitcher current={namespace} label={state.org} namespaces={state.namespaces} onSwitch={state.onSwitchNamespace} />
      <nav aria-label="Main" className="flex flex-col gap-0.5">
        <RailLink href={home} icon={HouseIcon} active={inOverview}>
          Overview
        </RailLink>
        <RailLink href="/tasks" icon={CheckSquareIcon} active={inTasks}>
          Tasks
        </RailLink>
      </nav>
      <nav aria-label="Settings" className="flex flex-col gap-0.5">
        <span className="sign px-2.5 pb-1.5 text-faint">Settings</span>
        <RailLink href="/settings/tokens" icon={KeyIcon} active={pathname === "/settings/tokens"}>
          Access tokens
        </RailLink>
        {state.showMembers && (
          <RailLink href="/settings/members" icon={UsersIcon} active={pathname === "/settings/members"}>
            Members
          </RailLink>
        )}
        {state.showLabels && (
          <RailLink href="/tasks/labels" icon={TagIcon} active={pathname === "/tasks/labels"}>
            Labels
          </RailLink>
        )}
        {state.showWaitlist && (
          <RailLink href="/admin/waitlist" icon={HourglassIcon} active={pathname.startsWith("/admin/")}>
            Waitlist
          </RailLink>
        )}
      </nav>
    </div>
  );
}

function MobileRail({ state }: { state: ShellState }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [state.pathname]);
  return (
    <BaseDialog.Root open={open} onOpenChange={setOpen}>
      <BaseDialog.Trigger render={<Button variant="ghost" shape="square" aria-label="Open navigation" className="hit-area -ml-1.5 md:hidden" />}>
        <ListIcon size={18} />
      </BaseDialog.Trigger>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="backdrop fixed inset-0 z-50 bg-black/55" />
        <BaseDialog.Popup className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] bg-rail shadow-[1px_0_0_var(--hairline)] outline-none transition-[translate] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full motion-reduce:transition-none">
          <BaseDialog.Close render={<Button variant="ghost" shape="square" aria-label="Close navigation" className="hit-area absolute top-3 right-3" />}>
            <XIcon size={16} />
          </BaseDialog.Close>
          <Rail state={state} />
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

function UserMenu({ user, showMembers, showWaitlist, onSignOut }: { user: Person; showMembers: boolean; showWaitlist: boolean; onSignOut: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger aria-label={`Account menu for ${user.name}`} className="pressable hit-area flex cursor-pointer rounded-full">
        <Avatar name={user.name} size="base" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" className="min-w-60">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <Avatar name={user.name} size="base" />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate font-medium">{user.name}</span>
            <span className="truncate text-xs text-muted">{user.email}</span>
          </span>
        </div>
        <DropdownMenu.Separator />
        <DropdownMenu.LinkItem href="/settings/tokens" icon={<KeyIcon />}>
          Access tokens
        </DropdownMenu.LinkItem>
        {showMembers && (
          <DropdownMenu.LinkItem href="/settings/members" icon={<UsersIcon />}>
            Members
          </DropdownMenu.LinkItem>
        )}
        {showWaitlist && (
          <DropdownMenu.LinkItem href="/admin/waitlist" icon={<HourglassIcon />}>
            Waitlist
          </DropdownMenu.LinkItem>
        )}
        <DropdownMenu.Separator />
        <DropdownMenu.Item variant="danger" onClick={onSignOut}>
          Sign out
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
}

function CreateMenu() {
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger render={<Button variant="secondary" size="sm" icon={<PlusIcon />} aria-label="Create new" />}>New</DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" className="min-w-52">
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
    <div role="progressbar" aria-label="Loading page" className="navigation-progress pointer-events-none absolute inset-x-0 bottom-0 h-px overflow-hidden">
      <div className="navigation-progress-bar h-full bg-accent-hover" />
    </div>
  );
}

function Crumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Location" className="flex min-w-0 items-center gap-1.5 text-[13px]">
      {trail.map((crumb, i) => (
        <span key={crumb.href} className={cn("min-w-0 items-center gap-1.5", i < trail.length - 2 ? "hidden sm:flex" : "flex", i === trail.length - 2 && "max-sm:[&>span:first-child]:hidden")}>
          {i > 0 && <span className="text-faint">/</span>}
          <Link href={crumb.href} aria-current={i === trail.length - 1 ? "page" : undefined} className={cn("truncate hover:text-ink", i === trail.length - 1 ? "font-medium text-ink" : "text-muted")}>
            {crumb.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}

/** The signed-in frame: a signage rail on the left, the header with location and actions, then the page. */
export function AppShell({ state, crumbs = [], subnav, children }: { state: ShellState; crumbs?: Crumb[]; subnav?: ReactNode; children: ReactNode }) {
  const { user } = state;
  const trail: Crumb[] = [...(state.org ? [{ label: state.org, href: state.namespace ? `/${state.namespace}` : "/" }] : []), ...crumbs];
  if (!user) {
    return (
      <>
        <header className="sticky top-0 z-20 bg-ground/90 shadow-[inset_0_-1px_0_var(--hairline)] backdrop-blur-sm">
          <NavigationProgress busy={state.busy} />
          <div className="mx-auto flex h-13 max-w-[1280px] items-center gap-4 px-4 sm:px-6">
            <Wordmark />
            {trail.length > 0 && <span aria-hidden className="h-4 w-px bg-hairline" />}
            <Crumbs trail={trail} />
            <LinkButton variant="secondary" size="sm" href="/login" className="ml-auto">
              Sign in
            </LinkButton>
          </div>
          {subnav && <div className="mx-auto max-w-[1280px] px-4 sm:px-6">{subnav}</div>}
        </header>
        <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">{children}</main>
      </>
    );
  }
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-[232px] shrink-0 overflow-y-auto bg-rail shadow-[inset_-1px_0_0_var(--hairline)] md:block">
        <Rail state={state} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 bg-ground/90 backdrop-blur-sm">
          <NavigationProgress busy={state.busy} />
          <div className="flex h-13 items-center gap-3 px-4 sm:px-8">
            <MobileRail state={state} />
            <span className="md:hidden">
              <LogoMark className="size-5 text-ink" />
            </span>
            <Crumbs trail={trail} />
            <div className="ml-auto flex items-center gap-3">
              <CreateMenu />
              <UserMenu user={user} showMembers={state.showMembers} showWaitlist={state.showWaitlist} onSignOut={state.onSignOut} />
            </div>
          </div>
          {subnav ? <div className="px-4 sm:px-8">{subnav}</div> : <div className="h-px bg-hairline" />}
        </header>
        <main className="w-full max-w-[1376px] px-4 py-7 sm:px-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="m-0 text-[26px] leading-tight font-semibold tracking-[-0.01em]">{title}</h1>
        {description && <p className="m-0 max-w-[70ch] text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AuthPage({ subtitle, error, children }: { subtitle: string; error?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center px-4 py-12">
      <div className="flex w-full max-w-[380px] flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Wordmark large />
          <p className="m-0 text-[15px] text-muted">{subtitle}</p>
        </div>
        {error && <Banner variant="error" description={error} />}
        <LayerCard className="p-6">{children}</LayerCard>
      </div>
    </main>
  );
}
