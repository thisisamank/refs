import { GitMergeIcon, GitPullRequestIcon } from "@refs/design-system/icons";
import type { PullStatus } from "@refs/backend/contract";

export const STATUS_LABEL: Record<PullStatus, string> = { open: "Open", closed: "Closed", merged: "Merged" };

export function PullStatusIcon({ status, size = 16 }: { status: PullStatus; size?: number }) {
  if (status === "merged") return <GitMergeIcon size={size} className="shrink-0 text-success" aria-label="Merged" />;
  return <GitPullRequestIcon size={size} className={`shrink-0 ${status === "open" ? "text-success" : "text-danger"}`} aria-label={STATUS_LABEL[status]} />;
}
