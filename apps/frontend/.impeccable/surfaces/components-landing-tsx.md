---
version: 1
slug: "components-landing-tsx"
primary_target: "components/landing.tsx"
related_targets: ["routes/dashboard.tsx"]
---

# Landing page (signed-out `/`)

Mode: Persuade. Audience: developers who run coding agents and review their work. Action: install the refs CLI (`curl -fsSL https://useref.dev/install | sh`); waitlist second. Must show every feature, a stack section that says refs is built entirely on Cloudflare, and a roadmap. Copy stays minimal: headlines and one short line at most.

## Direction contract

THESIS: The landing page is one refs pull request opened on its Reasoning tab. Every feature is a commit step on one spine. It refuses the centred hero over a row of feature cards.

OWN-WORLD: Kumo as-is. White canvas, Kumo line and hairline borders, blue brand for actions and human steps, green for agent steps, orange only in the `refs://` wordmark. Agent mentions as blue mono chips, short SHAs in mono, Kumo badges.

STORY: The visitor reads a pull request title ("You architect. Agents build."), follows each decision down the spine, tries steer, branch, and approve, scans the full feature list, sees the Cloudflare stack map and the roadmap, and installs the CLI from the merge box.

FIRST VIEWPORT: Nav. Pull request header: Open badge, agent mention, "wants to merge into main", 76px title. Tab row as page nav (Reasoning, Features, Stack, Roadmap with counts). Left: the spine's first step. Right: sticky merge box with install command, MCP URL, waitlist, and "Built entirely on Cloudflare".

FORM: Reasoning-tab spine, candidate 2 of 7 on the ranked list, seed key a50b8a4b. Signature interaction: as each step scrolls into view its dot fills and the merge box check list ticks it off.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
