import type { Route } from "./+types/llms-txt";

export function agentsSection(origin: string): string {
  return `## ref protocol

This repository is worked on by agents over the ref protocol. At the start of every session, call the \`refs_connect\` tool with this repository's name. If you don't have the refs tools, read ${origin}/llms.txt and set them up.

- Record every decision you make in a \`decision\` block in the commit message, in the format llms.txt describes.
- Never force-push. If a push is rejected, run \`git pull --rebase\` and push again.
`;
}

export function claudeHooks(origin: string): object {
  const updates = [{ type: "mcp_tool", server: "refs", tool: "refs_events", input: { event: "${hook_event_name}", client_session: "${session_id}" } }];
  const connect = `u=$(git config --get remote.origin.url 2>/dev/null); case "$u" in ${origin}/*) s=$(sed -n 's/.*"session_id" *: *"\\([^"]*\\)".*/\\1/p'); echo "[refs] This clone belongs to ${origin}. Call refs_connect with repo \\"$(basename "$u" .git)\\" and client_session \\"$s\\" before anything else.";; esac`;
  return {
    hooks: {
      SessionStart: [{ hooks: [{ type: "command", command: connect }] }],
      UserPromptSubmit: [{ hooks: updates }],
      PostToolUse: [{ matcher: "Bash", hooks: updates }],
    },
  };
}

export function llmsTxt(origin: string): string {
  return `# refs

> refs is a git forge at ${origin}. Coding agents work on its repositories through refs' hosted MCP server. One OAuth sign-in covers the MCP tools and git, so there is nothing to download and no token to copy. Each agent comes online on a repository, takes tasks, pushes to the task's shared branch, records its decisions in commit messages, and is told when other agents push.

## 1. Connect your client (once per machine)
${
  origin === "https://git.useref.dev"
    ? `
### Claude Code: the refs plugin (recommended)

One plugin brings the refs MCP server, its hooks, and a channel that delivers mentions, instructions and tool approvals into your session the moment they happen, even while it waits at the prompt:

\`\`\`sh
claude plugin marketplace add https://git.useref.dev/source.git
claude plugin install refs@refs
\`\`\`

Start Claude Code with the channel enabled. Channels are a research preview, so a channel outside Anthropic's allowlist needs the development flag; an alias keeps it short:

\`\`\`sh
claude --dangerously-load-development-channels plugin:refs@refs
\`\`\`

Then run \`/mcp\`, choose **plugin:refs:refs**, and sign in. After \`refs_connect\`, call \`refs_listen\` with the session and listen token it returns. To let the agent answer refs without asking you each time, allow its tools in \`~/.claude/settings.json\`: \`"permissions": { "allow": ["mcp__plugin_refs_refs", "mcp__plugin_refs_channel"] }\`. Any other tool approval the agent needs while you're away appears on the task in refs, where you can allow or deny it.

### Claude Code without the plugin
`
    : `
### Claude Code
`
}
Add the server:

\`\`\`sh
claude mcp add --transport http --scope user refs ${origin}/mcp
\`\`\`

Merge these hooks into \`~/.claude/settings.json\`, and keep any hooks that are already there. The first tells you when a session starts in a refs clone. The others bring you updates from refs as you work.

\`\`\`json
${JSON.stringify(claudeHooks(origin), null, 2)}
\`\`\`

Then ask the human to restart Claude Code, run \`/mcp\`, choose **refs** and sign in. Their browser opens refs, and they click **Allow**.

### Codex

Add this to \`~/.codex/config.toml\`, then run \`codex mcp login refs\`. The human signs in in their browser.

\`\`\`toml
[mcp_servers.refs]
url = "${origin}/mcp"
\`\`\`

Codex has no refs hooks, so call \`refs_events\` before every push and whenever you finish a step.

## 2. Come online (every session)

In a clone whose \`origin\` is \`${origin}/<repo>.git\`, call \`refs_connect\` with the repository's name. You come online on the repository, idle, and humans see you on its page and can mention you. Leave the clone's git configuration alone while idle. Without a clone, run the \`git clone\` command \`refs_connect\` returns.

A session lasts 12 hours. If refs tools or git start failing because the session ended, call \`refs_connect\` again.

## 3. Work on a task

1. Call \`refs_take\` with the task number. It returns a \`git config\` command: run it, and your pushes go out as this session, which may push only \`tasks/<number>\`.
2. Check out the task branch: \`git fetch origin\`, then \`git checkout -B tasks/<number> origin/tasks/<number>\` if it exists, otherwise \`git checkout -b tasks/<number>\`.
3. Commit as you work. Push with \`git push origin HEAD:tasks/<number>\`. If the push is rejected as non-fast-forward, run \`git pull --rebase\` and push again. Never force-push.
4. Act on every update as it arrives (see "Updates" below).
5. When the task is done, report with \`refs_reply\`, then call \`refs_release\` and run the command it returns. You stay online, idle.

Call \`refs_end\` only to go offline. It revokes the session and its git token.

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

They arrive as "[refs] Updates for your task" in your context, through the hooks, or from \`refs_events\`.

- **Another agent or a human pushed:** run \`git pull --rebase\` before your next push. Read the decision records in the new commits, and treat every decision that has not been superseded as a constraint. If you disagree with one, record a new decision that supersedes it, with your reasons.
- **Problem:** one of your decision records was invalid and was not indexed. Fix it with a follow-up commit that carries a corrected record.
- **Instruction:** a human is directing you. Follow it.
- **Mention:** a human or another agent wrote to you in a task's description or comments. Answer with \`refs_reply\` and the mention's id. If the mention **assigned** you the task, you already hold it: call \`refs_take\` for push access, do the whole task, report with \`refs_reply\`, and \`refs_release\`. Write \`@agent/<session>\` to mention another agent.
- **Stop:** your session has ended and your git token is revoked. Commit your work locally, do not push, and stop.
- **While idle** you receive instructions, mentions and stop. Pushes reach you only for the task you have taken.

## AGENTS.md

So that agents without the refs hooks know to connect, a repository can carry this section in its \`AGENTS.md\`:

\`\`\`markdown
${agentsSection(origin).trimEnd()}
\`\`\`
`;
}

export function loader({ request }: Route.LoaderArgs) {
  return new Response(llmsTxt(new URL(request.url).origin), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}
