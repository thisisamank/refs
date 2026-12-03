import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { BuildingsIcon, CaretUpDownIcon, CheckSquareIcon, GitBranchIcon, HourglassIcon, HouseIcon, KeyIcon, ListIcon, LockIcon, PlusIcon, SidebarIcon, SignOutIcon, TagIcon, UserIcon, UsersIcon, XIcon, type Icon } from "../icons";
import type { NamespaceRef, Person } from "@refs/backend/contract";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "../provider";
import { Button, LinkButton } from "../ui/button";
import { cn } from "../ui/cn";
import { Banner } from "../ui/feedback";
import { ThemeChoices, ThemeMenu, useRailHidden } from "../theme";
import { Tooltip } from "../ui/overlay";
import { AuthGraphic } from "./auth-graphic";
import { DropdownMenu } from "../ui/overlay";
import { Avatar, LogoMark, Wordmark } from "./brand";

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
  showSecrets: boolean;
  showLabels: boolean;
  showWaitlist: boolean;
  pathname: string;
  onSignOut: () => void;
  onSwitchNamespace: (slug: string) => void;
}


/**
 * The shared page column: the header, the tabs and the content all align to it. It is narrow, so a page reads
 * as one calm column; `wide` is for pages that show code side by side.
 */
const column = (wide: boolean, full = false) => cn("mx-auto w-full", full ? "px-4 sm:px-5" : "px-4 sm:px-8", full ? "" : wide ? "max-w-[1360px]" : "max-w-[1080px]");

function RailLink({ href, icon: Glyph, active, children }: { href: string; icon: Icon; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-control px-2 text-compact font-medium transition-colors duration-150 pointer-coarse:h-10",
        active ? "bg-hover text-ink" : "text-muted hover:bg-hover hover:text-ink",
      )}
    >
      <Glyph size={16} weight={active ? "bold" : "regular"} className={active ? "text-ink" : "text-faint"} />
      {children}
    </Link>
  );
}

function NamespaceSwitcher({ current, label, namespaces, onSwitch }: { current: string | null; label: string; namespaces: readonly NamespaceRef[]; onSwitch: (slug: string) => void }) {
  const kind = namespaces.find((namespace) => namespace.slug === current)?.kind;
  const Glyph = kind === "org" ? BuildingsIcon : UserIcon;
  const face = (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-chip bg-control text-muted shadow-control">
        <Glyph size={14} />
      </span>
      <span className="flex min-w-0 flex-col text-left leading-tight">
        <span className="truncate text-compact font-semibold text-ink">{label}</span>
        <span className="text-xs text-faint">{kind === "org" ? "Organization" : "Personal"}</span>
      </span>
    </span>
  );
  if (namespaces.length < 2) return <div className="flex items-center px-1.5 py-1.5">{face}</div>;
  return (
    <DropdownMenu>
      <DropdownMenu.Trigger aria-label="Switch account or organization" className="flex w-full cursor-pointer items-center gap-2 rounded-control px-1.5 py-1.5 transition-colors duration-150 hover:bg-hover data-[popup-open]:bg-hover">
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
  const inOverview = pathname === "/" || pathname === home;
  return (
    <div className="flex h-full flex-col gap-4 px-3 pt-3.5 pb-4">
      <div className="flex h-7 items-center px-1.5">
        <Wordmark />
      </div>
      <NamespaceSwitcher current={namespace} label={state.org} namespaces={state.namespaces} onSwitch={state.onSwitchNamespace} />
      <nav aria-label="Main" className="flex flex-col gap-px">
        <RailLink href={home} icon={HouseIcon} active={inOverview}>
          Overview
        </RailLink>
        <RailLink href="/tasks" icon={CheckSquareIcon} active={inTasks}>
          Tasks
        </RailLink>
      </nav>
      <nav aria-label="Settings" className="flex flex-col gap-px">
        <span className="caption px-2 pb-1.5 text-faint">Settings</span>
        <RailLink href="/settings/tokens" icon={KeyIcon} active={pathname === "/settings/tokens"}>
          Access tokens
        </RailLink>
        {state.showMembers && (
          <RailLink href="/settings/members" icon={UsersIcon} active={pathname === "/settings/members"}>
            Members
          </RailLink>
        )}
        {state.showSecrets && (
          <RailLink href="/settings/secrets" icon={LockIcon} active={pathname === "/settings/secrets"}>
            CI secrets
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
        <BaseDialog.Backdrop className="backdrop fixed inset-0 z-50" />
        <BaseDialog.Popup className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] bg-rail shadow-surface outline-none transition-[translate] duration-300 ease-drawer data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full motion-reduce:transition-none">
          <BaseDialog.Close render={<Button variant="ghost" shape="square" aria-label="Close navigation" className="hit-area absolute top-3 right-3" />}>
            <XIcon size={16} />
          </BaseDialog.Close>
          <Rail state={state} />
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

/** Lets a keyboard user jump past the rail and the header. It shows only when it has focus. */
function SkipLink() {
  return (
    <a href="#content" className="sr-only rounded-control bg-primary px-3 py-2 text-compact font-medium text-on-primary shadow-surface focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">
      Skip to content
    </a>
  );
}

/** Hides or shows the rail on wide screens, like the sidebar button of a desktop app. Narrow screens use the drawer. */
function RailToggle() {
  const [hidden, toggle] = useRailHidden();
  const label = hidden ? "Show sidebar" : "Hide sidebar";
  return (
    <Tooltip content={label} side="bottom" render={<Button variant="ghost" shape="square" aria-label={label} aria-pressed={!hidden} onClick={toggle} className="hit-area -ml-1.5 max-md:hidden" />}>
      <SidebarIcon size={16} />
    </Tooltip>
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
            <span className="truncate text-compact font-medium">{user.name}</span>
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
        <ThemeChoices />
        <DropdownMenu.Separator />
        <DropdownMenu.Item icon={<SignOutIcon />} onClick={onSignOut}>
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

function Crumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Location" className="flex min-w-0 items-center gap-1.5 text-compact">
      {trail.map((crumb, i) => (
        <span key={crumb.href} className={cn("min-w-0 items-center gap-1.5", i < trail.length - 2 ? "hidden sm:flex" : "flex", i === trail.length - 2 && "max-sm:[&>span:first-child]:hidden")}>
          {i > 0 && (
            <span aria-hidden className="text-faint/60">
              /
            </span>
          )}
          <Link href={crumb.href} aria-current={i === trail.length - 1 ? "page" : undefined} className={cn("truncate rounded-chip hover:text-ink", i === trail.length - 1 ? "font-medium text-ink" : "text-muted")}>
            {crumb.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}

/**
 * The header floats over the page as a translucent material. Its hairline is a scroll edge when the header
 * stands alone, and a fixed divider when it carries tabs.
 */
function Header({ subnav, wide, full, children }: { subnav?: ReactNode; wide: boolean; full: boolean; children: ReactNode }) {
  return (
    <header className={cn("material-chrome sticky top-0 z-20", subnav ? "shadow-[inset_0_-1px_0_var(--hairline)]" : "scroll-edge")}>
      <div className={cn(column(wide, full), "flex h-13 items-center gap-3")}>{children}</div>
      {subnav && <div className={column(wide, full)}>{subnav}</div>}
    </header>
  );
}

/**
 * The signed-in frame: a quiet rail on the left, the floating header with location and actions, then the page.
 * `full` gives the page the whole width, for a canvas such as the code map.
 */
export function AppShell({ state, crumbs = [], subnav, wide = false, full = false, children }: { state: ShellState; crumbs?: Crumb[]; subnav?: ReactNode; wide?: boolean; full?: boolean; children: ReactNode }) {
  const { user } = state;
  const trail: Crumb[] = [...(state.org ? [{ label: state.org, href: state.namespace ? `/${state.namespace}` : "/" }] : []), ...crumbs];
  if (!user) {
    return (
      <>
        <SkipLink />
        <Header subnav={subnav} wide={wide} full={full}>
          <Wordmark />
          {trail.length > 0 && <span aria-hidden className="h-4 w-px bg-line" />}
          <Crumbs trail={trail} />
          <div className="ml-auto flex items-center gap-2">
            <LinkButton variant="ghost" size="sm" href="/docs">
              Docs
            </LinkButton>
            <ThemeMenu />
            <LinkButton variant="secondary" size="sm" href="/login">
              Sign in
            </LinkButton>
          </div>
        </Header>
        <main id="content" tabIndex={-1} className={cn(column(wide, full), "overflow-x-clip outline-none", full ? "pt-3 pb-0" : "py-8")}>
          {children}
        </main>
      </>
    );
  }
  return (
    <div className="flex min-h-svh">
      <SkipLink />
      <aside className="rail sticky top-0 hidden h-svh w-[240px] shrink-0 overflow-y-auto bg-rail shadow-[inset_-1px_0_0_var(--hairline)] md:block">
        <Rail state={state} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Header subnav={subnav} wide={wide} full={full}>
          <MobileRail state={state} />
          <RailToggle />
          <span className="md:hidden">
            <LogoMark className="size-5 text-ink" />
          </span>
          <span className="rail-hidden-only">
            <LogoMark className="size-5 text-ink" />
          </span>
          <Crumbs trail={trail} />
          <div className="ml-auto flex items-center gap-3">
            <LinkButton variant="ghost" size="sm" href="/docs">
              Docs
            </LinkButton>
            <CreateMenu />
            <UserMenu user={user} showMembers={state.showMembers} showWaitlist={state.showWaitlist} onSignOut={state.onSignOut} />
          </div>
        </Header>
        <main id="content" tabIndex={-1} className={cn(column(wide, full), "overflow-x-clip outline-none", full ? "pt-3 pb-0" : "pt-8 pb-16")}>
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="m-0 text-title leading-[1.2] font-semibold">{title}</h1>
        {description && <p className="m-0 max-w-[70ch] text-base text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** A sign-in or sign-up page: the form on one side, the product at work on the other. */
export function AuthPage({ subtitle, error, children }: { subtitle: string; error?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-10">
        <div className="flex h-8 items-center justify-between">
          <Wordmark />
          <ThemeMenu />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="flex w-full max-w-[360px] flex-col gap-6">
            <h1 className="m-0 text-title leading-[1.2] font-semibold">{subtitle}</h1>
            {error && <Banner variant="error" description={error} />}
            {children}
          </div>
        </div>
      </div>
      <div className="hidden p-3 pl-0 lg:block">
        <AuthGraphic />
      </div>
    </main>
  );
}
