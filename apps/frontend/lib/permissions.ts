import type { Outcome, Repo } from "@refs/backend/contract";
import { formText } from "./session";

/** Answers the tool approval a permission card posted: its session, its request and the button the human pressed. */
export function decidePermission(repo: Repo, form: FormData): Promise<Outcome> {
  return repo.decidePermission(formText(form, "session"), formText(form, "request"), formText(form, "behavior") === "allow" ? "allow" : "deny");
}
