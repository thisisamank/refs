# Product analytics

## First implementation set

The integration targets the PostHog `ref` project, ID `655174`, in US Cloud.
The project token is a public ingestion token, not a personal API key.
Collection remains disabled until review. Set `POSTHOG_ENABLED` to `true` only in the intended deployment.
Keep collection disabled in local development and test environments.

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
