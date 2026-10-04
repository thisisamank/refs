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

export async function loader({ params, context }: Route.LoaderArgs) {
  const refs = signedIn(context);
  const repo = await found(refs.repo(params.repo));
  const [agents, choices] = await Promise.all([repo.agents(), refs.taskChoices()]);
  return { human: refs.viewer.agent === null, agents, people: choices.people };
}

function fence(code: string): string {
  const longest = Math.max(2, ...[...code.matchAll(/`+/g)].map((run) => run[0].length));
  const marks = "`".repeat(longest + 1);
  return `${marks}\n${code}\n${marks}`;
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
    const from = Number(formText(form, "from"));
    const to = Number(formText(form, "to"));
    const code = String(form.get("code") ?? "");
    const rows = (changes.files.find((file) => file.path === path)?.lines.slice(from, to + 1) ?? []).filter((line) => line.kind !== "hunk");
    if (revision !== changes.head || !Number.isInteger(from) || !Number.isInteger(to) || from > to || !rows.length || rows.map((line) => line.text).join("\n") !== code) {
      return failed({ code: "conflict", message: "The code changed while you were reviewing it. Reload the diff and try again." }, { intent });
    }
    const label = (line: (typeof rows)[number]) => (line.kind === "delete" ? `L${line.oldLine}` : `R${line.newLine}`);
    const range = rows.length === 1 ? label(rows[0]) : `${label(rows[0])}–${label(rows[rows.length - 1])}`;
    const anchor = `diff-${path.replace(/[^A-Za-z0-9_-]/g, "-")}-${label(rows[0])}`;
    const outcome = await pull.comment(`**Review comment on [${path}:${range}](${link}/files#${anchor})**\n\n${fence(code)}\n\n${formText(form, "body")}`, undefined, formText(form, "assign") === "1");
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
  const { human, agents, people } = loaderData;
  const { pull, changes } = useRouteLoaderData<typeof pullLoader>("routes/pull-layout")!;
  if (!changes) return <Empty icon={<GitDiffIcon size={40} className="text-kumo-subtle" />} title="Changes unavailable" description={`The ${pull.head} or ${pull.base} branch no longer exists.`} />;
  return (
    <div className="flex flex-col gap-6">
      {actionData?.error && <Banner variant="error" description={actionData.error} />}
      <DiffView changes={changes} review={{ agents, people, task: pull.task?.number ?? null }} />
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
