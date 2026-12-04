# Research: Full Project Review

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-12-03, revised 2026-12-04

The Technical Context had no open "NEEDS CLARIFICATION". What had to be settled was how to carry out a review of this size without risking the owner's uncommitted work, without leaving the machine, and with findings that can be trusted. Each decision below says what was chosen, why, and what was set aside. "Measured" means it was run on this machine on 2026-12-03.

## R1. The state under review, and keeping the owner's work safe

**Decision**: Before anything else, write a snapshot of the whole work tree (tracked changes and untracked files, ignored files left out) as a commit under a private ref, `refs/review/001/baseline`. Write one right before and one right after each fix (`refs/review/001/before/F-NNN`, `refs/review/001/fix/F-NNN`) and one at the end (`refs/review/001/final`). The snapshot is built through a temporary index, so the work tree, the real index, the branches and the stash list are not touched:

```sh
snap() {   # snap <name>
  idx="$(mktemp)"; rm -f "$idx"
  tree=$(GIT_INDEX_FILE="$idx" sh -c 'git read-tree HEAD && git add -A && git write-tree')
  commit=$(git commit-tree "$tree" -p HEAD -m "review snapshot: $1")
  git update-ref "refs/review/001/$1" "$commit"; rm -f "$idx"; echo "$commit"
}
```

**Rationale**: The spec asks that none of the uncommitted work be lost (SC-008), that the review say which state it examined (FR-001) and that its changes be distinguishable (FR-017). A snapshot answers all three: its hash names the state, and the two snapshots around a fix show that fix alone (`git diff refs/review/001/before/F-NNN refs/review/001/fix/F-NNN`). The pairs also settle whose change something is: the owner may keep working while the review runs, and whatever differs between baseline and final without lying inside such a pair was changed by the owner. It is noted in the report and never undone. Nothing is pushed: `git push` and `scripts/release.mjs` send `main` and the version tag only. Removing the refs afterwards is one command (`git for-each-ref --format='%(refname)' refs/review/001 | xargs -n1 git update-ref -d`).

**Measured**: a dry run through `git write-tree` took 2.5 s and covered 132 paths (27 modified, 105 added); `git status`, `HEAD` and the stash list were identical before and after.

**Alternatives considered**:
- *Commit the work in progress to a branch first.* Clean, but it is the owner's commit to make, and a branch changes what `scripts/release.mjs` and the owner see. Offered as a decision item instead.
- *`git stash`.* It takes the changes out of the work tree, and `git stash create` leaves untracked files out, which here include `src/context/ecosystem.ts`.
- *A patch file plus copies of the untracked files.* Works, but nothing checks it is complete, and comparing against it is by hand.
- *A separate worktree for the fixes.* The fixes must sit on top of the uncommitted work, which a worktree does not have.
- *One snapshot after each fix only.* Fixes are made in order of severity, not of id, so the snapshot "before" a fix could not be found again, and a change the owner made in between would be taken for the review's.

## R2. Where the review's own files live

**Decision**: The deliverables are four Markdown files under `specs/001-full-project-review/review/`: `report.md`, `findings.md`, `users.md`, `checks.md` (shapes in [contracts/report.md](contracts/report.md) and [contracts/users.md](contracts/users.md)). Notes, pictures and logs go to `.orca/review/`, which `.gitignore` already covers: candidates under `candidates/`, drafts of the walks under `walks/`, pictures under `shots/`, and `calls.txt`, the list of every `orca plugin dev` and `gh` call the review makes. Exported trees go to a scratch folder outside the repository (`$X`), so that no second manifest sits inside the plugin's folder. Scratch tests are `src/zz-review-*.test.ts` and are deleted or turned into real tests before the end. The review commits nothing.

**Rationale**: The report belongs with the spec it answers. `.orca/` is where this project already keeps scratch pictures and evaluation logs. A finding must be reproducible from its steps, so it never depends on a scratch file surviving.

**Alternatives considered**: One file per area or per journey (35 files for what is mostly short); a report outside the repository (the owner would have to find it); GitHub issues (public, and an outward action the owner has not asked for).

## R3. How the review is carried out

**Decision**: Three passes, as the spec's priorities ask. Pass one checks the seven principles, starting with the unreleased diff, and ends with the verdict on the unreleased work. Pass two takes the user's place (R13). Pass three covers the remaining areas. Inside a pass the reading tasks only read, so they may be done side by side in these groups:

| Group | What | Principles |
|-------|------|------------|
| 1 | A11, A03, A04 | IV |
| 2 | A05, A06 | V |
| 3 | A12, A08, A07 | I, II, VII |
| 4 | A10 (and the i18n tables) | III, VI |
| 5 | The journeys, one group of walks per kind of user; the feedback | all |
| 6 | A01, A02, A09 | quality gates |
| 7 | A13, A14, A15, A16 | governance |

Whatever a pass raises is a *candidate*. It becomes a finding only when demonstrated (R4), and for Critical and High the demonstration is repeated by a reader who did not raise it. A candidate that cannot be demonstrated goes to the unverified list with what was tried; one that is shown to be wrong is dropped, and the report gives only the number dropped.

**Rationale**: SC-003 asks that of ten spot-checked findings at least nine be real. Reviews fail that bar when a plausible reading is reported as fact. Separating "raised" from "demonstrated" is the cheapest protection, and it is also what FR-007 says.

**Alternatives considered**: A single front-to-back reading (the promises would be judged last and the report would mix certainty levels); reporting everything raised with a confidence label (pushes the verification onto the owner).

## R4. What counts as a demonstration

**Decision**: One of five forms, chosen by area:

1. **A failing test** under Orca's runner, the form for anything in `src/`. It starts as `src/zz-review-<slug>.test.ts` and, if the finding is fixed, moves into the test file that already covers that part.
2. **A command and its output**, for tooling, the manifest and the repository (for example `git diff v2.8.1 -- orca-plugin.json`).
3. **A picture of the panel** from the sample-data preview: `npm run web:dev`, then `node scripts/shot-web.mjs <absolute out.png> 500 <height> "mock=1&width=219&lang=vi&theme=dark&tab=..."`. Headless Edge lays out no narrower than 500 px, so the panel is drawn narrow inside a 500 px window. A picture that differs once is taken again before it is believed.
4. **The real Orca, reading only**: `node scripts/e2e.mjs` (the development copy `local.enhance-prompt`, its own empty storage).
5. **A count over repeated runs** of `node scripts/eval-prompts.mjs`, for the rewriter (R6).

Whether a finding affects the released version is settled by trying the same demonstration on an export of the tag (`git archive v2.8.1 | tar -x -C "$X/v2.8.1"`, in the scratch folder outside the repository) or by `git show v2.8.1:<path>`.

**Rationale**: These are the project's own ways of proving things (`AGENTS.md`, "End-to-end in the real Orca" and "Live preview"), so a finding arrives in a form the owner already trusts and can rerun.

**Alternatives considered**: Reasoning from the code alone (allowed only for the unverified list and for macOS and Linux behaviour, R9); driving the installed plugin (it holds the owner's real data, FR-022).

## R5. The standard checks before any change

**Decision**: Record them again as the first act of the review, after the baseline snapshot, in this order: `npx tsc -p .`, `orca plugin test .`, `orca plugin check .`, `orca plugin validate .`, then `npm run web:build` followed by `git diff --stat refs/review/001/baseline -- src/web-dist`. Right after that comparison `src/web-dist` is put back as it was (`git restore --source=refs/review/001/baseline --worktree -- src/web-dist`). Each exit code is read from the command itself, not from a pipe behind it.

**Measured** (HEAD `7d07377` plus the uncommitted work, 2026-12-03 22:31 local):

| Check | Result | Time |
|-------|--------|------|
| `npx tsc -p .` | exit 0 | 16 s |
| `orca plugin test .` | exit 0: 267 of 267 tests, 36 files | 11 s |
| `orca plugin check .` | exit 0 | 1 s |
| `orca plugin validate .` | exit 0 | 1 s |
| `npm run web:build` | not run during planning | |

**Rationale**: `npm run web:build` rewrites `src/web-dist`, so it waits until the snapshot exists. If it changes those files, the shipped panel was out of step with its source: a candidate for area A15. Measuring must not itself change the product (every change traces back to a finding, FR-016, and a report-only review changes nothing), so the built files are put back at once, and the rebuild becomes a fix like any other, in its turn. The table above is a planning measurement; the record that counts is the one taken at the start of the review, because the owner may have changed the tree in between. A check that fails at the start, or a panel out of step, blocks the "ready to ship" verdict (FR-030).

**Alternatives considered**: Trusting the planning run as the baseline (the tree can move); skipping `web:build` (the constitution lists it as a gate); keeping the rebuilt files (a product change with no finding behind it yet).

## R6. Judging the rewriter without overspending

**Decision**: The live evaluation runs through Claude Code `haiku` on the owner's subscription, as the project already does. Budget: **200 model calls** for the whole review, spent in three places:

1. **In the promises pass, at most 135 calls.** The constitution asks that a change to the rewriter's instructions be counted over repeated runs, and the unreleased work changes `src/prompts.ts` (+97 lines), so the verdict on it cannot be "ready to ship" without this (FR-030). One run of all 15 cases on the current tree, to find candidates only (15 calls; one run proves nothing either way). The two cases the unreleased work adds (`slash command /tdd`, `Spec Kit /speckit.specify`), 20 runs each on the current tree (40 calls; they have no released counterpart). Each existing case that the single run or the reading of the changed instructions puts in doubt: `--only <case> --runs 20 --parallel 4` on the current tree and, with `--root`, on the export of `v2.8.1` (40 calls a case, two cases at most in this pass).
2. **In the breadth pass**, further cases in doubt, up to a running total of 160.
3. **For the fixes, 40 calls kept back**: 20 runs before and 20 after for a fix that changes the rewriter's instructions (FR-018).

How a count is read (this review's convention, stated so that two readers reach the same answer): a case counted on both trees is a candidate when the current tree is right in at least 5 fewer of 20 runs than `v2.8.1`; a new case is a candidate when it is right in fewer than 15 of 20. A smaller difference is within what repeated runs of one wording have shown in this project.

What the budget cannot cover is listed as not verified, the verdict then says "not yet" with that as its reason, and running further is a decision item.

**Rationale**: Experience in this project: verdicts flip between runs, 8 runs misled where 20 did not, and 20 runs of one case take about 3 minutes at `--parallel 4`. A cap keeps the cost to the owner's subscription known in advance (FR-021).

**Alternatives considered**: 20 runs of every case on both trees (about 560 calls); judging from single runs (ruled out by the constitution); counting only in the breadth pass (the verdict on the unreleased work would be given before the evidence it needs); another model or an API key (needs a credential the owner has not named).

## R7. The real Orca

**Decision**: Use `node scripts/e2e.mjs` as it is. It loads this folder as `local.enhance-prompt` beside the installed `cattfan.enhance-prompt`, with its own empty storage, reads only, and unloads. Every check it reports as failed becomes a candidate like any other. If Orca asks for an approval fingerprint, approving is the owner's act: the review stops there, lists the affected checks as not verified and adds one decision item. In the development copy the review never calls `data.clear` with `all` (the attachments folder is shared with the installed plugin), never sends to a terminal, never launches an agent and never changes the focused workspace. Every `orca plugin dev ...` call the review makes itself is written, as typed, to `.orca/review/calls.txt`, so that these limits can be checked afterwards.

**Measured**: `orca plugin list` shows `cattfan.enhance-prompt 2.8.1 running` and no development copy loaded. `orca plugin validate .` says loading needs `--approve <fingerprint>`; whether an earlier approval of this folder still stands is not known until the script is run.

**Rationale**: FR-022 and principle V. Some defects only show against the real host (the two shapes of a workspace id were invisible in every mock), so a read-only pass there is worth having, but nothing it could find is worth a risk to the owner's data.

**Alternatives considered**: Temporary logging handlers in the worker to see what the host answers (kept as a fallback for one named question, restored at once); skipping the real host (principle VII would rest on mocks alone).

## R8. How a fix is made

**Decision**: One finding, one change:

1. A snapshot `refs/review/001/before/F-NNN`.
2. A test that fails for the reason the finding gives, in the file that already tests that part.
3. The smallest change that makes it pass. Text a user sees gets its four language entries in the same change. For a finding from a journey the change stays within wording, feedback and layout (FR-027).
4. `npx tsc -p .` and `orca plugin test .`; `npm run web:build` if `web/` or a `src/` file the panel imports changed.
5. A snapshot `refs/review/001/fix/F-NNN`, and the finding's record updated with the files touched and the guarding test.

All five checks run once more after the last fix. Changes stay uncommitted on top of the owner's work; how to commit and land them, with the unreleased work, is a decision item.

**Rationale**: FR-012 to FR-017. A pair of snapshots around each fix gives each finding its own diff without the review writing to any branch.

**Alternatives considered**: A branch and commit per fix (cleaner history, but it would have to carry the owner's uncommitted work first: their call); fixing in batches by file (a regression could not be traced to a finding).

## R9. What the review will not be able to settle

**Decision**: Named in advance, and reported under "not reviewed or not verified" (FR-009) rather than passed over:

- **macOS and Linux behaviour**: paths, the home folder, process handling. By reading only.
- **API-key model paths against a real endpoint**: only through tests with a stand-in for the network, unless the owner names a key.
- **Keyboard-only use of the panel**: the preview's picture script cannot press keys. Where a browser that can be driven is at hand (R13), the journeys are also walked by keyboard; everything else is by reading roles, focus handling and key handlers.
- **Chinese and Spanish wording quality**: completeness, placeholders and consistency with the English and Vietnamese entries are checked mechanically and by reading. Whether a sentence reads naturally to a native speaker is not claimed.
- **The public listing page and the catalog**: not fetched; the manifest and the repository are what the review can see.

**Rationale**: A review that implies it checked what it could not is worse than one with a stated edge.

## R10. The panel at the sizes people use

**Decision**: Widths 219, 300, 380 and 500 px. Vietnamese and Spanish at 219 px in both themes for every screen and dialog (the longest labels at the narrowest width); all four languages, both themes and all four widths for the screens the unreleased work adds or changes; one English picture at 380 px and one at 500 px for each remaining screen ("380 px and wider": 500 px is also the width a headless window lays out by itself). The preview's address parameters (`tab`, `options`, `attach`, `blocked`, `chat`, `nomodels`, `nokeys`, `hook`, `entry`, `toast`, `onestep`, `details`, `ask`) reach the states.

**Rationale**: The constitution says 220 px; the owner's own sidebar measured 219 px on 2026-11-15, and the listing pictures are drawn at 380 px, which is why narrow-width defects have slipped through before. One known case to judge again rather than rediscover: select values clip without an ellipsis at that width, left as it was because the fix touches a shared component.

**Alternatives considered**: The full matrix for every screen (4 languages x 2 themes x 4 widths for about 20 states: several hundred pictures for little extra); 380 px only (misses what the owner sees).

## R11. Tools on this machine

**Measured**: Node 26.13.0, npm 11.20.0, Orca CLI 1.4.287 (the plugin needs 1.4.248 or later), git 2.55.0, gh 2.97.0, Claude Code 2.1.335. `web/node_modules` and `.orca/types` are present. Edge or Chrome is needed for pictures and is found by `scripts/shot-web.mjs`.

**Known risks**: Orca can update itself mid-session, and `orca` is then missing for a few minutes: do the work that needs no `orca`, come back, and run `orca plugin types .` again before `tsc`. Files in this repository keep their own line endings (`.gitattributes` is `* -text`, some files are CRLF): edits must not rewrite them. The test runner prints a Node deprecation warning (`DEP0205`, `module.register()`) that comes from the runner, not from the plugin.

## R12. Languages of the deliverables

**Decision**: Everything written into the repository is in English. The summary the owner receives when the review ends is in Vietnamese and follows the same headings as the report's summary ([contracts/report.md](contracts/report.md)).

**Rationale**: FR-023, and the repository's own practice: code, documentation and commit messages in English, conversation with the owner in Vietnamese.

## R13. Standing where a user stands

**Decision**: Seven kinds of user (spec FR-025), fourteen journeys (FR-026), nineteen walks (which kind walks which journey: [contracts/users.md](contracts/users.md)). A walk is done in that user's set-up (language, sidebar width, theme, models, switches), step by step, writing down what the user does and what they see, by the first of these that is at hand:

1. A browser that can click, type and press keys, on the sample-data preview (`http://localhost:5174/?mock=1&...`): Orca's embedded browser through the `orca` CLI, or any other driven browser.
2. Where none is at hand: state by state through the preview's address parameters with `scripts/shot-web.mjs`, and through the panel's own logic with `mountPanel()` (`src/panel/testing.ts`) for what happens between two states. The journey's record says which way it was walked.
3. For what only the real host shows (the hook, the status bar, the commands): `orca plugin dev request` and `orca plugin dev hook` against the development copy, reading only (R7).

The pages a user reads are part of the walk: the new user reads `README.md` and `docs/getting-started.md` first, the careful user reads `docs/privacy.md`, and what those pages promise is held against what the walk shows.

What real users have said is read first: `gh issue list --state all` and `gh pr list --state all` with their comments, and the thanks and reports recorded in `CHANGELOG.md`. Reading only; nothing is posted.

A need is recorded only with evidence of one of four kinds: a user report, a journey that was not completed or was completed with trouble, a promise of the product's own pages that it does not keep, or something offered in one place of the product and lacking in the matching place. The line between a finding and a need: if the product already claims to do the thing and fails or hides it, it is a finding; if the product never offered it, it is a need. Needs are ranked by what the user does without it (cannot finish first), then by how many kinds of user have it, then by how often it arises.

**Measured** (2026-12-03): the public repository has no issues, three pull requests (one from an outside contributor: the Spanish translation), discussions switched off, 9 stars.

**Rationale**: The owner asked for the review to take the user's place and see what they need. With almost no direct feedback to read, the honest sources left are the product's own promises and what happens when someone follows them. The owner's daily use covers one of the seven kinds; the other six are where a problem nobody has seen is most likely. Requiring evidence keeps the list from turning into the reviewer's wishes, and keeping needs apart from findings keeps the review from building features nobody decided on (FR-019).

**Alternatives considered**: Asking or surveying users (none can be reached through the project, and the review posts nothing); usage numbers (the plugin collects none, by its listing policy); comparing with other plugins (a source of ideas for ways to answer a need, never evidence that this product's users have it); a checklist of interface rules without journeys (finds inconsistencies, but not where a task breaks down).

## Candidates noticed while planning

Not findings yet: each still has to go through R3 and R4 during the review.

- `scripts/release.mjs` refuses to run while anything but the release files is changed or untracked (`git status --porcelain --untracked-files=all`). `specs/`, `.specify/`, `.claude/`, `DESIGN.md` and `.graphifyignore` are untracked today, so the next release stops until they are committed or ignored. Likely a decision item (area A15).
- The uncommitted work changes `.gitignore` and adds a 756-line module that reads outside the workspace. It is the first thing the review reads (area A11).
- The constitution's "220 px" and the owner's measured 219 px differ by one pixel; the review looks at 219.
- The product offers four feedback forms and a feedback button, and the public repository has no issues. The feedback journey (J13) checks whether a user can actually reach the forms from the panel.
- The code has privacy switches that the first draft of the spec did not list (`allowOtherAgents`, `allowAgentActivity`, `allowEditorSaves`, `allowOpenFiles`): the privacy read table is built from the code, not from a list.
