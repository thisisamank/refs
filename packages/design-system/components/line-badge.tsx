import { cn } from "../ui/cn";

const INKS = ["var(--ochre)", "var(--sage)"];

function inkFor(name: string): string {
  const hash = [...name].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
  return INKS[hash % INKS.length];
}

/** A branch named as a line: a short segment in its line ink ending in a station dot. The base branch is the porcelain main line. */
export function LineBadge({ name, main = false, className }: { name: string; main?: boolean; className?: string }) {
  const ink = main ? "var(--porcelain)" : inkFor(name);
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 align-middle font-mono text-xs text-ink", className)}>
      <svg aria-hidden width="14" height="8" viewBox="0 0 14 8" className="shrink-0">
        <path d="M0 4H10" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="10" cy="4" r="2.6" fill="var(--panel)" stroke={ink} strokeWidth="1.6" />
      </svg>
      <span className="truncate">{name}</span>
    </span>
  );
}
