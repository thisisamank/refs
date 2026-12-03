const MAX_ID = 100;

/**
 * The run's ID, and so its Workflow instance ID (D2): repo, commit and config hash. A second start of the same commit
 * with the same config gets the same ID and starts nothing. Workflow IDs allow only letters, digits, - and _.
 */
export async function runIdFor(repo: string, sha: string, config: string): Promise<string> {
  const hash = (await configHash(config)).slice(0, 12);
  const suffix = `-${sha.slice(0, 12)}-${hash}`;
  const safeRepo = repo.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "repo";
  return `${safeRepo.slice(0, MAX_ID - suffix.length)}${suffix}`;
}

export function jobRunnerName(runId: string, job: string): string {
  return `${runId}/${job}`;
}

export async function configHash(config: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(config)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
