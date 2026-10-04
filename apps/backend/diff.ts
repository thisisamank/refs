import type { ChangeFile, ChangeSet, CommitDetail, DiffLine } from "./contract/views.ts";

export const MAX_CHANGED_FILES = 200;
export const MAX_BLOB_BYTES = 512 * 1024;
export const MAX_DIFF_LINES = 4_000;
const MAX_LCS_CELLS = 300_000;
const MAX_ANCESTORS = 1_000;
const MAX_TREE_DEPTH = 64;
const MAX_TREE_ENTRIES = 10_000;

type FlatEntry = Pick<ArtifactsTreeEntry, "hash" | "type" | "mode">;

async function flattenTree(handle: ArtifactsRepo, treeHash: string, prefix = "", found = new Map<string, FlatEntry>(), depth = 0): Promise<Map<string, FlatEntry>> {
  if (found.size >= MAX_TREE_ENTRIES) return found;
  if (depth > MAX_TREE_DEPTH) return found;
  const entries = await handle.readTree(treeHash);
  for (const entry of entries ?? []) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.type === "tree") await flattenTree(handle, entry.hash, path, found, depth + 1);
    else found.set(path, { hash: entry.hash, type: entry.type, mode: entry.mode });
    if (found.size >= MAX_TREE_ENTRIES) break;
  }
  return found;
}

function splitLines(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
}

function numbered(kind: DiffLine["kind"], text: string, oldLine: number | null, newLine: number | null): DiffLine {
  return { kind, text, oldLine, newLine };
}

export function lineDiff(before: string, after: string): { lines: DiffLine[]; additions: number; deletions: number; truncated: boolean } {
  const oldLines = before ? splitLines(before) : [];
  const newLines = after ? splitLines(after) : [];
  if (oldLines.length + newLines.length > MAX_DIFF_LINES || oldLines.length * newLines.length > MAX_LCS_CELLS) {
    const deletions = oldLines.map((text, index) => numbered("delete", text, index + 1, null));
    const additions = newLines.map((text, index) => numbered("add", text, null, index + 1));
    return { lines: [...deletions, ...additions].slice(0, MAX_DIFF_LINES), additions: newLines.length, deletions: oldLines.length, truncated: true };
  }

  const width = newLines.length + 1;
  const table = new Uint32Array((oldLines.length + 1) * width);
  for (let oldIndex = oldLines.length - 1; oldIndex >= 0; oldIndex--) {
    for (let newIndex = newLines.length - 1; newIndex >= 0; newIndex--) {
      const at = oldIndex * width + newIndex;
      table[at] = oldLines[oldIndex] === newLines[newIndex] ? table[(oldIndex + 1) * width + newIndex + 1] + 1 : Math.max(table[(oldIndex + 1) * width + newIndex], table[oldIndex * width + newIndex + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let oldIndex = 0;
  let newIndex = 0;
  let additions = 0;
  let deletions = 0;
  while (oldIndex < oldLines.length || newIndex < newLines.length) {
    if (oldIndex < oldLines.length && newIndex < newLines.length && oldLines[oldIndex] === newLines[newIndex]) {
      lines.push(numbered("context", oldLines[oldIndex], oldIndex + 1, newIndex + 1));
      oldIndex++;
      newIndex++;
    } else if (newIndex < newLines.length && (oldIndex === oldLines.length || table[oldIndex * width + newIndex + 1] >= table[(oldIndex + 1) * width + newIndex])) {
      lines.push(numbered("add", newLines[newIndex], null, newIndex + 1));
      additions++;
      newIndex++;
    } else {
      lines.push(numbered("delete", oldLines[oldIndex], oldIndex + 1, null));
      deletions++;
      oldIndex++;
    }
  }
  return { lines, additions, deletions, truncated: false };
}

async function textBlob(handle: ArtifactsRepo, hash: string | null): Promise<{ kind: "text"; text: string } | { kind: "binary" | "too_large" | "missing" }> {
  if (!hash) return { kind: "text", text: "" };
  const blob = await handle.readBlob(hash);
  if (!blob) return { kind: "missing" };
  if (blob.size > MAX_BLOB_BYTES) return { kind: "too_large" };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.subarray(0, 8_000).includes(0)) return { kind: "binary" };
  return { kind: "text", text: new TextDecoder().decode(bytes) };
}

async function changedFile(handle: ArtifactsRepo, path: string, before: FlatEntry | undefined, after: FlatEntry | undefined): Promise<ChangeFile> {
  const status = !before ? "added" : !after ? "deleted" : before.type !== after.type || before.mode !== after.mode ? "type_changed" : "modified";
  if ((before && before.type !== "blob" && before.type !== "exec") || (after && after.type !== "blob" && after.type !== "exec")) {
    return { path, status, kind: "binary", additions: 0, deletions: 0, lines: [], truncated: false };
  }
  const [oldBlob, newBlob] = await Promise.all([textBlob(handle, before?.hash ?? null), textBlob(handle, after?.hash ?? null)]);
  if (oldBlob.kind !== "text" || newBlob.kind !== "text") {
    const kind = oldBlob.kind === "too_large" || newBlob.kind === "too_large" ? "too_large" : oldBlob.kind === "missing" || newBlob.kind === "missing" ? "missing" : "binary";
    return { path, status, kind, additions: 0, deletions: 0, lines: [], truncated: false };
  }
  const diff = lineDiff(oldBlob.text, newBlob.text);
  return { path, status, kind: "text", ...diff };
}

async function ancestors(handle: ArtifactsRepo, start: string): Promise<Map<string, number>> {
  const distances = new Map<string, number>();
  const queue: { hash: string; distance: number }[] = [{ hash: start, distance: 0 }];
  while (queue.length && distances.size < MAX_ANCESTORS) {
    const current = queue.shift()!;
    if (distances.has(current.hash)) continue;
    distances.set(current.hash, current.distance);
    const commit = await handle.readCommit(current.hash);
    for (const parent of commit?.parents ?? []) queue.push({ hash: parent, distance: current.distance + 1 });
  }
  return distances;
}

export async function mergeBase(handle: ArtifactsRepo, base: string, head: string, baseAncestors?: Map<string, number>): Promise<string> {
  baseAncestors ??= await ancestors(handle, base);
  const visited = new Set<string>();
  const queue = [head];
  while (queue.length && visited.size < MAX_ANCESTORS) {
    const hash = queue.shift()!;
    if (baseAncestors.has(hash)) return hash;
    if (visited.has(hash)) continue;
    visited.add(hash);
    const commit = await handle.readCommit(hash);
    queue.push(...(commit?.parents ?? []));
  }
  return base;
}

function summary(commit: ArtifactsCommitMetadata) {
  return { hash: commit.hash, title: commit.message.split("\n")[0], author: commit.author.name, committedAt: commit.committedAt };
}

async function commitsOnlyIn(handle: ArtifactsRepo, head: string, excluded: Map<string, number>) {
  const commits: ReturnType<typeof summary>[] = [];
  const seen = new Set<string>();
  const queue = [head];
  while (queue.length && commits.length < 200) {
    const hash = queue.shift()!;
    if (seen.has(hash) || excluded.has(hash)) continue;
    seen.add(hash);
    const commit = await handle.readCommit(hash);
    if (!commit) continue;
    commits.push(summary(commit));
    queue.push(...commit.parents);
  }
  return commits.sort((a, b) => a.committedAt - b.committedAt);
}

export async function compareCommits(handle: ArtifactsRepo, baseHash: string, headHash: string, excluded?: Map<string, number>): Promise<ChangeSet> {
  const [base, head] = await Promise.all([handle.readCommit(baseHash), handle.readCommit(headHash)]);
  if (!base || !head) throw new Error("Commit not found");
  const [before, after] = await Promise.all([flattenTree(handle, base.treeHash), flattenTree(handle, head.treeHash)]);
  const paths = [...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path)?.hash !== after.get(path)?.hash || before.get(path)?.mode !== after.get(path)?.mode).sort();
  const visible = paths.slice(0, MAX_CHANGED_FILES);
  const files = await Promise.all(visible.map((path) => changedFile(handle, path, before.get(path), after.get(path))));
  return {
    base: baseHash,
    head: headHash,
    commits: excluded ? await commitsOnlyIn(handle, headHash, excluded) : [summary(head)],
    files,
    additions: files.reduce((total, file) => total + file.additions, 0),
    deletions: files.reduce((total, file) => total + file.deletions, 0),
    truncated: paths.length > visible.length || before.size >= MAX_TREE_ENTRIES || after.size >= MAX_TREE_ENTRIES,
  };
}

export async function taskChanges(handle: ArtifactsRepo, defaultHead: string, taskHead: string): Promise<ChangeSet> {
  const onDefault = await ancestors(handle, defaultHead);
  return compareCommits(handle, await mergeBase(handle, defaultHead, taskHead, onDefault), taskHead, onDefault);
}

export async function commitDetail(handle: ArtifactsRepo, hash: string): Promise<CommitDetail | null> {
  const commit = await handle.readCommit(hash);
  if (!commit) return null;
  const emptyTree = commit.parents.length ? null : new Map<string, FlatEntry>();
  const changes = commit.parents[0]
    ? await compareCommits(handle, commit.parents[0], hash)
    : await (async () => {
        const after = await flattenTree(handle, commit.treeHash);
        const files = await Promise.all([...after.keys()].slice(0, MAX_CHANGED_FILES).sort().map((path) => changedFile(handle, path, emptyTree?.get(path), after.get(path))));
        return { base: "", head: hash, commits: [summary(commit)], files, additions: files.reduce((sum, file) => sum + file.additions, 0), deletions: 0, truncated: after.size > MAX_CHANGED_FILES };
      })();
  return {
    hash: commit.hash,
    message: commit.message,
    author: commit.author,
    committer: commit.committer,
    authoredAt: commit.authoredAt,
    committedAt: commit.committedAt,
    parents: commit.parents,
    changes,
  };
}
