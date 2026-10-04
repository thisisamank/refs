import { Badge } from "@cloudflare/kumo/components/badge";
import { GitMergeIcon, GitPullRequestIcon } from "@phosphor-icons/react";
import type { PullStatus } from "@refs/backend/contract";

const LABELS: Record<PullStatus, string> = { open: "Open", closed: "Closed", merged: "Merged" };

export function PullStatusIcon({ status, size = 18 }: { status: PullStatus; size?: number }) {
  if (status === "merged") return <GitMergeIcon size={size} className="shrink-0 text-[var(--color-kumo-badge-purple)]" aria-label="Merged" />;
  return <GitPullRequestIcon size={size} className={`shrink-0 ${status === "open" ? "text-kumo-success" : "text-kumo-danger"}`} aria-label={LABELS[status]} />;
}

export function PullStatusBadge({ status }: { status: PullStatus }) {
  return (
    <Badge variant={status === "open" ? "success" : status === "merged" ? "purple" : "red"}>
      {status === "merged" ? <GitMergeIcon size={14} /> : <GitPullRequestIcon size={14} />} {LABELS[status]}
    </Badge>
  );
}
