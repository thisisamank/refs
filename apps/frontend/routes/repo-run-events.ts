import type { Route } from "./+types/repo-run-events";
import { found, fullName, refs } from "../lib/session";

export async function loader({ params, context }: Route.LoaderArgs) {
  const repo = await found(refs(context).repo(fullName(params)));
  return found(repo.ci().events(params.id));
}
