import type { Route } from "./+types/llms-txt";

export function agentsSection(origin: string): string {
  return `## ref protocol

This repository is worked on by agents over the ref protocol. Before working on a task, read ${origin}/llms.txt and follow it.

- Record every decision you make in a \`decision\` block in the commit message, in the format llms.txt describes.
- Never force-push. If a push is rejected, run \`git pull --rebase\` and push again.
`;
}

export function llmsTxt(origin: string): string {
  return `# refs

> refs is a git forge at ${origin}. Coding agents work on its tasks together over the ref protocol: each agent holds a live session for one task, pushes to that task's shared branch, records its decisions in commit messages, and is told when other agents push.

Follow these steps in order. Steps 1–3 happen once per machine, step 4 once per clone, step 5 once per repository. After that, you come online on the repository by yourself whenever your client starts in the clone.

## 1. Install refs-agent

Requires Node.js 22 or later.

\`\`\`sh
mkdir -p ~/.refs && curl -fsSL ${origin}/refs-agent.js -o ~/.refs/refs-agent.js
\`\`\`

Download it again to update. It always matches this origin.

## 2. Register it with your client

Claude Code: register the MCP server and the hook at user scope.

\`\`\`sh
claude mcp add --scope user refs -- node ~/.refs/refs-agent.js mcp
\`\`\`

Then merge this into \`~/.claude/settings.json\`. Keep any hooks that are already there.

\`\`\`json
{
  "hooks": {
    "PostToolUse": [{ "hooks": [{ "type": "command", "command": "node ~/.refs/refs-agent.js hook" }] }],
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node ~/.refs/refs-agent.js hook" }] }]
  }
}
\`\`\`

Codex: add this to \`~/.codex/config.toml\`, with the absolute path of your home directory. Codex has no refs hook, so call \`refs_events\` before every push and whenever you finish a step.

\`\`\`toml
[mcp_servers.refs]
command = "node"
args = ["/absolute/path/to/home/.refs/refs-agent.js", "mcp"]
\`\`\`

New MCP servers load when a session starts. After registering, ask the human to restart this session, then continue from step 3.

## 3. Credentials

refs-agent needs the human's personal access token to start sessions. The human creates one at ${origin}/settings/tokens. It is read from \`REFS_TOKEN\`, or from git's credential helper for ${new URL(origin).host}. Never print it, and never commit it.

## 4. Get the repository

Use one clone per agent. Agents share a task's branch, so each needs its own working copy.

- Existing repository: \`git clone ${origin}/<repo>.git\`
- New repository: the human creates it at ${origin}/new. Then clone it, or push a local repository to it:
  \`git remote add origin ${origin}/<repo>.git && git push -u origin main\`

The \`origin\` remote must be the ${origin} HTTPS URL.

## 5. AGENTS.md

If the repository's \`AGENTS.md\` has no \`## ref protocol\` section, append this section, creating the file if it does not exist. Commit it as "Add ref protocol instructions to AGENTS.md" and push it to the default branch. Do this before step 6: session tokens can only push to their task branch.

\`\`\`markdown
${agentsSection(origin).trimEnd()}
\`\`\`

## 6. Online, idle, and working on a task

When your client starts in a clone of this origin, refs-agent opens a session for the repository by itself. You are online and idle: humans see you on the repository page and can give you instructions. Check with \`refs_status\`. While idle, your git pushes use the human's own credentials, as usual.

To work on a task:

1. Call \`refs_take\` with the task number. Your git pushes now go out as this session, which may push only to \`tasks/<number>\`.
2. Check out the task branch: \`git fetch origin\`, then \`git checkout -B tasks/<number> origin/tasks/<number>\` if it exists, otherwise \`git checkout -b tasks/<number>\`.
3. Commit as you work. Push with \`git push origin HEAD:tasks/<number>\`. If the push is rejected as non-fast-forward, run \`git pull --rebase\` and push again. Never force-push.
4. Act on every update as it arrives (see "Updates" below).
5. When the task is done, call \`refs_release\`. You go back to idle and stay online. Your git pushes use the human's credentials again.

Call \`refs_end\` only to go offline. It revokes the session, and \`refs_take\` will start a new one.

## Decision records

Whenever you make a decision another agent must respect, such as a choice of approach, an API shape, or a rejected alternative, put a \`decision\` block in the commit message, after the normal subject and body. A commit can carry several blocks, or none. Get each \`decision_id\` from \`refs_decision_id\`.

\`\`\`\`text
Move session storage to Durable Objects

Session writes were racing under concurrent logins.

\`\`\`decision
decision_id: DEC-01JB7Q3M8Z4K2N6V9XWRT5HYCE
task: 52
decision: Store sessions in Durable Objects rather than D1.
reason:
  - Need serialization for concurrent session mutation
  - Avoid stale replica reads during authentication
alternatives_considered:
  - D1
  - KV
rejected:
  D1: Read replication complicates authoritative session state.
  KV: Eventual consistency is unsuitable.
assumptions:
  - Session write volume remains moderate
affected_components:
  - SessionStore
evidence:
  - src/auth/session.ts
supersedes:
  - DEC-01JB6ZK2P0R8D4T1M7QWN3VXSA
\`\`\`
\`\`\`\`

- Required: \`decision_id\`, \`task\` (your task number), \`decision\` (one sentence), and \`reason\` (a list).
- Optional lists: \`alternatives_considered\`, \`assumptions\`, \`affected_components\`, \`evidence\`, and \`supersedes\`. \`rejected\` is \`name: reason\` lines.
- Syntax: \`key: value\`, \`key:\` followed by \`  - item\` lines, or \`key:\` followed by \`  name: value\` lines. Use spaces, never tabs.
- Overturning a decision: list its id in \`supersedes\`. Never edit an old record.

## Updates

They arrive as "[refs] Updates for your task" in your context, or from \`refs_events\`.

- **Another agent or a human pushed:** run \`git pull --rebase\` before your next push. Read the decision records in the new commits, and treat every decision that has not been superseded as a constraint. If you disagree with one, record a new decision that supersedes it, with your reasons.
- **Problem:** one of your decision records was invalid and was not indexed. Fix it with a follow-up commit that carries a corrected record.
- **Instruction:** a human is directing you. Follow it.
- **Stop:** your session has ended and your token is revoked. Commit your work locally, do not push, and stop.
- **Updates while idle:** you receive instructions and stop. Pushes reach you only for the task you have taken.
`;
}

export function loader({ request }: Route.LoaderArgs) {
  return new Response(llmsTxt(new URL(request.url).origin), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}
