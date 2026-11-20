import { CircleNotchIcon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "../provider";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive" | "secondary-destructive";
export type ButtonSize = "sm" | "base" | "lg";

interface Look {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: "square";
  icon?: ReactNode;
  loading?: boolean;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "bg-transparent text-ink shadow-[inset_0_0_0_1px_var(--line)] hover:bg-hover",
  ghost: "bg-transparent text-muted hover:bg-hover hover:text-ink",
  destructive: "bg-danger text-white hover:brightness-110",
  "secondary-destructive": "bg-transparent text-danger shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--danger)_55%,transparent)] hover:bg-danger-tint",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-7 gap-1.5 px-2.5 text-[13px]",
  base: "h-8 gap-2 px-3 text-[13px]",
  lg: "h-10 gap-2 px-4 text-[15px]",
};

const SQUARE: Record<ButtonSize, string> = { sm: "size-7 px-0", base: "size-8 px-0", lg: "size-10 px-0" };

function classes({ variant = "secondary", size = "base", shape }: Look, className?: string): string {
  return cn(
    "pressable inline-flex shrink-0 cursor-pointer items-center justify-center rounded-control font-medium whitespace-nowrap select-none",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
    "[&_svg]:size-4 [&_svg]:shrink-0",
    VARIANT[variant],
    SIZE[size],
    shape === "square" && SQUARE[size],
    className,
  );
}

function Content({ icon, loading, children }: { icon?: ReactNode; loading?: boolean; children?: ReactNode }) {
  return (
    <>
      {loading ? <CircleNotchIcon className="animate-spin" aria-hidden /> : icon}
      {children}
    </>
  );
}

export type ButtonProps = Look & ComponentProps<"button">;

/** A pressable signage plate. Primary is the one cobalt action on a surface; secondary is an outlined plate. */
export function Button({ variant, size, shape, icon, loading = false, className, children, disabled, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={classes({ variant, size, shape }, className)} {...props}>
      <Content icon={icon} loading={loading}>
        {children}
      </Content>
    </button>
  );
}

export type LinkButtonProps = Look & ComponentProps<"a"> & { href: string };

/** A link styled as a button; it navigates through the app's router. */
export function LinkButton({ variant, size, shape, icon, loading, className, children, href, ...props }: LinkButtonProps) {
  return (
    <Link href={href} className={classes({ variant, size, shape }, className)} {...props}>
      <Content icon={icon} loading={loading}>
        {children}
      </Content>
    </Link>
  );
}
