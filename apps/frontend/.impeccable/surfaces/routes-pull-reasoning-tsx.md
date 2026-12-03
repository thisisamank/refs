---
version: 1
slug: "routes-pull-reasoning-tsx"
primary_target: "routes/pull-reasoning.tsx"
related_targets: ["routes/pull-layout.tsx","routes/dashboard.tsx","routes/task.tsx","packages/design-system"]
---

# The signed-in app (all working screens)

Mode: Operate. Audience: developers who assign work to coding agents and review it. Task: see who is working, follow why each change was made, steer or branch from a decision, answer approvals, merge. Dense, scannable and calm. The theme follows the system; dark and light are equal.

## Direction contract

THESIS: Work is a line of decisions. Branches are lines, decisions are stations, merges are interchanges, and a pull request opens on its line. It refuses the forge default of a tab row over a flat commit list.

OWN-WORLD: Quiet Line. A calm ink interface that follows Apple's Human Interface Guidelines where they fit the web. Neutral surfaces; cards on soft shadow rings give each list, table, file and form its structure; hairlines divide rows. Radii are 6, 8, 12 and 16px. Inter for text, Geist Mono for machine text. The one primary button is ink. Blue is a person, amber needs you now, green is merged. The diagram's main line is porcelain, branch lines ochre and sage. Agent work is a hollow ring; a human act is a filled blue circle. The active tab has a 2px ink underline. The header and menus are a translucent material; content is never glass. Loading is a shimmer in the shape of the page.

STORY: The reviewer sees the line of the pull request and the few decisions that need a person, reads each with its reasons and its cost to change, steers or branches, answers the waiting approval, and merges.

FIRST VIEWPORT: Left rail with the workspace switcher and navigation; the reader can hide it. Translucent header with the breadcrumb, the New menu and the account menu. Title, status and meta row, then view tabs. A full-width line diagram of the branch with numbered stations, branch lines splitting at 45°, the merge interchange. Below, one card with the decisions to judge, then each step with its story.

FORM: Quiet Line. The line diagram from the earlier Midnight Transit Diagram direction stays as the one signature; the rest of that direction (signage plates, condensed capitals, tonal panels) is retired.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
