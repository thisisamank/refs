---
name: refs
description: Graphite Line. A Git forge drawn as a midnight transit network, where people and agents share the lines.
colors:
  ground: "#111214"
  rail: "#0d0e10"
  panel: "#17181b"
  raised: "#1e2024"
  sunken: "#0d0e10"
  hover: "#22252a"
  hairline: "#24272c"
  line: "#2e3138"
  ink: "#ecebe7"
  muted: "#9a9ca3"
  faint: "#868991"
  cobalt: "#3b6cf0"
  cobalt-hover: "#4d7cff"
  cobalt-text: "#8aa8ff"
  on-cobalt: "#ffffff"
  amber: "#f0b429"
  amber-text: "#f5c75a"
  green: "#5fb07a"
  red: "#ef5a4f"
  caution: "#c9a35b"
  porcelain: "#d9d7d0"
  ochre: "#c49a4a"
  sage: "#7fa889"
  light-ground: "#f6f5f2"
  light-rail: "#efede8"
  light-panel: "#ffffff"
  light-raised: "#f1f0ec"
  light-sunken: "#ecebe6"
  light-hover: "#e9e8e3"
  light-hairline: "#e3e1db"
  light-line: "#d2d0c9"
  light-ink: "#16171a"
  light-muted: "#565961"
  light-faint: "#6a6d74"
  light-cobalt: "#2f5bf5"
  light-cobalt-hover: "#2448d8"
  light-cobalt-text: "#2448d8"
  light-amber: "#e0a210"
  light-amber-text: "#8a5d00"
  light-green: "#2f8a52"
  light-red: "#c93a30"
  light-caution: "#8f6a1f"
  light-porcelain: "#3a3c42"
  light-ochre: "#a77b2a"
  light-sage: "#4f7d5b"
typography:
  body:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.5
  title:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
  sign:
    fontFamily: "Barlow Condensed, Barlow, ui-sans-serif, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.07em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.65
rounded:
  control: "3px"
  panel: "6px"
  plate: "2px"
  round: "9999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "16px"
  lg: "28px"
  rail: "232px"
  content-max: "1376px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.on-cobalt}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-hover}"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 12px"
  button-ghost:
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    height: "32px"
  input:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "32px"
    padding: "0 10px"
  layer-card:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
    padding: "16px"
  badge:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.muted}"
    typography: "{typography.sign}"
    rounded: "{rounded.plate}"
    height: "20px"
    padding: "0 6px"
  avatar-human:
    backgroundColor: "{colors.cobalt}"
    textColor: "{colors.on-cobalt}"
    rounded: "{rounded.round}"
    size: "24px"
  avatar-agent:
    textColor: "{colors.porcelain}"
    rounded: "{rounded.round}"
    size: "24px"
---

# Design System: refs

## Overview

**Creative North Star: "Midnight Transit Diagram"**

Work in refs is a transit network. A branch is a line. A decision is a station. A merge is an interchange. A pull request opens on its own line, drawn across the full width of the screen. The world is Graphite Line: a neutral graphite ground, tonal panels with no borders, and structure from 1px hairline dividers. Controls look like squared signage plates. Dark is the first theme. The light theme is complete and uses the same roles.

The screen is dense and scannable. A reviewer picks a station, reads the reasoning, steers or branches, answers the approval, and merges. Color is scarce and every color has one job. Almost everything is graphite and porcelain. Cobalt, amber, and green appear only where a person acts, where a person is needed, or where work is merged.

The build matches the contract. One divergence: the logo mark carries an orange dot (`#f6821f`) that is not in the palette.

**Key Characteristics:**
- Dark-first graphite, with a full light theme on the same semantic tokens.
- Tonal panels and hairlines. No card borders, no soft drop shadows on panels.
- Signage type (Barlow Condensed capitals) for row and field labels only.
- Porcelain main line, ochre and sage branch lines, hollow ring for agents, filled cobalt roundel for people.
- One authored motion moment: the line drawing itself.

## Colors

A graphite neutral field, porcelain ink, and four jobs for color. Components read semantic tokens, never raw hex. Dark values are listed first. Light values carry the `light-` prefix in the frontmatter and map to the same role.

### Primary
- **Cobalt** (`{colors.cobalt}`, hover `{colors.cobalt-hover}`, text `{colors.cobalt-text}`): people and primary action. It fills the primary button, the human roundel, the active-tab segment, the focus ring, and links. In light it is `{colors.light-cobalt}` with text `{colors.light-cobalt-text}`.

### Secondary
- **Amber** (`{colors.amber}`, text `{colors.amber-text}`): reserved for what needs you now. It marks a pending approval, the unchecked-assumption count, and the ring on the last station that waits for the reviewer. Light text uses `{colors.light-amber-text}`.
- **Green** (`{colors.green}`): merged and success. It fills the interchange when a pull request is merged.

### Tertiary
- **Porcelain** (`{colors.porcelain}`): the main line, station rings, and agent marks. In light it is `{colors.light-porcelain}`, a dark graphite.
- **Ochre** (`{colors.ochre}`) and **Sage** (`{colors.sage}`): branch line inks. A branch name picks one by hash.
- **Red** (`{colors.red}`): errors, deletions, destructive buttons. **Caution** (`{colors.caution}`): warnings.

### Neutral
- **Ground** (`{colors.ground}`): the page. **Rail** (`{colors.rail}`): the left signage rail, a step darker.
- **Panel** (`{colors.panel}`): a tonal panel, a step lighter than the ground. **Raised** (`{colors.raised}`): popups, active segmented tab, badges. **Sunken** (`{colors.sunken}`): inputs, code, inline chips. **Hover** (`{colors.hover}`): hover fill.
- **Hairline** (`{colors.hairline}`): dividers between rows. **Line** (`{colors.line}`): field outlines and secondary buttons.
- **Ink** (`{colors.ink}`), **Muted** (`{colors.muted}`), **Faint** (`{colors.faint}`): text from strong to quiet.

### Named Rules
**The Colour Jobs Rule.** Cobalt means a person or the primary action. Amber means it needs you now. Green means merged. Do not use a color for decoration.

**The Needs-You Rule.** Amber appears only on items that wait for the reviewer. If amber is on every row, it means nothing.

**The One Cobalt Rule.** A surface has one primary button. Secondary actions are outlined plates.

**The Contrast Rule.** `faint` is the quietest text allowed. Dark: `faint` is about 5.4:1 on ground and about 5.1:1 on panel. `muted` is about 6.4:1 on ground. Light: `faint` is about 4.8:1 on ground and about 5.2:1 on panel. `muted` is about 6.4:1 on ground. Do not set text lighter than `faint`. Use `amber-text`, not `amber`, for amber text in light mode.

## Typography

**Display Font:** Barlow (with ui-sans-serif, system-ui)
**Body Font:** Barlow
**Label Font:** Barlow Condensed 600 (with Barlow)
**Mono Font:** JetBrains Mono (with ui-monospace)

**Character:** Barlow is a calm, slightly squared grotesque, like station signs. Barlow Condensed in capitals is the sign plate. JetBrains Mono carries all code, branch names, hashes, and paths.

### Hierarchy
- **Page title** (Barlow 600, about 30px, tight): the pull request or task title, with the number in muted ink.
- **Title** (Barlow 600, 15px, 1.4): decision and step headings.
- **Body** (Barlow 400, 14px root, 1.5): default text. Long prose uses 1.65 and a 76ch maximum (`.markdown`).
- **Control** (Barlow 500, 13px): buttons, tabs, fields, table cells, breadcrumbs.
- **Sign** (Barlow Condensed 600, 11px, 0.07em, uppercase): row and field labels such as WHY, NOT TAKEN, TOUCHES, SETTINGS, table heads, and status badges.
- **Code** (JetBrains Mono, 0.8rem to 12px, 1.65): diffs, paths, branch names, commit hashes. Numbers use tabular figures.

### Named Rules
**The Sign Plate Rule.** Tracked capitals are for the label of a row, a field, a group, or a status. They sit beside or above data they name. Never put them above a heading as a kicker or eyebrow.

**The Mono For Machines Rule.** Anything a machine wrote or reads (path, ref, hash, agent handle) is set in JetBrains Mono.

## Layout

A fixed left signage rail (232px) holds the workspace switcher and navigation. It collapses into a drawer below the `md` breakpoint. The main column is at most 1376px wide with 28px vertical and 32px horizontal padding on large screens (16px on small). Marketing and simple shells cap at 1280px. The header is sticky with a hairline under it.

On a pull request screen the order is: breadcrumb, view tabs, title, status and meta row, the line diagram, then the selected station with its decision rows. A right column holds the pending approval and online agents. Spacing runs on a 4px base. Common steps are 6, 8, 12, 16, and 28px. Panels stack with a 12 to 16px gap.

On narrow screens tab rows scroll horizontally and fade at the clipped edge. Small icon-only controls keep a 40px touch target through a hidden hit area.

## Elevation & Depth

Depth is tonal. Ground, panel, raised, and sunken are the four steps. Panels have no border. Rows inside a panel divide with a 1px inset hairline. Outlines on fields and secondary buttons are 1px inset shadows in `line`.

Only floating layers carry a shadow: popups use a 1px line ring plus a soft drop (`0 12px 32px -8px rgb(0 0 0 / 0.45)`). The sticky header uses a faint blur over 90% ground.

**The Tonal Depth Rule.** Raise a surface by one tonal step, not with a shadow or a border. Shadows belong to popups and menus only.

## Shapes

Shapes are square signage plates. Controls, inputs, and chips have a 3px radius. Panels have a 6px radius. Badges and segmented tabs have a 2px radius. Roundels, rings, and station dots are full circles. Nothing else is pill-shaped. Line geometry is strict: branch lines split from the main line at 45° and end in a vertical bar, line strokes are 3px with round caps.

## Components

All components come from `@refs/design-system` on Base UI. Every one reads semantic tokens.

### Buttons
- **Shape:** 3px radius, heights 28 / 32 / 40px (sm / base / lg), text 13px (15px at lg).
- **Primary:** cobalt fill, white text. Hover goes to `cobalt-hover`. One per surface.
- **Secondary:** transparent with a 1px `line` inset outline, ink text, hover fill `hover`. This is the default.
- **Ghost:** muted text, hover fill and ink text. **Destructive:** red fill. **Secondary-destructive:** red text with a red outline.
- **Press:** scale 0.96 on `:active`. Disabled is 45% opacity.

### Inputs / Fields
- **Style:** sunken fill, 1px `line` inset outline, 3px radius, 32px high (44px large).
- **Focus:** outline goes to `cobalt-hover` plus a 2px cobalt underline at the bottom edge.
- **Error:** outline turns red, with a red message below. Labels are 13px medium ink. Help text is 12px muted.

### Navigation
- **Tabs (underline):** muted text, ink when active. The active tab has a 2px cobalt line segment under it that ends in a 6px station dot. A hairline runs under the row. Counts are 12px faint tabular figures.
- **Tabs (segmented):** sunken track, active tab on raised with a 1px line ring, 2px radius.
- **Breadcrumbs:** 13px, muted links, current page in ink.
- **Rail rows:** icon and label, hover fill, no press scale.

### Layer card
A panel one step above ground, 6px radius, no border. The header row (`Secondary`) is 13px medium muted with a hairline under it. The body (`Primary`) has 16px padding.

### Badge
A 20px plate, 2px radius, in Sign type with an optional 6px ink dot. Status uses tint backgrounds: green for merged, amber for needs you, red for closed or failed.

### Line diagram (signature)
A full-width panel with the pull request line. The main line is porcelain. Stations are hollow rings (r 6, panel fill, porcelain stroke 2px, 3.5px when selected) with a number beneath. The selected station gets a 55% porcelain halo. A station the reviewer steered carries a small cobalt dot above it. A last station that waits for the reviewer carries an amber ring. Branches split at 45° in ochre or sage, end in a bar, and label in muted text. The end interchange is a larger ring: panel fill when open, green fill when merged, faint ring when closed.

### Line badge
A branch name as a 14px segment in its line ink ending in a hollow dot, then the name in mono. The base branch is porcelain. Other branches pick ochre or sage by hash.

### Avatars
- **Person:** a filled cobalt roundel with white initials. Every human act uses it.
- **Agent:** a hollow ring in porcelain with porcelain initials. In prose, an agent mention is a mono chip with a small hollow ring. A ring in `faint` means the agent is offline.
- Sizes: 20, 24, 32, 44px.

### Decision row
A sunken-step panel with the decision as a 15px semibold heading and a Steer button at the right. Below a hairline, label rows use Sign labels (WHY, NOT TAKEN, TOUCHES) in a narrow left column and content on the right. Paths are mono chips on sunken.

### Popups, menus, dialogs
Raised fill, 6px radius, line ring plus soft drop. Items have a 3px radius and a `hover` highlight. Select items show a cobalt-text check.

## Do's and Don'ts

### Do:
- **Do** use cobalt for people and the one primary action, amber for needs-you-now, and green for merged.
- **Do** mark a human act with a filled cobalt roundel and agent work with a hollow porcelain ring.
- **Do** build depth from tonal steps and 1px hairlines. Use 3px radius on controls and 6px on panels.
- **Do** set Sign labels for row and field names only, and set machine text in JetBrains Mono.
- **Do** read semantic tokens so dark and light stay in step. Check text against the contrast values above.
- **Do** keep motion small and fast. Respect `prefers-reduced-motion`.

### Don't:
- **Don't** give a human the hollow ring, or an agent the cobalt fill.
- **Don't** add borders around panels or soft drop shadows to panels.
- **Don't** use amber, green, or cobalt as decoration.
- **Don't** put Sign capitals above a heading as a kicker or eyebrow.
- **Don't** replace the line diagram with a tab row over a flat commit list.
- **Don't** use raw hex in components. Do not scale frequent controls (menu items, tabs, rail rows, checkboxes) on press.

## Motion

- **Press:** `.pressable` scales to 0.96 on `:active`, 150ms, ease-out `cubic-bezier(0.23, 1, 0.32, 1)`. Frequent controls stay still.
- **Popups:** start at opacity 0 and scale 0.96, from the trigger origin, 180ms ease-out. They leave in 120ms at scale 0.98. Tooltips use 125ms and 0.97. Modals and dialogs stay centred: 220ms in, 150ms out, from 0.96.
- **Line draw:** the one authored moment. The line stroke draws itself in 700ms ease-out when a pull request opens, branches 250ms later. Stations then appear with a 260ms scale from 0.6.
- **Icon swap:** scale 0.25 to 1, opacity, and 4px blur to 0, in 300ms with `cubic-bezier(0.2, 0, 0, 1)`.
- **Needs pulse:** a 2s amber ring pulse on a waiting item.
- **Arrive and empty states:** replaced content fades in over 200ms. Empty states enter in stages over 350ms.
- **Reduced motion:** press scale, popup scale, icon scale and blur, dialog scale, line draw, station entry, and pulses are removed. Fades remain.
