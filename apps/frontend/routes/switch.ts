import { data, redirect } from "react-router";
import type { Route } from "./+types/switch";
import { formText, namespaceCookie, signedIn } from "../lib/session";

export async function action({ request, context }: Route.ActionArgs) {
  const slug = formText(await request.formData(), "namespace");
  if (!signedIn(context).viewer.namespaces.some((namespace) => namespace.slug === slug)) throw data(null, { status: 404 });
  throw redirect(`/${slug}`, { headers: { "Set-Cookie": namespaceCookie(slug) } });
}

export function loader() {
  throw redirect("/");
}
