import { Link } from "../provider";

export function Wordmark({ large = false }: { large?: boolean }) {
  return (
    <Link href="/" className={`wordmark text-kumo-default ${large ? "text-4xl" : "text-lg"}`}>
      refs<span className="wordmark-scheme">://</span>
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
