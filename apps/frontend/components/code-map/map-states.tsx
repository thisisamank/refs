import type { CodeChange, CodeMapState, CodeMapSummary } from "@refs/backend/contract";
import { Empty, LayerCard, LinkButton, Shimmer } from "@refs/design-system";
import { FileCodeIcon, TreeStructureIcon, WarningCircleIcon } from "@refs/design-system/icons";
import { useEffect, type ReactNode } from "react";
import { useRevalidator } from "react-router";
import type { CardNotes } from "./code-card";
import { CodeNavigator } from "./code-navigator";
import { useFillHeight } from "./fill";
import { useCodeGraph } from "./use-code-graph";

const RECHECK_MS = 2500;

/** The map of a commit in each of its states: being built, loading into the page, ready, or not available. */
export function CodeMapPanel({ repo, summary, changes, notes, codeHref }: { repo: string; summary: CodeMapSummary; changes?: readonly CodeChange[]; notes?: CardNotes; codeHref: string }) {
  if (summary.kind === "indexing") return <MapIndexing commit={summary.commit} />;
  if (summary.kind === "unavailable") return <MapUnavailable state={summary} codeHref={codeHref} />;
  return <LoadedMap repo={repo} commit={summary.commit} changes={changes} notes={notes} codeHref={codeHref} />;
}

function LoadedMap({ repo, commit, changes, notes, codeHref }: { repo: string; commit: string; changes?: readonly CodeChange[]; notes?: CardNotes; codeHref: string }) {
  const load = useCodeGraph(repo, commit);
  if (load.kind === "loading") return <MapPlaceholder title={<>Loading the map of <code className="font-mono text-xs text-muted">{commit.slice(0, 7)}</code></>} />;
  if (load.kind === "failed") return <MapUnavailable state={{ kind: "unavailable", commit, reason: "failed" }} codeHref={codeHref} />;
  return <CodeNavigator key={commit} graph={load.graph} repo={repo} changes={changes} notes={notes} />;
}

/** While a map is being built, the page checks again every few seconds and opens the map when it is ready. */
function MapIndexing({ commit }: { commit: string }) {
  const revalidator = useRevalidator();
  useEffect(() => {
    const timer = setInterval(() => {
      if (revalidator.state === "idle") void revalidator.revalidate();
    }, RECHECK_MS);
    return () => clearInterval(timer);
  }, [revalidator]);
  return <MapPlaceholder title={<>Indexing the code at <code className="font-mono text-xs text-muted">{commit.slice(0, 7)}</code></>} note="The map opens here when it is ready. This takes a few seconds for most repositories." />;
}

function MapPlaceholder({ title, note }: { title: ReactNode; note?: string }) {
  const fill = useFillHeight<HTMLDivElement>();
  return (
    <LayerCard ref={fill} aria-busy="true">
      <LayerCard.Secondary>
        <TreeStructureIcon />
        {title}
      </LayerCard.Secondary>
      <div className="grid flex-1 grid-cols-3 gap-6 bg-rail p-8 max-md:grid-cols-1">
        {[0, 1, 2].map((column) => (
          <div key={column} className="flex flex-col gap-3 max-md:not-first:hidden">
            <Shimmer className="h-4 w-1/3" />
            <Shimmer className="h-28 w-full rounded-panel" />
            <Shimmer className="h-20 w-5/6 rounded-panel" />
          </div>
        ))}
      </div>
      {note && <p className="m-0 px-4 py-3 text-compact text-muted shadow-[inset_0_1px_0_var(--hairline)]">{note}</p>}
    </LayerCard>
  );
}

const UNAVAILABLE: Record<Extract<CodeMapState, { kind: "unavailable" }>["reason"], { title: string; description: string }> = {
  empty: { title: "No TypeScript or JavaScript to map", description: "The map reads .ts, .tsx, .js and .jsx files. This commit has none." },
  too_large: { title: "This code is too large to map", description: "The map of this commit is larger than refs can store. Browse the code instead." },
  failed: { title: "The map could not be built", description: "refs tries again on its own in a few minutes. Until then, browse the code." },
};

function MapUnavailable({ state, codeHref }: { state: Extract<CodeMapState, { kind: "unavailable" }>; codeHref: string }) {
  const text = UNAVAILABLE[state.reason];
  return (
    <LayerCard>
      <Empty
        icon={state.reason === "failed" ? <WarningCircleIcon /> : <FileCodeIcon />}
        title={text.title}
        description={text.description}
        contents={
          <LinkButton href={codeHref} variant="secondary">
            Browse the code
          </LinkButton>
        }
      />
    </LayerCard>
  );
}
