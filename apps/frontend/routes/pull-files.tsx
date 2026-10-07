import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckCircleIcon, GitDiffIcon, XCircleIcon } from "@phosphor-icons/react";
import { pullLink, refsErrorCode } from "@refs/backend/contract";
import { redirect, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull-files";
import type { loader as pullLoader } from "./pull-layout";
import { DiffView } from "../components/diff-view";
import { ReviewThreadCard, type ThreadComment } from "../components/review-thread";
import { THREAD_INTENTS, threadAction } from "../lib/threads";
import { failed, formText, found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Files changed · Pull request #${params.number} · ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const repo = await found(refs.repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const [agents, choices, threads, timeline, mentions, changes] = await Promise.all([
    repo.agents(),
    refs.taskChoices(),
    pull.threads(),
    pull.timeline(),
    pull.mentions(),
    pull.changes().catch((error: unknown) => {
      if (refsErrorCode(error) === "not_found") return null;
      throw error;
    }),
  ]);
  const comments = timeline.filter((event): event is ThreadComment => event.kind === "pull.commented" && event.data.thread !== undefined);
  return { human: refs.viewer.agent === null, canResolve: refs.viewer.agent === null && repo.summary.can.write, agents, people: choices.people, threads, comments, mentions, changes, now: Math.floor(Date.now() / 1000) };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const repo = await found(refs.repo(fullName(params)));
  const pull = await found(repo.pull(Number(params.number)));
  const link = pullLink(pull.detail.repo, pull.detail.number);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const revision = formText(form, "revision");
  const changes = await found(pull.changes());
  if (THREAD_INTENTS.has(intent)) {
    const outcome = await threadAction(pull, intent, form);
    return outcome.ok ? { intent, error: null } : failed(outcome.problem, { intent });
  }
  if (intent === "inline-comment") {
    const side = formText(form, "side") === "deletions" ? "deletions" : "additions";
    const endSide = formText(form, "endSide") === "deletions" ? "deletions" : "additions";
    const range = { start: Number(formText(form, "start")), side, end: Number(formText(form, "end")), endSide } as const;
    const outcome = await pull.reviewComment({ revision, path: formText(form, "path"), range, body: formText(form, "body"), assign: formText(form, "assign") === "1" });
    return outcome.ok ? redirect(`${link}/files`) : failed(outcome.problem, { intent });
  }
  if (intent === "review") {
    if (refs.viewer.agent) return failed({ code: "invalid", message: "Only humans can submit a review verdict." }, { intent });
    if (revision !== changes.head) return failed({ code: "conflict", message: "A newer revision was pushed. Reload it before submitting your review." }, { intent });
    const verdict = formText(form, "verdict");
    const summary = formText(form, "body");
    const label = verdict === "approve" ? "Approved" : verdict === "request-changes" ? "Requested changes" : "Reviewed";
    const outcome = await pull.comment(`**${label} revision \`${revision.slice(0, 12)}\`**${summary ? `\n\n${summary}` : ""}`);
    return outcome.ok ? redirect(link) : failed(outcome.problem, { intent });
  }
  return failed({ code: "invalid", message: "Unknown review action." }, { intent });
}

export default function PullFiles({ loaderData, actionData }: Route.ComponentProps) {
  const { human, canResolve, agents, people, threads, comments, mentions, changes, now } = loaderData;
  const { pull } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  if (!changes) return <Empty icon={<GitDiffIcon size={40} className="text-kumo-subtle" />} title="Changes unavailable" description={`The ${pull.head} or ${pull.base} branch no longer exists.`} />;
  return (
    <div className="flex flex-col gap-6">
      {actionData?.error && <Banner variant="error" description={actionData.error} />}
      <DiffView
        changes={changes}
        review={{
          agents,
          people,
          task: pull.task?.number ?? null,
          threads,
          renderThread: (thread) => (
            <ReviewThreadCard
              thread={thread}
              comments={comments.filter((comment) => comment.data.thread === thread.id)}
              pullBase={pullLink(pull.repo, pull.number)}
              agents={agents}
              task={pull.task?.number ?? null}
              canResolve={canResolve}
              mentionsOf={(comment) => mentions.filter((mention) => mention.comment === comment)}
              now={now}
            />
          ),
        }}
      />
      {human && (
        <LayerCard id="review" className="scroll-mt-32">
          <LayerCard.Secondary className="font-semibold">Submit review</LayerCard.Secondary>
          <LayerCard.Primary>
            <form method="post" className="flex flex-col gap-4">
              <input type="hidden" name="intent" value="review" />
              <input type="hidden" name="revision" value={changes.head} />
              <InputArea label="Summary" name="body" rows={4} description="Summarize the revision and your decision. Markdown is supported." />
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="submit" name="verdict" value="comment" variant="secondary">Comment</Button>
                <Button type="submit" name="verdict" value="request-changes" variant="secondary" icon={<XCircleIcon />}>Request changes</Button>
                <Button type="submit" name="verdict" value="approve" variant="primary" icon={<CheckCircleIcon />}>Approve</Button>
              </div>
            </form>
          </LayerCard.Primary>
        </LayerCard>
      )}
    </div>
  );
}
