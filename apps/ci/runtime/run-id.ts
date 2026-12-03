const MAX_ID = 100;

/**
 * The run's ID, and so its Workflow instance ID (D2): repo, commit, config hash, and a variant that tells a pull
 * request run (`pr12`) or a manual run (`m<time>`) apart from the push run of the same commit. A second start of the
 * same commit, config and variant gets the same ID and starts nothing. Workflow IDs allow only letters, digits, - and _.
 */
export async function runIdFor(repo: string, sha: string, config: string, variant = ""): Promise<string> {
  const hash = (await configHash(config)).slice(0, 12);
  const suffix = `-${sha.slice(0, 12)}-${hash}${variant ? `-${variant}` : ""}`;
  const safeRepo = repo.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "repo";
  return `${safeRepo.slice(0, MAX_ID - suffix.length)}${suffix}`;
}

export function jobRunnerName(runId: string, job: string): string {
  return `${runId}/${job}`;
}

export function approvalEvent(job: string): string {
  return `approval-${job}`;
}

export async function configHash(config: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(config)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
