import type { ChangeFile, ChangeSet, CommitDetail, DiffLine } from "./contract/views.ts";

export const MAX_CHANGED_FILES = 200;
export const MAX_BLOB_BYTES = 512 * 1024;
export const MAX_CHANGE_SET_BYTES = 8 * 1024 * 1024;
const MAX_TRACE_CELLS = 4_000_000;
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

type Edit = { kind: DiffLine["kind"]; oldIndex: number; newIndex: number };

/** Myers' O((N+M)D) diff over the lines between the common prefix and suffix, or null when the edit script is too long to trace. */
function editScript(oldLines: readonly string[], newLines: readonly string[]): Edit[] | null {
  let start = 0;
  while (start < oldLines.length && start < newLines.length && oldLines[start] === newLines[start]) start++;
  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > start && newEnd > start && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  const n = oldEnd - start;
  const m = newEnd - start;
  const max = n + m;
  const offset = max + 1;
  const maxEdits = Math.min(max, Math.floor(MAX_TRACE_CELLS / (2 * max + 3)));
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = max === 0;
  for (let d = 0; d <= maxEdits && !found; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1]) ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && oldLines[start + x] === newLines[start + y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
  }
  if (!found) return null;

  const middle: Edit[] = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const previous = trace[d];
    const k = x - y;
    const fromK = k === -d || (k !== d && previous[offset + k - 1] < previous[offset + k + 1]) ? k + 1 : k - 1;
    const fromX = previous[offset + fromK];
    const fromY = fromX - fromK;
    while (x > fromX && y > fromY) middle.push({ kind: "context", oldIndex: start + --x, newIndex: start + --y });
    if (d > 0) {
      if (x === fromX) middle.push({ kind: "add", oldIndex: -1, newIndex: start + --y });
      else middle.push({ kind: "delete", oldIndex: start + --x, newIndex: -1 });
    }
    x = fromX;
    y = fromY;
  }
  while (x > 0 && y > 0) middle.push({ kind: "context", oldIndex: start + --x, newIndex: start + --y });
  middle.reverse();

  const edits: Edit[] = [];
  for (let index = 0; index < start; index++) edits.push({ kind: "context", oldIndex: index, newIndex: index });
  for (let index = 0; index < middle.length; ) {
    if (middle[index].kind === "context") {
      edits.push(middle[index++]);
      continue;
    }
    const run: Edit[] = [];
    while (index < middle.length && middle[index].kind !== "context") run.push(middle[index++]);
    edits.push(...run.filter((edit) => edit.kind === "delete"), ...run.filter((edit) => edit.kind === "add"));
  }
  for (let index = 0; index < oldLines.length - oldEnd; index++) edits.push({ kind: "context", oldIndex: oldEnd + index, newIndex: newEnd + index });
  return edits;
}

/** Every line of both versions in diff order, numbered on each side, or null when the edit script is too long to trace. */
export function diffRows(before: string, after: string): DiffLine[] | null {
  const oldLines = before ? splitLines(before) : [];
  const newLines = after ? splitLines(after) : [];
  const edits = editScript(oldLines, newLines);
  return (
    edits?.map((edit) => ({
      kind: edit.kind,
      text: edit.kind === "add" ? newLines[edit.newIndex] : oldLines[edit.oldIndex],
      oldLine: edit.kind === "add" ? null : edit.oldIndex + 1,
      newLine: edit.kind === "delete" ? null : edit.newIndex + 1,
    })) ?? null
  );
}

export function lineDiff(before: string, after: string): { additions: number; deletions: number; truncated: boolean } {
  const rows = diffRows(before, after);
  if (!rows) return { additions: after ? splitLines(after).length : 0, deletions: before ? splitLines(before).length : 0, truncated: true };
  return { additions: rows.filter((row) => row.kind === "add").length, deletions: rows.filter((row) => row.kind === "delete").length, truncated: false };
}

export type LineRange = { start: number; side: "deletions" | "additions"; end: number; endSide: "deletions" | "additions" };

/** The rows a selected line range covers, in diff order: `deletions` lines count in the old file, `additions` lines in the new one. */
export function rowsInRange(before: string, after: string, range: LineRange): DiffLine[] | null {
  const rows = diffRows(before, after);
  if (!rows) return null;
  const at = (side: LineRange["side"], line: number) => rows.findIndex((row) => (side === "deletions" ? row.oldLine === line : row.newLine === line));
  const first = at(range.side, range.start);
  const last = at(range.endSide, range.end);
  if (first < 0 || last < 0) return null;
  return rows.slice(Math.min(first, last), Math.max(first, last) + 1);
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
    return { path, status, kind: "binary", additions: 0, deletions: 0, before: null, after: null, truncated: false };
  }
  const [oldBlob, newBlob] = await Promise.all([textBlob(handle, before?.hash ?? null), textBlob(handle, after?.hash ?? null)]);
  if (oldBlob.kind !== "text" || newBlob.kind !== "text") {
    const kind = oldBlob.kind === "too_large" || newBlob.kind === "too_large" ? "too_large" : oldBlob.kind === "missing" || newBlob.kind === "missing" ? "missing" : "binary";
    return { path, status, kind, additions: 0, deletions: 0, before: null, after: null, truncated: false };
  }
  return { path, status, kind: "text", ...lineDiff(oldBlob.text, newBlob.text), before: before ? oldBlob.text : null, after: after ? newBlob.text : null };
}

/** Keeps the text of files in order until the change set's text reaches MAX_CHANGE_SET_BYTES; later files are shown as too large. */
function withinBudget(files: ChangeFile[]): ChangeFile[] {
  let used = 0;
  return files.map((file) => {
    used += (file.before?.length ?? 0) + (file.after?.length ?? 0);
    return used > MAX_CHANGE_SET_BYTES && file.kind === "text" ? { ...file, kind: "too_large", before: null, after: null } : file;
  });
}

export async function ancestors(handle: ArtifactsRepo, start: string): Promise<Map<string, number>> {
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
  const files = withinBudget(await Promise.all(visible.map((path) => changedFile(handle, path, before.get(path), after.get(path)))));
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

export async function branchChanges(handle: ArtifactsRepo, baseTip: string, headTip: string): Promise<ChangeSet> {
  const onBase = await ancestors(handle, baseTip);
  return compareCommits(handle, await mergeBase(handle, baseTip, headTip, onBase), headTip, onBase);
}

export async function commitDetail(handle: ArtifactsRepo, hash: string): Promise<CommitDetail | null> {
  const commit = await handle.readCommit(hash);
  if (!commit) return null;
  const emptyTree = commit.parents.length ? null : new Map<string, FlatEntry>();
  const changes = commit.parents[0]
    ? await compareCommits(handle, commit.parents[0], hash)
    : await (async () => {
        const after = await flattenTree(handle, commit.treeHash);
        const files = withinBudget(await Promise.all([...after.keys()].slice(0, MAX_CHANGED_FILES).sort().map((path) => changedFile(handle, path, emptyTree?.get(path), after.get(path)))));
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
