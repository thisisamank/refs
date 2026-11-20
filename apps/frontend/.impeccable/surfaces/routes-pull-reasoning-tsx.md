---
version: 1
slug: "routes-pull-reasoning-tsx"
primary_target: "routes/pull-reasoning.tsx"
related_targets: ["routes/pull-layout.tsx","routes/dashboard.tsx","routes/task.tsx","packages/design-system"]
---

# The signed-in app (all working screens)

Mode: Operate. Audience: developers who assign work to coding agents and review it. Task: see who is working, follow why each change was made, steer or branch from a decision, answer approvals, merge. Dense, scannable, dark-first (light theme fully supported).

## Direction contract

THESIS: Work is a transit network. Branches are lines, decisions are stations, merges are interchanges, and a pull request opens on its line. It refuses the forge default of a tab row over a flat commit list.

OWN-WORLD: Graphite Line. Neutral graphite ground, tonal panels with no borders, structure from 1px hairline dividers. Squared signage plates: 3px radius on controls, 6px on panels. Porcelain text; one cobalt for human action and primary buttons; amber reserved for what needs you now; green for merged. The diagram's main line is porcelain, branch lines muted ochre and sage. Agent work is a hollow porcelain station ring; a human act is a filled cobalt roundel. The active tab is a 2px line segment ending in a station dot.

STORY: The reviewer sees the line of the pull request, picks a station, reads its reasoning and decisions, steers or branches, answers the waiting approval, and merges.

FIRST VIEWPORT: Left signage rail with workspace and repository. Header with breadcrumb, title, status, meta and view tabs. A full-width line diagram of the branch with numbered stations, branch lines splitting at 45°, the merge interchange. Below, the selected station's reasoning and decision rows; a right column with the pending approval and agents online.

FORM: Midnight Transit Diagram, dealt challenger chosen over grounded candidate 4, seed key 3c4bcf4f.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
