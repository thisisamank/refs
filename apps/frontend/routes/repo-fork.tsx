import { redirect } from "react-router";
import type { Route } from "./+types/repo-fork";
import { RepoForm, readRepoForm } from "../components/repo-form";
import { failed, found, signedIn, fullName } from "../lib/session";

export const meta: Route.MetaFunction = ({ params }) => [{ title: `Fork ${fullName(params)} · refs` }];

export async function loader({ params, context }: Route.LoaderArgs) {
  const { summary } = await found(signedIn(context).repo(fullName(params)));
  return { source: summary.name, values: { name: `${summary.name}-fork`, description: summary.description, visibility: summary.visibility } };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const source = await found(signedIn(context).repo(fullName(params)));
  const values = readRepoForm(await request.formData());
  const outcome = await source.fork(values);
  if (!outcome.ok) return failed(outcome.problem, { values });
  throw redirect(`/${outcome.value.name}`);
}

export default function RepoFork({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-xl font-semibold">Fork {loaderData.source}</h2>
        <p className="m-0 text-kumo-subtle">A fork copies every branch and tag into a new repository in this organization.</p>
      </div>
      <RepoForm submit="Create fork" error={actionData?.error} values={actionData?.values ?? loaderData.values} />
    </div>
  );
}
