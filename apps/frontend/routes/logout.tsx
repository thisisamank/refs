import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { clearedSessionCookie, gate, sessionToken } from "../lib/session";

export async function action({ request, context }: Route.ActionArgs) {
  const token = sessionToken(request);
  if (token) await gate(context).signOut(token);
  throw redirect("/login", { headers: { "Set-Cookie": clearedSessionCookie() } });
}

export function loader() {
  throw redirect("/");
}
