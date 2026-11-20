import { CheckIcon, CopyIcon, InfoIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { SwapIcon } from "../components/swap-icon";
import { cn } from "./cn";

/** Muted line inks for user-chosen label colours: they mark a category, never a state. */
const LABEL_INK: Record<string, string> = {
  blue: "#7e9ce6",
  green: "var(--sage)",
  orange: "#d08b4f",
  purple: "#a08fd0",
  red: "#d9726a",
  teal: "#62aaa4",
  neutral: "var(--faint)",
};

const TONE: Record<string, string> = {
  secondary: "bg-raised text-muted",
  outline: "text-muted shadow-[inset_0_0_0_1px_var(--line)]",
  primary: "bg-accent-tint text-accent-text",
  success: "bg-success-tint text-success",
  purple: "bg-success-tint text-success",
  warning: "bg-needs-tint text-needs-text",
  danger: "bg-danger-tint text-danger",
  red: "bg-danger-tint text-danger",
};

export type BadgeVariant = keyof typeof TONE | keyof typeof LABEL_INK;

/** A small squared plate. Status and role badges use tone; label colours show as a station dot. */
export function Badge({ variant = "secondary", className, children, ...props }: { variant?: BadgeVariant | string } & ComponentProps<"span">) {
  const ink = !(variant in TONE) ? LABEL_INK[variant] : undefined;
  return (
    <span
      className={cn(
        "sign inline-flex h-5 shrink-0 items-center gap-1.5 rounded-[2px] px-1.5 tabular-nums",
        ink ? "bg-raised text-ink" : TONE[variant] ?? TONE.secondary,
        className,
      )}
      {...props}
    >
      {ink && <span aria-hidden className="size-1.5 rounded-full" style={{ background: ink }} />}
      {children}
    </span>
  );
}

/** A message inside the page: information, or an error that names the problem and the recovery. */
export function Banner({ variant = "info", title, description, children, className }: { variant?: "info" | "error" | "success"; title?: ReactNode; description?: ReactNode; children?: ReactNode; className?: string }) {
  const error = variant === "error";
  const Icon = error ? WarningCircleIcon : variant === "success" ? CheckIcon : InfoIcon;
  return (
    <div role={error ? "alert" : "status"} className={cn("flex gap-3 rounded-panel px-4 py-3 text-[13px]", error ? "bg-danger-tint text-ink" : variant === "success" ? "bg-success-tint text-ink" : "bg-raised text-ink", className)}>
      <Icon size={18} className={cn("mt-px shrink-0", error ? "text-danger" : variant === "success" ? "text-success" : "text-muted")} aria-hidden />
      <div className="flex min-w-0 flex-col gap-1">
        {title && <p className="m-0 font-semibold">{title}</p>}
        {description && <div className={cn("m-0", title ? "text-muted" : "")}>{description}</div>}
        {children}
      </div>
    </div>
  );
}

/** The empty state of a list or page: a quiet icon, what is missing, and the next step. It enters in stages. */
export function Empty({ icon, title, description, contents, size = "base", className }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; contents?: ReactNode; size?: "sm" | "base"; className?: string }) {
  return (
    <div className={cn("empty-enter flex flex-col items-center gap-3 text-center", size === "sm" ? "px-6 py-8" : "px-8 py-14", className)}>
      {icon && <div className="text-faint [&_svg]:text-faint">{icon}</div>}
      <div className="flex max-w-[52ch] flex-col items-center gap-1">
        <h2 className="m-0 text-base font-semibold text-ink">{title}</h2>
        {description && <p className="m-0 text-[13px] text-muted">{description}</p>}
      </div>
      {contents && <div className="flex flex-wrap items-center justify-center gap-2">{contents}</div>}
    </div>
  );
}

/** A value to copy, such as a token or a link, with a copy control whose icon cross-fades to a check. */
export function ClipboardText({ text, size = "sm", className }: { text: string; size?: "sm" | "base"; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <span className={cn("inline-flex max-w-full items-stretch overflow-hidden rounded-control bg-sunken shadow-[inset_0_0_0_1px_var(--line)]", className)}>
      <code className={cn("min-w-0 truncate px-2.5 font-mono", size === "base" ? "py-1.5 text-[13px]" : "py-1 text-xs")}>{text}</code>
      <button type="button" onClick={copy} aria-label={copied ? "Copied" : "Copy"} className="pressable flex w-9 shrink-0 cursor-pointer items-center justify-center text-muted shadow-[inset_1px_0_0_var(--line)] hover:bg-hover hover:text-ink">
        <SwapIcon active={copied} on={<CheckIcon size={15} className="text-success" />} off={<CopyIcon size={15} />} />
      </button>
      <span className="sr-only" role="status">
        {copied ? "Copied" : ""}
      </span>
    </span>
  );
}
