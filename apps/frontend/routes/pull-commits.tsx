import { redirect } from "react-router";
import type { Route } from "./+types/pull-commits";

export function loader({ request }: Route.LoaderArgs) {
  return redirect(new URL(request.url).pathname.replace(/\/commits$/, "/reasoning"), 301);
}
