import { LinkButton } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { Tabs } from "@cloudflare/kumo/components/tabs";
import { ChatCircleIcon, GitPullRequestIcon, PlusIcon } from "@phosphor-icons/react";
import { pullLink, taskLink } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/repo-pulls";
import { PullStatusIcon } from "../components/pull-status";
import { found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Pull requests · ${fullName(params)} · refs` }];

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const status = new URL(request.url).searchParams.get("state") === "closed" ? ("closed" as const) : ("open" as const);
  const repo = await found(signedIn(context).repo(fullName(params)));
  const list = await found(repo.pulls({ status }));
  return { repo: fullName(params), status, ...list, now: Math.floor(Date.now() / 1000) };
}

export default function RepoPulls({ loaderData }: Route.ComponentProps) {
  const { repo, status, items, counts, now } = loaderData;
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          value={status}
          onValueChange={(value) => navigate(value === "closed" ? `/${repo}/pulls?state=closed` : `/${repo}/pulls`)}
          tabs={[
            { value: "open", label: `${counts.open} Open` },
            { value: "closed", label: `${counts.closed} Closed` },
          ]}
        />
        <LinkButton variant="primary" href={`/${repo}/compare`} icon={<PlusIcon />}>
          New pull request
        </LinkButton>
      </div>
      {items.length === 0 ? (
        <Empty
          icon={<GitPullRequestIcon size={40} className="text-kumo-subtle" />}
          title={status === "open" ? "No open pull requests" : "No closed pull requests"}
          description={status === "open" ? "Open one to propose merging a branch." : "Merged and closed pull requests show up here."}
        />
      ) : (
        <LayerCard>
          <LayerCard.Primary className="gap-0 p-0">
            <ul className="m-0 list-none p-0">
              {items.map((pull) => (
                <li key={pull.number} className="flex items-start gap-3 border-b border-kumo-hairline px-4 py-3.5 last:border-b-0">
                  <span className="mt-0.5">
                    <PullStatusIcon status={pull.status} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link to={`${pullLink(repo, pull.number)}/reasoning`} className="font-semibold hover:text-kumo-link">
                      {pull.title}
                    </Link>
                    <span className="text-sm text-kumo-subtle">
                      #{pull.number} {pull.status === "open" ? "opened" : pull.status} {formatAgo(pull.status === "open" ? pull.createdAt : (pull.closedAt ?? pull.createdAt), now)} by {pull.author.name}
                      {" · "}
                      <code className="text-xs">{pull.head}</code> → <code className="text-xs">{pull.base}</code>
                      {pull.task && (
                        <>
                          {" · "}
                          <Link to={taskLink(repo, pull.task.number)} className="hover:text-kumo-link">
                            task #{pull.task.number}
                          </Link>
                        </>
                      )}
                    </span>
                  </div>
                  {pull.comments > 0 && (
                    <Link to={pullLink(repo, pull.number)} className="flex shrink-0 items-center gap-1 text-sm text-kumo-subtle hover:text-kumo-link" aria-label={`${pull.comments} comments`}>
                      <ChatCircleIcon size={16} /> {pull.comments}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </LayerCard.Primary>
        </LayerCard>
      )}
    </div>
  );
}
