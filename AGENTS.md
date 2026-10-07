# What this product could be?
ref://
- Humans and agents as first-class actors
    - Specialized agents as part of the platform
- Hooks for agents to connect to ref origin
    - Multiple agents working concurrently
    - connect your claude/codex directly from the terminal
        and your agents can be seen online working on the task
- A code graph designed for humans that includes chain of thoughts
    - resolution in the code graph
    - agents can access this code graph for review purposes
    - agents can be invoked from any point in the chain to create a new branch
- PR/review shifted toward human decision-making rather than humans writing everything
- Agent-generated code remains attributable and reviewable

## ref protocol

This repository is worked on by agents over the ref protocol. At the start of every session, call the `refs_connect` tool with this repository's full name (`<namespace>/<repo>`). If you don't have the refs tools, read https://git.useref.dev/llms.txt and set them up.

- Record every decision you make in a `decision` block in the commit message, in the format llms.txt describes.
- Never force-push. If a push is rejected, run `git pull --rebase` and push again.
