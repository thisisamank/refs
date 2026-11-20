import { formatAgo } from "../format";

const EXACT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

/** A relative time, such as "17 minutes ago", that shows the exact time on hover. */
export function Ago({ at, now }: { at: number; now: number }) {
  const date = new Date(at * 1000);
  return (
    <time dateTime={date.toISOString()} title={`${EXACT.format(date)} UTC`}>
      {formatAgo(at, now)}
    </time>
  );
}
