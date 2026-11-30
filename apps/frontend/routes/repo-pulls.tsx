import { Ago, Empty, LayerCard, LineBadge, LinkButton, Tabs } from "@refs/design-system";
import { ArrowRightIcon, ChatCircleIcon, GitPullRequestIcon, PlusIcon } from "@refs/design-system/icons";
import { pullLink, taskLink } from "@refs/backend/contract";

import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/repo-pulls";
import { PullStatusIcon } from "../components/pull-status";
import { Opener, openerOf } from "../components/timeline";
import { found, signedIn, fullName, nowSeconds } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Pull requests · ${fullName(params)} · refs` }];

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const status = new URL(request.url).searchParams.get("state") === "closed" ? ("closed" as const) : ("open" as const);
  const repo = await found(signedIn(context).repo(fullName(params)));
  const list = await found(repo.pulls({ status }));
  return { repo: fullName(params), status, ...list, now: nowSeconds() };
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
          icon={<GitPullRequestIcon size={40} />}
          title={status === "open" ? "No open pull requests" : "No closed pull requests"}
          description={status === "open" ? "Open one to propose merging a branch." : "Merged and closed pull requests show up here."}
          contents={
            status === "open" && (
              <LinkButton variant="secondary" href={`/${repo}/compare`} icon={<PlusIcon />}>
                New pull request
              </LinkButton>
            )
          }
        />
      ) : (
        <LayerCard>
          <ul className="m-0 list-none p-0">
            {items.map((pull) => (
              <li key={pull.number} className="flex items-start gap-3 px-4 py-3 shadow-[inset_0_-1px_0_var(--hairline)] transition-colors duration-150 last:shadow-none hover:bg-hover">
                <span className="mt-0.5">
                  <PullStatusIcon status={pull.status} size={16} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <Link to={`${pullLink(repo, pull.number)}/reasoning`} className="font-semibold text-ink hover:text-accent-text">
                      {pull.title}
                    </Link>
                    <span className="text-compact text-faint tabular-nums">#{pull.number}</span>
                  </div>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-compact text-muted">
                    <span className="inline-flex max-w-full items-center gap-1.5">
                      <LineBadge name={pull.head} />
                      <ArrowRightIcon size={10} aria-label="into" className="shrink-0 text-faint" />
                      <LineBadge name={pull.base} main />
                    </span>
                    <Opener by={openerOf(pull)} />
                    <span>
                      {pull.status === "open" ? "opened" : pull.status} <Ago at={pull.status === "open" ? pull.createdAt : (pull.closedAt ?? pull.createdAt)} now={now} />
                    </span>
                    {pull.task && (
                      <Link to={taskLink(repo, pull.task.number)} className="hover:text-accent-text">
                        task #{pull.task.number}
                      </Link>
                    )}
                  </span>
                </div>
                {pull.comments > 0 && (
                  <Link to={pullLink(repo, pull.number)} className="flex shrink-0 items-center gap-1 text-compact text-muted tabular-nums hover:text-accent-text" aria-label={`${pull.comments} comments`}>
                    <ChatCircleIcon size={14} /> {pull.comments}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </LayerCard>
      )}
    </div>
  );
}
