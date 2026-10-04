import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckCircleIcon, GitDiffIcon, XCircleIcon } from "@phosphor-icons/react";
import { pullLink } from "@refs/backend/contract";
import { redirect, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/pull-files";
import type { loader as pullLoader } from "./pull-layout";
import { DiffView } from "../components/diff-view";
import { failed, formText, found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Files changed · Pull request #${params.number} · ${params.repo} · refs` }];

export async function loader({ context }: Route.LoaderArgs) {
  return { human: signedIn(context).viewer.agent === null };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const repo = await found(refs.repo(params.repo));
  const pull = await found(repo.pull(Number(params.number)));
  const link = pullLink(pull.detail.repo, pull.detail.number);
  const form = await request.formData();
  const intent = formText(form, "intent");
  const revision = formText(form, "revision");
  const changes = await found(pull.changes());
  if (intent === "inline-comment") {
    const path = formText(form, "path");
    const line = formText(form, "line");
    const side = formText(form, "side");
    const code = formText(form, "code");
    const selected = changes.files.find((file) => file.path === path)?.lines.find((candidate) => (side === "LEFT" ? candidate.oldLine === Number(line) && candidate.kind === "delete" : candidate.newLine === Number(line) && candidate.kind !== "delete"));
    if (revision !== changes.head || !selected || selected.text !== code) return failed({ code: "conflict", message: "The code changed while you were reviewing it. Reload the diff and try again." }, { intent });
    const anchor = `diff-${path.replace(/[^A-Za-z0-9_-]/g, "-")}-${side === "LEFT" ? "L" : "R"}${line}`;
    const outcome = await pull.comment(`**Review comment on [${path}:${line}](${link}/files#${anchor})**\n\n> ${code.replace(/\n/g, "\n> ")}\n\n${formText(form, "body")}`);
    return outcome.ok ? redirect(`${link}/files#${anchor}`) : failed(outcome.problem, { intent });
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
  const { human } = loaderData;
  const { pull, changes } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  if (!changes) return <Empty icon={<GitDiffIcon size={40} className="text-kumo-subtle" />} title="Changes unavailable" description={`The ${pull.head} or ${pull.base} branch no longer exists.`} />;
  return (
    <div className="flex flex-col gap-6">
      {actionData?.error && <Banner variant="error" description={actionData.error} />}
      <DiffView changes={changes} commentable />
      {human && (
        <LayerCard>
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
