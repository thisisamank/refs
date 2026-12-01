import { pullLink, refsErrorCode } from "@refs/backend/contract";
import { Empty, LayerCard, LinkButton } from "@refs/design-system";
import { GitDiffIcon } from "@refs/design-system/icons";
import type { Route } from "./+types/pull-map";
import { CodeMapPanel } from "../components/code-map/map-states";
import { found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Map · Pull request #${params.number} · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(signedIn(context).repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const codeMap = await pull.codeMap().catch((error: unknown) => {
    if (refsErrorCode(error) === "not_found") return null;
    throw error;
  });
  return { repo: repo.summary.name, number: pull.detail.number, codeMap };
}

export default function PullMap({ loaderData }: Route.ComponentProps) {
  const { repo, number, codeMap } = loaderData;
  if (!codeMap) {
    return (
      <LayerCard>
        <Empty icon={<GitDiffIcon />} title="The branches of this pull request are gone" description="The map needs the head branch. Restore the branch, or read the conversation." contents={<LinkButton href={pullLink(repo, number)} variant="secondary">Open the conversation</LinkButton>} />
      </LayerCard>
    );
  }
  if (!codeMap.changes.length) {
    return (
      <LayerCard>
        <Empty icon={<GitDiffIcon />} title="No changes to map" description="This pull request changes no files yet. The map shows its changes after the next push." />
      </LayerCard>
    );
  }
  return <CodeMapPanel repo={repo} summary={codeMap.map} changes={codeMap.changes} codeHref={`${pullLink(repo, number)}/files`} />;
}
