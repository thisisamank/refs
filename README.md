# refs://

A minimal Git forge you deploy into your own Cloudflare account. One deployment is one organization: members, repositories, tasks, and plain `git` over HTTPS.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/OWNER/refs)

## What you get

- **Repositories** stored in [Cloudflare Artifacts](https://developers.cloudflare.com/artifacts/), public or private
- **Normal Git**: `git clone`, `fetch`, `pull` and `push` over HTTPS with personal access tokens
- **Web UI** for browsing files, branches, tags, commit history and rendered READMEs, built with Cloudflare's Kumo design system
- **Members** with `owner`, `admin` and `member` roles, invited by link
- **Tasks** with comments, an activity timeline, labels, assignees and an optional repository
- **Pull requests** that compare two branches, link to a task, show their commits and diff, and turn merged when their branch lands
- **Forks** of any repository in the organization, and **imports** from any public HTTPS Git URL

Everything runs on Workers, D1 and Artifacts. There are no servers or external services.

## Deploy

1. Click **Deploy to Cloudflare** above. Cloudflare copies this repository to your GitHub or GitLab account, creates the D1 database, applies the migrations and deploys the Worker.
2. Open the Worker URL. The first visit shows the setup page, where you name the organization and create the owner account.
3. Go to **Access tokens**, generate a token and push your first repository.

Your Cloudflare account must have access to Artifacts. Members of your organization never need a Cloudflare account.

### Deploy from the command line

```sh
git clone https://github.com/OWNER/refs && cd refs
npm install
npx wrangler login
npx wrangler deploy
npm run deploy
```

The first `wrangler deploy` creates the D1 database. `npm run deploy` applies the migrations and deploys again. Run `npm run deploy` for every later update.

## Using Git

Every repository has a clone URL of the form `https://<your-worker>/<repo>.git`. When Git asks for credentials, use any username and an access token from **Access tokens** as the password.

```sh
git clone https://refs.example.workers.dev/hello.git
```

To store the token, use your platform's Git credential helper, for example `git config --global credential.helper osxkeychain` on macOS.

Public repositories can be cloned without a token. Pushing always requires one.

## Permissions

| Action | Owner | Admin | Member | Anonymous |
| --- | --- | --- | --- | --- |
| Invite members | Any role | Admin or member | — | — |
| Create, fork and import repositories | ✓ | ✓ | ✓ | — |
| Change repository settings or delete | ✓ | ✓ | Repositories they created | — |
| Push | ✓ | ✓ | ✓ | — |
| Clone and browse private repositories | ✓ | ✓ | ✓ | — |
| Clone and browse public repositories | ✓ | ✓ | ✓ | ✓ |
| Create and manage tasks | ✓ | ✓ | ✓ | — |

## Limits

These come from the underlying platform:

- 32 MB per file and 1 GB per repository ([Artifacts limits](https://developers.cloudflare.com/artifacts/platform/limits/))
- HTTPS only. SSH is not supported.
- Imports must be public HTTPS Git URLs.
- The default branch follows the repository's `HEAD` in Artifacts and cannot be changed from the UI yet.

## Development

```sh
npm install
npm run dev        # applies local D1 migrations and starts the dev server on http://localhost:8787
npm test           # unit tests
npm run typecheck
```

The dev server uses a local D1 database and the real Artifacts service in your account, so log in with `wrangler login` first.

The UI is built with [React Router](https://reactrouter.com/) and Cloudflare's [Kumo](https://kumo-ui.com/) components, rendered on the server and hydrated in the browser.

| Path | Contents |
| --- | --- |
| `workers/main.ts` | Worker entry: Git requests, security headers, React Router |
| `apps/backend/` | `@refs/backend`: accounts, repositories, browsing, tasks and the Git proxy. `contract.ts` holds the types and constants the UI may use |
| `apps/frontend/` | `@refs/frontend`: React Router routes, loaders and actions |
| `packages/design-system/` | `@refs/design-system`: every visual component, built on Kumo |
| `migrations/` | D1 schema |

### Restyling refs

The UI lives in `@refs/design-system`. Its components take plain data, and the frontend wraps them in `DesignSystemProvider` to supply links and navigation. To restyle refs, publish your own package with the same exports and point the frontend at it:

```json
"@refs/design-system": "npm:@your-company/refs-design-system@^1"
```

## How it works

The Worker sits in front of Artifacts. A `git` request arrives with an access token, the Worker checks the token and the repository's permissions in D1, mints a short-lived Artifacts token scoped to that one repository, and streams the request through. Artifacts credentials never leave the Worker.
