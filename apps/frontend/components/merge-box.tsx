import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckCircleIcon, GitMergeIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Mergeability } from "@refs/backend/contract";
import { useState } from "react";
import { useFetcher } from "react-router";

/** The merge state of an open pull request and, for people who may merge, the button. Posts `merge` to the current route. */
export function MergeBox({ mergeability, base, head, canMerge }: { mergeability: Mergeability; base: string; head: string; canMerge: boolean }) {
  const fetcher = useFetcher<{ intent: string; error: string | null }>();
  const [confirming, setConfirming] = useState(false);
  const merging = fetcher.state !== "idle";
  return (
    <LayerCard className="min-w-0 flex-1">
      <LayerCard.Primary className="flex flex-col gap-3 p-4">
        {mergeability.state === "clean" ? (
          <>
            <p className="m-0 flex items-start gap-2">
              <CheckCircleIcon size={20} weight="fill" className="mt-0.5 shrink-0 text-kumo-success" />
              <span>
                <span className="font-semibold">No conflicts with {base}</span>
                <span className="block text-sm text-kumo-subtle">Merging adds a merge commit to {base}.</span>
              </span>
            </p>
            {canMerge ? (
              <fetcher.Form method="post" className="flex flex-wrap gap-2">
                <input type="hidden" name="intent" value="merge" />
                {confirming ? (
                  <>
                    <Button type="submit" variant="primary" icon={<GitMergeIcon size={16} />} loading={merging}>
                      Confirm merge
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => setConfirming(false)} disabled={merging}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="primary" icon={<GitMergeIcon size={16} />} onClick={() => setConfirming(true)}>
                    Merge pull request
                  </Button>
                )}
              </fetcher.Form>
            ) : (
              <p className="m-0 text-sm text-kumo-subtle">Only people with write access can merge.</p>
            )}
          </>
        ) : mergeability.state === "conflicts" ? (
          <p className="m-0 flex items-start gap-2">
            <WarningCircleIcon size={20} weight="fill" className="mt-0.5 shrink-0 text-kumo-warning" />
            <span>
              <span className="font-semibold">
                {mergeability.paths.length === 1 ? "A file conflicts" : `${mergeability.paths.length} files conflict`} with {base}
              </span>
              <span className="block text-sm text-kumo-subtle">
                Merge {base} into {head} locally and push to resolve. Both sides changed {mergeability.paths.slice(0, 8).join(", ")}
                {mergeability.paths.length > 8 ? ` and ${mergeability.paths.length - 8} more` : ""}.
              </span>
            </span>
          </p>
        ) : (
          <p className="m-0 text-sm text-kumo-subtle">{mergeability.reason}</p>
        )}
        {fetcher.data?.intent === "merge" && fetcher.data.error && <Banner variant="error" description={fetcher.data.error} />}
      </LayerCard.Primary>
    </LayerCard>
  );
}
