import { Banner } from "@cloudflare/kumo/components/banner";
import { Button, LinkButton } from "@cloudflare/kumo/components/button";
import { InputArea } from "@cloudflare/kumo/components/input";
import { LayerCard } from "@cloudflare/kumo/components/layer-card";
import { CheckCircleIcon, GitCommitIcon, XCircleIcon } from "@phosphor-icons/react";
import { taskLink } from "@refs/backend/contract";
import { formatAgo } from "@refs/design-system";
import { Link, redirect } from "react-router";
import type { Route } from "./+types/task-changes";
import { DiffView } from "../components/diff-view";
import { failed, formText, found, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Changes · ${params.repo}#${params.number} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const task = await found(refs.task(params.repo, Number(params.number)));
  if (task.detail.repo !== params.repo || String(task.detail.number) !== params.number) throw redirect(`${taskLink(task.detail.repo, task.detail.number)}/changes`);
  const repo = await found(refs.repo(task.detail.repo));
  const [changes, agents, choices] = await found(Promise.all([repo.taskChanges(task.detail.number), repo.agents(), refs.taskChoices()]));
  return { task: task.detail, changes, agents, people: choices.people, human: refs.viewer.agent === null, now: Math.floor(Date.now() / 1000) };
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
    const comment = `**Review feedback on [${path}:${line}](${taskLink(task.detail.repo, task.detail.number)}/changes#${anchor})**\n\n> ${code.replace(/\n/g, "\n> ")}\n\n${body}${mention}`;
    const outcome = await task.comment(comment, undefined, formText(form, "assign") === "1" && Boolean(agent));
    return outcome.ok ? redirect(`${taskLink(task.detail.repo, task.detail.number)}/changes#${anchor}`) : failed(outcome.problem, { intent });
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

export default function TaskChanges({ loaderData, actionData }: Route.ComponentProps) {
  const { task, changes, agents, people, human, now } = loaderData;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-kumo-line pb-5">
        <div>
          <Link to={taskLink(task.repo, task.number)} className="text-sm text-kumo-link">{task.repo}#{task.number}</Link>
          <h1 className="mt-1 mb-2 text-2xl font-semibold">{task.title}</h1>
          <p className="m-0 text-sm text-kumo-subtle">{changes.commits.length} {changes.commits.length === 1 ? "commit" : "commits"} changed {changes.files.length} {changes.files.length === 1 ? "file" : "files"} · <span className="text-kumo-success">+{changes.additions}</span> <span className="text-kumo-danger">−{changes.deletions}</span></p>
        </div>
        <LinkButton variant="secondary" href={taskLink(task.repo, task.number)}>Conversation</LinkButton>
      </header>

      {actionData?.error && <Banner variant="error" description={actionData.error} />}

      <section className="flex flex-col gap-3" aria-labelledby="commits-heading">
        <h2 id="commits-heading" className="m-0 text-lg font-semibold">Commits</h2>
        <LayerCard>
          <LayerCard.Primary className="gap-0 p-0">
            <ul className="m-0 list-none p-0">
              {changes.commits.map((commit) => (
                <li key={commit.hash} className="flex items-center justify-between gap-4 border-b border-kumo-hairline px-4 py-3 last:border-b-0">
                  <span className="flex min-w-0 items-center gap-3"><GitCommitIcon className="shrink-0 text-kumo-subtle" /><span className="min-w-0"><span className="block truncate font-medium">{commit.title}</span><span className="text-sm text-kumo-subtle">{commit.author} committed {formatAgo(commit.committedAt, now)}</span></span></span>
                  <LinkButton variant="secondary" size="sm" href={`/${task.repo}/commit/${commit.hash}`} className="font-mono">{commit.hash.slice(0, 7)}</LinkButton>
                </li>
              ))}
            </ul>
          </LayerCard.Primary>
        </LayerCard>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="files-heading">
        <h2 id="files-heading" className="m-0 text-lg font-semibold">Files changed</h2>
        <DiffView changes={changes} agents={agents} people={people} commentable />
      </section>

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
