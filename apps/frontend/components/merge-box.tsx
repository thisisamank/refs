import { Banner, Button, cn } from "@refs/design-system";
import { CheckCircleIcon, GitMergeIcon, InfoIcon, WarningCircleIcon } from "@refs/design-system/icons";
import type { Mergeability } from "@refs/backend/contract";
import { useState } from "react";
import { useFetcher } from "react-router";

function Status({ icon, tone, title, children }: { icon: React.ReactNode; tone: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className={cn("mt-0.5 shrink-0 [&_svg]:size-5", tone)}>{icon}</span>
      <div className="flex min-w-0 flex-col">
        <span className="text-base font-semibold text-ink">{title}</span>
        {children && <span className="text-compact text-muted [overflow-wrap:anywhere]">{children}</span>}
      </div>
    </div>
  );
}

/**
 * The merge state of a pull request: clean, conflicts, unavailable or merged (`mergeability` is null). For people who
 * may merge, a clean state shows the one primary action. Posts `merge` to the current route.
 */
export function MergeBox({ mergeability, base, head, canMerge }: { mergeability: Mergeability | null; base: string; head: string; canMerge: boolean }) {
  const fetcher = useFetcher<{ intent: string; error: string | null }>();
  const [confirming, setConfirming] = useState(false);
  const merging = fetcher.state !== "idle";
  const panel = "flex min-w-0 flex-col gap-3 rounded-panel bg-panel p-4 shadow-card sm:flex-row sm:items-center sm:justify-between";
  if (!mergeability)
    return (
      <div className={cn(panel, "bg-success-tint")}>
        <Status icon={<GitMergeIcon weight="fill" />} tone="text-success" title="Merged">
          <code className="font-mono text-xs">{head}</code> is part of <code className="font-mono text-xs">{base}</code>.
        </Status>
      </div>
    );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className={panel}>
        {mergeability.state === "clean" ? (
          <>
            <Status icon={<CheckCircleIcon weight="fill" />} tone="text-success" title={`No conflicts with ${base}`}>
              Merging adds a merge commit to {base}.
            </Status>
            {canMerge ? (
              <fetcher.Form method="post" className="flex shrink-0 gap-2">
                <input type="hidden" name="intent" value="merge" />
                {confirming ? (
                  <>
                    <Button type="button" variant="secondary" onClick={() => setConfirming(false)} disabled={merging}>
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" icon={<GitMergeIcon />} loading={merging}>
                      Confirm merge
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="primary" icon={<GitMergeIcon />} onClick={() => setConfirming(true)}>
                    Merge pull request
                  </Button>
                )}
              </fetcher.Form>
            ) : (
              <span className="shrink-0 text-compact text-muted">Only people with write access can merge.</span>
            )}
          </>
        ) : mergeability.state === "conflicts" ? (
          <Status icon={<WarningCircleIcon weight="fill" />} tone="text-caution" title={`${mergeability.paths.length === 1 ? "A file conflicts" : `${mergeability.paths.length} files conflict`} with ${base}`}>
            Merge {base} into {head} locally and push to resolve. Both sides changed <span className="font-mono text-xs">{mergeability.paths.slice(0, 8).join(", ")}</span>
            {mergeability.paths.length > 8 ? ` and ${mergeability.paths.length - 8} more` : ""}.
          </Status>
        ) : (
          <Status icon={<InfoIcon />} tone="text-muted" title="Merge state unavailable">
            {mergeability.reason}
          </Status>
        )}
      </div>
      {fetcher.data?.intent === "merge" && fetcher.data.error && <Banner variant="error" description={fetcher.data.error} />}
    </div>
  );
}
