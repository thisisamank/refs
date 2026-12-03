import { Ago, Avatar, Badge, Empty, LayerCard, Link, Table, cn, formatDate } from "@refs/design-system";
import type { AdminDay } from "@refs/backend/contract";
import { useSearchParams } from "react-router";
import type { Route } from "./+types/admin";
import { AppShell, PageHeader } from "../components/shell";
import { found, nowSeconds, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "Admin · refs" }];

export async function loader({ context }: Route.LoaderArgs) {
  return { overview: await found(signedIn(context).adminOverview()), now: nowSeconds() };
}

const METRICS: { key: Exclude<keyof AdminDay, "day">; label: string }[] = [
  { key: "active", label: "Active people" },
  { key: "signups", label: "Sign-ups" },
  { key: "agentSessions", label: "Agent sessions" },
  { key: "events", label: "Events" },
];

const NUMBER = new Intl.NumberFormat("en-US");

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <div className="flex flex-col gap-1 p-4">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-heading font-semibold tabular-nums">{NUMBER.format(value)}</span>
      {detail && <span className="text-xs text-faint">{detail}</span>}
    </div>
  );
}

function DailyChart({ days }: { days: readonly AdminDay[] }) {
  const [search] = useSearchParams();
  const metric = METRICS.find((candidate) => candidate.key === search.get("metric")) ?? METRICS[0];
  const values = days.map((day) => day[metric.key]);
  const peak = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  return (
    <LayerCard>
      <LayerCard.Secondary className="flex-wrap justify-between">
        <span>Last 30 days</span>
        <nav className="flex flex-wrap gap-1" aria-label="Metric">
          {METRICS.map((candidate) => (
            <Link
              key={candidate.key}
              href={`?metric=${candidate.key}`}
              aria-current={candidate.key === metric.key ? "page" : undefined}
              className={cn("rounded-chip px-2 py-0.5 text-xs", candidate.key === metric.key ? "bg-hover text-ink" : "text-muted hover:text-ink")}
            >
              {candidate.label}
            </Link>
          ))}
        </nav>
      </LayerCard.Secondary>
      <LayerCard.Primary className="gap-3">
        <span className="text-compact text-muted">
          {metric.label}: <span className="font-medium text-ink tabular-nums">{NUMBER.format(total)}</span> in 30 days, peak <span className="tabular-nums">{NUMBER.format(Math.max(...values))}</span> a day
        </span>
        <div className="flex h-40 items-end gap-[2px]" role="img" aria-label={`${metric.label} per day for the last 30 days`}>
          {days.map((day) => (
            <div key={day.day} className="group flex h-full min-w-0 flex-1 items-end" title={`${day.day}: ${NUMBER.format(day[metric.key])}`}>
              <div className="w-full rounded-t-[2px] bg-muted/50 group-hover:bg-ink" style={{ height: `${Math.max(day[metric.key] ? 3 : 1, (day[metric.key] / peak) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-xs text-faint tabular-nums">
          <span>{days[0]?.day}</span>
          <span>{days.at(-1)?.day}</span>
        </div>
      </LayerCard.Primary>
    </LayerCard>
  );
}

function Ranked({ title, rows, empty }: { title: string; rows: { label: string; count: number }[]; empty: string }) {
  const peak = Math.max(1, ...rows.map((row) => row.count));
  return (
    <LayerCard>
      <LayerCard.Secondary>{title}</LayerCard.Secondary>
      {rows.length === 0 ? (
        <Empty size="sm" title={empty} description="Counts appear here once there is activity." />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-4">
          {rows.map((row) => (
            <li key={row.label} className="flex flex-col gap-1">
              <span className="flex justify-between gap-3 text-compact">
                <span className="truncate font-mono text-xs">{row.label}</span>
                <span className="text-muted tabular-nums">{NUMBER.format(row.count)}</span>
              </span>
              <span className="h-1 rounded-full bg-hover">
                <span className="block h-full rounded-full bg-muted/60" style={{ width: `${(row.count / peak) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </LayerCard>
  );
}

export default function Admin({ loaderData }: Route.ComponentProps) {
  const { overview, now } = loaderData;
  const { totals, people } = overview;
  return (
    <AppShell crumbs={[{ label: "Admin", href: "/admin" }]}>
      <PageHeader title="Admin" description="Sign-ups and activity across refs. Only admins see this page." />
      <div className="flex flex-col gap-6">
        <LayerCard>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 [&>*]:shadow-[inset_0_-1px_0_var(--hairline),inset_-1px_0_0_var(--hairline)]">
            <Stat label="People" value={totals.people} detail={`${NUMBER.format(totals.signups7d)} new in 7 days`} />
            <Stat label="Active today" value={totals.activeToday} />
            <Stat label="Active in 7 days" value={totals.active7d} />
            <Stat label="Active in 30 days" value={totals.active30d} />
            <Stat label="Sign-ups in 30 days" value={totals.signups30d} />
            <Stat label="Repositories" value={totals.repos} />
            <Stat label="Pull requests" value={totals.pulls} detail={`${NUMBER.format(totals.mergedPulls)} merged`} />
            <Stat label="Agent sessions" value={totals.agentSessions} />
            <Stat label="Decisions" value={totals.decisions} />
            <Stat label="Organizations" value={totals.orgs} />
          </div>
        </LayerCard>

        <DailyChart days={overview.days} />

        <div className="grid gap-6 md:grid-cols-2">
          <Ranked title="Agent runtimes" rows={overview.runtimes.map((row) => ({ label: row.runtime, count: row.sessions }))} empty="No agent sessions yet" />
          <Ranked title="Actions in 30 days" rows={overview.actions.map((row) => ({ label: row.kind, count: row.count }))} empty="No actions yet" />
        </div>

        <LayerCard>
          <LayerCard.Secondary>People</LayerCard.Secondary>
          {people.length === 0 ? (
            <Empty size="sm" title="Nobody has signed up" description="Share the sign-up page to get the first people in." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>Person</Table.Head>
                    <Table.Head className="hidden md:table-cell">Joined</Table.Head>
                    <Table.Head>Last seen</Table.Head>
                    <Table.Head className="hidden lg:table-cell">Last agent</Table.Head>
                    <Table.Head className="hidden sm:table-cell text-right">Repos</Table.Head>
                    <Table.Head className="hidden lg:table-cell text-right">Pulls</Table.Head>
                    <Table.Head className="hidden sm:table-cell text-right">Agents</Table.Head>
                    <Table.Head className="hidden md:table-cell text-right">Events</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {people.map((person) => (
                    <Table.Row key={person.id}>
                      <Table.Cell>
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar name={person.name} size="base" />
                          <span className="flex min-w-0 flex-col">
                            <span className="flex items-center gap-2">
                              {person.handle ? (
                                <Link href={`/${person.handle}`} className="truncate font-medium hover:underline">
                                  {person.name}
                                </Link>
                              ) : (
                                <span className="truncate font-medium">{person.name}</span>
                              )}
                              {person.status === "waitlisted" && <Badge>Not signed in yet</Badge>}
                            </span>
                            <span className="truncate text-xs text-muted">{person.email}</span>
                          </span>
                        </span>
                      </Table.Cell>
                      <Table.Cell className="hidden text-muted md:table-cell">{formatDate(person.joinedAt)}</Table.Cell>
                      <Table.Cell className="text-muted">{person.lastSeenAt ? <Ago at={person.lastSeenAt} now={now} /> : "Not recorded"}</Table.Cell>
                      <Table.Cell className="hidden text-muted lg:table-cell">{person.lastAgentAt ? <Ago at={person.lastAgentAt} now={now} /> : "Never"}</Table.Cell>
                      <Table.Cell className="hidden text-right tabular-nums sm:table-cell">{person.repos}</Table.Cell>
                      <Table.Cell className="hidden text-right tabular-nums lg:table-cell">{person.pulls}</Table.Cell>
                      <Table.Cell className="hidden text-right tabular-nums sm:table-cell">{person.agentSessions}</Table.Cell>
                      <Table.Cell className="hidden text-right tabular-nums md:table-cell">{person.events}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </div>
          )}
        </LayerCard>
      </div>
    </AppShell>
  );
}
