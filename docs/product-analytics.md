# Product analytics

## First implementation set

The integration targets the PostHog `ref` project, ID `655174`, in US Cloud.
The project token is a public ingestion token, not a personal API key.
The source configuration disables collection in local development.
The `npm run deploy` command enables collection on the production Worker through a variable override.
Deploy only after review. Keep collection disabled in test environments.
Running `wrangler deploy` without the override disables collection again.

## Account events

| Event | Trigger | Allowed event properties |
| --- | --- | --- |
| `account.signed_up` | Account creation succeeds | `entry_path`: `waitlist` or `admin` |
| `account.approved` | Account activation succeeds | `approval_path`: `waitlist` or `admin` |
| `account.signed_in` | An active account receives a login session | None |

All events use `human:<immutable user ID>` as their distinct ID.
Common properties are `schema_version`, `subject_kind`, `is_user_activity`, and `$geoip_disable`.
The subject is the account holder. Approval is not activity by that person.
Admin signup includes automatic approval and login. Separate admin signups from external pilot cohorts.
Invited accounts are not covered in this set. Do not treat these events as complete onboarding coverage.

Use signup, approval, and login as separate steps. Approval delay is not user abandonment.
Login is not product activation. Activation requires a completed human-reviewed agent work cycle.

## Delivery and privacy

The Worker sends events through the PostHog capture API using `waitUntil`.
Delivery has a five-second timeout. Failures produce a fixed warning without payloads or error details.
Delivery is best-effort, without retries or an outbox. Analytics is not an audit log.
Each capture has a UUID and a timestamp. Separate business calls remain separate events.

Only the listed properties leave the backend. Inputs, emails, handles, passwords, tokens, and IP addresses do not.
Raw URLs, repository content, and reasoning do not leave the backend.
Replay, browser tracking, and automatic exception capture are not enabled by this set.

## Repository adoption events

| Event | Trigger | Entry path |
| --- | --- | --- |
| `repo.created` | Storage creation and the domain event write succeed | `new_project` |
| `repo.imported` | Storage import and the domain event write succeed | `import` |
| `repo.forked` | Storage fork and the domain event write succeed | `fork` |
| `repo.provision_failed` | Provisioning returns a name conflict or storage failure | The attempted path |

Repository events include immutable namespace and repository IDs, where available.
They include `namespace_kind`, `visibility`, `actor_kind`, `subject_kind`, `auth_method`, and `is_user_activity`.
Failures omit the repository ID and include `failure_reason`: `conflict` or `storage_unavailable`.
Imports include `import_provider`: `github`, `gitlab`, `bitbucket`, or `other`.
Provider classification never exports the source hostname, URL, owner, or repository name.
Self-hosted providers use `other`. Validation and permission failures are not provisioning attempts in this set.

Human actors retain their `human:<immutable user ID>` identity.
Agent actors use `agent:<session ID>`, with `owner_id` linking to their human owner.
Agent events set `is_user_activity` and `$process_person_profile` to `false`.
Do not count agent activity as human engagement. Agent identity is session-level, not a persistent agent identity.

A personal namespace does not prove solo use. An organization namespace does not prove team adoption.
Namespace IDs permit later correlation with work-cycle events. PostHog group creation remains a later step.
No event in this set proves that GitHub was replaced, that review happened, or that the user returned.

## Live testing after deployment

1. Sign in to an approved account on `https://useref.dev`.
2. Create a real repository, or import a public GitHub repository.
3. Check the PostHog `ref` project's live events for the corresponding account and repository events.
4. Confirm `entry_path`, `namespace_id`, and `repo_id` match the intended workflow.
5. Confirm payloads omit private inputs and source URLs.

Use a test account when possible. Mark its identity for exclusion from pilot metrics.
Do not create test repositories or accounts automatically in production.

## Next implementation sets

1. Add safe browser navigation and anonymous attribution, after deciding consent and retention rules.
2. Track new-project and imported-project paths separately, including invitation-based onboarding.
3. Track agent connections, tasks, accepted pushes, human review, and work-cycle outcomes.
4. Add cohort definitions, activation funnels, and repeated-work dashboards.
5. Add application errors and restricted replay after privacy review.

Measure solo developers and small teams separately. Exclude internal, demo, and assisted work when testing unassisted adoption.
An import does not prove migration. Repeated real work in refs provides stronger evidence.

## References

- [PostHog capture API](https://posthog.com/docs/api/capture)
- [Cloudflare Worker delivery](https://posthog.com/docs/libraries/cloudflare-workers)
