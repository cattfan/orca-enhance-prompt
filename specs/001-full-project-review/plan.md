# Implementation Plan: Full Project Review

**Branch**: `001-full-project-review` (the feature's name: no git branch exists, the work in progress is on `main`) | **Date**: 2026-12-03, revised 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-full-project-review/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Review everything that makes up Enhance Prompt as it stands on 2026-12-03 (release v2.8.1 plus about 2,000 uncommitted lines: the skills and commands picker, personal skills read from the home folder, spec-driven workflows) against the project constitution v1.0.0 and `AGENTS.md`, fix what needs no decision, and queue the rest for the owner.

The approach, from [research.md](research.md):

1. Freeze the state under review as a private snapshot, so the owner's uncommitted work cannot be lost and every later change can be told apart from it.
2. Record the standard checks before any change.
3. Check the user promises first: seven principles, each with a verdict, and a verdict on whether the unreleased work is ready to ship, which needs the checks to pass and its changed prompt rewriting to be counted.
4. Take the user's place: seven kinds of user walk nineteen journeys in the product as it stands. Where they get stuck becomes a finding; what they need and do not get becomes a ranked list of needs, each resting on evidence.
5. Cover the full breadth: 16 areas, each with an outcome.
6. Count a candidate as a finding only after it has been demonstrated by a failing test, a command's output, a picture of the panel, the steps of a journey or a count over repeated runs.
7. Fix test-first, most severe first, with a snapshot before and after each fix.
8. Hold back everything the owner reserved (manifest, features, new features users need, changelog history, push, merge, release) and present it as a decision list.
9. Deliver the report in `specs/001-full-project-review/review/` (English) and a summary to the owner in Vietnamese.

## Technical Context

**Language/Version**: TypeScript. The worker and the panel's logic (`src/`) are transpiled by Orca on load, with no build step, and type-checked with the root `typescript ^5.6` against Orca's generated types (`.orca/types`). The panel UI (`web/`) is TypeScript 5.9 with React 19.3, built by Vite 8.3 into `src/web-dist/`. Scripts are Node ESM (`.mjs`) and two PowerShell picture scripts. Node on this machine: 26.13.0.

**Primary Dependencies**: Orca plugin API (`manifestVersion` 2, `pluginApi` 1, `engines.orca >= 1.4.248`; Orca CLI here: 1.4.287). The worker has no runtime npm dependency. The panel uses React, Base UI, Radix, Tailwind 4.3, lucide-react and sonner. The review itself adds no dependency; it uses `gh` only to read the public repository's issues and pull requests.

**Storage**: The product keeps history, rules, presets and settings in Orca's plugin storage, panel preferences in plugin-persisted panel state, keys in Orca's secret store, and attached files in a temporary folder. The review stores Markdown under `specs/001-full-project-review/review/`, scratch notes, pictures and logs under the ignored `.orca/review/`, exported trees in a scratch folder outside the repository, and snapshots as git objects under `refs/review/001/`.

**Testing**: `npx tsc -p .`, `orca plugin test .` (36 test files, 267 tests on 2026-12-03), `orca plugin check .`, `orca plugin validate .`, and `npm run web:build` (reproducible: an unchanged `src/web-dist` means it was in step). Live checks the project already has: `node scripts/eval-prompts.mjs` (15 cases through Claude Code `haiku`), `node scripts/e2e.mjs` (the real Orca, read-only), `npm run web:dev` with `node scripts/shot-web.mjs` (the panel on sample data, headless Edge or Chrome).

**Target Platform**: Orca desktop on macOS, Windows and Linux. The review runs on Windows 11; macOS and Linux behaviour is reviewed by reading.

**Project Type**: Desktop-app plugin: a trusted worker plus an HTML sidebar panel.

**Performance Goals**: None for the review itself. Product limits the review verifies rather than sets: the automatic-enhancement hook's 2 s budget, the 120 s cap on one panel request, and the run limits around it.

**Constraints**: `orca-plugin.json` is frozen (any new or changed entry makes every user approve again). No push, merge, tag or release, and nothing posted to the repository. No new feature: a user need is proposed, not built. Nothing typed into a real terminal or agent. The owner's installed plugin and its saved data stay untouched. No content leaves the machine except through the project's own live evaluation, capped at 200 model calls. User-visible text in four languages in the same change. The owner's uncommitted work is preserved.

**Scale/Scope**: 38 source files (10,741 lines) and 34 test files in `src/`, 2 test files in `scripts/` (7,533 test lines in all), 5,023 lines under `web/`, about 5,150 lines of documentation and scripts, 16 review areas, 7 principles, 7 kinds of user walking 14 journeys in 19 walks. The unreleased work is 24 changed files (+2,021, -104, not counting `src/web-dist`) and two new ones (`src/context/ecosystem.ts`, 756 lines, and its test).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

This feature audits the product against the constitution. The gate below is narrower: it asks whether the review's own conduct and the fixes it makes comply.

| Principle | What this plan must do | Status |
|-----------|------------------------|--------|
| I. Zero-build runtime and listing integrity | Add no build step and no dependency. After a change under `web/` or to a `src/` file the panel imports, run `npm run web:build` and keep `src/web-dist` in step. Add no tracking. Declare any new request in `src/protocol.ts` as plain JSON. | PASS |
| II. Manifest freeze and silent updates | Never edit `orca-plugin.json`. A fix that would need it goes to the decision list. `src/manifest.test.ts` stays as it is and stays green. | PASS |
| III. Four-language i18n and brand | Text a fix adds or changes goes through `t()` with English, Vietnamese, Chinese and Spanish entries in the same change; the brand name through `BRAND`. | PASS |
| IV. Privacy-first context and secret safety | A fix that adds a read goes through `readText` or `readPersonalText`, checks its switch on every path, and gets a case in `src/privacy.test.ts`. The review sends nothing outside except the existing evaluation, never prints key material, and tests no API key the owner has not named. | PASS |
| V. Terminal, agent and unread-prompt safety | Live checks only read: no `prompt.send` to a real terminal, no agent launched. Journeys are walked on sample data and in the development copy. A fix on a send path goes through `heldBack` and gets a case in `src/send-after.test.tsx`. | PASS |
| VI. Flat visuals and narrow sidebar | A fix that touches the UI uses Orca's colour tokens, no gradient, and is looked at from 219 px to 380 px in light and dark. | PASS |
| VII. Workspace ids and resumable runs | Fixes never compare workspace ids with `===`; tests they add use both id shapes. | PASS |
| Quality gates | The five checks pass before the review is declared done. A change to the rewriter's instructions is counted over at least 20 runs, before and after. The unreleased work is not called "ready to ship" until the checks pass on it and its own change to the rewriter's instructions has been counted (FR-030). | PASS |
| Governance | Scratch tests, pictures and logs stay untracked (`.orca/review/`, `src/zz-*.test.ts` removed before the end). Where the constitution and `AGENTS.md` or the automated checks disagree, the latter win and the constitution is corrected in the same change. | PASS |

**After Phase 1 design**: re-checked, still PASS (again on 2026-12-04, after the user's point of view was added: it reads and walks, and changes nothing by itself). The design adds no code structure of its own: its only new files are Markdown under `specs/`, git objects under a private ref, and ignored scratch files. No violation needs justifying.

## Project Structure

### Documentation (this feature)

```text
specs/001-full-project-review/
├── spec.md
├── plan.md                      # This file
├── research.md                  # Phase 0: decisions and what was measured
├── data-model.md                # Phase 1: the records the review keeps
├── quickstart.md                # Phase 1: how to check that the review met the spec
├── contracts/
│   ├── report.md                # The shape of the deliverables
│   ├── finding.md               # The record of a finding, a suspicion, a decision
│   ├── users.md                 # The walks, and the record of a journey, a need, a feedback item
│   └── change-boundaries.md     # What may change, what may not, and how each is proven
├── checklists/requirements.md
├── tasks.md                     # /speckit-tasks (not created by /speckit-plan)
└── review/                      # written by /speckit-implement
    ├── report.md                # Summary, principle verdicts, what users need, decision list, what was not reviewed
    ├── findings.md              # Every finding by area, the unverified list
    ├── users.md                 # The kinds of user, the feedback read, the journeys, the needs
    └── checks.md                # The check records (before any change, at the end) and the limits kept
```

### Source Code (repository root)

```text
orca-plugin.json     # The manifest, frozen: 10 capabilities, 1 panel, 6 commands,
                     # 1 status bar item, 3 hooks, 2 events, 35 settings
src/
├── worker.ts        # Requests, the auto-enhance hook, the status bar, runs
├── protocol.ts      # Every request and event, declared once
├── prompts.ts cli.ts llm.ts models.ts catalog.ts presets.ts progress.ts
├── privacy.ts history.ts rules.ts attachments.ts images.ts image-limits.ts
├── clipboard.ts workspaces.ts messages.ts
├── i18n.ts i18n-dict.ts brand.ts version.ts
├── context/         # index files secrets git stack instructions relevance
│                    # activity agents terminals, and ecosystem (unreleased)
├── panel/           # state actions view setup testing: the panel without its UI
├── web-dist/        # The built panel, committed
└── *.test.ts(x)     # 34 test files, beside the code they test
web/src/             # The panel's UI (React): enhance.tsx sections.tsx common.tsx
                     # whats-new.tsx mock-orca.ts store.ts components/
scripts/             # release, eval-prompts, e2e, shot-web, make-listing, 2 test files
docs/                # Guides, privacy, troubleshooting; readme/ and changelog/ translations
assets/              # Icon, cover and listing pictures
.orca/               # Ignored: Orca's types, scratch pictures and logs (review evidence: .orca/review/)
```

**Structure Decision**: The review adds no source structure. It reads the layout above, writes its report under `specs/001-full-project-review/review/`, and changes product files only as fixes for confirmed findings, each beside a test in the file that already tests that part.

### Review map

Where each area of FR-002 lives and how a finding in it is demonstrated. "Principle" is the constitution principle whose verdict the area feeds.

| Area | Where | How it is examined | Principle |
|------|-------|--------------------|-----------|
| A01 Prompt rewriting | `src/prompts.ts`, `src/cli.ts`, `src/presets.ts`, `scripts/eval-prompts.mjs` | Reading, `src/prompts.test.ts`, counted runs of the live evaluation | Quality gates |
| A02 Context gathering | `src/context/index.ts`, `relevance.ts`, `stack.ts`, `instructions.ts`, `git.ts`, `activity.ts`, `agents.ts` | Reading, a test on a folder made for the case | IV |
| A03 Privacy switches and opt-ins | `src/privacy.ts`, `src/worker.ts`, `src/context/index.ts`, `src/catalog.ts`, `src/history.ts` | One table: every read against every path (preview, run, hook) and its switch; a failing case in `src/privacy.test.ts` | IV |
| A04 Secret masking and file safety | `src/context/secrets.ts`, `src/context/files.ts`, `src/context/ecosystem.ts`, `src/attachments.ts` | Crafted inputs (keys split by a cut, links out of the folder, secret file names) as failing tests | IV |
| A05 Sending to terminals and agents | `src/worker.ts`, `src/panel/actions.ts`, `src/clipboard.ts`, `src/prompts.ts` (`terminalSafe`, `terminalChunks`) | Reading every send path against `heldBack`; cases in `src/send-after.test.tsx` and `src/history-send.test.tsx` | V |
| A06 Automatic enhancement and the other background parts | `src/worker.ts` (the three hooks, the six commands, the status bar item, the notifications), `src/rules.ts` | Reading, `src/auto-enhance.test.tsx`, `src/rules.test.tsx`, the real hook through `scripts/e2e.mjs` | IV, V, VII |
| A07 Models, fallback, long runs | `src/models.ts`, `src/llm.ts`, `src/cli.ts`, `src/catalog.ts`, `src/progress.ts`, `src/worker.ts` | Reading the time budgets; tests with a fake CLI and a held request | VII |
| A08 Projects and workspaces | `src/workspaces.ts`, `src/context/terminals.ts`, `src/rules.ts`, `src/panel/state.ts` | A search for id comparisons; tests with both id shapes and same-named projects | VII |
| A09 Saved data | `src/history.ts`, `src/rules.ts`, `src/presets.ts`, `src/attachments.ts`, `src/images.ts` | Reading, tests of undo, expiry and "delete everything" | IV |
| A10 The panel | `web/src/`, `src/panel/`, `src/i18n.ts`, `src/i18n-dict.ts`, `DESIGN.md` | What each control does, by reading `src/panel/` and its tests; pictures of every screen and dialog from the sample-data preview: 219, 300, 380 and 500 px, light and dark, four languages; keyboard use in a driven browser where one is at hand, else by reading | III, VI |
| A11 Unreleased work | `git diff HEAD`, `src/context/ecosystem.ts` and its test | The whole diff read line by line against all seven principles, first | All |
| A12 Update path and listing | `orca-plugin.json`, `src/manifest.test.ts`, `src/brand.ts`, the whole tree for network calls | Manifest compared with tag `v2.8.1`; a search for anything that reports usage | I, II, III |
| A13 Tests | The 36 test files, `src/panel/testing.ts`, `web/src/mock-orca.ts` | For each rule in `AGENTS.md`: name the test that guards it; for the rules of principles IV, V and VII and those with no test named: break the rule in a copy outside the repository and see whether a test fails | Quality gates |
| A14 Documentation and pictures | `README.md`, `docs/`, the three changelogs, `AGENTS.md`, `CONTRIBUTING.md`, the constitution, `.github/` | Each statement checked against the code; translations compared section by section; pictures looked at | I, VI |
| A15 Tooling and repository | `scripts/`, `.gitignore`, `package.json`, `web/package.json`, untracked files, `src/web-dist` | `npm run web:build` after the snapshot (a changed `src/web-dist` is a finding); reading the release script against `AGENTS.md` | I, Governance |
| A16 Maintainability | All of `src/` and `web/src/`, the four files over 1,000 lines first | Reading, a search for exports nothing imports; one hour at most, Low severity unless it hides a defect | none |

The user's point of view (User Story 2) cuts across the areas instead of being one: seven kinds of user walk nineteen journeys ([contracts/users.md](contracts/users.md)) on the sample-data preview, in the development copy and through the pages a user reads, and what real users said in the public repository is read first (research.md, R13). A finding a journey produces is filed under the area where it is fixed.

## Execution Approach

The order the tasks follow. Each step ends with something the owner could stop at, and a delivery at any stop still has all four files, both check records and its decision items.

- **Step A, freeze and measure**: write the baseline snapshot (`refs/review/001/baseline`), create `review/` with empty sections for all 16 areas, 7 principles and 7 kinds of user, record the checks before any change (`review/checks.md`), then run `npm run web:build`, record whether `src/web-dist` was in step and put it back as it was.
- **Step B, the promises (User Story 1)**: A11 first, then A03, A04, A05, A06, A08, A12, the parts of A07 and A10 that principles VII, III and VI rest on, and the counted runs of the rewriter the verdict needs. Output: seven verdicts and the verdict on the unreleased work. This is the minimum worth delivering.
- **Step C, the user's place (User Story 2)**: read what real users said, then walk the nineteen journeys. Output: every walk has an outcome, the findings they produced, and the ranked needs.
- **Step D, the breadth (User Story 3)**: A01, A02, A09, A13, A14, A15, A16 and the rest of A07 and A10. Output: every area has an outcome; the unverified list and the "not reviewed" list are written.
- **Step E, the fixes (User Story 4)**: for each confirmed finding that needs no decision, most severe first: a snapshot, a failing test, the fix, the checks, a snapshot (`refs/review/001/before/F-NNN`, `refs/review/001/fix/F-NNN`). Where a fix changes the rewriter's instructions: counted runs on both trees.
- **Step F, decisions and delivery (User Story 5)**: the decision list (one item asks which needs to build next), the final check record, the final snapshot (`refs/review/001/final`), the checks of [quickstart.md](quickstart.md), then the report and the Vietnamese summary.

The reading inside steps B, C and D changes nothing, so it can be done side by side. Verifying a candidate is a separate act from raising it (see research.md, R3). The verdict on the unreleased work is given again at the end of steps C, D and E.

## Complexity Tracking

No constitution violation: nothing to justify.
