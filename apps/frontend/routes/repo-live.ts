import type { Route } from "./+types/repo-live";
import { refsErrorCode } from "@refs/backend/contract";
import { refs, fullName } from "../lib/session";

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const task = Number(new URL(request.url).searchParams.get("task")) || undefined;
  try {
    const repo = await refs(context).repo(fullName(params));
    return Response.json({ latest: await repo.latest(task) }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (refsErrorCode(error)) return Response.json({ latest: 0 }, { status: 404 });
    throw error;
  }
}
