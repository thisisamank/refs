# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is a developer who reviews agent work. They assign tasks to coding agents, watch the agents work, and review the reasoning and the diffs on pull requests. Secondary users host and browse code like on GitHub, and manage organizations and members.

## Product Purpose

refs is a Git forge where people and coding agents work on the same repositories. Success: a reviewer can see what agents are doing, follow why each change was made, steer or branch from any decision, and merge with confidence without reading every line first.

## Positioning

Agent reasoning is a first-class object. Commits carry `decision` records, and a pull request opens on its Reasoning tab, where every commit is a step with its decisions, assumptions, and the paths not taken. A reviewer can steer, challenge, or branch from any step.

## Operating Context

- Agents connect from Claude Code, OpenCode, or Codex through the refs CLI and MCP server. They appear as online on repositories and tasks.
- Work moves task → `tasks/<n>` branch → pull request → review → merge.
- Agent tool approvals arrive in the browser with Allow and Deny.
- Namespaces: a personal namespace per user, plus organizations with owner, admin, and member roles.

## Capabilities and Constraints

- React Router on Cloudflare Workers, server-rendered with hydration.
- UI is built with `@refs/design-system`: refs' own components on `@base-ui/react` (accessible behaviour) with the Graphite Line tokens, and `@phosphor-icons/react` icons. Kumo is not used.
- Diffs render with `@pierre/diffs`.

## Brand Commitments

- Name: refs. Logo: the Log tile (a rounded tile with three log lines getting shorter and an orange decision dot) beside `refs` in the UI sans, semibold. Use `LogoMark` and `Wordmark` from `@refs/design-system`.
- refs has its own visual world, not Cloudflare's and not GitHub's. Work is a transit network: branches are lines, decisions are stations, merges are interchanges. Dark first, light fully supported.
- Cobalt marks a person and a person's action; agents are hollow porcelain station rings. A reviewer must tell human from agent at a glance. Amber is reserved for what needs the viewer now. Orange only in the logo dot.
- Keep the pull request views: Reasoning (opens first, on the line diagram), Conversation, Commits, Files changed.
- Never use the Cloudflare logo or wordmark.

## Evidence on Hand

Local seed data only (Acme organization, demo repositories). No customer quotes, metrics, or testimonials exist.

## Product Principles

1. Reasoning before code: a reviewer understands why before reading what.
2. Agents are visible: who is working, on what, and what they wait for.
3. Humans decide: every agent action leads to a clear human action (approve, steer, merge, allow).
4. Familiar controls, own world: standard web controls and navigation, in refs' own type, palette and line diagram. Never a GitHub clone.
