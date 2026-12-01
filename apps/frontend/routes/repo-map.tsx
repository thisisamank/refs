import { LineBadge } from "@refs/design-system";
import type { Route } from "./+types/repo-map";
import { CodeMapPanel } from "../components/code-map/map-states";
import { found, refs, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Map · ${fullName(params)} · refs` }];

export async function loader({ params, context, request }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  const asked = new URL(request.url).searchParams.get("ref") ?? undefined;
  const { ref, map } = await found(repo.codeMap(asked));
  return { repo: repo.summary.name, ref, map };
}

export default function RepoMap({ loaderData }: Route.ComponentProps) {
  const { repo, ref, map } = loaderData;
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-compact text-muted">
        <LineBadge name={ref} main />
        <code className="font-mono text-xs text-faint">{map.commit.slice(0, 7)}</code>
        {map.kind === "ready" && (
          <span className="caption text-faint tabular-nums">
            {map.files} {map.files === 1 ? "file" : "files"} · {map.symbols} {map.symbols === 1 ? "symbol" : "symbols"}
          </span>
        )}
      </div>
      <CodeMapPanel repo={repo} summary={map} codeHref={`/${repo}`} />
    </>
  );
}
