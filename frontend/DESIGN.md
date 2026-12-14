---
name: OnoGitTree
description: Warm, compact desktop surfaces for multi-repository Git work.
colors:
  dark-canvas: "#211f1d"
  dark-surface: "#282624"
  dark-elevated: "#302e2c"
  dark-hover: "#383532"
  dark-border: "#47423d"
  dark-control-border: "#918a82"
  dark-text: "#f2ede4"
  dark-muted: "#bcb4a9"
  dark-contrast-ink: "#fff9ef"
  dark-accent: "#8cc6ef"
  dark-on-accent: "#19232b"
  dark-accent-soft: "#293f50"
  dark-added: "#88d5ac"
  dark-added-bg: "#213a2e"
  dark-modified: "#edc483"
  dark-modified-bg: "#413524"
  dark-deleted: "#f1a4a9"
  dark-deleted-bg: "#472e33"
  carbon-dark-canvas: "#21201f"
  carbon-dark-surface: "#292827"
  carbon-dark-elevated: "#323130"
  carbon-dark-hover: "#393735"
  carbon-dark-border: "#494643"
  warm-sand-dark-canvas: "#29231e"
  warm-sand-dark-surface: "#312a24"
  warm-sand-dark-elevated: "#3a322a"
  warm-sand-dark-hover: "#413830"
  warm-sand-dark-border: "#50453a"
  slate-dark-canvas: "#232429"
  slate-dark-surface: "#2a2c32"
  slate-dark-elevated: "#32353c"
  slate-dark-hover: "#393c43"
  slate-dark-border: "#484951"
  light-canvas: "#f6f1e8"
  light-surface: "#fbf7ef"
  light-elevated: "#eee7dc"
  light-hover: "#e8e0d4"
  light-border: "#d5cabd"
  light-control-border: "#83776d"
  light-text: "#292d33"
  light-muted: "#524b45"
  light-contrast-ink: "#1b1917"
  light-accent: "#195680"
  light-on-accent: "#fff9ef"
  light-accent-soft: "#d9e8f1"
  light-added: "#216246"
  light-added-bg: "#dfeee3"
  light-modified: "#6c470f"
  light-modified-bg: "#f3e8d1"
  light-deleted: "#862e41"
  light-deleted-bg: "#f4e0e2"
  carbon-light-canvas: "#f4f0ea"
  carbon-light-surface: "#faf7f2"
  carbon-light-elevated: "#ebe6df"
  carbon-light-hover: "#e4ded7"
  carbon-light-border: "#d3cbc3"
  warm-sand-light-canvas: "#f4edde"
  warm-sand-light-surface: "#faf4e9"
  warm-sand-light-elevated: "#ede2cf"
  warm-sand-light-hover: "#e7dbc7"
  warm-sand-light-border: "#d2c4af"
  slate-light-canvas: "#f1efe9"
  slate-light-surface: "#f8f6f1"
  slate-light-elevated: "#e9e6e0"
  slate-light-hover: "#e2dfd9"
  slate-light-border: "#cfcbc4"
typography:
  title:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.25
  section:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.4
  row:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.5
  code:
    fontFamily: "Liberation Mono, JetBrains Mono, Fira Code, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  control: "4px"
  overlay: "8px"
  pill: "999px"
spacing:
  hairline: "1px"
  inset: "4px"
  gap: "8px"
  gutter: "12px"
  panel: "16px"
  section: "24px"
  row-height: "28px"
  toolbar-height: "36px"
  rail-width: "40px"
---

# Design

## Overview

**Operate.** The Multi-Repo Command Center is a compact desktop workspace. Warm Dark is the daily driver, with a deep warm charcoal canvas, elevated slate surfaces, hairline borders, and off-white ink. Warm Light is the high-focus review mode, with warm alabaster surfaces, crisp dark slate ink, and clearly marked diff changes. This is the target design for the redesign. [PRODUCT.md](./PRODUCT.md)

History opens in the wide canvas with the activity rail and right-docked repository sidebar. The repository pill is the recurring visual cue. It gives each repository a stable, labeled identity across timelines, pull requests, and open files so users can follow a change across views.

## Colors

Resolve every color by semantic role after applying the mode and preset. The unprefixed preset in the token table is **Ocean**, the default.

| Preset | ID | Surface character |
| --- | --- | --- |
| Ocean | `ocean` | Warm charcoal and slate in dark mode, alabaster in light mode |
| Carbon | `carbon` | Restrained graphite in dark mode, pale stone in light mode |
| Warm Sand | `warm-sand` | Warm umber in dark mode, sand-colored paper in light mode |
| Slate | `slate` | Cool slate in dark mode, soft gray paper in light mode |

Each alternate preset supplies five overrides for its mode. Apply its `canvas`, `surface`, `elevated`, `hover`, and `border` tokens and inherit the remaining Ocean roles for that mode. Preset cards show a labeled light orb and dark orb using the corresponding canvas and accent.

- **Ocean Blue.** Use `accent` for primary actions, links, and focus rings, and `on-accent` for text on solid accent fills. Use `accent-soft` for selected rows and tabs, with normal text and a visible selection cue.
- **Neutral.** Use `text` for content and `muted` for metadata. Use `border` for decorative separators and `control-border` where the control outline is needed to identify the control.
- **Git.** Emerald `added` covers added and untracked files, amber `modified` covers changes, and crimson `deleted` covers deleted files and conflicts. Use the matching `-bg` token for diff highlights. Label conflicts explicitly and keep `+` and `-` markers visible. Renamed files use the modified role and a rename marker.
- **Review.** Use added for passing checks, modified for pending checks, and deleted for failures. Use muted for drafts and skipped checks. Review decisions, viewed state, and thread state always carry a text label or a labeled control.
- **Repository identity.** Derive the pill hue deterministically from repository identity. Render its repository name in the normal text role on a neutral or softly tinted fill so the label identifies the repository at every hue.

### Contrast

Default to `contrastPercent = 100`. Clamp the slider to 100-125 and set `--contrast-scale` to `contrastPercent / 100`. Let `t = (--contrast-scale - 1) × 100%`. For `text` and `muted`, resolve the final color as `color-mix(in srgb, <contrast-ink> t, <base-foreground>)`, where both inputs come from the active mode. This preserves base colors at 100 and mixes 25% toward brighter warm ink in dark mode or deeper ink in light mode at 125. Surfaces, accents, and status colors remain stable.

Keep text at 4.5:1 or higher against its actual fill, including selected rows and semantic diffs. Keep focus rings and required control outlines at 3:1 or higher against adjacent surfaces. Check syntax highlighting against both the code canvas and diff fills.

## Typography

Use `Inter Variable` (fallback `Inter, system-ui, sans-serif`) for navigation, controls, and prose. Use `Liberation Mono` (fallback `'JetBrains Mono', 'Fira Code', monospace`) for code, diffs, line numbers, and commit hashes. Font families and sizes are configurable independently. The `row` and `code` sizes are the default UI and monospace bases. Scale the remaining UI text roles proportionally to the chosen UI size and let rows grow to fit.

## Layout

Use 4 px as the base spacing increment. Use the gap token within control groups, gutters for aligning lists and tab content, and panel or section spacing between groups. Row and toolbar heights are default minimums. Preserve keyboard focus and text legibility as font sizes increase.

Keep the workspace toolbar and one row of main tabs above the work. Dock the activity rail beside the primary sidebar and move them together when the sidebar changes sides. Keep History, PR detail, and code views in the wide canvas. Resize the sidebar and commit inspector with drag handles that reset on double-click. Keep each collapsible with a keyboard-accessible toggle, and collapse secondary panes to make room for diffs and code at narrower window widths.

## Elevation & Depth

Use canvas for the work area, surface for the sidebar and toolbar, and elevated for floating overlays. Separate resting panes with one-pixel borders. Reserve shadows for floating menus, popovers, and dialogs.

## Shapes

Use the control radius on buttons, inputs, and selected rows, the overlay radius on popovers and dialogs, and the pill radius on compact repository and ref labels.

## Components

- **Shell and tabs.** The activity rail exposes Source Control, Pull Requests, Code Explorer, and Settings / Diagnostics. Icon-only buttons have accessible names and tooltips. Main canvas tabs show a clear active state and expose close controls on keyboard focus. The toolbar keeps workspace switching, sidebar position, and the Warm Dark / Warm Light toggle within reach.
- **Repository and history rows.** A checkbox changes membership in the selected set. The repository name focuses its graph and offers a return to the previous selection. Keep repo pill, subject, refs, author, and time aligned and preserve the current selection when opening the commit inspector.
- **PR review.** Group review actions by phase. Keep viewed progress and pending comment totals visible beside the review controls. Anchor threads to the relevant diff lines. Use an explicit confirmation for merge.
- **Explorer and reader.** Indent tree levels consistently, keep the repo pill and relative path above the reader, and keep the line number gutter aligned when wrapping. Word Wrap defaults on. Quick Open and in-file find use labeled inputs and standard keyboard navigation.
- **Appearance.** Group preset cards, Contrast, UI and Monospace font controls, Word Wrap, and Sidebar Position. Show preset selection with a checkmark and label. Apply appearance preferences before first paint to keep the chosen theme visible on startup.
- **Interaction states.** Give hover, selected, focus, disabled, loading, empty, and error states distinct treatments. Draw a 2 px accent focus ring with separation from the control fill. Keep the reason or next action near the affected view when results are empty or a request fails. Preserve focus when collapsing panes and when dismissing overlays.

## Do's and Don'ts

- Put filters above the list they scope and use familiar tabs, buttons, checkboxes, and menus.
- Give the widest area to history, diffs, and code. Keep secondary controls compact and reveal them where relevant.
- Avoid pure black or pure white canvases, ornamental panels, and color-only state cues.
