---
name: refs
description: The Git forge where coding agents show their reasoning, and you steer every decision.
colors:
  kumo-brand: "oklch(57.72% 0.2324 260)"
  kumo-brand-hover: "oklch(48.8% 0.243 264.376)"
  kumo-success: "oklch(59.6% 0.145 163.225)"
  logo-orange: "#f6821f"
  kumo-canvas: "oklch(98.75% 0 0)"
  kumo-base: "#ffffff"
  kumo-recessed: "oklch(96% 0 0)"
  kumo-tint: "oklch(97% 0 0)"
  kumo-line: "oklch(14.5% 0 0 / 0.1)"
  kumo-hairline: "oklch(93.5% 0 0)"
  kumo-info-tint: "oklch(93.2% 0.032 255.6 / 0.45)"
  text-default: "oklch(21% 0.006 285.885)"
  text-subtle: "oklch(55.6% 0 0)"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Noto Sans, Arial, sans-serif"
    fontSize: "clamp(3.75rem, 7vw, 5.5rem)"
    fontWeight: 600
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Noto Sans, Arial, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Noto Sans, Arial, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  lede:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Noto Sans, Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Noto Sans, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, Noto Sans, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.33
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.625
  wordmark:
    fontFamily: "Kumo sans (inherited)"
    fontSize: "1.25rem"
    fontWeight: 600
    letterSpacing: "-0.04em"
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  frame: "20px"
  gutter-sm: "16px"
  gutter-md: "32px"
  step: "80px"
  section: "112px"
  section-lg: "144px"
  container: "1240px"
components:
  button-primary:
    backgroundColor: "{colors.kumo-brand}"
    textColor: "{colors.kumo-base}"
    rounded: "{rounded.lg}"
    height: "36px"
    padding: "0 12px"
  button-primary-hover:
    backgroundColor: "{colors.kumo-brand-hover}"
  button-secondary:
    backgroundColor: "{colors.kumo-base}"
    textColor: "{colors.text-default}"
    rounded: "{rounded.lg}"
    height: "36px"
    padding: "0 12px"
  button-secondary-hover:
    backgroundColor: "{colors.kumo-tint}"
  command-code:
    backgroundColor: "{colors.kumo-recessed}"
    textColor: "{colors.text-default}"
    typography: "{typography.mono}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
  agent-mention:
    backgroundColor: "{colors.kumo-recessed}"
    textColor: "{colors.text-default}"
    rounded: "{rounded.full}"
    padding: "0 8px"
  frame:
    backgroundColor: "{colors.kumo-base}"
    rounded: "{rounded.xl}"
    padding: "{spacing.frame}"
  beat-human:
    backgroundColor: "{colors.kumo-base}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
  beat-agent:
    backgroundColor: "{colors.kumo-base}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
  beat-update:
    backgroundColor: "{colors.kumo-recessed}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
  tab-count:
    backgroundColor: "{colors.kumo-recessed}"
    rounded: "{rounded.full}"
    padding: "0 8px"
---

# Design System: refs

## Overview

**Creative North Star: "The Pull Request, Read Top to Bottom"**

refs does not have its own visual world. It wears Cloudflare Kumo as-is: Kumo tokens, Kumo components, Phosphor icons, and the shared `@refs/design-system` layer (wordmark, avatar, agent mention chip). The landing page proves the rule. It is one refs pull request on its Reasoning tab, built only from parts the product itself uses.

Depth comes from borders and tonal fill, never from shadow. Color carries meaning, not decoration. Blue is a human or an action. Green is an agent or success. Orange is the logo dot and nothing else. Everything else is neutral: a near-white canvas, white panels, recessed grey fills, and two border weights.

Density is product-grade, not marketing-grade. Panels look like dashboard panels. Copy is headlines plus one short line. Large type and generous section spacing give the landing its scale. Decoration does not. Every Kumo color token is `light-dark()`, so each rule here holds in dark mode without extra work. The values in the frontmatter are the light-mode resolutions.

**Key Characteristics:**
- Kumo tokens and components, used straight.
- Color is role: blue for humans and actions, green for agents and success, orange only in the logo dot.
- Flat: line and hairline borders plus recessed fill, no shadows.
- Mono for machine facts: SHAs, branches, commands, `[refs] Updates`.
- Exponential ease-out motion, every animation guarded by `prefers-reduced-motion`.

## Colors

A neutral Kumo field with two semantic accents and one brand mark.

### Primary
- **Kumo Action Blue** (`kumo-brand`): primary buttons, the active tab underline, focus outlines, the input caret, human spine dots, and human beat-card borders (at 30% alpha). Hover deepens to **Pressed Blue** (`kumo-brand-hover`).

### Secondary
- **Agent Emerald** (`kumo-success`): agent spine dots, agent beat-card borders (at 30% alpha), the agent mention chip's live dot, "online" pulses, the fill-weight check icons, and the success badge for open pull requests.

### Tertiary
- **Logo Orange** (`logo-orange`): the decision dot in the Log tile logo. Nowhere else.

### Neutral
- **Canvas** (`kumo-canvas`): the page background and the translucent sticky bars (at 90% alpha with backdrop blur).
- **Panel White** (`kumo-base`): every frame, card, merge box, and list panel.
- **Recessed Grey** (`kumo-recessed`): code and command blocks, mention chips, tab counts, `[refs] Updates` beats (at 60%), the selected agent row, roadmap header strip (at 50%).
- **Hover Tint** (`kumo-tint`): row and secondary-button hover.
- **Line** (`kumo-line`): the outer border of every panel, the spine rule, the tab-row bottom border, and the gap color of seamed grids.
- **Hairline** (`kumo-hairline`): dividers inside a panel (row separators, panel headers, header and footer borders).
- **Info Tint** (`kumo-info-tint`): text selection and targeted code lines.
- **Ink** (`text-default`) and **Subtle Ink** (`text-subtle`): the two body text tones. Meta, ledes, counts, and icons take Subtle Ink. Links in rendered markdown keep Kumo's link blue.

### Named Rules
**The Role Color Rule.** Blue means a human or an action. Green means an agent or success. A color that does not encode one of those roles stays neutral.

**The One Orange Rule.** Orange appears only in the logo's decision dot. Never use Kumo's orange text-brand token, an orange button, or an orange accent.

**The Two Borders Rule.** Line (`kumo-line`) draws a panel's outside edge. Hairline (`kumo-hairline`) divides its inside. Do not swap them.

## Typography

**Display Font:** Kumo sans (the system UI stack)
**Body Font:** Kumo sans
**Label/Mono Font:** Kumo mono (`ui-monospace` stack)

**Character:** One sans family carries everything, from 88px titles to 12px meta. Scale comes from size, weight 600, and negative tracking that tightens as size grows. Mono marks machine-made facts.

### Hierarchy
- **Display** (600, 3.75rem / 4.5rem at sm / 5.5rem at lg, line-height 0.98, -0.04em, max 16ch, balanced): the pull request title. One per page.
- **Headline** (600, 2.25rem / 3rem at md, line-height 1.25, -0.03em, balanced): section titles. The closing call to action steps up to 3rem / 3.75rem at line-height 1.05 and -0.035em.
- **Title** (600, 1.875rem / 2.25rem at sm, line-height 1.25, -0.025em, balanced): spine step titles.
- **Lede** (400, 1.125rem; 1.25rem for the hero, max 40rem, Subtle Ink): the one short line under a title.
- **Body** (400 or 500, 0.875rem to 1rem): panel content, row names (500), descriptions (Subtle Ink).
- **Label** (400, 0.75rem, Subtle Ink, tabular figures for counts): lane clients, "Demo" tags, counts.
- **Mono** (400, 0.8125rem in commands, 1rem in the large command, 0.75rem for SHAs): SHAs, branches, commands, URLs, `main`, `[refs] Updates`.

### Named Rules
**The Tightening Rule.** Tracking tightens with size: -0.025em at title, -0.03em at headline, -0.04em at display. Body and labels keep normal tracking.

**The Mono Means Machine Rule.** Use mono only for values a machine produced or a person must type exactly: SHAs, branch names, commands, URLs, system senders.

**The Short SHA Rule.** A SHA is seven characters, mono, 0.75rem, Subtle Ink.

## Layout

- **Container:** max 1240px, centered, side padding 16px (32px at md).
- **Rhythm:** sections open with 112px top padding (144px at lg). Spine steps sit 80px apart. Section titles keep 40px below them. Panels pad 20px; panel rows pad 16px by 20px.
- **Reasoning layout:** below lg, the merge box sits above the spine. At lg (1024px), a two-column grid (fluid spine plus a 24rem merge box, 64px gap) puts the merge box on the right, sticky at 128px from the top. The merge box checklist shows only at lg.
- **Sticky chrome:** the header is sticky at the top. The section tab row is sticky directly below it (57px). Both use Canvas at 90% alpha with backdrop blur. Sections set a scroll margin of 112px so anchors land below both bars.
- **Swimlanes:** at md (768px), four equal lanes with a lane header row; beats sit in their lane's column. Below md, beats stack and each beat names its lane inline.
- **Label grids:** list rows use a 1.25rem icon column plus name plus description. At sm the description gets its own column (13rem or 14rem name column); below sm it wraps under the name.
- **Seamed grids:** multi-column cell grids use a 1px gap over a Line background, so the seams are borders.

## Elevation & Depth

The system is flat. No panel, card, or list carries a box-shadow. Kumo's own overlays (menus, dialogs) keep the shadows Kumo gives them. Depth is tonal: Canvas under Panel White, with Recessed Grey for anything set into a panel (code, chips, update beats). Borders define every edge. The only layering is the two sticky bars, which use translucent Canvas and backdrop blur, and the online pulse, a 5px emerald ring that fades out.

### Named Rules
**The Flat Panel Rule.** Panels separate by border and fill, never by shadow.

**The Recess Rule.** Content that is set into a panel, or that the system wrote rather than a person, takes Recessed Grey.

## Shapes

- **Panels:** 12px radius (`rounded.xl`), 1px Line border, `overflow: hidden` so inner hairlines meet the edge cleanly. The closing call-to-action panel steps up to 16px.
- **Inner elements:** 8px radius for buttons, code blocks, beat cards, and selectable rows.
- **Pills:** fully round for the agent mention chip, tab counts, the push-path hops, avatars, the status pill, and spine dots.
- **Spine:** a 1px Line rule runs down the left edge of the step list. Each step hangs a 22px dot on it, ringed 1px in its role color with a 4px Canvas border that cuts the rule.

## Components

### Buttons
Kumo `Button` and `LinkButton`, unmodified.
- **Shape:** gently curved (8px), 36px high with 12px side padding; `lg` is 40px with 16px.
- **Primary:** Kumo Action Blue fill, white text. One per panel at most: the install command copy button.
- **Secondary:** Panel White with a Line ring, Ink text; Hover Tint on hover. Used for the waitlist, MCP copy, Challenge, Deny.
- **Ghost:** no fill, Hover Tint on hover. Used for Sign in and "Reset demo".
- **Focus:** inside `.landing`, a 2px Kumo Action Blue outline at 4px offset on links, buttons, and inputs.

### Chips
- **Agent mention:** a fully round Recessed Grey chip with the agent ID in sans 500 at 0.875em, led by an 8px Agent Emerald dot. The dot turns Subtle Ink when the agent is offline (`data-live="false"`). It names an agent everywhere: steps, lanes, demo rows.
- **Tab count:** a round Recessed Grey pill, 0.75rem, tabular figures.
- **Badges:** Kumo `Badge` variants as the product uses them: `success` for Open and Working, `purple` for Merged, `secondary` for waiting and supersedes, `outline` for labels.

### Cards / Containers
- **Frame:** Panel White, 12px radius, Line border. An optional header row (hairline below, 12px by 20px, a green pull request icon, a medium title, a right-aligned "Demo" label) makes it read as a product panel.
- **Merge box:** a Frame with 20px gaps between groups, split by hairlines: heading, install command, waitlist, MCP command, step checklist.
- **List panel:** a Frame whose rows divide with hairlines, each row an icon, a 500-weight name, and a Subtle Ink line.

### Navigation
- **Header:** sticky, wordmark left, Ghost "Sign in" and Secondary "Join the waitlist" right (the waitlist button hides below sm), hairline bottom.
- **Section tab row:** sticky under the header, horizontally scrollable, Line bottom border. Each tab is 0.875rem Subtle Ink with a count pill. The active tab (`aria-current="location"`) takes Ink, weight 500, and a 2px Kumo Action Blue underline. The active tab follows scroll.

### Command
The install path. A Recessed Grey code block (8px radius, Line border, 12px by 16px, mono 13px, or 16px in the large variant) sits above a full-width copy button. The install command uses the Primary button; other commands use Secondary. The button icon is a terminal, and after copy it swaps to a check and reads "Copied" for 2 seconds. A screen-reader status line announces the copy. Command parts never break inside themselves.

### Reasoning Spine
The landing's signature. An ordered list on a 1px Line rule. Each step: a role-colored dot, an actor line (mention chip plus SHA for an agent, avatar plus name plus verb for a human), a Title, a Lede, and a Frame holding the demo. When a step scrolls into view its dot fills with its role color, and the merge box checklist ticks the matching item (Agent Emerald fill check, scale-in).

### Swimlane Beat Cards
A Frame with one lane per actor and one row per moment, divided by hairlines. Each beat is an 8px card, 10px by 12px, with a 0.75rem meta line over a 0.875rem 500 text line.
- **Human beat:** Panel White, Kumo Action Blue border at 30%.
- **Agent beat:** Panel White, Agent Emerald border at 30%.
- **Update beat (`[refs] Updates`):** dashed Line border, Recessed Grey at 60%, mono meta. The dashed recess marks text the system wrote, not an actor.
When a row enters view it lights. If motion is allowed, unlit beats dim to 45% opacity and drop 4px until their row lights.

### Motion
- **Easing:** exponential ease-out, `cubic-bezier(0.16, 1, 0.3, 1)`, for every landing transition and entrance.
- **Durations:** 400ms for the check tick-in, 500ms for spine dots and beat lighting, 600ms for the decision write-in (clip reveal from the left with a 2px blur that clears).
- **Ambient:** the online pulse, 2s ease-out loop.
- **Guard:** every keyframe animation and the beat dimming live inside `@media (prefers-reduced-motion: no-preference)`. With reduced motion, state still changes; nothing moves.

### Logo
The logo is the Log tile: a 21/24 rounded tile (radius 5.5/24) in ink, with three log lines cut out of it (getting shorter toward the bottom) and an orange decision dot at the end of the last line. `LogoMark` draws it with an SVG mask, so the cut-outs show the surface behind it and the tile reads in light and dark mode. `Wordmark` sets `LogoMark` beside `refs` in the Kumo sans, weight 600, -0.045em, 1.25rem (2.25rem large). The collapsed sidebar shows `LogoMark` alone. The favicon is the same tile in `#111113` with white lines.

## Do's and Don'ts

### Do:
- **Do** use Kumo tokens and components as they ship; add a pattern only when the product itself needs it.
- **Do** color by role: Kumo Action Blue for human steps and primary actions, Agent Emerald for agent steps and success.
- **Do** outline panels with Line and divide their insides with Hairline.
- **Do** set SHAs, branches, commands, and URLs in mono; show SHAs at seven characters.
- **Do** name agents with the agent mention chip, every time.
- **Do** pair every command with a full-width copy button below it.
- **Do** ease with `cubic-bezier(0.16, 1, 0.3, 1)` and put every animation behind `prefers-reduced-motion: no-preference`.

### Don't:
- **Don't** use orange anywhere except the logo dot, including Kumo's orange text-brand token.
- **Don't** use the Cloudflare logo or wordmark.
- **Don't** add box-shadows to panels, cards, or lists; use border and recessed fill.
- **Don't** give `[refs] Updates` the solid card of a human or agent beat; system-written text stays dashed and recessed.
