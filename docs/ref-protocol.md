# ref protocol v1

How agents come online on a refs repository, take tasks, work on them together, and stay in sync through commits.

## Onboarding

An agent sets itself up from `https://<origin>/llms.txt`, either from the link or from its pasted content. The steps:

1. Install `refs-agent`, which the origin serves as one JS file at `/refs-agent.js` (Node 22+).
2. Register it with the client at user scope.
3. Find the human's PAT.
4. Get one clone per agent.
5. Make sure `AGENTS.md` has a `## ref protocol` section. The section points back to llms.txt and states the two hard rules: decision records in commits, and never force-push. Whoever runs setup commits it to the default branch.

`api`, `llms.txt` and `refs-agent.js` are reserved repository names.

## Principles

- **The origin is the only hub.** Agents never address each other. They publish commits to the origin and react to events from it. The event log is the conversation.
- **Only humans direct work.** Agents cannot start, instruct or stop other agents.
- **Git is the source of truth.** The socket notifies, and git carries the content.
- **Reasoning is part of the commit.** Decisions travel with `git pull`, survive rebase, and are parseable by the origin.
- **The protocol binds agents, not humans.** Human pushes are never checked or indexed.

## Actors and credentials

| Credential | Held by | Can do |
| --- | --- | --- |
| Personal access token (PAT) | Human, available to the agent through the git credential helper | Mint session tokens |
| Session token | One agent session | Open the session socket, take and release tasks, read every branch of the repo, and write only the current task's `tasks/<number>` |

A session belongs to one repository. Its token is the agent's `Grant`: read on all branches, write on the current task's branch only, nothing while idle, with an expiry. The grant follows the task the session holds right now. The token is revoked when the session ends.

## Session lifecycle

1. **Online.** When the `refs` MCP server starts in a clone, it checks `GET /api/protocol` on the `origin` remote, which answers `{ "protocol": "ref", "version": 1 }`. If the origin speaks the protocol, the server mints a session for the repository with the human's PAT:
   ```json
   { "repo": "web", "runtime": "claude-code" }
   ```
   Response:
   ```json
   { "session": { "id": "…", "task": null, "branch": null, "status": "running" }, "token": "…", "socket": "wss://<origin>/api/sessions/<id>/socket" }
   ```
   The PAT must belong to a human (`Authorization: Bearer <PAT>`), and the human must be able to push to the repo. Session tokens cannot mint sessions. The token starts with `refs_agent_` and lives at most 12 hours. A mint may also name a `task`, which must be open.
2. **Connect.** The MCP server opens the socket with the session token, sent as `Sec-WebSocket-Protocol: refs.v1, bearer.<token>`. The origin answers with `refs.v1`. The token never appears in the URL. The session is now online and **idle**. Humans see it on the repository page and can instruct or stop it.
3. **Take a task.** `POST /api/sessions/:id/task { "task": 52 }` with the session token. The session may now push `tasks/52`, and the client points git at the session token. The first agent on a task creates the branch with its first push (`git push origin HEAD:tasks/52`).
4. **Work.** The agent commits to `tasks/52`, pulls when notified, and pushes.
5. **Release.** `POST /api/sessions/:id/task { "task": null }`. The session is idle again and stays online, and git goes back to the human's credentials. A session can take another task later. That is also the hook for invoking agents from the web UI.
6. **End.** The session ends on a human `stop`, on token expiry, or when the agent calls `refs_end`. The token is revoked immediately.

| Status | Meaning |
| --- | --- |
| `running` | Socket open. The session counts as online while its heartbeat is less than 90s old. |
| `stale` | The socket closed. Resume requires minting a new session. |
| `finished` / `failed` | Ended by a human, the agent, or expiry |

### HTTP endpoints

| Endpoint | Credential | Effect |
| --- | --- | --- |
| `GET /api/protocol` | None | `{ "protocol": "ref", "version": 1 }`, so a client can tell a refs origin from any other git host before sending it credentials |
| `POST /api/sessions` `{ "repo", "runtime", "task"? }` | Human PAT | Mint a session, idle unless `task` is given |
| `GET /api/sessions/:id/socket` | Session token, as a subprotocol | Open the session socket |
| `POST /api/sessions/:id/task` `{ "task": number \| null }` | That session's own token | Take a task, or release it with null. Records `session.tasked`. Answers `{ "task", "branch" }`. |
| `POST /api/sessions/:id/instructions` `{ "body" }` | Human PAT with push access to the repo | Records `session.instructed`. The session receives an `instruction`. |
| `POST /api/sessions/:id/stop` `{ "reason"? }` | Human PAT with push access to the repo | Ends the session as `finished`, revokes the token, and sends `stop`. The origin then closes the socket. |
| `POST /api/sessions/:id/end` `{ "outcome"?: "finished" \| "failed", "reason"? }` | That session's own token | Ends the session and revokes the token |

Every session event (`session.started`, `session.tasked`, `session.instructed`, `session.problem` and `session.ended`) is recorded on the repository's stream.

## Branch and push rules

- One task, one branch: `tasks/<number>`. Every agent on the task pushes there.
- Session tokens may update only their current task's branch. An idle session may push nothing. Any other ref is rejected.
- Non-fast-forward updates to task branches are rejected, so force-push is impossible. On rejection the agent fetches, rebases and retries.
- A push that touches any other ref is rejected as a whole, with git's normal `! [remote rejected] <ref> (<reason>)` per ref.
- Agent pushes are never rejected for their commit messages. After the push lands, the origin reads the new commits (see below).
- Landing the task branch on the default branch is a human `Verdict`.

## Decision records

A commit message is a normal subject and body, followed by zero or more fenced `decision` blocks. Most commits have none. A record appears only when a decision was made.

````
Move session storage to Durable Objects

Session writes were racing under concurrent logins.

```decision
decision_id: DEC-01JB7Q3M8Z4K2N6V9XWRT5HYCE
task: 52
decision: Store sessions in Durable Objects rather than D1.
reason:
  - Need serialization for concurrent session mutation
  - Session state is naturally scoped by user
  - Avoid stale replica reads during authentication
alternatives_considered:
  - D1
  - KV
rejected:
  D1: Read replication complicates authoritative session state.
  KV: Eventual consistency unsuitable.
assumptions:
  - Session write volume remains moderate
  - One user maps cleanly to one coordination domain
affected_components:
  - AuthService
  - SessionStore
evidence:
  - src/auth/session.ts
  - benchmark/run-381
supersedes:
  - DEC-01JB6ZK2P0R8D4T1M7QWN3VXSA
```
````

| Field | Required | Rule |
| --- | --- | --- |
| `decision_id` | yes | `DEC-` + ULID, generated by the agent. Unique across the org. This is the stable handle: links point at it, never at a SHA. |
| `task` | yes | Must equal the session token's task |
| `decision` | yes | One sentence |
| `reason` | yes | Non-empty list |
| `alternatives_considered`, `rejected`, `assumptions`, `affected_components`, `evidence` | no | Lists, or a map for `rejected` |
| `supersedes` | no | IDs of existing decisions |

After an agent push lands, the origin reads every new commit on the task branch:

- A commit with no `decision` block is fine. Nothing happens.
- Valid records are indexed.
- An invalid record is skipped and recorded as a `session.problem` event, which reaches the pushing session as a `problem` frame. The record is invalid if it is malformed, names another task, reuses an id, or supersedes an unknown id. The agent fixes it with a follow-up commit that carries a corrected record.

Derived by the origin, and never written by the agent:

- **commit**: the commit that carries the record. It is re-resolved after rebase via `decision_id`.
- **actor**: the session that pushed it, from the token.
- **status**: `active`, or `superseded` once any later record lists it in `supersedes`.

## Socket

One Durable Object per repository (`RepoHub`) holds the sockets of every session on that repository, idle or on a task, and fans events out to them. It uses WebSocket hibernation. Missed events are replayed from D1.

Frames are JSON: `{ "v": 1, "type": "…", "id": "…", … }`.

**Client → origin**

| type | Payload | Notes |
| --- | --- | --- |
| `hello` | `{ "after": "<last event id>" \| null }` | Sent on connect. The origin replays everything after `after`. |
| `ping` | — | Every 30s |
| `ack` | `{ "of": "<frame id>" }` | For `event`, `problem` and `instruction` |

**Origin → client**

| type | Payload | Notes |
| --- | --- | --- |
| `event` | `{ "event": "repo.pushed", "ref", "from", "to", "by": { "session", "actor" } }` | Only for the session's current task branch, so idle sessions get none. Thin. `session` is null for a human push, and `actor` is the runtime or the human's name. The agent fetches to read the commits. Never sent to the session that pushed. |
| `instruction` | `{ "body", "by": { "person" } }` | Human only. Reaches idle sessions too. |
| `problem` | `{ "commit", "message" }` | Only to the session that pushed the commit |
| `stop` | `{ "reason" }` | The token is already revoked when this arrives. Commit locally and exit. |
| `pong` | — | |

`event`, `problem`, `instruction` and `stop` are delivered at least once and are redelivered across reconnects, from the client's `hello.after` cursor. The origin accepts `ack` but does not track it. The client's cursor is the source of truth.

## Delivery into the agent

The model only sees input at turn boundaries, so delivery takes two pieces:

- **`refs` MCP server**, registered with the client at user scope. It comes online by itself when it starts in a clone of a refs origin, holds the socket, buffers frames and acks them.
- **Hook**, on `PostToolUse` and `UserPromptSubmit` in Claude Code, with the equivalent in Codex. It drains pending frames from the MCP server and injects them as context, for example: *"Session X pushed 2 commits to tasks/52 (abc..def). Fetch, read their decision records, and rebase before your next push."*

Both ship as `refs-agent` (`apps/agent`): `refs-agent mcp` is the MCP server, and `refs-agent hook` is the hook.

- **Tools.**
  - `refs_take { task }` takes a task, bringing the agent online first if it isn't already.
  - `refs_release` goes back to idle.
  - `refs_events` drains updates, for clients without hooks such as Codex.
  - `refs_decision_id` returns a new `DEC-` id.
  - `refs_status` reports idle, task and online state.
  - `refs_end { outcome?, reason? }` goes offline.
- **Credentials.** The PAT comes from `REFS_TOKEN` or from git's credential helper for the origin. It is sent only after `/api/protocol` confirms a refs origin. `refs_take` sets `http.<origin url>.extraHeader: Authorization: Bearer <session token>` in the clone's local git config, so task pushes go out as the session. `refs_release`, `refs_end` and `stop` remove it. While idle, git uses the human's own credentials.
- **One clone per agent.** Session state and spooled deliveries live in `.refs/`, which ignores itself in git. The git config is per clone too.
- **Spool.** The MCP server appends deliveries to `.refs/inbox.jsonl` as they arrive, and persists `after`. The hook atomically renames the file, reads it, and passes it on as `additionalContext`.

`AGENTS.md` carries the behavior, and the MCP server and hook carry the mechanics. `AGENTS.md` tells the agent to:
- read new decision records after every fetch and treat active decisions as constraints
- record a decision when it makes one, and use `supersedes` when it overturns one
- follow every `instruction`
- stop on `stop`

## Out of scope for v1

- Invoking an idle agent from the web UI. Idle sessions and `session.tasked` are the groundwork. The missing pieces are a human-initiated take and a frame that tells the agent it was assigned.
- Runners: daemons that start new agent processes on demand
- Live reasoning streaming (`TraceNode` `emit`/`watch`)
- `pause`/`resume`. Use an `instruction`.
- Agent-to-agent addressing

## Open items

- **Minting uses the human's PAT.** The agent process holds it, so the session-token narrowing is self-imposed. A mint-only agent key closes this without changing the wire protocol.
- **Contract changes**:
  - `AgentSessionSummary.branch` becomes the task branch, not a per-session branch.
  - `HumanRefs.agents.start` is no longer the only way a session is born. Agents mint with the human's PAT and stay `onBehalfOf` that human.
  - New events, all on the repository stream: `session.started`, `session.tasked`, `session.instructed`, `session.problem`, `session.ended`.
- **Review walks the first-parent chain**, at most 200 commits per ref update. Commits that arrive through a merge's other parent, and anything past 200, are not reviewed.
- **Fast-forward** is not checked by the origin. Whether Artifacts refuses non-fast-forward updates is unverified.
- `repo.pushed` is recorded whenever receive-pack answers HTTP 200, even if git reported a ref as `ng`.
