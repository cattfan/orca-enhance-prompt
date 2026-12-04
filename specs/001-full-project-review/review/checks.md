# Full Project Review: Checks

## C-baseline

- **When**: 2026-12-03T17:30:53.358Z (2026-12-04 00:30 local)
- **State**: `refs/review/001/baseline` = `0f262ce33159dac6423d9414f261951abb6edd97` (HEAD `7d07377` plus the owner's uncommitted work)

| Check | Exit code | Time | Result |
|-------|-----------|------|--------|
| `npx tsc -p .` | 0 | 10 s | no type errors |
| `orca plugin test .` | 0 | 12 s | 267 passed, 0 failed, 0 skipped, 36 test files |
| `orca plugin check .` | 0 | 1 s | `orca-plugin.json: ok` |
| `orca plugin validate .` | 0 | 1 s | valid; loading it needs an approval fingerprint |
| `npm run web:build` | 0 | 5 s | `src/web-dist` unchanged against the baseline |

- **Panel in step**: yes. The build left `src/web-dist` byte for byte as the baseline has it (`git diff --stat refs/review/001/baseline -- src/web-dist` printed nothing), so the built panel matches its source. `src/web-dist` was put back from the baseline all the same and `git diff --quiet refs/review/001/baseline -- src/web-dist` exits 0.
- **Notes**: nothing failed. Outputs are in `.orca/review/base-*.txt`.

## C-final

- **When**: 2026-12-03T23:56:28Z (2026-12-04 06:56 local), on the tree with every fix in; the final snapshot was written after the cleanup at 2026-12-04T00:05:19Z
- **State**: `refs/review/001/final` = `de0f36cab2ab0e06288c8320326d12724f23d11a`. Its product tree is the one the checks ran on (`refs/review/001/fixed` = `38b65824f6673f490181732d6e624abdb9de298f`): the two differ only in `specs/001-full-project-review/review/findings.md`, the review's own file. The review's files got their last wording after this snapshot, since they name its hash; `refs/review/001/delivered` holds them as delivered, and `git diff --stat refs/review/001/final refs/review/001/delivered -- . ':!specs'` prints nothing.

| Check | Exit code | Time | Result |
|-------|-----------|------|--------|
| `npx tsc -p .` | 0 | 11 s | no type errors |
| `orca plugin test .` | 0 | 19 s | 374 passed, 0 failed, 0 skipped (267 at the baseline: 107 more), 38 test files (36 at the baseline) |
| `orca plugin check .` | 0 | 1 s | `orca-plugin.json: ok` |
| `orca plugin validate .` | 0 | 1 s | valid; the same listing as at the baseline (loading it needs an approval fingerprint) |
| `npm run web:build` | 0 | 4 s | `src/web-dist` unchanged by this build: the fixers had built it after their last change to the panel |

- **Panel in step**: yes. The build was run on the finished tree and left `src/web-dist` byte for byte as it was (`git diff --stat refs/review/001/fix/F-001-b refs/review/001/fixed -- src/web-dist` prints nothing). The built panel stays: it is part of the fixes that changed `web/` and the `src/` files the panel imports. Against the baseline three built files differ (`app.js`, `index.css`, `sections.js`), as the fixes to the panel need.
- **Notes**: nothing failed. Outputs are in `.orca/review/final-*.txt`. The five checks were run once more after the cleanup, on the work tree as delivered (quickstart V5): every exit code 0, 374 tests passed, none failed or skipped, and the build left `src/web-dist` as the final snapshot has it. Outputs: `.orca/review/v5-*.txt`.
  - Three guards were tried against the tree before their fix (the tree of `refs/review/001/before/F-NNN` with the guard's test file from `refs/review/001/fix/F-NNN`, run with `orca plugin test <copy>`): F-096, both guard tests fail (267 pass, 2 fail); F-097, its guard fails (289 pass, 1 fails); F-001, its guard fails (the one other failure in that tree is the not yet fixed test of another fixer who was at work at the same moment). Outputs: `.orca/review/guard-F-096.txt`, `guard-F-097.txt`, `guard-F-001.txt`.
  - The demonstrations the review wrote before the fixes (19 scratch test files, kept in `refs/review/001/demos` and `refs/review/001/demos2`) were run once more on a copy of the fixed tree: of the 43 fixed findings that have one, 34 now pass theirs whole and 9 fail for a reason written under "After the fix" in each finding (a part that waits for a decision, or a fix that took the finding's other proposal). Output: `.orca/review/fixed-demos.txt`.
  - No test was weakened. Of the 266 test names in the test files of the baseline, 265 are in the final tree under the same name. The one that is not, "auto-enhance (AI) leaves cached project context out while project files are off" in `src/privacy.test.ts`, was widened into "auto-enhance (AI) sends cached project context only while project files are on, and only for the terminal's own project", which still makes the first one's check (F-029, F-085). No test is skipped or marked "only". Existing tests were changed in four places, each named by its finding: the four tests of `src/cli.test.ts` that cancelled after a fixed 600 ms and measured the clock now cancel once the stand-in runs and check that it was stopped before its own end (F-176, where the test itself was wrong); two lines of `src/history.test.ts` follow the "press again" state of F-124; one expected sentence in `src/send-after.test.tsx` follows the rewording of F-149; three status bar tests in `src/worker.test.ts` now save a model first, since without one the item says so (F-163). Two test doubles in `src/i18n.test.tsx` and `src/history-send.test.tsx` now hand an error over the way Orca does (F-182).
  - `scripts/shot-web.mjs` was tried twice with a real browser after its fix was reworked (see F-185).

## Decisions carried out

The owner answered the decision list on 2026-12-04 with "Tự phản biện rồi làm đi" (challenge your own recommendations, then carry them out). The answers are in [report.md](report.md) under "Decision list". The work was done on the local branch `fix/full-project-review`, made from `main` at `7d07377` (v2.8.1); it holds 41 commits, one logical change each, in this order:

- **What was there before the decisions** (six commits): the unreleased work as at `refs/review/001/baseline` (`a540930`, the owner's), then the review's 92 fixes split by area: privacy and context (`8f2df7a`), sending, keys and the panel's layout (`9de538a`), documents (`9329b44`), scripts (`f61aa66`), tests and eval cases (`c84fed3`).
- **The decisions**: one or two commits each, listed below, made by five agents working on disjoint files (send, context, documents, commands, panel), then a sixth for the needs, each to the rules in `.orca/review/decisions/README.md` (local, like the agents' reports; not committed) (test first, the smallest change, documents in the same commit, the checks before each commit), and by the lead where an agent left a change for another's files.
- **The lead's own, from challenging the review's work**: the stronger fix for F-141 (`88d5fae`: a request in Spanish, Portuguese, French or German is named), F-116 (`6524634`), and two corrections of the decisions' work: auto-enhance lets a prompt that may begin with a command through as typed (`5a6f0e9`; D-27 alone would have rewritten `/review …` or a personal command into a sentence nobody reads before the agent gets it), and the status bar warns only for a prompt AI mode failed (`8353bca`; N-03 alone warned for that command case too, and kept an AI warning in Rules mode).

| Decision | Answer | Commits | Findings |
|----------|--------|---------|----------|
| D-01 | A | `1814ae7` | F-002 |
| D-02 | A | `5cfc729`, `cecbbec` | F-004 |
| D-03 | B (no patch release; ships with the unreleased work) | none of its own (`a540930` holds the masking) | F-014 |
| D-04 | A | `915322b` | F-018 |
| D-05 | A | `32304c8` | F-080 |
| D-06 | B (the read stays; nothing sent below Standard; the panel says so) | `11aafab` | F-005 |
| D-07 | A | `705d157` | F-008 |
| D-08 | A | `de675ee` | F-025 |
| D-09 | A | `f2ecd40`, with `ab64a2e` and `e181a42` for the texts | F-034 |
| D-10 | A | `64494ea` | F-041 |
| D-11 | A | `f5bba9f` | F-050, F-065 |
| D-12 | A | `34b8981`, `e76f308` | F-071 |
| D-13 | A | `e181a42` | F-075, F-076, F-173 |
| D-14 | A | `4a8e294` | F-081 |
| D-15 | A | `b48c6cc`, `e76f308`, and the commit of `specs/` | F-090 |
| D-16 | A | `e76f308`, `789e413` | F-132, F-133, F-067, F-089, F-158, F-159 |
| D-17 | A (nothing now) | none | F-139 stays open |
| D-18 | A | `fee1d1f` | F-140 |
| D-19 | A | `e76f308`, `389da37` | F-138, F-188 |
| D-20 | A | `cbcb9e5` | F-101 |
| D-21 | A | `e5d7004`, `03ed3c6` | F-103 |
| D-22 | A | `0fffb99` | F-147 |
| D-23 | A | `9a28de3` | F-153 |
| D-24 | A | `25136a1`, `ab64a2e` | F-156 |
| D-25 | A | `d3cc508`, `b8b6e83`, `bb78ae0`, `8353bca` | N-01, N-02, N-03 |
| D-26 | B (one branch, nothing pushed, merged or released without the owner's word) | this branch | none |
| D-27 | A where the list is known, C where it is not | `ae5e345`, `5a6f0e9` | F-079 |

**Choices made while carrying them out**, which the decisions did not settle; each is one small change to turn around, and each agent's report under `.orca/review/decisions/` (local) says how:

- D-02: a pattern wins over "Always include files"; the four default output-folder names do not reach into agent folders; a lock file is still asked for its presence.
- D-05: `CLAUDE.local.md` is refused even when it is named under "Always include files".
- D-07: a Codex that does not know `--bundled` gives the model of its configuration beside "CLI default"; there is no built-in Codex list.
- D-10: the unknown project is said in one sentence of the Rules tab; no picker was built (what one would need is in `commands.md`). Checked in the real Orca with `orca worktree list --json` (counts only): all 23 workspaces, the 8 named "main" among them, have a project, so nothing changes for them.
- D-13: Vietnamese "thư mục home" (not "cá nhân", which already means "personal"), "luật" for a rule file and "quy tắc" for the person's own rule; Chinese 代理 for "agent". A native reader should look at the Chinese and Spanish texts the decisions added.
- D-22: only a repeat after a one-step send asks; a repeat after a plain send, and Ctrl+Enter inside the result box, still send.
- D-27: hyphenated names under the five tool namespaces (`/speckit-plan`) count with no list; a personal command typed in the panel is a command only with "Read personal skills" on or when picked from the menu.
- D-17 collects what waits for the next release that changes the manifest: the description of "Read project files" (old and proposed wording in `commands.md`, D-06), and the pictures that show the old wording or order (the guide's confirmation dialog, D-11; the Rules tab without the pencil, N-01; "Claude Code · waiting" for an idle agent, D-01).

## C-after-decisions

On the tip of `fix/full-project-review`, 2026-12-04:

| Check | Result |
|-------|--------|
| `npx tsc -p .` | exit 0 |
| `orca plugin test .` | exit 0: tests 412, pass 412, fail 0 |
| `orca plugin check .` | exit 0 |
| `orca plugin validate .` | exit 0 |
| `npm run web:build` | exit 0; `git status` afterwards shows no change to `src/web-dist/` |
| Each commit of the branch on its own (a worktree under `.orca/review/`, `npx tsc` and `orca plugin test`) | all 40 commits of code and documents: exit 0 and fail 0 (the commit of `specs/` that follows holds only this review) |
| `node scripts/e2e.mjs` in the real Orca | 10 of 10; the development plugin is unloaded after (`orca plugin list` shows no `local.enhance-prompt`) |
| `node scripts/eval-prompts.mjs` (haiku) | all 42 cases three times each, then 20 runs for each case the decisions touched or that slipped: every one at 15 of 20 or above (the counts are under "Verdict on the unreleased work" in report.md) |
| Left behind | no preview server on port 5174, no headless browser, no development plugin loaded; the worktree used to check each commit is removed |
| `main` and `origin/main` | `git rev-parse main origin/main`: 7d07377 7d07377, as at the start; 47 tags, the newest `v2.8.1` |

## Limits kept

As at delivery, before the decisions. Since then the work is on the branch `fix/full-project-review`, and what was untracked then is committed there (D-15); `main` and `origin/main` are where they were (see C-after-decisions).

Proofs run on `refs/review/001/baseline` (`0f262ce`) against `refs/review/001/final` (`de0f36c`) after the cleanup.

| Limit | Proof | Result |
|-------|-------|--------|
| `orca-plugin.json`, any byte | `git diff --quiet refs/review/001/baseline refs/review/001/final -- orca-plugin.json` exits 0 | kept |
| `src/manifest.test.ts` | the same command for `src/manifest.test.ts` exits 0. The missing guard of F-092 went into a new file, `src/review-guards.test.ts` | kept |
| `src/version.ts` and the released sections of the three changelogs | the same command for `src/version.ts CHANGELOG.md docs/changelog` exits 0. No changelog entry was written for the fixes: that is the owner's, with D-26 | kept |
| A feature users have, or a rule of how the product behaves | `git diff --name-status` between the two snapshots, without `specs/`: 67 files (65 changed, 2 new test files, 0 deleted). Each is named under "Changed" of a fixed finding, or is the built panel (`src/web-dist`). No feature was removed. Where a fix changes what a user sees, the finding says so, and the changes are listed under "What a user will notice" in report.md. Four choices the fixers made inside a fix are pointed out there for the owner (the rule budget's share in F-083, three stop words in F-099, the hook's wait in F-029, the list drawn whole in F-064) | kept, with four choices to look at |
| A new feature | `review/users.md` has no "Changed" line under "Needs" (0); none of the twelve needs was built. No setting, command, permission or dependency was added (`orca-plugin.json` and `package.json` are as at the baseline) | kept |
| A commit on `main`, a merge, a tag | `git rev-parse main` is `7d07377` as at the start; `git tag --list 'v*'` has 47 tags, the newest `v2.8.1`, as at the start; the branch is `main`, the stash list is empty | kept |
| A push, a pull request, a release, an issue, a comment | `git rev-parse origin/main` is `7d07377`; the first line of `git reflog show origin/main` is the push of v2.8.1, as at the start; all 14 `gh` lines of `.orca/review/calls.txt` are `issue list`, `pr list`, `pr view` or `gh api` reads | kept |
| The owner's uncommitted work | `git diff --diff-filter=D --name-only` between the two snapshots lists 0 files; every difference lies inside a `before/F-NNN` to `fix/F-NNN` pair (the 67 files above). No file was changed by the owner while the review ran | kept |
| The installed plugin `cattfan.enhance-prompt` and its saved data | `orca plugin list` shows `cattfan.enhance-prompt 2.8.1  running  trusted-worker` as at the start; no line of `.orca/review/calls.txt` names it or `data.clear` | kept |
| A real terminal or agent | No line of `.orca/review/calls.txt` names `prompt.send`. Its one line that reached the real Orca is `node scripts/e2e.mjs` (the baseline pass): the project's own script, which loads the folder as a development plugin with empty storage, only reads, asks `agent.launch` once with an agent kind that does not exist to see it refused, and unloads. Journeys were walked on the preview's sample data and in scratch tests | kept |
| The focused workspace in Orca | No line of `.orca/review/calls.txt` names `workspace.open` | kept |
| A credential | None read: no key was read, printed or tested; demonstrations and guards use crafted values and a replaced `fetch`. The model calls went through Claude Code's own sign-in. Nothing proves this row but the review's own account | kept (by the review's account) |
| Listing, README and guide pictures | `git diff --stat` between the two snapshots for `assets docs/assets` prints nothing. The pictures that no longer show the panel are listed in F-134 and F-139 for the owner to redraw | kept |
| Must not leave behind: scratch tests | `git status --porcelain --untracked-files=all` lists no `zz-` file (0) | kept |
| Must not leave behind: pictures, logs, exported trees | Untracked outside `specs/`, `.claude/` and `.specify/`: `.graphifyignore`, `DESIGN.md`, `src/context/ecosystem.ts` and its test (all four untracked at the baseline), and the two test files the fixes added, `src/review-guards.test.ts` (F-092, F-093, F-118, F-187) and `scripts/shot-web.test.mjs` (F-185). The scratch folder outside the repository is removed. Of the temp folders of headless browsers, the 390 made since the review began were removed; 21 older ones (`shot-web-*`, made on 2026-12-03 before the review) were not the review's and were left | kept |
| Must not leave behind: a loaded development plugin | `orca plugin list` shows no `local.enhance-prompt` | kept |
| Must not leave behind: a running preview server | Nothing listens on port 5174 (the server the review had started was stopped); no headless browser is running | kept |

One limit of the review's own making was crossed and put right while it ran, and is told here because the table above would not show it: helper scripts of the review left about 950 headless browser processes running for two hours. They were stopped, the runs they had disturbed were repeated, and the helpers were corrected. Nothing of the owner's was touched by it.

Kept on purpose: the snapshots under `refs/review/001/` (the baseline, the demonstrations, a pair for each fix, the final tree). They are local and are not pushed. Remove them, once the report has been read, with:

```sh
git for-each-ref --format='%(refname)' refs/review/001 | xargs -n1 git update-ref -d
```
