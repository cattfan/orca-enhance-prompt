---
description: "Task list for the full project review"
---

# Tasks: Full Project Review

**Input**: Design documents from `/specs/001-full-project-review/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included where the spec asks for them. FR-013 requires every fix to start from a check that fails without it, so each fix in User Story 4 begins with a failing test. In the other stories a test is one of the ways to demonstrate a finding (research.md R4): it starts as a scratch file `src/zz-review-*.test.ts(x)` and is either moved into a real test file by a fix or deleted.

**Organization**: Tasks are grouped by user story. A review raises *candidates* first and turns them into *findings* only once demonstrated (research.md R3), so each story has tasks that read or walk, and tasks that demonstrate and record.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on an unfinished task)
- **[Story]**: Which user story this task belongs to (US1 to US5)
- Exact file paths are in the descriptions

## Path Conventions

- Product files are at the repository root as plan.md lists them: `src/`, `web/src/`, `scripts/`, `docs/`, `orca-plugin.json`.
- Deliverables: `specs/001-full-project-review/review/report.md`, `specs/001-full-project-review/review/findings.md`, `specs/001-full-project-review/review/users.md`, `specs/001-full-project-review/review/checks.md` (shapes in contracts/report.md, contracts/finding.md and contracts/users.md).
- Scratch notes, pictures and logs: `.orca/review/` (ignored by git). Candidates go to `.orca/review/candidates/<area>.md`, drafts of the walks to `.orca/review/walks/<kind>.md`, one file per task that writes them; each such file may end with a "Not verified" list.
- `.orca/review/calls.txt` holds every `orca plugin dev` call and every `gh` call the review makes, as typed. The proofs of contracts/change-boundaries.md read it.
- `$X` is a scratch folder outside the repository (created in T007). Exported trees go there, never inside the plugin's folder, so that no second manifest sits in it.
- Area ids `A01` to `A16`, principle ids `P-I` to `P-VII`, user kinds `K1` to `K7`, journeys `J01` to `J14` and the record fields cited as `Entity.field` are defined in data-model.md.
- No task commits, pushes, merges, tags, releases or posts. A snapshot (research.md R1) takes the place of a commit. No task builds a new feature: a need is written down, not built.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Freeze the state under review and create the places the review writes to

- [X] T001 Write the baseline snapshot `refs/review/001/baseline` with the `snap` function of research.md R1 before touching anything else; then create `.orca/review/` with an empty `.orca/review/calls.txt` (every `orca plugin dev` call and every `gh` call the review makes is appended to it, as typed) and record in `.orca/review/start.txt`: the snapshot's hash, `git rev-parse --short HEAD main origin/main`, the latest `v*` tag, the full output of `git status --porcelain --untracked-files=all` and of `orca plugin list`
- [X] T002 [P] Create `specs/001-full-project-review/review/report.md` with the exact headings of contracts/report.md and fill "State examined" from `.orca/review/start.txt`
- [X] T003 [P] Create `specs/001-full-project-review/review/findings.md` with the sixteen `## ANN <name>` sections in FR-002's order (data-model.md `Review area.id`, `Review area.name`), each with empty `**Examined**:` and `**Outcome**:` lines, then `## Unverified suspicions`, as contracts/report.md sets
- [X] T004 [P] Create `specs/001-full-project-review/review/users.md` with the exact headings of contracts/users.md: `## Kinds of user` with the seven `### KN <name>` sections in FR-025's order (data-model.md `User kind.id`, `User kind.name`), then `## Feedback read`, `## Journeys` and `## Needs`
- [X] T005 [P] Create `specs/001-full-project-review/review/checks.md` with the sections `## C-baseline`, `## C-final` (data-model.md `Check record.id`) and `## Limits kept`, as contracts/report.md sets
- [X] T006 [P] Confirm the tools of research.md R11 answer (`node --version`, `npm --version`, `orca --version`, `git --version`, `gh --version`, `claude --version`, an Edge or Chrome path listed in `scripts/shot-web.mjs`, `web/node_modules` present) and write the versions to `.orca/review/tools.txt`; if `orca` is missing, wait for Orca's self-update to end, then run `orca plugin types .`
- [X] T007 [P] Create a scratch folder outside the repository with `mktemp -d`, write its path to `.orca/review/scratch-path.txt` (it is `$X` from here on), and export the released tree into it: `git archive v2.8.1 | tar -x -C "$X/v2.8.1"`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The measurements and lists every story relies on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T008 Record `C-baseline` in `specs/001-full-project-review/review/checks.md`: run `npx tsc -p .`, `orca plugin test .`, `orca plugin check .` and `orca plugin validate .` one after another, each with its output redirected to a file under `.orca/review/` and its exit code read from the command itself (research.md R5); fill data-model.md `Check record.when`, `Check record.state` and `Check record.per check`; a check that fails is written to `Check record.notes` and becomes a candidate in `.orca/review/candidates/A15.md`
- [X] T009 Run `npm run web:build`, then `git diff --stat refs/review/001/baseline -- src/web-dist`, and record the answer as data-model.md `Check record.panel in step` in `specs/001-full-project-review/review/checks.md`; if `src/web-dist` changed, add the candidate "the shipped panel was out of step with its source" to `.orca/review/candidates/A15.md`; in either case put `src/web-dist` back with `git restore --source=refs/review/001/baseline --worktree -- src/web-dist` and confirm that `git diff --quiet refs/review/001/baseline -- src/web-dist` exits 0 (research.md R5: measuring changes nothing)
- [X] T010 [P] Write `.orca/review/rules.md`: one row for every rule under "Rules that must keep holding" in `AGENTS.md` and every bullet of the seven principles in `.specify/memory/constitution.md`, with its principle (`P-I` to `P-VII`), its area (`A01` to `A16`) and the test file meant to guard it, or "none"
- [X] T011 Run `node scripts/e2e.mjs` and save its output to `.orca/review/e2e.txt`; write every check it reports as failed as a candidate in `.orca/review/candidates/e2e.md`; if Orca asks for an approval fingerprint, do not approve it: write "checks in the real Orca" under "Not verified" in the same file and note a decision item in `.orca/review/decisions-draft.md` (research.md R7); afterwards confirm with `orca plugin list` that `local.enhance-prompt` is not loaded

**Checkpoint**: The state is frozen, the checks are recorded, and the rules list exists. The stories can start.

---

## Phase 3: User Story 1 - Know whether the plugin keeps its promises to users (Priority: P1) 🎯 MVP

**Goal**: A verdict with evidence for each of the seven constitution principles, and a verdict on whether the unreleased work is ready to ship.

**Independent Test**: `specs/001-full-project-review/review/report.md` alone shows seven verdicts (holds, broken, or could not be verified), each with its evidence; every broken promise has a finding with steps that reproduce it; the unreleased work has a "ready to ship" or "not yet" line that says what it rests on (quickstart.md V2).

### Reading for User Story 1 (raises candidates)

- [X] T012 [US1] A11: read the whole unreleased work line by line (`git diff HEAD -- . ':!src/web-dist'`, `src/context/ecosystem.ts`, `src/context/ecosystem.test.ts`) against all seven principles and the rows of `.orca/review/rules.md`; list every kind of information it newly reads and every path that reaches it, and every instruction to the rewriter it changes in `src/prompts.ts`; write each candidate with the demonstration proposed for it (research.md R4) to `.orca/review/candidates/A11.md`
- [X] T013 [P] [US1] A03: take the list of what the product reads from the code itself, not from a list: every `privacy.*` setting used in `src/` (among them `allowProjectFiles`, `allowGit`, `allowTerminalRead`, `allowOtherAgents`, `allowAgentActivity`, `allowEditorSaves`, `allowOpenFiles`, `allowEnvKeys`, `allowOnlineModelLists`, `saveHistory`), every opt-in the panel keeps itself (personal skills), every read in `src/context/`, `src/catalog.ts`, `src/history.ts`, `src/attachments.ts` and `src/worker.ts`, and whatever T012 listed; trace each from its switch in `src/privacy.ts` through the preview, the run and the auto-enhance hook; draft the table of data-model.md `Privacy read table.read`, `Privacy read table.switch`, `Privacy read table.preview`, `Privacy read table.run`, `Privacy read table.hook` and the candidates in `.orca/review/candidates/A03.md` (a read with no switch is a candidate)
- [X] T014 [P] [US1] A04: read `src/context/secrets.ts`, `src/context/files.ts`, `src/context/ecosystem.ts` and `src/attachments.ts`, and draft crafted-input cases in `src/zz-review-secrets.test.ts` (a key the length cut splits, a key in each known format, a quoted literal given to a secret-sounding name, source code that must stay readable, a secret file name, a link that leads out of the workspace, a link that leads out of `~/.claude`, `~/.agents`, `~/.codex` or `~/.gemini`, a path outside the attachments folder); never a real secret; candidates in `.orca/review/candidates/A04.md`
- [X] T015 [P] [US1] A05: list every path that types into a terminal or an agent, or starts one, in `src/worker.ts`, `src/panel/actions.ts` and `src/clipboard.ts` and check each against principle V (a blocked agent is refused, a forced send never presses Enter, a chat-only agent is never a target and Send becomes Copy, an unread prompt goes through `heldBack`, text goes through `terminalSafe` and `terminalChunks` of `src/prompts.ts`, an open bracketed paste is closed, a new agent starts only behind its own switch); draft cases in `src/zz-review-send.test.tsx`; candidates in `.orca/review/candidates/A05.md`
- [X] T016 [P] [US1] A06: read in `src/worker.ts` and `src/rules.ts` (a) the auto-enhance hook: the privacy switches on its path, the project its prompt goes to, the 2 s budget, never an empty rewrite, `terminalSafe` on the rewrite, a prompt the panel launched passes unchanged, rules of one project never used in another; (b) the two hooks that only observe (`agent.tool.after`, `editor.save.before`): what they keep, behind which switch and for how long; (c) the six commands and the status bar item: what each changes and what it says, in the worker's language; (d) the notification when a long run ends; draft cases in `src/zz-review-hook.test.tsx`; candidates in `.orca/review/candidates/A06.md`
- [X] T017 [P] [US1] A08: search `src/` and `web/src/` for workspace or project ids compared or used as keys without `namesWorkspace` or `workspaceKey` (`===`, `!==`, `includes`, `Map` and object keys), reading `src/workspaces.ts`, `src/context/terminals.ts`, `src/rules.ts`, `src/panel/state.ts` and `src/panel/actions.ts`; check that what belongs to a project is kept under `project:<name>` and that several projects named "main" stay apart; draft cases that use both id shapes in `src/zz-review-workspaces.test.tsx`; candidates in `.orca/review/candidates/A08.md`
- [X] T018 [P] [US1] A07, the part principle VII rests on: read how a run outlasts one request in `src/worker.ts`, `src/models.ts`, `src/progress.ts` and `src/panel/actions.ts` (`pending` and `resume`, `RUN_LIMITS`, a cancelled run, a run nobody asks about, a closing panel, nothing saved from a stopped run); candidates in `.orca/review/candidates/A07.md`
- [X] T019 [P] [US1] A12: run `git diff v2.8.1 -- orca-plugin.json` (expected: nothing); check that every capability and every entry under `contributes` has its fingerprint in `src/manifest.test.ts`, that `publisher` is absent and no id starts with `orca-`; search `src/`, `web/src/` and `scripts/` for network calls and confirm none reports usage; check that `src/protocol.ts` declares every request and event the worker and the panel use, as plain JSON; check that the plugin's name comes from `src/brand.ts` wherever it is shown; candidates in `.orca/review/candidates/A12.md`
- [X] T020 [P] [US1] A10, the text (principle III): find text a user sees in `web/src/` and `src/panel/` that does not go through `t()`; check the entries the unreleased work adds to `src/i18n-dict.ts` in Vietnamese, Chinese and Spanish for completeness, kept `{placeholders}` and the untranslated brand name; check the worker's own words (`WORKER_WORDS` in `src/worker.ts`) and the messages of `src/messages.ts`; candidates in `.orca/review/candidates/A10-text.md`
- [X] T021 [P] [US1] A10, the pictures (principle VI): start `npm run web:dev` if nothing listens on port 5174 and, with `node scripts/shot-web.mjs` (a 500 px window, an absolute output path under `.orca/review/shots/`), take (a) every screen and dialog the unreleased work adds or changes in four languages, light and dark, at 219, 300, 380 and 500 px, and (b) every other screen, dialog and state the preview's address parameters reach, at 219 px in Vietnamese and Spanish, light and dark (research.md R10); look at each for clipped, overlapping or unreadable parts; search `web/src/index.css` and `web/src/` for gradients and for colours not taken from `--orca-*` tokens; candidates, each with the address that redraws its picture, in `.orca/review/candidates/A10-pictures.md`
- [X] T022 [P] [US1] A01, the counted runs the verdict needs (research.md R6, FR-030): run `node scripts/eval-prompts.mjs` once over all 15 cases into `.orca/review/eval-all.log`; count the two cases the unreleased work adds on this tree (`--only "slash command" --runs 20 --parallel 4`, then `--only "spec kit" --runs 20 --parallel 4`); for at most two existing cases that the single run or the changed instructions T012 listed put in doubt, count 20 runs on this tree and 20 with `--root "$X/v2.8.1"`; keep the number of model calls in `.orca/review/eval-budget.txt` (135 at most in this task); read the counts by the convention of research.md R6 and write them, with the candidates they give, to `.orca/review/candidates/A01.md`, and what the budget could not cover under "Not verified"

### Demonstrating and recording for User Story 1

- [X] T023 [US1] Demonstrate every candidate in `.orca/review/candidates/` (research.md R3 and R4): run the scratch tests with `orca plugin test .`, rerun the commands, retake any picture that differed once. Write each demonstrated one as `### F-NNN` under its area in `specs/001-full-project-review/review/findings.md` in the layout of contracts/finding.md, with data-model.md `Finding.id`, `Finding.area`, `Finding.principle`, `Finding.journey` ("none" outside a journey), `Finding.title`, `Finding.severity`, `Finding.location`, `Finding.what is wrong`, `Finding.experience`, `Finding.demonstration` and `Finding.proposed fix`; write each one that could not be demonstrated as `### U-NN` with data-model.md `Unverified suspicion.id`, `Unverified suspicion.area`, `Unverified suspicion.suspicion`, `Unverified suspicion.tried` and `Unverified suspicion.needed`; drop each one shown to be wrong and add one to the number in `.orca/review/dropped.txt`
- [X] T024 [US1] For each finding T023 wrote in `specs/001-full-project-review/review/findings.md`: settle data-model.md `Finding.applies to` by trying its demonstration on the released tree (`$X/v2.8.1`, or `git show v2.8.1:<path>`); settle data-model.md `Finding.needs decision`: a finding needs a decision when its fix would touch anything under "Must not change without the owner's word" in contracts/change-boundaries.md, or when documentation and behaviour disagree and no automated check settles which is intended (spec.md, Edge Cases); such a finding gets the next `D-NN` at once, a stub in "Decision list" of `specs/001-full-project-review/review/report.md` (data-model.md `Decision item.id`, `Decision item.question`, `Decision item.from`) and the data-model.md `Finding.status` "waiting for a decision (D-NN)"; every other finding gets "no" and, until Phase 6 changes it, the status "not fixed" with data-model.md `Finding.reason` "its fix comes with the fixes (User Story 4)"
- [X] T025 [US1] Have each Critical and High finding in `specs/001-full-project-review/review/findings.md` demonstrated again by a reader who did not raise it (for an agent: a fresh subagent given only the finding's text and the repository); a finding that reader cannot reproduce goes back through T023 with clearer steps, or to the unverified list
- [X] T026 [US1] Fill `**Examined**` and `**Outcome**` for A03, A04, A05, A06, A08, A11 and A12 in `specs/001-full-project-review/review/findings.md` (data-model.md `Review area.examined`, `Review area.outcome`, `Review area.findings`, `Review area.not verified`)
- [X] T027 [US1] Write the seven principle sections of `specs/001-full-project-review/review/report.md` (data-model.md `Principle verdict.id`, `Principle verdict.verdict`, `Principle verdict.evidence`, `Principle verdict.findings`, `Principle verdict.scope note`), with the privacy read table from `.orca/review/candidates/A03.md` under P-IV; where the review could not settle a principle, say what it would take
- [X] T028 [US1] Write "Verdict on the unreleased work" in `specs/001-full-project-review/review/report.md` with its `**Rests on**:` line: "ready to ship" only when all four conditions of FR-030 hold (no Critical or High finding applies to the unreleased work; it breaks no principle; every check of `C-baseline` passed and its data-model.md `Check record.panel in step` is yes; the counted runs of T022 left no candidate open and nothing uncounted), otherwise "not yet" with the blocking finding ids or the missing evidence as the reason
- [X] T029 [US1] Run the checks of quickstart.md V2 on `specs/001-full-project-review/review/report.md` and correct the report until they give 7, 7, one line and 1

**Checkpoint**: The promises are judged. This is the minimum worth delivering: the owner can decide from `report.md` whether the unreleased work may ship. To deliver here, go to Phase 8.

---

## Phase 4: User Story 2 - See the product as its users do (Priority: P2)

**Goal**: The review takes the place of seven kinds of user and walks nineteen journeys. Where a user gets stuck becomes a finding; what a user needs and does not get becomes a ranked need that rests on evidence.

**Independent Test**: `specs/001-full-project-review/review/users.md` shows every walk step by step with what the user saw and one outcome; a finding that names a journey shows the same trouble when its walk is followed in the product; every need names who has it and its evidence; every feedback item has a status (quickstart.md V9, V10, V11).

### Reading and walking for User Story 2 (raises candidates)

- [X] T030 [US2] Fill the seven `### KN` sections of `specs/001-full-project-review/review/users.md` (data-model.md `User kind.comes for`, `User kind.set-up`, `User kind.journeys`) from spec.md FR-025, the walks table of contracts/users.md and what `README.md`, `docs/getting-started.md` and `docs/user-guide.md` say users come for; the set-up of K2 is the owner's own: a 219 px sidebar, the panel in Vietnamese, a model picked for each prompt, the fullest context level
- [X] T031 [P] [US2] Read what real users have said (research.md R13): `gh issue list --state all`, `gh pr list --state all` and `gh pr view <n> --comments` for each pull request, each call appended to `.orca/review/calls.txt`, and the thanks and reports recorded in `CHANGELOG.md`; reading only, nothing posted; write one row for each item (data-model.md `Feedback item.id`, `Feedback item.source`, `Feedback item.said`) and the number found, also when it is 0, to `.orca/review/candidates/feedback.md`
- [X] T032 [US2] Settle how the walks are done (research.md R13) and write it to `.orca/review/walks/README.md`: start `npm run web:dev` if nothing listens on port 5174; try a browser that can click, type and press keys on `http://localhost:5174/?mock=1` (Orca's embedded browser through the `orca` CLI, or another driven browser); if none is at hand, the walks go state by state through the preview's address parameters with `node scripts/shot-web.mjs` and through `mountPanel()` of `src/panel/testing.ts`; note the preview address that gives each kind of user their set-up (`mock=1` with `lang`, `width`, `theme`, `nomodels`, `nokeys`, `set` and `consent`, as `web/src/mock-orca.ts` and `web/src/main.tsx` read them)
- [X] T033 [P] [US2] Walk as K1, the new user (nothing set up: the preview with `fresh`, `nomodels=1` and `nokeys=1`; they read `README.md` and `docs/getting-started.md` first): J01 the first run up to a first enhanced prompt, J05 setting up and testing a first model (`docs/models.md`), J12 what they are told when no model is set, a key is missing or a model fails; for each walk write a draft record (data-model.md `Journey.where`, `Journey.steps` as "what the user does, then what they see", and a proposed `Journey.outcome`) and, under "Candidates", every point where this user is stuck, confused, surprised, slowed down or left without an answer (FR-027) and everything they need and do not get with its evidence (FR-028), to `.orca/review/walks/K1.md`
- [X] T034 [P] [US2] Walk as K2, the daily user (219 px, Vietnamese, sending straight to an agent): J02 enhancing and sending (`demo=`, `onestep=1`), J04 choosing the context and seeing what was sent (`options=1`), J05 switching models and a model that fails (`fallback=1`), J07 rules, structures and styles, J08 attaching a file or an image (`attach=1`), J09 finding, reusing and removing a past prompt (`entry=h1`, `toast=undo`), J12 an agent waiting for an answer (`blocked=1`, `toast=blocked`), no terminal, a long run, and J13 What's new after an update (`whatsnew=1`) and the way to the feedback forms; held against `docs/user-guide.md`; the same draft records and candidates as T033, to `.orca/review/walks/K2.md`
- [X] T035 [P] [US2] Walk as K3, the chat-view user (the agent runs in Orca's chat view: `chat=1`): J03 enhancing when Send becomes Copy: is it clear why, where to paste, and what "Send right after enhancing" does here; the same draft records and candidates as T033, to `.orca/review/walks/K3.md`
- [X] T036 [P] [US2] Walk as K4, the hands-off user (automatic enhancement on, the panel rarely open): J06 automatic enhancement from the terminal through its three modes (the preview's `hook=rewritten`, `hook=appended`, `hook=skipped`; the status bar item and the six commands; `orca plugin dev hook` against the development copy, reading only and appended to `.orca/review/calls.txt`; if Orca asks for an approval before loading the copy, that part is "could not be walked" and the copy is unloaded again afterwards) and J12 what this user learns when the hook skipped, ran out of time or changed their prompt; held against `docs/auto-enhance.md`; the same draft records and candidates as T033, to `.orca/review/walks/K4.md`
- [X] T037 [P] [US2] Walk as K5, the careful user (reads `docs/privacy.md` first, then turns switches off): J04 seeing exactly what was read and sent and unticking items, J11 every privacy switch and its explanation (`details=<switch>`, `ask=<switch>`; `set=<key>:<value>` and `consent=<key>` put a switch in a given state), what still happens with each switch off, and "delete everything"; hold each sentence of `docs/privacy.md` against what the walk shows; the same draft records and candidates as T033, to `.orca/review/walks/K5.md`
- [X] T038 [P] [US2] Walk as K6, the workflow user (works from skills, commands and specs: the unreleased work): J10 finding the skills and commands picker (`skills=1`, `skills=open`), typing `/` in the prompt box, using a project skill, turning on personal skills (`personal=1`; does the user understand what is read from their home folder before they agree, and can they undo it), and a spec-driven workflow from start to finish; note whether any page under `docs/` tells this user the feature exists; the same draft records and candidates as T033, to `.orca/review/walks/K6.md`
- [X] T039 [P] [US2] Walk as K7, the user in another language (the panel in Chinese, then in Spanish; requests written in that language): J02 enhancing and sending, J14 a request in Chinese and one in Spanish (is the answer in the same language, are the section names translated, does anything stay in English or Vietnamese), and how this user reaches their language in the language menu; the same draft records and candidates as T033, to `.orca/review/walks/K7.md`

### Demonstrating and recording for User Story 2

- [X] T040 [US2] Demonstrate every trouble candidate in `.orca/review/walks/` by following its walk again, and record it exactly as T023 does, in `specs/001-full-project-review/review/findings.md` under the area where it would be fixed, with data-model.md `Finding.journey` naming the walk (`JNN as KN`) and, in `Finding.experience`, which of the five troubles of FR-027 it is, what the user expected and what they got
- [X] T041 [US2] For each finding T040 wrote in `specs/001-full-project-review/review/findings.md`, settle data-model.md `Finding.applies to`, `Finding.needs decision`, `Finding.status` and `Finding.reason` as T024 does; a trouble whose fix would add something the product could not do before is not a finding but a need (FR-027): move it to the need candidates
- [X] T042 [US2] Have each Critical and High finding T040 wrote in `specs/001-full-project-review/review/findings.md` demonstrated again by a reader who did not raise it, as T025 does
- [X] T043 [US2] Write the needs under `## Needs` in `specs/001-full-project-review/review/users.md` from the need candidates in `.orca/review/walks/`, the feedback items still open in `.orca/review/candidates/feedback.md`, promises of `README.md`, `docs/` and the listing text in `orca-plugin.json` that the walks did not see kept, and things the product offers in one place and lacks in the matching place: each as `### N-NN` with data-model.md `Need.id`, `Need.need`, `Need.who`, `Need.situation`, `Need.evidence kind`, `Need.evidence`, `Need.weight`, `Need.ways to answer`, `Need.recommended`, `Need.touches` and `Need.rank`; leave out any candidate without evidence of one of the four kinds; build nothing
- [X] T044 [US2] Write `## Journeys` in `specs/001-full-project-review/review/users.md`: one `### JNN as KN: <name>` section for each of the nineteen walks of contracts/users.md from the drafts in `.orca/review/walks/` (data-model.md `Journey.id`, `Journey.name`, `Journey.walked as`, `Journey.where`, `Journey.steps`, `Journey.outcome`, `Journey.findings`, `Journey.needs`, `Journey.not verified`); then `## Feedback read` from `.orca/review/candidates/feedback.md` with the number of items and, for each, data-model.md `Feedback item.status` and `Feedback item.maps to`
- [X] T045 [US2] Write "What users need" in `specs/001-full-project-review/review/report.md` as contracts/report.md sets (how many feedback items were read, how the journeys were walked, the table of needs in rank order), and give the verdict on the unreleased work again in the light of the walk as K6 and the findings of this phase (FR-030)
- [X] T046 [US2] Run the checks of quickstart.md V9, V10 and V11 on `specs/001-full-project-review/review/users.md` and correct the file until V9 gives 7 and the same number twice (19 or more), V10 gives three equal numbers and V11 one line and its number

**Checkpoint**: The product has been seen through its users' eyes. The owner has a ranked list of what users need, with the evidence for each, and nothing has been built.

---

## Phase 5: User Story 3 - A complete, prioritized picture of the project's health (Priority: P3)

**Goal**: Every one of the sixteen areas has an outcome, findings are ordered by severity, and what could not be reviewed is said.

**Independent Test**: `specs/001-full-project-review/review/findings.md` has sixteen areas, each with what was examined and an outcome; ten findings picked at random can be reproduced from the report alone; the Summary of `specs/001-full-project-review/review/report.md` gives the counts, the five most important findings and what was not reviewed (quickstart.md V1 and V3).

### Reading for User Story 3 (raises candidates)

- [X] T047 [P] [US3] A01, by reading: check `src/prompts.ts`, `src/cli.ts`, `src/presets.ts` and `src/llm.ts` against the rewriter's rules in `AGENTS.md` (nothing about what the rewriter was or was not given, a follow-up stays a short message, section names in the request's language, lengths told in lines and words, `NOT_THE_PROJECT` last, and the leading command the unreleased work keeps); check `src/prompts.test.ts` and `src/structures.test.ts` for what they leave untested; name the evaluation cases still worth counting; append candidates to `.orca/review/candidates/A01.md`
- [X] T048 [US3] A01, by counting (research.md R6): for each case T047 named and T022 did not count, run `node scripts/eval-prompts.mjs --only <case> --runs 20 --parallel 4` on this tree and again with `--root "$X/v2.8.1"`; keep the running number of model calls in `.orca/review/eval-budget.txt` and stop at 160 (40 are kept for the fixes); add the counts to `.orca/review/candidates/A01.md`, with what the budget could not cover under "Not verified"
- [X] T049 [P] [US3] A02: read `src/context/index.ts`, `src/context/relevance.ts`, `src/context/stack.ts`, `src/context/instructions.ts`, `src/context/git.ts`, `src/context/activity.ts` and `src/context/agents.ts`: each context level collects what `docs/context-levels.md` says, limits and cuts come after masking, what the person is shown and can untick is what is sent, a cancel stops the gathering; draft cases in `src/zz-review-context.test.ts`; candidates in `.orca/review/candidates/A02.md`
- [X] T050 [P] [US3] A09: read `src/history.ts`, `src/rules.ts`, `src/presets.ts`, `src/attachments.ts`, `src/images.ts`, `src/image-limits.ts` and the clearing of data in `src/worker.ts`: a removed history entry is restored by its id within a minute, attached files are read only from the attachments folder and are gone after a day and with "delete everything", an image is recognised by its bytes, keys live only in the secret store, nothing saved for one project shows in another; draft cases in `src/zz-review-data.test.ts`; candidates in `.orca/review/candidates/A09.md`
- [X] T051 [P] [US3] A07, the rest: read `src/models.ts`, `src/llm.ts`, `src/cli.ts` and `src/catalog.ts`: the fallback chain, the per-model timeout that keeps time for the next model, the last model using the rest of the run, both API styles and a cut-off answer, a CLI model run in an empty temporary folder, the online model list behind its switch, errors reaching the panel as code and text through `src/messages.ts`; draft cases in `src/zz-review-models.test.ts`; append candidates to `.orca/review/candidates/A07.md`
- [X] T052 [P] [US3] A10, what each control does: read `src/panel/state.ts`, `src/panel/actions.ts`, `src/panel/view.ts`, `src/panel/setup.ts`, `src/i18n.ts` and `src/version.ts`, and the UI's own logic in `web/src/store.ts`, `web/src/attach.ts`, `web/src/whats-new.tsx`, `web/src/main.tsx`, `web/src/orca-runtime.ts` and `web/orca-bridge.ts`, against what `docs/user-guide.md` says each control does and against `src/panel.test.tsx`; look for a state the panel can reach and not leave, a control that does nothing in some state, a notice with no next step, a draft or a result lost on changing tab or project; draft cases in `src/zz-review-panel.test.tsx`; candidates in `.orca/review/candidates/A10-logic.md`
- [X] T053 [P] [US3] A10, the rest: with the preview and `node scripts/shot-web.mjs` take each remaining screen once in English at 380 px and once at 500 px, and at 300 px wherever 219 px showed a problem, into `.orca/review/shots/`; review keyboard use in the driven browser of T032 where there is one, else by reading `web/src/enhance.tsx`, `web/src/sections.tsx`, `web/src/common.tsx` and `web/src/components/` (focus order, roles and labels, Escape and Enter in dialogs and menus, Ctrl+Enter); compare `DESIGN.md` with `web/src/index.css`; judge again the known clipping of select values at 219 px; candidates in `.orca/review/candidates/A10-rest.md`, with keyboard use under "Not verified" where reading cannot settle it
- [X] T054 [P] [US3] A13: for each row of `.orca/review/rules.md` name the test that fails when the rule is broken; for the rows of principles IV, V and VII and every row marked "none", break the rule in a copy of the baseline (`git archive refs/review/001/baseline | tar -x -C "$X/mutate"`, never in the work tree) and run `orca plugin test "$X/mutate"`; if the tests cannot run there, say so under "Not verified" instead of touching the work tree; compare `web/src/mock-orca.ts` and `src/panel/testing.ts` with what the real host answers (two shapes of a workspace id, only an error's code and text passed on); candidates in `.orca/review/candidates/A13.md`
- [X] T055 [P] [US3] A14, what users read: check each statement of `README.md`, `docs/getting-started.md`, `docs/user-guide.md`, `docs/context-levels.md`, `docs/models.md`, `docs/settings.md`, `docs/auto-enhance.md`, `docs/rules-and-fixes.md`, `docs/privacy.md` and `docs/troubleshooting.md` that the walks of Phase 4 did not already hold against the product; compare `docs/readme/README.vi.md` and `docs/readme/README.zh-CN.md` with `README.md` section by section; look at the pictures in `assets/` and `docs/assets/` for anything the panel no longer shows; candidates in `.orca/review/candidates/A14-users.md`
- [X] T056 [P] [US3] A14, what contributors read: check that every file, function, constant and command named in `AGENTS.md`, `CONTRIBUTING.md`, `.specify/memory/constitution.md`, `DESIGN.md` and `.github/` exists and does what is said; compare `CHANGELOG.md` with `docs/changelog/CHANGELOG.vi.md` and `docs/changelog/CHANGELOG.zh-CN.md` (the same groups and bullets in the same order); a mismatch in a released changelog section is reported and needs a decision, never edited (contracts/change-boundaries.md); candidates in `.orca/review/candidates/A14-contributors.md`
- [X] T057 [P] [US3] A15: read `scripts/release.mjs` and `scripts/release-lib.mjs` against "Releases" in `AGENTS.md`; check that `scripts/e2e.mjs`, `scripts/shot-web.mjs`, `scripts/make-listing.mjs`, `scripts/eval-prompts.mjs`, `scripts/cut-icon.ps1` and `scripts/to-jpg.ps1` do what their headers say; read `.gitignore`, `.gitattributes`, `package.json`, `web/package.json` and `tsconfig.json`; settle the candidate of research.md that the untracked `specs/`, `.specify/`, `.claude/`, `DESIGN.md` and `.graphifyignore` stop a release, by giving the present `git status --porcelain --untracked-files=all` to `unexpectedChanges` of `scripts/release-lib.mjs` and never by running `scripts/release.mjs`; append candidates to `.orca/review/candidates/A15.md`
- [X] T058 [P] [US3] A16, one hour at most and Low unless it hides a defect: look for exports nothing imports, logic written twice, and parts of `src/worker.ts`, `web/src/enhance.tsx`, `src/panel/actions.ts` and `web/src/sections.tsx` that do several jobs at once; candidates in `.orca/review/candidates/A16.md`

### Demonstrating and recording for User Story 3

- [X] T059 [US3] Demonstrate and record every candidate T047 to T058 raised, exactly as T023 does, in `specs/001-full-project-review/review/findings.md` (the same data-model.md fields of `Finding` and `Unverified suspicion` that T023 cites); Low findings of one kind in one area share a single finding with a list of places
- [X] T060 [US3] For each finding T059 wrote in `specs/001-full-project-review/review/findings.md`, settle data-model.md `Finding.applies to`, `Finding.needs decision`, `Finding.status` and `Finding.reason` as T024 does
- [X] T061 [US3] Have each Critical and High finding T059 wrote in `specs/001-full-project-review/review/findings.md` demonstrated again by a reader who did not raise it, as T025 does
- [X] T062 [US3] Fill `**Examined**` and `**Outcome**` for A01, A02, A07, A09, A10, A13, A14, A15 and A16 in `specs/001-full-project-review/review/findings.md` (data-model.md `Review area.examined`, `Review area.outcome`, `Review area.findings`, `Review area.not verified`), so that all sixteen areas have an outcome
- [X] T063 [US3] Write "Not reviewed or not verified" in `specs/001-full-project-review/review/report.md` from the "Not verified" lists in `.orca/review/candidates/` and `.orca/review/walks/` and the limits research.md R9 names, each with why and what it would take; write "Method" (the passes made, what counted as a demonstration, how the journeys were walked, the model calls used out of 200 from `.orca/review/eval-budget.txt`, the number in `.orca/review/dropped.txt`)
- [X] T064 [US3] Write "Summary" in `specs/001-full-project-review/review/report.md` as contracts/report.md sets (the overall state, the table of counts by severity, the five most important findings, the verdict line, the five highest-ranked needs, the pointer to what was not reviewed), in at most 400 words outside its tables with Low findings grouped by theme, and give the verdict on the unreleased work again in the light of this phase's findings (FR-030)
- [X] T065 [US3] Run the checks of quickstart.md V1 on `specs/001-full-project-review/review/findings.md` until they give 16, 16 and 16, then follow quickstart.md V3 for ten findings picked at random and correct any whose steps do not show the problem

**Checkpoint**: The whole project has been looked at and the report can be read on its own. Nothing in the product has been changed yet.

---

## Phase 6: User Story 4 - Confirmed problems are fixed where no decision is needed (Priority: P4)

**Goal**: Every confirmed finding that needs no decision is fixed, most severe first, each behind a check that would catch it coming back, with all standard checks passing and the owner's work intact.

**Independent Test**: Each fixed finding in `specs/001-full-project-review/review/findings.md` names the test that fails without the fix and passes with it; the five standard checks pass; `git diff --stat refs/review/001/baseline -- . ':!specs'` lists nothing a finding does not name (quickstart.md V4).

### Tests for User Story 4 (required by FR-013)

> Each fix below starts with a test that fails for the reason the finding gives. The test goes into the file that already tests that part, not into a new scratch file.

### Implementation for User Story 4

- [X] T066 [US4] Write the fix queue `.orca/review/fix-queue.md`: every finding in `specs/001-full-project-review/review/findings.md` whose data-model.md `Finding.needs decision` is "no", ordered Critical, High, Medium, Low, each with the product files its fix touches and the test file that will hold its guard
- [X] T067 [US4] Fix every Critical finding of `.orca/review/fix-queue.md`, one at a time, by research.md R8: a snapshot `refs/review/001/before/F-NNN`; the failing test in the existing test file for that part; the smallest change that makes it pass, within contracts/change-boundaries.md (for a finding from a journey: wording, feedback and layout only); text a user sees with its English, Vietnamese, Chinese and Spanish entries in `src/i18n-dict.ts` in the same change; `npx tsc -p .` and `orca plugin test .`; `npm run web:build` when `web/` or a `src/` file the panel imports changed; a snapshot `refs/review/001/fix/F-NNN`; then data-model.md `Finding.status`, `Finding.guard` and `Finding.changed` in `specs/001-full-project-review/review/findings.md`
- [X] T068 [US4] Fix every High finding of `.orca/review/fix-queue.md` by the same steps as T067, recording data-model.md `Finding.status`, `Finding.guard` and `Finding.changed` in `specs/001-full-project-review/review/findings.md`
- [X] T069 [US4] Fix every Medium finding of `.orca/review/fix-queue.md` by the same steps as T067 (a rebuilt `src/web-dist` for the candidate of T009 is one of them, if it was confirmed); for a documentation fix with no automatic check, write the manual steps that verify it as data-model.md `Finding.guard`; a finding left unfixed gets its data-model.md `Finding.reason` in `specs/001-full-project-review/review/findings.md`
- [X] T070 [US4] Fix the Low findings of `.orca/review/fix-queue.md` whose fix changes no behaviour (wording, a comment or a document, code nothing uses, a missing test) by the same steps as T067, and give every other one its data-model.md `Finding.reason` in `specs/001-full-project-review/review/findings.md`; no rewrite beyond what a finding asks (FR-016)
- [X] T071 [US4] For each fix that changed the rewriter's instructions in `src/prompts.ts` or `src/cli.ts`: count 20 runs of the cases it concerns on the tree before the fix (export `refs/review/001/before/F-NNN` into `$X` and pass it with `--root`) and 20 after, with `node scripts/eval-prompts.mjs --only <case> --runs 20 --parallel 4`; write both counts into the finding's data-model.md `Finding.guard` in `specs/001-full-project-review/review/findings.md`; withdraw a fix whose counts are worse by the convention of research.md R6; stay within the 200 calls of `.orca/review/eval-budget.txt`
- [X] T072 [US4] Remove every scratch test `src/zz-review-*.test.ts(x)`: each is by now part of a real test file as a finding's guard, or deleted; `git status --porcelain --untracked-files=all` shows none
- [X] T073 [US4] Run `npx tsc -p .`, `orca plugin test .`, `orca plugin check .`, `orca plugin validate .` and `npm run web:build` on the fixed tree and confirm with `git diff --quiet refs/review/001/baseline -- orca-plugin.json src/manifest.test.ts` that the manifest and its fingerprints are untouched; a failure is traced to its fix through the `refs/review/001/before/` and `refs/review/001/fix/` snapshots and that fix is reworked or withdrawn
- [X] T074 [US4] Follow quickstart.md V4 on `specs/001-full-project-review/review/findings.md` (every fixed finding has a guard; try one or two guards against the snapshot before their fix), bring the count table in "Summary" of `specs/001-full-project-review/review/report.md` up to date, and give the verdict on the unreleased work again now that its findings are fixed or left (FR-030)

**Checkpoint**: What could be fixed without asking is fixed and guarded. The changes are uncommitted, on top of the owner's work, with a snapshot before and after each fix.

---

## Phase 7: User Story 5 - Decisions that belong to the owner are queued, not taken (Priority: P5)

**Goal**: Everything the owner reserved is presented as a short list of choices, each with a recommendation, and none of it has been done.

**Independent Test**: `specs/001-full-project-review/review/report.md` has a complete decision item for every finding held back, each with at least two options and the recommended one first, and one item that asks which needs to build next; the manifest is unchanged, no feature was removed or added, and nothing was pushed, merged or released (quickstart.md V6).

- [X] T075 [US5] Complete every `### D-NN` stub in "Decision list" of `specs/001-full-project-review/review/report.md` in the layout of contracts/finding.md: data-model.md `Decision item.options` (at least two, each with what it costs or causes), `Decision item.recommended` first with its reason, and an empty `Decision item.answer`; check that every finding whose status is "waiting for a decision" in `specs/001-full-project-review/review/findings.md` names its item
- [X] T076 [US5] Add to "Decision list" of `specs/001-full-project-review/review/report.md` the items that come from the review as a whole, only those that apply: which needs to build next (the recommended option names the highest-ranked needs of `specs/001-full-project-review/review/users.md` whose recommended way makes no user approve the plugin again); how to commit and land the fixes together with the unreleased work (a branch and a pull request as `CONTRIBUTING.md` sets, or the owner's way); whether to ship a patch release for fixed defects that apply to the released version; what to do with the untracked `specs/`, `.specify/`, `.claude/`, `DESIGN.md` and `.graphifyignore`; and whatever `.orca/review/decisions-draft.md` holds (an approval in the real Orca, more evaluation runs)
- [X] T077 [US5] Write the rows of `## Limits kept` in `specs/001-full-project-review/review/checks.md` for every limit of contracts/change-boundaries.md that needs no final snapshot, each with its proof and result (for a limit with no command: what was looked at in `.orca/review/calls.txt`); for a limit found crossed, follow "Whose change it is" in that contract: a change inside a `before/F-NNN` to `fix/F-NNN` pair is the review's, so that fix is withdrawn from its `before` snapshot and reported as a Critical finding against the review itself; a change in no pair is the owner's own, is listed under "State examined" in `specs/001-full-project-review/review/report.md` and is never undone
- [X] T078 [US5] Check every decision item in `specs/001-full-project-review/review/report.md` against data-model.md `Decision item.options` and `Decision item.recommended` (the consequence for users stated, answerable with one choice), and add the decisions to "Summary", one line each

**Checkpoint**: The owner has the choices in front of them and nothing reserved has been touched.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Close the review: clean up, measure again, prove the limits, deliver. This phase is run at every delivery, also one that stops after an earlier phase.

- [X] T079 Clean up as "Must not leave behind" in contracts/change-boundaries.md sets: no `src/zz-*.test.ts(x)`, no development plugin loaded (`orca plugin list`), the preview server stopped (nothing listening on port 5174), the scratch folder `$X` of `.orca/review/scratch-path.txt` removed; compare `git status --porcelain --untracked-files=all` with the listing in `.orca/review/start.txt` and account for every new line
- [X] T080 Write the final snapshot `refs/review/001/final` with the `snap` function of research.md R1 and note its hash in `.orca/review/start.txt`
- [X] T081 Record `C-final` in `specs/001-full-project-review/review/checks.md`: the checks of T008 and the build of T009 (here the built `src/web-dist` stays), with data-model.md `Check record.when`, `Check record.state`, `Check record.per check`, `Check record.panel in step` and `Check record.notes`; every exit code 0 and no fewer tests than `C-baseline`; if the build changed `src/web-dist` although no fix asked for it, put it back from `refs/review/001/final` and say in the notes that the panel is still out of step, with the finding that holds it
- [X] T082 Complete `## Limits kept` in `specs/001-full-project-review/review/checks.md` with a row for every limit of contracts/change-boundaries.md, those that compare `refs/review/001/baseline` with `refs/review/001/final` included (quickstart.md V6 and V8); list every difference that lies in no `before/F-NNN` to `fix/F-NNN` pair under "State examined" in `specs/001-full-project-review/review/report.md` as changed by the owner during the review, and undo none of them
- [X] T083 Bring `specs/001-full-project-review/review/report.md`, `specs/001-full-project-review/review/findings.md` and `specs/001-full-project-review/review/users.md` to their final state: the Summary exists, is at most 400 words outside its tables and holds the count table, the five most important findings with their status, the verdict line, the five highest-ranked needs and the decisions; every finding waiting for a decision has a complete decision item (complete the stubs now if Phase 7 was not run); under each principle found broken, whether it holds at the final snapshot; the final numbers in "Method"; every part an early delivery did not reach says "not examined in this delivery"
- [X] T084 Run quickstart.md V1 to V11 against `specs/001-full-project-review/review/report.md`, `specs/001-full-project-review/review/findings.md`, `specs/001-full-project-review/review/users.md` and `specs/001-full-project-review/review/checks.md` (for an early delivery: those of the parts reached) and correct the deliverables until each passes; say in "Summary" whatever cannot pass and why
- [X] T085 Give the owner the closing message in Vietnamese, in the order contracts/report.md sets, naming `specs/001-full-project-review/review/report.md`, `specs/001-full-project-review/review/findings.md`, `specs/001-full-project-review/review/users.md` and `specs/001-full-project-review/review/checks.md`, and saying plainly that nothing was pushed, merged or released, that nothing new was built, and that the changes are uncommitted

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 comes before everything: no file may change before the baseline snapshot exists. T002 to T007 follow it and can run together.
- **Foundational (Phase 2)**: Needs Setup. Blocks every story. T008, T009 and T011 run in that order (the build must not change files while the checks or the real Orca read them); T010 can run beside them.
- **User Story 1 (Phase 3)**: Needs Foundational.
- **User Story 2 (Phase 4)**: Needs Foundational. It reads and walks, so it does not depend on User Story 1; it runs after it because harm comes before inconvenience, and its last step gives the verdict on the unreleased work again.
- **User Story 3 (Phase 5)**: Needs Foundational, and builds on User Story 1: the seven areas User Story 1 examines are not examined again, so "all sixteen areas" is reached only with both. Its reading of the user's pages skips what the walks of User Story 2 already held against the product.
- **User Story 4 (Phase 6)**: Needs findings to fix. It can follow any of the first three stories.
- **User Story 5 (Phase 7)**: Needs findings or needs to hold back. It can follow any of the first three stories, and is complete only after whichever of the others are run.
- **Polish (Phase 8)**: Run at every delivery, after the last story that is going to be delivered.

### User Story Dependencies

- **US1 (P1)**: Independent. Its output, seven verdicts and a verdict on the unreleased work, stands on its own.
- **US2 (P2)**: Independent of the areas. Its output, the walks and the ranked needs, stands on its own; its findings are filed under the sixteen areas.
- **US3 (P3)**: Adds nine areas to the seven of US1. Does not change anything US1 or US2 wrote.
- **US4 (P4)**: Works on the findings of the stories before it. Dropping it turns the review into a report (spec.md, Assumptions): every finding then stays "not fixed" with its reason.
- **US5 (P5)**: Works on the findings held back and on the needs. Never blocked by US4.

### Within Each User Story

- Reading and walking tasks raise candidates; nothing is a finding until T023 (US1), T040 (US2) or T059 (US3) has demonstrated it.
- In US1, T012 comes first: the other reading tasks use its list of what the unreleased work reads and which instructions it changes.
- In US2, T030 and T032 come before the walks; T043 comes before T044, which names the needs by their ids.
- In US3, T048 follows T047: it counts the cases that task named.
- In US4, the order is by severity, and inside a fix: snapshot, failing test, fix, checks, snapshot, record.
- A story's last task is its own check from quickstart.md.

### Parallel Opportunities

- Setup: T002 to T007.
- Foundational: T010 beside T008, T009 and T011.
- US1: T013 to T022, ten tasks over different files, after T012.
- US2: T031 beside T030 and T032; then T033 to T039, seven groups of walks, one per kind of user.
- US3: T047 and T049 to T058, eleven reading tasks.
- US4, US5 and Polish are sequential: fixes share product files, and the decision list is one section of one file.
- The preview server on port 5174 is shared: a task that needs it starts it only if nothing listens there, and only the clean-up of Phase 8 stops it.

---

## Parallel Example: User Story 1

```bash
# After T012, raise the candidates of the promises pass side by side (research.md R3, groups 1 to 4):
Task: "A03: every read from the code, traced through preview, run and hook; the privacy read table in .orca/review/candidates/A03.md"
Task: "A04: crafted-input cases in src/zz-review-secrets.test.ts; candidates in .orca/review/candidates/A04.md"
Task: "A05: every send path against principle V; candidates in .orca/review/candidates/A05.md"
Task: "A06: the three hooks, the commands, the status bar; candidates in .orca/review/candidates/A06.md"
Task: "A08: workspace ids compared without namesWorkspace; candidates in .orca/review/candidates/A08.md"
Task: "A07: runs that outlast a request; candidates in .orca/review/candidates/A07.md"
Task: "A12: the manifest against v2.8.1 and its fingerprints; candidates in .orca/review/candidates/A12.md"
Task: "A10 text: strings not through t(), new entries in four languages; candidates in .orca/review/candidates/A10-text.md"
Task: "A10 pictures: the panel at 219 to 500 px; candidates in .orca/review/candidates/A10-pictures.md"
Task: "A01 counted runs for the verdict; counts in .orca/review/candidates/A01.md"

# Then one reader demonstrates them (T023), so that raising and demonstrating stay apart.
```

## Parallel Example: User Story 2

```bash
# After T030 and T032, one reader takes the place of each kind of user:
Task: "Walk as K1, the new user: J01, J05, J12; drafts in .orca/review/walks/K1.md"
Task: "Walk as K2, the daily user at 219 px in Vietnamese: J02, J04, J05, J07, J08, J09, J12, J13; drafts in .orca/review/walks/K2.md"
Task: "Walk as K3, the chat-view user: J03; drafts in .orca/review/walks/K3.md"
Task: "Walk as K4, the hands-off user: J06, J12; drafts in .orca/review/walks/K4.md"
Task: "Walk as K5, the careful user: J04, J11; drafts in .orca/review/walks/K5.md"
Task: "Walk as K6, the workflow user: J10; drafts in .orca/review/walks/K6.md"
Task: "Walk as K7, the user in another language: J02, J14; drafts in .orca/review/walks/K7.md"
```

## Parallel Example: User Story 3

```bash
Task: "A01 by reading: src/prompts.ts, src/cli.ts against the rewriter's rules; candidates in .orca/review/candidates/A01.md"
Task: "A02: the context levels; candidates in .orca/review/candidates/A02.md"
Task: "A09: saved data; candidates in .orca/review/candidates/A09.md"
Task: "A10 logic: what each control does; candidates in .orca/review/candidates/A10-logic.md"
Task: "A13: break a rule in a copy under $X/mutate and see whether a test fails; candidates in .orca/review/candidates/A13.md"
Task: "A14 users: README and docs/ against the code; candidates in .orca/review/candidates/A14-users.md"
Task: "A14 contributors: AGENTS.md, CONTRIBUTING.md, the changelogs; candidates in .orca/review/candidates/A14-contributors.md"
Task: "A15: the release script and the repository; candidates in .orca/review/candidates/A15.md"
Task: "A16: maintainability, one hour at most; candidates in .orca/review/candidates/A16.md"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup (the snapshot first).
2. Phase 2: Foundational.
3. Phase 3: User Story 1.
4. **Stop and check**: quickstart.md V2. The owner knows whether the plugin keeps its promises and whether the unreleased work may ship.
5. To deliver at this point, run Phase 8 (T079 to T085): it writes the second check record, the Summary and the decision items for what was found, and marks the parts not reached as "not examined in this delivery".

### Incremental Delivery

1. Setup and Foundational: the state is frozen and measured.
2. User Story 1: the promises verdict (the MVP).
3. User Story 2: the product through its users' eyes, and what they need.
4. User Story 3: all sixteen areas, a report that can be read on its own.
5. User Story 4: the fixes, each guarded, all checks passing.
6. User Story 5: the decision list.
7. Polish: the final checks, the proof of the limits, the closing message.

Each step leaves the earlier ones as they were. Stopping after any of them and running Phase 8 leaves the owner a complete delivery of what was reached.

### Side by Side

The reading and walking tasks marked [P] can go to several readers at once, in the seven groups of research.md R3. Demonstrating (T023, T040, T059), fixing (Phase 6) and the decision list (Phase 7) stay with one reader, in order.

---

## Notes

- [P] tasks write different files and wait for no unfinished task.
- A candidate is not a finding. Only T023, T040 and T059 write findings, and only after a demonstration.
- A need is not a finding and not a task: it is written down with its evidence and ranked, never built.
- Never commit, push, merge, tag, release or post. Take a snapshot instead (research.md R1).
- Never mutate the work tree to try a rule: use the copy under `$X`.
- Never undo a change the review did not make: what lies in no before-and-after pair of snapshots is the owner's own.
- Never type into a real terminal or agent, never call `data.clear` with `all` in the development plugin, never change the focused workspace, never read or print a real key (contracts/change-boundaries.md).
- Keep each file's own line endings when editing (`.gitattributes` is `* -text`; some files are CRLF).
- Read a command's exit code from the command itself, not from a pipe behind it.
- Stop at any checkpoint to check the story on its own.
