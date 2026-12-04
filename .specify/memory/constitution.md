# Enhance Prompt Constitution

Authoritative engineering principles for **Enhance Prompt** (`orca-plugin-enchatprompt`), a `trusted-worker` Orca plugin. Derived from `AGENTS.md` and enforced across all specifications, technical plans, code reviews, and tests.

## Core Principles

### I. Zero-Build Runtime & Listing Integrity
- Orca transpiles `src/*.ts(x)` directly on load; the worker has no build step.
- The web panel (`web/src/`, React + Tailwind + shadcn/ReUI) is compiled reproducibly into `src/web-dist/` via `npm run web:build` whenever `web/`, shared `src/` imports, or changelogs change.
- The plugin remains free, contains zero tracking/analytics, zero obfuscated code, omits `publisher` from `orca-plugin.json`, and never uses `orca-`-prefixed IDs.
- All plugin requests and events are plain JSON (no `undefined` keys, no class instances) declared once in `src/protocol.ts`.

### II. Manifest Freeze & Silent Updates
- `orca-plugin.json` capabilities, commands, panels, hooks, events, status bar entries, and settings are frozen (`src/manifest.test.ts` fingerprints every entry).
- Any manifest mutation forces Orca's "Update needs review" approval gate for every user. New panel preferences live in plugin storage or `persist: 'plugin'` panel atoms (`sendAfterEnhance`, `personalSkills`), never in `contributes.settings` unless a major release explicitly decides to prompt users.

### III. Strict Four-Language i18n & Brand Immutability
- Every user-visible UI string flows through `t('...')` in `src/i18n.ts` with complete English, Vietnamese, Chinese (Simplified), and Spanish entries in `src/i18n-dict.ts` in the same change (`src/i18n.test.tsx` enforces zero missing and zero unused keys).
- Worker-originated errors pass structured messages via `hostError` / `withMessage` (`src/messages.ts`) so panels translate them locally.
- The brand name **Enhance Prompt** always uses `BRAND` (`src/brand.ts`) and is never translated.

### IV. Privacy-First Context & Secret Safety
- Every file, git, terminal, environment key, online catalog, history, and personal-skill read enforces its corresponding Privacy or opt-in switch across Preview, Enhance, and Auto-Enhance Hook (`src/privacy.test.ts`).
- Workspace files are read strictly via `readText` (`src/context/files.ts`), refusing secret filenames and symlinks escaping the workspace; personal skills are read strictly via `readPersonalText` (`src/context/ecosystem.ts`) confined to `~/.claude`, `~/.agents`, `~/.codex`, and `~/.gemini`.
- Outbound text to models is masked BEFORE truncation (`redactCode` for source/diffs/skill descriptions; `redactSecrets` for terminal output and commands).

### V. Terminal, Agent & Unread-Prompt Safety
- Never type unasked into an agent that needs a person: Orca's states `blocked` and `waiting` alike (`needsPerson`, `error.agent_blocked`); forced sends never press Enter. Only `done` counts as an idle agent.
- Chat-only agents (`terminalId: null`) are never treated as terminal targets; Send falls back to Copy. Beside a chat agent, a terminal that runs no agent is never picked by itself (`refreshTargets`), only by the person (`pickTarget`).
- Unread one-step sends (`enhanceAndSend`) pass through `heldBack` (`src/send-after.test.tsx`), aborting whenever workspace identity, active terminal, agent state, or composer text changes.
- Terminal writes go through `terminalSafe` (stripping control characters) and `terminalChunks` (`SEND_CHUNK = 4000`, closing incomplete bracketed pastes).

### VI. Flat Visual Discipline & Narrow-Sidebar Ergonomics
- Flat colours only, neutral and monochrome: surfaces, text and borders come from Orca CSS tokens (`--orca-*`), the primary action is a fixed neutral ink, and the red of a destructive action is Orca's own (`--orca-destructive`). Three status colours are the accepted exceptions, each a pair of tokens declared in `web/src/index.css` from Tailwind's palette: the green of "done" (`--success`, `--success-foreground`: emerald), the yellow of a warning (`--warning`, `--warning-foreground`: yellow), and the violet of a badge (`--info`, `--info-foreground`: violet). Components reach them only through the token classes (`bg-success/10`, `text-warning-foreground`, `border-info/15`); any other palette class is a defect, save the two that have no token and are allowed by name (`text-white` on a filled red or status surface, `bg-black/50` behind a dialog: DESIGN.md, Colors).
- Zero gradients in icons, screenshots, or UI: every gradient is a defect (`src/brand.test.ts` checks the logo, the picture scripts, `web/src` and `src/panel/view.ts`; for the panel it checks the colours as well).
- Every panel screen and drawer must remain legible, unclipped, and keyboard-accessible from 219 px to 380+ px sidebar widths in both light and dark themes.

### VII. Dual Workspace-ID & Resumable Execution Discipline
- Never compare workspace IDs with `===`; always resolve via `namesWorkspace` and `workspaceKey` (`src/workspaces.ts`) and key project rules under `project:<name>`, never generic branch/folder names like `main`.
- Panel runs outlasting Orca's 120 s request cap transition cleanly to `pending`/`resume` (`RUN_LIMITS`) and abort if orphaned or cancelled.

## Quality & Verification Gates

Every change must pass the five commands that `AGENTS.md` ("Checks before every commit") and `CONTRIBUTING.md` ("Changing code") name, before commit:

1. `orca plugin types .` (once: writes `.orca/types`)
2. `npx tsc -p .` (zero type errors)
3. `orca plugin test .` (all unit, i18n, manifest, privacy, send-after, and ecosystem tests)
4. `orca plugin check .`
5. `orca plugin validate .`

The panel's build is a rule of its own, not one of the five: run `npm run web:build` whenever `web/`, a `src/` file the panel imports (`src/panel/*`, `src/i18n*.ts`, `src/messages.ts`, `src/presets.ts`, `src/version.ts`, and whatever else `web/src` imports from `src/`), or a changelog changed, and commit the rebuilt `src/web-dist/` in the same commit. Rebuilding is the author's own step, and a test notices when it was forgotten: the build writes the SHA-256 of every file it bundled into `src/web-dist/sources.json`, and `orca plugin test .` fails (`src/version.test.ts`), naming each file changed since.

Prompt or CLI instruction changes additionally require multi-run empirical verification via `node scripts/eval-prompts.mjs`.

## Governance

- This constitution supplements `AGENTS.md`; if any wording conflicts with live invariants enforced in `AGENTS.md` or automated tests (`src/manifest.test.ts`, `src/i18n.test.tsx`, `src/privacy.test.ts`), the automated invariants and `AGENTS.md` take precedence and this file must be amended in the same PR.
- Temporary artifacts (`graphify-out/`, `.archify/`, scratch screenshots, timing scripts) remain untracked and excluded from commits and releases (`scripts/release.mjs`).

**Version**: 1.1.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-04
