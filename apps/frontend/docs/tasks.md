# Track work with tasks

A task is a plain tracker item. Use tasks to plan work and to keep a list of bugs and ideas. This document shows you how to create, label, assign and close tasks.

A task has no link to a branch, a pull request or an agent. Agents work on branches and pull requests, not on tasks.

## Before you begin

- Be a member of the namespace that owns the repository.

## Create a task

1. In the header, click **New** > **New task**.
2. Enter a title and a description. The description supports Markdown.
3. In **Repository**, select the repository.
4. Optional: In **Assignee**, select a person, and add labels.
5. Click **Create task**.

Each task gets a number in its repository, for example `acme/webhooks#12`.

## Find tasks

- To see the tasks assigned to you in all repositories, click **Tasks** in the sidebar.
- To see the tasks of one repository, open the repository and click **Tasks**.
- The overview page lists your open assigned tasks.

## Change a task

On the task page, you can do these things:

- Edit the title and the description.
- Add a comment. The page updates live when a person comments.
- Add or remove labels with **Edit labels**.
- Add or remove assignees.
- Move the task to a different repository with **Transfer to repository**. The old address continues to work.

Each change shows in the activity timeline of the task.

## Manage labels

Labels belong to a namespace. To create, rename, recolor or delete labels, click **Labels** in the sidebar. You can also create a label from the label list on a task.

## Close a task

To close a task, click **Close task**. To close it with a comment, write the comment first and click **Close with comment**. To open it again, click **Reopen task**.

A merge does not close a task. Words such as `Closes #12` in a commit message do nothing. A person closes each task.

## What's next

- [Review a pull request](/docs/pull-requests).
- [Organizations and members](/docs/organizations).
