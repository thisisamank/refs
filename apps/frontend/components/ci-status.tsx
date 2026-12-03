import type { CiJobState, CiRunState, CiRunSummary } from "@refs/backend/contract";
import { CheckCircleIcon, CircleDashedIcon, CircleNotchIcon, ClockIcon, HourglassIcon, MinusCircleIcon, StopCircleIcon, WarningCircleIcon, XCircleIcon } from "@refs/design-system/icons";

type State = CiRunState | CiJobState;

export const CI_STATE_LABEL: Record<State, string> = {
  pending: "Pending",
  queued: "Queued",
  waiting_image: "Waiting for image",
  waiting_approval: "Waiting for approval",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  skipped: "Skipped",
  cancelled: "Cancelled",
  timed_out: "Timed out",
};

export const CI_ENDED: ReadonlySet<State> = new Set(["succeeded", "failed", "skipped", "cancelled", "timed_out"]);

export function CiStatusIcon({ state, size = 16 }: { state: State; size?: number }) {
  const label = CI_STATE_LABEL[state];
  switch (state) {
    case "succeeded":
      return <CheckCircleIcon size={size} weight="fill" className="shrink-0 text-success" aria-label={label} />;
    case "failed":
    case "timed_out":
      return <XCircleIcon size={size} className="shrink-0 text-danger" aria-label={label} />;
    case "waiting_approval":
      return <WarningCircleIcon size={size} weight="fill" className="shrink-0 text-needs" aria-label={label} />;
    case "running":
      return <CircleNotchIcon size={size} className="shrink-0 animate-spin text-ink motion-reduce:animate-none" aria-label={label} />;
    case "cancelled":
      return <StopCircleIcon size={size} className="shrink-0 text-faint" aria-label={label} />;
    case "skipped":
      return <MinusCircleIcon size={size} className="shrink-0 text-faint" aria-label={label} />;
    case "waiting_image":
      return <HourglassIcon size={size} className="shrink-0 text-faint" aria-label={label} />;
    case "queued":
      return <ClockIcon size={size} className="shrink-0 text-faint" aria-label={label} />;
    case "pending":
      return <CircleDashedIcon size={size} className="shrink-0 text-faint" aria-label={label} />;
  }
}

export function triggerText(run: CiRunSummary): string {
  if (run.trigger === "pull_request") return `Pull request #${run.pull}`;
  if (run.trigger === "manual") return "Started by hand";
  return "Push";
}

export function duration(start: number | null, end: number | null, now: number): string | null {
  if (start === null) return null;
  const total = Math.max(0, (end ?? now) - start);
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}m ${total % 60}s` : `${total}s`;
}
