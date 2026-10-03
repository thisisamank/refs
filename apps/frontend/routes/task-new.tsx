import { NONE, taskLink } from "@refs/backend/contract";
import { redirect } from "react-router";
import type { Route } from "./+types/task-new";
import { AppShell, PageHeader } from "../components/shell";
import { TaskForm } from "../components/task-form";
import { failed, formList, formText, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "New task · refs" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const choices = await signedIn(context).taskChoices();
  const requested = new URL(request.url).searchParams.get("repo");
  const repo = choices.repos.find((choice) => choice.name === requested)?.name ?? "";
  return { choices, values: { title: "", body: "", repo, assignee: "" }, cancelHref: repo ? `/${repo}/tasks` : "/tasks" };
}

export async function action({ request, context }: Route.ActionArgs) {
  const form = await request.formData();
  const assignee = formText(form, "assignee");
  const values = { title: formText(form, "title"), body: formText(form, "body"), repo: formText(form, "repo"), assignee: assignee === NONE ? "" : assignee };
  const labels = formList(form, "label");
  const outcome = await signedIn(context).createTask({ ...values, assignee: values.assignee || null, labels });
  if (!outcome.ok) return failed(outcome.problem, { values, labels });
  throw redirect(taskLink(outcome.value.repo, outcome.value.number));
}

export default function NewTask({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <AppShell>
      <PageHeader title="New task" />
      <TaskForm
        values={actionData?.values ?? loaderData.values}
        initialLabels={actionData?.labels}
        error={actionData?.error}
        repos={loaderData.choices.repos}
        people={loaderData.choices.people}
        labels={loaderData.choices.labels}
        cancelHref={loaderData.cancelHref}
      />
    </AppShell>
  );
}
