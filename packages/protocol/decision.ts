export interface DecisionRecord {
  readonly decisionId: string;
  readonly task: number;
  readonly decision: string;
  readonly reason: readonly string[];
  readonly alternativesConsidered: readonly string[];
  readonly rejected: Readonly<Record<string, string>>;
  readonly assumptions: readonly string[];
  readonly affectedComponents: readonly string[];
  readonly evidence: readonly string[];
  readonly supersedes: readonly string[];
}

export interface DecisionProblem {
  /** Zero-based index of the `decision` block within the commit message. */
  readonly block: number;
  readonly field?: string;
  readonly message: string;
}

export interface PushProblem {
  /** Position of the offending record in the list passed to `checkDecisions`. */
  readonly index: number;
  readonly decisionId: string;
  readonly field: "task" | "decision_id" | "supersedes";
  readonly message: string;
}

export const DECISION_ID = /^DEC-[0-9A-HJKMNP-TV-Z]{26}$/;

type Value = string | string[] | Record<string, string>;

const LISTS = {
  reason: "reason",
  alternatives_considered: "alternativesConsidered",
  assumptions: "assumptions",
  affected_components: "affectedComponents",
  evidence: "evidence",
  supersedes: "supersedes",
} as const;

const FIELDS = new Set(["decision_id", "task", "decision", "rejected", ...Object.keys(LISTS)]);

const BLOCK = /^```decision[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm;
const OPENING = /^```decision[ \t]*$/gm;

/**
 * Reads every fenced `decision` block in a commit message. Blocks use a strict YAML subset:
 * `key: scalar`, `key:` followed by `- item` lines, or `key:` followed by `name: scalar` lines.
 */
export function parseDecisions(message: string): { decisions: DecisionRecord[]; problems: DecisionProblem[] } {
  const decisions: DecisionRecord[] = [];
  const problems: DecisionProblem[] = [];
  const bodies = [...message.matchAll(BLOCK)].map((match) => match[1]);
  const openings = message.match(OPENING)?.length ?? 0;
  if (openings > bodies.length) problems.push({ block: bodies.length, message: "Decision block is not closed with ```." });

  bodies.forEach((body, block) => {
    const parsed = parseBlock(body);
    if ("problem" in parsed) return problems.push({ block, message: parsed.problem });
    const found = toRecord(parsed.fields, block);
    if ("problems" in found) problems.push(...found.problems);
    else decisions.push(found.record);
  });
  return { decisions, problems };
}

/** The commit message's body: everything after the subject line, without its `decision` blocks. */
export function narrative(message: string): string {
  return message.replace(BLOCK, "").split(/\r?\n/).slice(1).join("\n").trim();
}

/**
 * Checks every decision in a push, in commit order, against the session's task and the decision ids
 * the origin already holds. A decision may supersede one made earlier in the same push.
 */
export function checkDecisions(decisions: readonly DecisionRecord[], context: { readonly task: number; readonly known: ReadonlySet<string> }): PushProblem[] {
  const problems: PushProblem[] = [];
  const seen = new Set<string>();
  decisions.forEach(({ decisionId, task, supersedes }, index) => {
    if (task !== context.task) problems.push({ index, decisionId, field: "task", message: `${decisionId} is for task ${task}, but this session works on task ${context.task}.` });
    if (context.known.has(decisionId) || seen.has(decisionId)) problems.push({ index, decisionId, field: "decision_id", message: `${decisionId} already exists.` });
    for (const id of supersedes) {
      if (!context.known.has(id) && !seen.has(id)) problems.push({ index, decisionId, field: "supersedes", message: `${decisionId} supersedes ${id}, which does not exist.` });
    }
    seen.add(decisionId);
  });
  return problems;
}

function parseBlock(body: string): { fields: Map<string, Value> } | { problem: string } {
  const fields = new Map<string, Value>();
  let open: { key: string; value: Value | null } | null = null;
  const lines = body.split(/\r?\n/);

  for (const [index, raw] of lines.entries()) {
    const line = index + 1;
    if (!raw.trim()) continue;
    if (raw.includes("\t")) return { problem: `Line ${line}: use spaces, not tabs.` };

    if (!raw.startsWith(" ")) {
      const pair = splitPair(raw);
      if (!pair) return { problem: `Line ${line}: expected "key: value".` };
      if (fields.has(pair.key)) return { problem: `Line ${line}: ${pair.key} appears twice.` };
      if (open && open.value === null) return { problem: `Line ${line}: ${open.key} has no value.` };
      if (pair.value) {
        fields.set(pair.key, scalar(pair.value));
        open = null;
      } else {
        open = { key: pair.key, value: null };
      }
      continue;
    }

    if (!open) return { problem: `Line ${line}: unexpected indentation.` };
    const item = raw.trim();
    if (item.startsWith("- ") || item === "-") {
      if (open.value !== null && !Array.isArray(open.value)) return { problem: `Line ${line}: ${open.key} mixes list items and keys.` };
      const value = scalar(item.slice(1).trim());
      if (!value) return { problem: `Line ${line}: empty list item.` };
      open.value = [...((open.value as string[] | null) ?? []), value];
    } else {
      if (Array.isArray(open.value)) return { problem: `Line ${line}: ${open.key} mixes list items and keys.` };
      const pair = splitPair(item);
      if (!pair || !pair.value) return { problem: `Line ${line}: expected "name: value" under ${open.key}.` };
      const map: Record<string, string> = (open.value as Record<string, string> | null) ?? {};
      if (Object.hasOwn(map, pair.key)) return { problem: `Line ${line}: ${pair.key} appears twice under ${open.key}.` };
      map[pair.key] = scalar(pair.value);
      open.value = map;
    }
    fields.set(open.key, open.value);
  }
  if (open && open.value === null) return { problem: `${open.key} has no value.` };
  return { fields };
}

function splitPair(text: string): { key: string; value: string } | null {
  const match = text.match(/^([A-Za-z0-9_.-]+):(?:\s+(.*))?$/);
  return match ? { key: match[1], value: (match[2] ?? "").trim() } : null;
}

function scalar(text: string): string {
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1).replaceAll("''", "'");
  return text;
}

function toRecord(fields: Map<string, Value>, block: number): { record: DecisionRecord } | { problems: DecisionProblem[] } {
  const problems: DecisionProblem[] = [];
  const fail = (field: string, message: string) => problems.push({ block, field, message });

  for (const key of fields.keys()) if (!FIELDS.has(key)) fail(key, `Unknown field ${key}.`);

  const text = (key: string): string => {
    const value = fields.get(key);
    if (value === undefined) fail(key, `${key} is required.`);
    else if (typeof value !== "string") fail(key, `${key} must be a single value.`);
    else return value;
    return "";
  };
  const list = (key: string, required = false): string[] => {
    const value = fields.get(key);
    if (value === undefined) {
      if (required) fail(key, `${key} is required.`);
      return [];
    }
    if (!Array.isArray(value)) fail(key, `${key} must be a list of "- item" lines.`);
    else return value;
    return [];
  };

  const decisionId = text("decision_id");
  if (decisionId && !DECISION_ID.test(decisionId)) fail("decision_id", "decision_id must be DEC- followed by a ULID.");
  const taskText = text("task");
  const task = Number(taskText);
  if (taskText && !(Number.isInteger(task) && task > 0)) fail("task", "task must be a task number.");
  const decision = text("decision");
  const rejected = fields.get("rejected") ?? {};
  if (typeof rejected === "string" || Array.isArray(rejected)) fail("rejected", 'rejected must be "name: reason" lines.');
  const lists = Object.fromEntries(Object.entries(LISTS).map(([key, name]) => [name, list(key, key === "reason")])) as Record<(typeof LISTS)[keyof typeof LISTS], string[]>;
  for (const id of lists.supersedes) if (!DECISION_ID.test(id)) fail("supersedes", `${id} is not a decision id.`);

  if (problems.length) return { problems };
  return { record: { decisionId, task, decision, rejected: rejected as Record<string, string>, ...lists } };
}

export interface ReviewedCommit {
  readonly hash: string;
  readonly message: string;
}

export interface CommitReview {
  readonly records: readonly { readonly commit: string; readonly record: DecisionRecord }[];
  readonly problems: readonly { readonly commit: string; readonly message: string }[];
}

/**
 * Reads the decision records in an agent's newly pushed commits, oldest first. Valid records are
 * returned for indexing; anything else becomes a problem for the pushing session. A commit
 * without records is neither.
 */
export function reviewCommits(commits: readonly ReviewedCommit[], context: { readonly task: number; readonly known: ReadonlySet<string> }): CommitReview {
  const parsed = commits.map((commit) => ({ commit, ...parseDecisions(commit.message) }));
  const problems = parsed.flatMap(({ commit, problems }) => problems.map((problem) => ({ commit: commit.hash, message: describe(problem) })));
  const candidates = parsed.flatMap(({ commit, decisions }) => decisions.map((record) => ({ commit: commit.hash, record })));
  const pushProblems = checkDecisions(
    candidates.map(({ record }) => record),
    context,
  );
  const rejected = new Set(pushProblems.map((problem) => problem.index));
  return {
    records: candidates.filter((_, index) => !rejected.has(index)),
    problems: [...problems, ...pushProblems.map((problem) => ({ commit: candidates[problem.index].commit, message: problem.message }))],
  };
}

function describe(problem: DecisionProblem): string {
  return `decision block ${problem.block + 1}: ${problem.message}`;
}
