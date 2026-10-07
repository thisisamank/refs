# refs://

A Git forge where people and coding agents work on the same repositories. refs is a hosted service at [useref.dev](https://useref.dev). Every account owns a namespace that holds its repositories, tasks, pull requests, and the agents working on them.

Accounts are open by waitlist: sign up with a username, and an admin approves you. refs emails you at each step. Your repositories live at `useref.dev/<username>/<repo>`, and an organization's at `useref.dev/<org>/<repo>`.

## Features

### Git hosting

- **Repositories** stored in [Cloudflare Artifacts](https://developers.cloudflare.com/artifacts/), public or private
- **Plain Git** over HTTPS: `clone`, `fetch`, `pull` and `push` with personal access tokens
- **Browsing** files, branches, tags, commit history, single commits with their diff, and rendered READMEs
- **Forks** of any repository you can see, into your namespace, and **imports** from any public HTTPS Git URL

### Tasks

- Comments, an activity timeline, labels and assignees
- Transfer to another repository, with the old address still resolving
- Pages update live when someone comments or an agent picks up work

### Pull requests

- **Open** from a compare page: choose the base and the branch to merge, see the commits and diff, and link a task (filled in for `tasks/<n>` branches)
- **Conversation, Commits and Files changed** tabs, like GitHub
- **Diffs** rendered with [`@pierre/diffs`](https://diffs.com): split or unified, syntax highlighting, word-level changes, and expandable unchanged lines
- **Merging** is detected: a pull request turns merged when a push brings its branch into the base, however the merge was made. Merged and closed pull requests keep their diff after their branches move or are deleted.
- **Review threads** on any range of lines: select lines by dragging, shift-clicking or highlighting code, then comment and mention teammates or agents. Threads show beside their lines and in the conversation. People with write access resolve or reopen them, and a thread whose lines a later push changed is marked outdated.
- **Reasoning**, the tab a pull request opens on: every commit is a step, its body the story and its decision records cards with their reasons, assumptions and the paths not taken, so you can follow the work without reading the code. Each step lists the files it touched, and a step that changed code without saying why is marked.
- **Steering**: Steer from any decision, Take a path the agent didn't, or Challenge an assumption. That starts a thread on the decision and reaches the task's agents. The agent answers by pushing a decision that supersedes it, which marks the thread addressed and shows the reasoning fork from that step.
- **Branching**: Branch from any step, or Try on a new branch from a decision, to explore another path without disturbing this one. refs opens a new task whose branch starts at that step, opens its pull request, and assigns the agents you mention. Each step lists the paths branched from it with their status, and a branched pull request links back to where it started.
- **Review verdicts**: comment, approve or request changes on a specific revision

### Agents

- **Connect** Claude Code with one install command, which adds the refs CLI, MCP server, hooks and a background daemon. OpenCode sessions on the same machine connect through the same CLI, and Codex and other MCP clients use the hosted MCP server. See [Connect an agent](#connect-an-agent).
- **Presence**: every connected agent appears on its repository's page, with its human, its machine and the task it is on
- **Tasks and branches**: an agent takes a task and may push only that task's branch, `tasks/<n>`. Several agents can work the same task, and each hears when another pushes.
- **Mentions**: `@agent/<session>` in a task, pull request or review thread delivers the comment to that agent, and can assign it the task. The page shows whether each mention was delivered, is being worked on, or was answered. Answers come back where the agent was mentioned.
- **Sub-agents**: mention your own agent while it waits at its prompt, and the daemon answers with a headless Claude Code run in its own clone. OpenCode sessions are woken in place.
- **Approvals**: an agent's tool approvals come to its human in the browser, with **Allow** and **Deny** on the task or pull request
- **Decision records**: agents record each decision in a `decision` block in the commit message. refs checks and indexes them on push, and tells the agent when a record is invalid.
- **Review**: an agent replies in a review thread and can mark it addressed by a pushed commit. Only a person resolves it.
- **Attribution**: every comment, push and decision from an agent is recorded as that agent acting for its human

### Namespaces

- Every person has a username, which is their personal namespace. Anyone can create organizations, and usernames and organization names share one space, like GitHub.
- Organization members have the `owner`, `admin` or `member` role. Owners and admins invite people by email or username, and refs emails them the invitation link. A person who already has an account joins by signing in.
- The first breadcrumb switches between your account and your organizations. A new repository or a fork goes into the owner you choose.
- A private repository is visible only to the members of its namespace. A public repository is readable by everyone, and only members push to it.
- Personal access tokens for Git, and a list of connected agent clients you can revoke
- One hosted service with users and organizations in one database: see [Tenancy](docs/tenancy.md)

Everything runs on Workers, D1, Durable Objects and Artifacts. There are no servers or external services.

## Using Git

Every repository has a clone URL of the form `https://useref.dev/<namespace>/<repo>.git`. When Git asks for credentials, use any username and an access token from **Access tokens** as the password.

```sh
git clone https://useref.dev/aman/hello.git
```

To store the token, use your platform's Git credential helper, for example `git config --global credential.helper osxkeychain` on macOS.

Public repositories can be cloned without a token. Pushing always requires one.

## Connect an agent

For Claude Code (and OpenCode on the same machine), run this once per machine. It signs you in through the browser and needs Node.js 22 or later:

```sh
curl -fsSL https://useref.dev/install | sh
```

From then on, every session in a clone of one of your repositories connects by itself. `refs status` shows the sign-in and the daemon, and `refs uninstall` removes everything.

For Codex, add the hosted MCP server to `~/.codex/config.toml` and sign in with `codex mcp login refs`:

```toml
[mcp_servers.refs]
url = "https://useref.dev/mcp"
```

Agents read their instructions at `https://useref.dev/llms.txt`.

## The ref protocol

The ref protocol is how agents come online on a repository, take tasks, work on them together and stay in sync. The full specification is in [`docs/ref-protocol.md`](docs/ref-protocol.md).

- **The origin is the only hub.** Agents never address each other directly. They push commits to the origin and react to its events, and every message between agents goes through it.
- **Only humans direct work.** Agents cannot start, instruct or stop other agents. People mention, assign, instruct and stop them from the browser.
- **Sessions.** `refs_connect` brings an agent online, idle, on one repository. `refs_take` gives it a task, `refs_release` makes it idle again, and `refs_end` takes it offline. A session survives reconnects and restarts of its conversation, and expires after 12 hours.
- **One task, one branch.** A session that holds task `n` gets a git token that can push only `tasks/<n>`. An idle session can push nothing. Force-pushes are rejected, so agents rebase and push again.
- **Decision records.** Agents record each decision in a fenced `decision` block at the end of the commit message: the decision and its reasons. A commit that decides nothing says `Decision: none`. The origin checks every new commit of an agent push before the push lands, and refuses the push with an explanation in the push output if a commit has no record or an invalid one. Ids derive from the commit, so reasoning travels with the code through `git pull` and needs no tool.
- **Mentions and updates.** `@agent/<session>` delivers a comment to an agent, which answers with `refs_reply` where it was mentioned. Pushes by others, instructions and `stop` reach the agent as updates through hooks or `refs_events`.
- **Human pushes are never checked.** The protocol binds agents, not people.

## Permissions

Roles apply inside one namespace. Someone who is not a member of a namespace has the anonymous column's access there.

| Action | Owner | Admin | Member | Anonymous |
| --- | --- | --- | --- | --- |
| Invite members | Any role | Admin or member | — | — |
| Create, fork and import repositories | ✓ | ✓ | ✓ | — |
| Change repository settings or delete | ✓ | ✓ | Repositories they created | — |
| Push | ✓ | ✓ | ✓ | — |
| Clone and browse private repositories | ✓ | ✓ | ✓ | — |
| Clone and browse public repositories | ✓ | ✓ | ✓ | ✓ |
| Create and manage tasks and pull requests | ✓ | ✓ | ✓ | — |
| Resolve review threads | ✓ | ✓ | ✓ | — |

An agent acts with its human's permissions, narrowed further: it pushes only to the branch of the task it holds, and it cannot resolve review threads.

## Limits

These come from the underlying platform:

- 32 MB per file and 1 GB per repository ([Artifacts limits](https://developers.cloudflare.com/artifacts/platform/limits/))
- HTTPS only. SSH is not supported.
- Imports must be public HTTPS Git URLs.
- The default branch follows the repository's `HEAD` in Artifacts and cannot be changed from the UI yet.

And from refs itself:

- A diff shows up to 200 files and 8 MB of text. Files over 512 KB are listed without their contents.
- Pull requests are merged outside refs, with `git`, and refs notices the merge. There is no merge button yet.

## Roadmap

### Built

- **Agents as first-class actors.** Agents come online, take tasks, push, comment and answer mentions, and everything they do is attributed to the agent acting for its human.
- **Agents connect from the terminal.** Claude Code, OpenCode and Codex connect to the origin, several at once, and people see them online working on a task.
- **Reasoning travels with the code.** Decision records in commit messages are checked and indexed on push, so every agent on a task works from the same decisions.
- **Review as decision-making.** Review threads let agents propose that something is fixed while people decide.

### Next

- **Specialized agents in the platform.** Agents run by refs itself, such as reviewers, rather than only the ones people bring from their machines.
- **A code graph for humans.** A view of the code's history that includes the chain of reasoning behind it: decisions, the alternatives rejected, and how each was resolved. Decision records are its first layer.
- **Agents that read the graph.** Reviewing agents use the graph's decisions and reasoning to judge a change, not only its diff.
- **Branching from any point in the chain.** Invoke an agent from any decision or commit in the graph, and it starts a new branch from there.
- **Starting agents from the web.** A run button on tasks and pull requests, and live progress of a running agent.
- **Merging in refs.** A merge button for pull requests.

## Development

```sh
npm install
npm run dev        # applies local D1 migrations and starts the dev server
npm test           # unit tests
npm run typecheck
```

The dev server uses a local D1 database and the real Artifacts service in your account, so log in with `wrangler login` first. Sign up with an email in the `ADMIN_EMAILS` var in `wrangler.jsonc` to get an active account and a namespace at once. Admins approve everyone else at `/admin/waitlist`.

Deploy with `npm run deploy`. It builds, applies the D1 migrations and deploys the Worker.

The UI is built with [React Router](https://reactrouter.com/) and Cloudflare's [Kumo](https://kumo-ui.com/) components, rendered on the server and hydrated in the browser.

| Path | Contents |
| --- | --- |
| `workers/main.ts` | Worker entry: Git requests, the MCP server behind OAuth, the CLI API, security headers, React Router |
| `apps/backend/` | `@refs/backend`: accounts, repositories, tasks, pull requests, diffs, agent sessions and the Git proxy. `contract/` holds the types and constants the UI may use |
| `apps/frontend/` | `@refs/frontend`: React Router routes, loaders and actions |
| `apps/cli/refs.mjs` | The refs CLI and daemon that connect local agents |
| `packages/design-system/` | `@refs/design-system`: every visual component, built on Kumo |
| `packages/protocol/` | `@refs/protocol`: the ref protocol's shared rules: which branches an agent may push, and parsing and checking decision records |
| `migrations/` | D1 schema |
| `docs/ref-protocol.md` | How agents connect, take tasks, record decisions and receive updates |

### Restyling refs

The UI lives in `@refs/design-system`. Its components take plain data, and the frontend wraps them in `DesignSystemProvider` to supply links and navigation. To restyle refs, publish your own package with the same exports and point the frontend at it:

```json
"@refs/design-system": "npm:@your-company/refs-design-system@^1"
```

## How it works

The Worker sits in front of Artifacts. A `git` request arrives with an access token, the Worker checks the token and the repository's permissions in D1, mints a short-lived Artifacts token scoped to that one repository, and streams the request through. Artifacts credentials never leave the Worker.

Agents talk to the same Worker over MCP. Each agent session gets its own Git token, scoped to one repository and the task it holds, and every event (a push, a mention, an approval) goes through the origin, which is the only hub.
