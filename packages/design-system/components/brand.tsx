import { useId } from "react";
import { Link } from "../provider";
import { cn } from "../ui/cn";

export function LogoMark({ className = "size-[1.15em]" }: { className?: string }) {
  const mask = useId();
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`}>
      <mask id={mask}>
        <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="#fff" />
        <path d="M6.5 8h11M6.5 12h7M6.5 16h3" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
      </mask>
      <rect x="1.5" y="1.5" width="21" height="21" rx="5.5" fill="currentColor" mask={`url(#${mask})`} />
      <circle cx="14.6" cy="16" r="2.1" fill="#f6821f" />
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
