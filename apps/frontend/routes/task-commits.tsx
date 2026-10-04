import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { GitCommitIcon } from "@phosphor-icons/react";
import { formatAgo } from "@refs/design-system";
import { useRouteLoaderData } from "react-router";
import type { Route } from "./+types/task-commits";
import type { loader as taskLoader } from "./task-layout";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Commits · ${params.repo}#${params.number} · refs` }];

export default function TaskCommits() {
  const { task, changes, now } = useRouteLoaderData<typeof taskLoader>("routes/task-layout")!;
  if (!changes?.commits.length) return <Empty icon={<GitCommitIcon size={40} className="text-kumo-subtle" />} title="No commits yet" description={`Nothing has been pushed to tasks/${task.number}.`} />;
  return (
    <LayerCard>
      <LayerCard.Primary className="gap-0 p-0">
        <ul className="m-0 list-none p-0">
          {changes.commits.map((commit) => (
            <li key={commit.hash} className="flex items-center justify-between gap-4 border-b border-kumo-hairline px-4 py-3 last:border-b-0">
              <span className="flex min-w-0 items-center gap-3">
                <GitCommitIcon className="shrink-0 text-kumo-subtle" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{commit.title}</span>
                  <span className="text-sm text-kumo-subtle">
                    {commit.author} committed {formatAgo(commit.committedAt, now)}
                  </span>
                </span>
              </span>
              <LinkButton variant="secondary" size="sm" href={`/${task.repo}/commit/${commit.hash}`} className="font-mono">
                {commit.hash.slice(0, 7)}
              </LinkButton>
            </li>
          ))}
        </ul>
      </LayerCard.Primary>
    </LayerCard>
  );
}
