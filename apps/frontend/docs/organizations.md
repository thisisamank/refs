# Organizations and members

An organization is a namespace that a team shares. This document shows you how to create an organization, invite people, and set roles.

## Create an organization

1. In the header, click **New** > **New organization**.
2. In **Organization name**, enter the name for its URL. The name comes from the same list as usernames, so it must not be in use.
3. Optional: In **Display name**, enter the name to show in the header.
4. Click **Create organization**. You become its owner.

## Switch between namespaces

The first breadcrumb in the header shows the current namespace. Click it to switch between your personal namespace and your organizations. A new repository or fork goes to the owner that you select in its form.

## Invite a person

Owners and admins can invite people.

1. Switch to the organization.
2. In the sidebar, under **Settings**, click **Members**.
3. In **Email or username**, enter the email or username of the person.
4. In **Role**, select a role.
5. Click **Send invitation**.

refs sends the invitation link by email. The link also shows on the page until the person joins. A person who has an account joins when they sign in from the link. A person without an account signs up first.

## Roles

| Role | What the role adds |
| --- | --- |
| `member` | Create repositories, push, and manage tasks and pull requests. |
| `admin` | Change the settings of each repository, and invite members and admins. |
| `owner` | Invite people with any role. |

For the full table, see [Permissions and limits](/docs/permissions-and-limits).

## Share CI secrets

To give each repository in the organization the same CI secret, add it on **CI secrets** in the sidebar. For more information, see [Run CI](/docs/ci#add-secrets).

## What's next

- [Permissions and limits](/docs/permissions-and-limits).
