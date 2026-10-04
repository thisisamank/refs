import { Banner } from "@cloudflare/kumo/components/banner";
import { Button } from "@cloudflare/kumo/components/button";
import { Empty } from "@cloudflare/kumo/components/empty";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckCircleIcon, GitDiffIcon, XCircleIcon } from "@phosphor-icons/react";
import { taskLink } from "@refs/backend/contract";
import { redirect, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/task-files";
import type { loader as taskLoader } from "./task-layout";
import { DiffView } from "../components/diff-view";
import { failed, formText, found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Files changed · ${params.repo}#${params.number} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  const repo = await found(refs.repo(task.detail.repo));
  const [agents, choices] = await Promise.all([repo.agents(), refs.taskChoices()]);
  return { agents, people: choices.people, human: refs.viewer.agent === null };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  const repo = await found(refs.repo(task.detail.repo));
  const form = await request.formData();
  const intent = formText(form, "intent");
  if (intent === "inline-comment") {
    const body = formText(form, "body");
    const path = formText(form, "path");
    const line = formText(form, "line");
    const side = formText(form, "side");
    const code = formText(form, "code");
    const agent = formText(form, "agent");
    const person = formText(form, "person");
    const revision = formText(form, "revision");
    const changes = await found(repo.taskChanges(task.detail.number));
    const changedFile = changes.files.find((file) => file.path === path);
    const selected = changedFile?.lines.find((candidate) => side === "LEFT" ? candidate.oldLine === Number(line) && candidate.kind === "delete" : candidate.newLine === Number(line) && candidate.kind !== "delete");
    if (revision !== changes.head || !selected || selected.text !== code) return failed({ code: "conflict", message: "The code changed while you were reviewing it. Reload the diff and try again." }, { intent });
    const choices = person ? await refs.taskChoices() : null;
    const teammate = choices?.people.find((choice) => choice.id === person);
    const anchor = `diff-${path.replace(/[^A-Za-z0-9_-]/g, "-")}-${side === "LEFT" ? "L" : "R"}${line}`;
    const mention = `${teammate ? `\n\n@${teammate.name}` : ""}${agent ? `\n\n@agent/${agent}` : ""}`;
    const comment = `**Review feedback on [${path}:${line}](${taskLink(task.detail.repo, task.detail.number)}/files#${anchor})**\n\n> ${code.replace(/\n/g, "\n> ")}\n\n${body}${mention}`;
    const outcome = await task.comment(comment, undefined, formText(form, "assign") === "1" && Boolean(agent));
    return outcome.ok ? redirect(`${taskLink(task.detail.repo, task.detail.number)}/files#${anchor}`) : failed(outcome.problem, { intent });
  }
  if (intent === "review") {
    if (refs.viewer.agent) return failed({ code: "invalid", message: "Only humans can submit a review verdict." }, { intent });
    const verdict = formText(form, "verdict");
    const summary = formText(form, "body");
    const revision = formText(form, "revision");
    const changes = await found(repo.taskChanges(task.detail.number));
    if (revision !== changes.head) return failed({ code: "conflict", message: "A newer revision was pushed. Reload it before submitting your review." }, { intent });
    const label = verdict === "approve" ? "Approved" : verdict === "request-changes" ? "Requested changes" : "Reviewed";
    const outcome = await task.comment(`**${label} revision \`${revision.slice(0, 12)}\`**${summary ? `\n\n${summary}` : ""}`);
    return outcome.ok ? redirect(taskLink(task.detail.repo, task.detail.number)) : failed(outcome.problem, { intent });
  }
  return failed({ code: "invalid", message: "Unknown review action." }, { intent });
}

export default function TaskFiles({ loaderData, actionData }: Route.ComponentProps) {
  const { agents, people, human } = loaderData;
  const { task, changes } = useRouteLoaderData<typeof taskLoader>("routes/task-layout")!;
  if (!changes) return <Empty icon={<GitDiffIcon size={40} className="text-kumo-subtle" />} title="No changes yet" description={`Nothing has been pushed to tasks/${task.number}.`} />;
  return (
    <div className="flex flex-col gap-6">
      {actionData?.error && <Banner variant="error" description={actionData.error} />}
      <DiffView changes={changes} agents={agents} people={people} commentable />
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
