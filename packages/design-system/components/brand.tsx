import { Link } from "../provider";
import { cn } from "../ui/cn";

/** The Pair: a person (the filled orange circle) and an agent (the hollow ring) that overlap, working on the same thing. */
export function LogoMark({ className = "size-[1.15em]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="9" cy="12" r="5.6" fill="#f6821f" />
      <circle cx="15" cy="12" r="5.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

export function Wordmark({ large = false }: { large?: boolean }) {
  return (
    <Link href="/" aria-label="refs home" className={`wordmark rounded-chip text-ink ${large ? "text-3xl" : "text-[1.2143rem]"}`}>
      <LogoMark />
      refs
    </Link>
  );
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join("") || "?"
  );
}

const SIZE = { xs: "size-5 text-[0.6429rem]", sm: "size-6 text-[0.7143rem]", base: "size-8 text-xs", lg: "size-11 text-sm" };

/** A person: a filled blue roundel. Every human act in refs carries this mark. */
export function Avatar({ name, size = "sm", className }: { name: string; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.22)]", SIZE[size], className)}>
      {initials(name)}
    </span>
  );
}

/** An agent: a hollow ring, like a station on the line. Agent work never wears the human fill. */
export function AgentAvatar({ name, size = "sm", className }: { name: string; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-porcelain shadow-[inset_0_0_0_1.5px_var(--porcelain)]", SIZE[size], className)}>
      {initials(name)}
    </span>
  );
}
