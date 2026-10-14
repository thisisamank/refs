import { useId } from "react";
import { Link } from "../provider";

export function LogoMark({ className = "size-[1.05em]" }: { className?: string }) {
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
    <Link href="/" aria-label="refs home" className={`wordmark text-kumo-default ${large ? "text-4xl" : "text-xl"}`}>
      <LogoMark />
      refs
    </Link>
  );
}

const AVATAR_COLORS = ["bg-kumo-badge-blue", "bg-kumo-badge-teal", "bg-kumo-badge-purple", "bg-kumo-badge-green", "bg-kumo-badge-red", "bg-kumo-badge-neutral"];

export function Avatar({ name, size = "sm" }: { name: string; size?: "sm" | "base" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
  const hash = [...name].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${size === "base" ? "size-8 text-sm" : "size-6 text-[11px]"} ${AVATAR_COLORS[hash % AVATAR_COLORS.length]}`}
    >
      {initials || "?"}
    </span>
  );
}
