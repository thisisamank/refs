import { redirect } from "react-router";
import type { Route } from "./+types/new";
import { RepoForm, readRepoForm } from "../components/repo-form";
import { AppShell, PageHeader } from "../components/shell";
import { failed, formText, signedIn } from "../lib/session";

export const meta: Route.MetaFunction = () => [{ title: "New repository · refs" }];

export function loader({ context }: Route.LoaderArgs) {
  const { viewer } = signedIn(context);
  const current = viewer.namespaces.find((namespace) => namespace.slug === viewer.namespace?.slug);
  return { owners: viewer.namespaces, owner: current?.slug ?? viewer.namespaces[0]?.slug };
}

export async function action({ request, context }: Route.ActionArgs) {
  const refs = signedIn(context);
  const form = await request.formData();
  const values = { ...readRepoForm(form), importUrl: formText(form, "import_url"), setUp: formText(form, "set_up") === "1" };
  const outcome = await refs.createRepo({ ...values, importFrom: values.importUrl || undefined });
  if (!outcome.ok) return failed(outcome.problem, { values });
  throw redirect(`/${outcome.value.name}`);
}

export default function NewRepository({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <AppShell>
      <PageHeader title="New repository" description="Start an empty repository, or import one from a public Git URL." />
      <RepoForm submit="Create repository" error={actionData?.error} values={actionData?.values ?? { owner: loaderData.owner }} owners={loaderData.owners} allowImport />
    </AppShell>
  );
}
