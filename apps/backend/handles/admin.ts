import { now } from "../auth.ts";
import type { AdminDay, AdminOverview, AdminPerson, AdminTotals } from "../contract/views.ts";

const DAY = 86400;
const WINDOW_DAYS = 30;

const ACTIVITY = `WITH activity(user_id, at) AS (
  SELECT CASE actor_kind WHEN 'human' THEN actor_id ELSE on_behalf_of END, created_at FROM events WHERE created_at >= ?1
  UNION ALL SELECT user_id, created_at FROM agent_sessions WHERE created_at >= ?1
  UNION ALL SELECT user_id, last_seen_at FROM agent_sessions WHERE last_seen_at >= ?1
  UNION ALL SELECT id, last_seen_at FROM users WHERE last_seen_at >= ?1
)`;

const PEOPLE = `SELECT u.id, u.name, u.email, u.handle, u.status, u.created_at AS joinedAt, u.last_seen_at AS lastSeenAt,
  s.last AS lastAgentAt, coalesce(s.n, 0) AS agentSessions, coalesce(r.n, 0) AS repos, coalesce(p.n, 0) AS pulls, coalesce(e.n, 0) AS events
FROM users u
LEFT JOIN (SELECT user_id, count(*) AS n, max(coalesce(last_seen_at, created_at)) AS last FROM agent_sessions GROUP BY user_id) s ON s.user_id = u.id
LEFT JOIN (SELECT creator_id, count(*) AS n FROM repos GROUP BY creator_id) r ON r.creator_id = u.id
LEFT JOIN (SELECT author_id, count(*) AS n FROM pulls GROUP BY author_id) p ON p.author_id = u.id
LEFT JOIN (SELECT coalesce(on_behalf_of, actor_id) AS uid, count(*) AS n FROM events GROUP BY uid) e ON e.uid = u.id
ORDER BY u.created_at DESC`;

type Counted = { day: string; n: number };

export async function adminOverview(db: D1Database): Promise<AdminOverview> {
  const at = now();
  const since = at - WINDOW_DAYS * DAY;
  const [totals, lastActive, active, signups, sessions, events, runtimes, actions, people] = await db.batch([
    db
      .prepare(
        `SELECT (SELECT count(*) FROM users) AS people,
          (SELECT count(*) FROM users WHERE created_at >= ?1) AS signups7d,
          (SELECT count(*) FROM users WHERE created_at >= ?2) AS signups30d,
          (SELECT count(*) FROM namespaces WHERE kind = 'org') AS orgs,
          (SELECT count(*) FROM repos) AS repos,
          (SELECT count(*) FROM pulls) AS pulls,
          (SELECT count(*) FROM pulls WHERE status = 'merged') AS mergedPulls,
          (SELECT count(*) FROM agent_sessions) AS agentSessions,
          (SELECT count(*) FROM decisions) AS decisions`,
      )
      .bind(at - 7 * DAY, since),
    db.prepare(`${ACTIVITY} SELECT max(at) AS last FROM activity WHERE user_id IS NOT NULL GROUP BY user_id`).bind(since),
    db.prepare(`${ACTIVITY} SELECT date(at, 'unixepoch') AS day, count(DISTINCT user_id) AS n FROM activity WHERE user_id IS NOT NULL GROUP BY day`).bind(since),
    db.prepare("SELECT date(created_at, 'unixepoch') AS day, count(*) AS n FROM users WHERE created_at >= ? GROUP BY day").bind(since),
    db.prepare("SELECT date(created_at, 'unixepoch') AS day, count(*) AS n FROM agent_sessions WHERE created_at >= ? GROUP BY day").bind(since),
    db.prepare("SELECT date(created_at, 'unixepoch') AS day, count(*) AS n FROM events WHERE created_at >= ? GROUP BY day").bind(since),
    db.prepare("SELECT runtime, count(*) AS sessions FROM agent_sessions GROUP BY runtime ORDER BY sessions DESC"),
    db.prepare("SELECT kind, count(*) AS count FROM events WHERE created_at >= ? GROUP BY kind ORDER BY count DESC LIMIT 20").bind(since),
    db.prepare(PEOPLE),
  ]);
  const lasts = (lastActive.results as { last: number }[]).map((row) => row.last);
  const activeWithin = (days: number) => lasts.filter((last) => last >= at - days * DAY).length;
  return {
    totals: { ...(totals.results[0] as Omit<AdminTotals, "activeToday" | "active7d" | "active30d">), activeToday: activeWithin(1), active7d: activeWithin(7), active30d: lasts.length },
    days: fillDays(at, {
      active: active.results as Counted[],
      signups: signups.results as Counted[],
      agentSessions: sessions.results as Counted[],
      events: events.results as Counted[],
    }),
    runtimes: runtimes.results as { runtime: string; sessions: number }[],
    actions: actions.results as { kind: string; count: number }[],
    people: people.results as AdminPerson[],
  };
}

export function fillDays(at: number, series: Record<Exclude<keyof AdminDay, "day">, Counted[]>): AdminDay[] {
  const lookup = Object.fromEntries(Object.entries(series).map(([key, rows]) => [key, new Map(rows.map((row) => [row.day, row.n]))]));
  return Array.from({ length: WINDOW_DAYS }, (_, index) => {
    const day = new Date((at - (WINDOW_DAYS - 1 - index) * DAY) * 1000).toISOString().slice(0, 10);
    return { day, active: lookup.active.get(day) ?? 0, signups: lookup.signups.get(day) ?? 0, agentSessions: lookup.agentSessions.get(day) ?? 0, events: lookup.events.get(day) ?? 0 };
  });
}
