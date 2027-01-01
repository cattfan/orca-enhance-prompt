---
name: Enhance Prompt
description: Flat monochrome Orca sidebar panel for rewriting agent prompts with grounded project context
colors:
  background: "oklch(1 0 0)"
  foreground: "oklch(0.145 0 0)"
  primary: "oklch(0.205 0 0)"
  primary-foreground: "oklch(0.985 0 0)"
  card: "oklch(1 0 0)"
  muted: "oklch(0.97 0 0)"
  muted-foreground: "oklch(0.556 0 0)"
  border: "oklch(0.922 0 0)"
  dark-background: "oklch(0.165 0 0)"
  dark-card: "oklch(0.205 0 0)"
  dark-foreground: "oklch(0.985 0 0)"
  dark-muted: "oklch(0.269 0 0)"
  dark-muted-foreground: "oklch(0.708 0 0)"
  destructive: "oklch(0.577 0.245 27.325)"
  success: "oklch(0.696 0.17 162.48)"
  warning: "oklch(0.795 0.184 86.047)"
  info: "oklch(0.606 0.25 292.717)"
typography:
  body:
    fontFamily: 'ui-sans-serif, system-ui, "Segoe UI", sans-serif'
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: 'ui-sans-serif, system-ui, "Segoe UI", sans-serif'
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.45
  label:
    fontFamily: 'ui-sans-serif, system-ui, "Segoe UI", sans-serif'
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.45
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.45
rounded:
  sm: "2.5px"
  md: "4.5px"
  lg: "6.5px"
  xl: "10.5px"
  full: "9999px"
spacing:
  xs: "3.25px"
  sm: "6.5px"
  md: "8.125px"
  lg: "13px"
components:
  composer:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "6.5px"
  pill-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.full}"
    padding: "1.625px 6.5px"
  pill-idle:
    backgroundColor: "{colors.card}"
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.full}"
    padding: "1.625px 6.5px"
---

# Design System: Enhance Prompt

## Overview

**Creative North Star: "The Precision Workbench"**

Enhance Prompt is an **Operate-mode** desktop sidebar panel embedded inside Orca's right sidebar, which is narrow: `219px` on the owner's machine, `380px` in every picture of the panel (see Layout). It stays visually calm and native beside active code editors and AI agent terminals: flat neutral monochrome surfaces, crisp 1px borders, high-contrast neutral actions, and zero decorative gradients or brand accent noise.

**Key Characteristics:**
- Inherits every surface and border token from Orca via `--orca-*` CSS custom properties with flat OKLCH fallbacks in `web/src/index.css`.
- Flat colours only: no gradients anywhere in UI, logo, or documentation captures.
- Legible at compact desktop density: the root is `13px`, functional UI text is `12px` (`--text-xs`) or larger, and compact secondary labels are `11px`, the floor: nothing is drawn smaller (see Typography).
- Inline disclosure and drawers replace modal overlays where sidebar width is constrained.

## Colors

| Role | Light | Dark | Source Token |
| --- | --- | --- | --- |
| Background | `oklch(1 0 0)` | `oklch(0.165 0 0)` | `--orca-background` / `--background` |
| Surface / Card | `oklch(1 0 0)` | `oklch(0.205 0 0)` | `--orca-card` / `--card` |
| Muted Surface | `oklch(0.97 0 0)` | `oklch(0.269 0 0)` | `--orca-muted` / `--muted` |
| Foreground | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | `--orca-foreground` / `--foreground` |
| Muted Text | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` | `--orca-muted-foreground` / `--muted-foreground` |
| Primary Action | `oklch(0.205 0 0)` | `oklch(0.922 0 0)` | `--primary` (neutral ink, never chromatic accent) |
| Border | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` | `--orca-border` / `--border` |
| Destructive | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` | `--orca-destructive` / `--destructive` (Orca's own red: delete, clear, an armed "press again") |

The values are the fallbacks of `web/src/index.css`, which a plain browser (`npm run web:dev`) computes; inside Orca the `--orca-*` tokens of the active theme take their place. `--primary`, `--primary-foreground` and `--ring` are fixed neutrals and do not follow Orca.

### Status colours: the three accepted exceptions

Everything above is neutral, or Orca's own token. Three status colours are the accepted exceptions to "neutral monochrome colours from Orca's tokens": they are flat, each carries one meaning, and each reaches the panel as a pair of tokens declared in `web/src/index.css`, whose values come from Tailwind's palette (`index.css` reads no `--orca-*` token for them, so they are the same in every Orca theme).

| Meaning | Tokens | Base token (both themes) | Foreground token, light / dark | Where it is drawn |
| --- | --- | --- | --- | --- |
| Green: "done" | `--success`, `--success-foreground` | emerald-500, `oklch(0.696 0.17 162.48)` | emerald-900, `oklch(0.378 0.077 168.94)` / emerald-400, `oklch(0.765 0.177 163.223)` | `Badge variant="success-light"`, the result card's "Done" badge with the run's time: `border-success/15 bg-success/10 text-success-foreground`, in dark `border-success/25 bg-success/15 text-success` |
| Yellow: a warning | `--warning`, `--warning-foreground` | yellow-500, `oklch(0.795 0.184 86.047)` | yellow-900, `oklch(0.421 0.095 57.708)` / yellow-400, `oklch(0.852 0.199 91.936)` | `Alert variant="warning"` (`border-warning/30 bg-warning/4`, its icon `text-warning`) and a line of warning text (`text-warning-foreground`) |
| Violet: a badge | `--info`, `--info-foreground` | violet-500, `oklch(0.606 0.25 292.717)` | violet-900, `oklch(0.38 0.189 293.745)` / violet-400, `oklch(0.702 0.183 293.541)` | The `info`, `info-light` and `info-outline` variants of `Badge`, and `Alert variant="info"` (`web/src/components/reui/`); no screen draws one today |

- A component takes a status colour through its token class (`bg-success/10`, `text-warning-foreground`, `border-info/15`), never through a palette class.
- Any other colour of Tailwind's palette, as a class (`text-emerald-600`, `bg-sky-500`, `border-amber-300`) or as a new token, is a defect, and so is every gradient (`bg-gradient-*`, `bg-linear-*`, `linear-gradient(...)`).
- Two palette classes have no token and are allowed by name in the scan: `text-white`, the text on the filled `destructive` button (`web/src/components/ui/button.tsx`) and on the filled `info`, `success`, `warning` and `destructive` badge variants (`web/src/components/reui/badge.tsx`, which no screen uses), since no token is white in both themes (`--primary-foreground` and `--background` are white or nearly so in the light theme only), and `bg-black/50`, the scrim behind a dialog (`web/src/components/ui/dialog.tsx`), which darkens whatever theme lies under it; the colours of the preview's sample data (`web/src/main.tsx`, `web/src/mock-orca.ts`), which are not built into the panel, are allowed the same way.
- No other token takes its value from the palette: `--invert` / `--invert-foreground`, for the `invert` variants (which no screen uses), are the `--foreground` and `--background` tokens, and `--destructive-foreground` falls back to `--destructive` where a theme sets no `--orca-destructive-foreground`.
- `src/brand.test.ts` reads `web/src` and `src/panel/view.ts` and fails on a gradient, on a palette class or palette variable other than these, and on a colour written as a value anywhere but in the tokens of `index.css` (the fallback of an `--orca-*` token, or the grey of a fixed neutral).

## Typography

- **UI sans:** `var(--orca-font-family, ui-sans-serif, system-ui, "Segoe UI", sans-serif)` at `13px` body size.
- **Scale:** `13px` (the root: composer/result textareas, body prose, notices), `--text-sm: 12.5px` (labels, list titles, the brand), `--text-xs: 12px` (metadata, badges, helper lines), and `text-[11px]`, the smallest text the panel draws (compact secondary labels: status-strip badges, quick-mode pills, the skills drawer's filters and hints, counters, the `Tab` key hint on the highlighted suggestion of the composer's autocomplete, the "personal" badge, the "More below" cue).
- **Floor:** `11px`, and only for a short secondary label (a key hint, a small badge, a count), never for a sentence or a control's own label. No text is drawn smaller (`src/panel.test.tsx` reads the panel's own files for a smaller `text-[…]`). The `xs` and `sm` sizes of the vendored `Badge` (`text-[0.6rem]` and `text-[0.625rem]`: `7.8px` and `8.125px` at the `13px` root) are under the floor; no screen uses them.
- **Monospace:** Reserved strictly for slash triggers (`/speckit-specify`, `/tdd`), file paths, and numeric counters (`tabular-nums`).

## Layout

- Single vertical flow inside Orca's right sidebar. It must hold from `219px` up (constitution VI).
- The widths really looked at are `219px`, the owner's real sidebar (`?width=219` in the preview, or a `219px` viewport), and `380px`, the width of every listing, README and guide picture (`scripts/make-listing.mjs`: `width=380`). A headless window lays out no narrower than `500px`, so a picture is drawn at `?width=380` in a wider window and cut out, and a confirmation dialog is shot in a `500px` window.
- The test suite draws nothing. `src/panel.test.tsx` holds the rows that broke at `219px` to the classes their fix is made of (a row that wraps, a least width, one column below a container width); the widths themselves were measured in a browser, in a panel `219px` wide.
- Persistent header bar (`Enhance Prompt` brand, language switcher, 5 section icons).
- Primary Enhance view order: `WorkspacePicker` (conditional) → `StatusStrip` (project + toolkits + context level) → `Composer` (active trigger bar, textarea + ARIA listbox autocomplete, compact toolbar, inline drawers) → `QuickModeBar` (wrapping pills, never clipped) → `RunCard` / `ResultCard`.

## Elevation & Depth

- Strictly flat tonal layering (`bg-background`, `bg-card`, `bg-muted/50`) separated by `1px` `--border` hairlines.
- No drop-shadow cards or nested bordered cards inside drawers: secondary sections inside an open drawer (`ContextList`, `PersonalSkills`) separate via `border-t` hairlines rather than nested boxes.
- One exception, kept because removing it can be seen: the composer's frame carries the kit's `shadow-xs` (`0 1px 2px` at 5% black), as the outline buttons, inputs, pickers and switches of the kit do. In the light theme it is a line one or two pixels high under the frame's border, up to 9 levels darker than the white around it; in the dark theme it changes no pixel by more than one level. No other card, list or drawer has a shadow; menus and dialogs, which lie above the panel, keep the kit's `shadow-md` and `shadow-lg`.

## Shapes

- Base radius `var(--orca-radius, 0.5rem)`: `rounded-xl` for primary composer/result frames, `rounded-lg` for inline drawers and active trigger bars, `rounded-md` for buttons/inputs/listboxes, `rounded-full` for quick-mode pills.
- Lengths in `rem` follow the panel's `13px` root: `1rem` is `13px` and one Tailwind spacing step is `3.25px`. With the fallback radius (`0.5rem`, so `6.5px`), `rounded-sm` is `2.5px`, `rounded-md` `4.5px`, `rounded-lg` `6.5px` and `rounded-xl` `10.5px`; the composer's `p-2` is `6.5px`, and a quick-mode pill's `px-2 py-0.5` is `6.5px` by `1.625px`. A theme that sets `--orca-radius` moves the four radii with it.

## Components

- **Composer (`web/src/enhance.tsx`):** Unified input frame with drag/paste file attachment, `Ctrl+/` skills drawer, `Enter` enhance / `Ctrl+Enter` send shortcuts.
- **CapabilitiesDrawer (`web/src/enhance.tsx`):** Inline searchable listbox with kind filter pills, 40-row pagination (`DRAWER_PAGE = 40`), keyboard navigation (`↑`/`↓`/`Enter`/`Esc`), and inline `PersonalSkillsConfirm` disclosure.
- **QuickModeBar (`web/src/enhance.tsx`):** One-click wrapping pills for common styles + Spec-Driven Development (`Feature spec (SDD)`).
- **Dialogs (`web/src/sections.tsx`, `web/src/whats-new.tsx`):** Reserved only for Settings privacy confirmations (`SwitchDialog`) and Changelog (`WhatsNew`).

## Do's and Don'ts

- **Do** route every visible string through `t('...')` in `src/i18n.ts` with EN/VI/ZH/ES parity.
- **Do** keep `BRAND` ("Enhance Prompt") untranslated and preserve Orca `--orca-*` theming in light and dark mode.
- **Don't** introduce gradients, chromatic brand accents, a palette class or a status colour beyond the three accepted ones (see Colors), nested bordered cards inside drawers, or text below `11px`.
- **Do** show a cue wherever a list or a box is cut. The panel hides every scrollbar (`web/src/index.css`: `scrollbar-width: none` and `::-webkit-scrollbar { display: none }` on every element; boxes still scroll with the wheel, touch and keys), so a box with a capped height or width says nothing by itself. Either leave it uncapped and let the panel scroll (the list of what will be sent does), or give the cut edge a flat cue that it goes on: a line, a "N more" row, a count, never a fade (a fade is a gradient). The panel's own cue is `MoreBelow` with `useMoreBelow` (`web/src/common.tsx`): a line and "More below" under the box while more of it is below, its room kept empty once the end is in view; the confirmations, the skills drawer's list, the result box, an opened history entry and What's new use it. A pick list has no height of its own: it takes the room Radix reports, and where that is too little its arrows stand on a line at the cut edge. A capped box with no cue is a defect, not a pattern to copy.
- **Don't** let a row of controls scroll sideways: it wraps (the quick-mode pills, the "Send to" row), or goes to one column when its container is narrow (the pickers under Options).
