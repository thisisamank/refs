export type RepoView = "tree" | "blob" | "raw" | "commits" | "last-commits";

export function encodePath(segments: readonly string[]): string {
  return segments.map(encodeURIComponent).join("/");
}

export function repoLink(repo: string, view: RepoView, ref: string, path: readonly string[] = []): string {
  return `/${repo}/${view}/${encodePath([...ref.split("/"), ...path])}`;
}

/** Splits a URL splat into decoded segments, or returns null when it is not valid percent-encoding. */
export function splatSegments(splat: string | undefined): string[] | null {
  try {
    return (splat ?? "").split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
}

export function isCommitHash(value: string): boolean {
  return /^[0-9a-f]{40}$/.test(value);
}

export function taskLink(repo: string, number: number): string {
  return `/${repo}/tasks/${number}`;
}

export function pullLink(repo: string, number: number): string {
  return `/${repo}/pulls/${number}`;
}
