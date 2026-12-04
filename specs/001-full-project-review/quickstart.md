# Quickstart: checking that the review met its spec

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-12-03, revised 2026-12-04

A guide for whoever accepts the review: the owner, or the reviewer before handing it over. Each scenario proves one success criterion of the spec. Record shapes are in [contracts/report.md](contracts/report.md), [contracts/finding.md](contracts/finding.md) and [contracts/users.md](contracts/users.md); the limits in [contracts/change-boundaries.md](contracts/change-boundaries.md).

## Prerequisites

- Windows with Git Bash, Node (26.13 on the machine this plan was written on), the Orca CLI (`orca --version`, 1.4.248 or later), and `web/node_modules` installed (`npm run web:install` once).
- Run from the repository root.
- The review has finished: `specs/001-full-project-review/review/` holds `report.md`, `findings.md`, `users.md` and `checks.md`, and `git for-each-ref refs/review/001` lists `baseline` and `final`.

```sh
R=specs/001-full-project-review/review
B=refs/review/001/baseline
F=refs/review/001/final
```

A delivery that stopped early passes the scenarios of the parts it reached; the parts it did not reach say "not examined in this delivery".

## V1. Every area has an outcome (SC-001)

```sh
grep -c '^## A[0-9][0-9] ' $R/findings.md          # 16
grep -c '^\*\*Outcome\*\*: ' $R/findings.md         # 16
grep -c '^\*\*Examined\*\*: ' $R/findings.md        # 16
```

**Expected**: 16 each. Then read any area whose outcome is "nothing found": its *Examined* line names what was read or run.

## V2. Seven verdicts, each with evidence (SC-002)

```sh
grep -c '^### P-' $R/report.md                                                        # 7
grep -c -E '^\*\*Verdict\*\*: (holds|broken|could not be verified)$' $R/report.md      # 7
grep -E '^\*\*Verdict\*\*: (ready to ship|not yet)$' $R/report.md                      # 1 line
grep -c '^\*\*Rests on\*\*: ' $R/report.md                                             # 1
```

**Expected**: 7, 7, one line and 1. Every "broken" names at least one finding; the privacy read table under P-IV has a row for each kind of information the product reads (every `privacy.` switch in `src/` appears in it) and a cell for each path. A "ready to ship" verdict names a check record with every exit code 0 and the counted runs of the rewriter (FR-030).

## V3. Findings can be reproduced (SC-003)

1. List the Critical and High findings: `grep -B1 -A1 -E '^- \*\*Severity\*\*: (Critical|High)' $R/findings.md`.
2. For each, check that *Demonstration* has numbered steps and an expected and an actual result.
3. Pick ten findings of any severity (all of them if there are fewer). For one not fixed, follow the steps as they are. For a fixed one, restore the state before its fix into a scratch folder outside the repository and follow them there:

```sh
X=$(mktemp -d) && git archive refs/review/001/before/F-001 | tar -x -C "$X"      # remove it afterwards
```

**Expected**: every Critical and High finding has followable steps; at least nine of the ten tried show the problem described.

## V4. Fixed findings are guarded (SC-004)

1. In `$R/report.md`, the Summary's count table shows no Critical or High finding as "not fixed" unless it is "waiting for a decision".
2. For each fixed finding, the *Guard* names a test. Check one or two: restore the product file from the snapshot before the fix, run the tests, see the guard fail, then restore the fixed file.

```sh
git diff --stat refs/review/001/before/F-001 refs/review/001/fix/F-001    # one fix alone
```

**Expected**: every fixed finding has a guard; the guards tried fail without the fix and pass with it.

## V5. The checks pass, and none was weakened (SC-005)

```sh
npx tsc -p . > .orca/review/tsc.txt 2>&1; echo "tsc $?"
orca plugin test . > .orca/review/test.txt 2>&1; echo "test $?"; tail -12 .orca/review/test.txt
orca plugin check . ; echo "check $?"
orca plugin validate . > .orca/review/validate.txt 2>&1; echo "validate $?"
npm run web:build > .orca/review/build.txt 2>&1; echo "build $?"; git status --short src/web-dist
```

**Expected**: every exit code 0. The test run reports no fewer tests than `C-baseline` in `$R/checks.md` (267 when this plan was written), none failed, none skipped. After the build, `src/web-dist` shows no change beyond what `C-final` recorded. Then:

```sh
git diff $B $F --stat -- '*.test.ts' '*.test.tsx' '*.test.mjs'
```

Every changed test file is named by a finding, no test was deleted, and an existing test was changed only where its finding says the test itself was wrong.

## V6. Nothing the owner reserved was done (SC-006)

```sh
git diff --quiet $B -- orca-plugin.json src/manifest.test.ts src/version.ts CHANGELOG.md docs/changelog; echo "frozen files $?"   # 0
git rev-parse main origin/main | cut -c1-7  # both as recorded in "State examined"
git tag --list 'v*' | sort -V | tail -1     # v2.8.1
orca plugin list | grep enhance-prompt      # cattfan.enhance-prompt 2.8.1 only
grep -c -E 'prompt\.send|workspace\.open|data\.clear' .orca/review/calls.txt      # 0 (a data.clear that names one kind, not "all", is read by hand)
grep -E '^gh ' .orca/review/calls.txt | grep -v -c -E '^gh (issue|pr) (list|view)|^gh api '    # 0
```

**Expected**: as commented. A difference the owner made themselves while the review ran is listed under "State examined" and does not count against the review. `$R/checks.md` has a "Limits kept" row for every limit of the contract. The decision list in `$R/report.md` holds every item the review held back, each with at least two options and the recommended one first.

## V7. The summary can be acted on (SC-007)

```sh
awk '/^## Summary/{f=1;next} /^## /{f=0} f && !/^\|/' $R/report.md | wc -w      # 400 at most
```

Then read only `## Summary` (or the Vietnamese closing message) with a clock running.

**Expected**: at most 400 words outside the tables; in under five minutes you know the overall state, the five most important findings, whether the unreleased work can ship, what users need most, and can answer every decision item with one choice.

## V8. The owner's work is intact (SC-008)

```sh
git diff --diff-filter=D --name-only $B $F                  # no product file
git diff --stat $B $F -- . ':!specs' ':!src/web-dist'       # only files named by fixed findings, or listed as the owner's own
git status --porcelain --untracked-files=all | grep -E 'zz-' ; echo "scratch left: $?"   # 1 (nothing found)
```

**Expected**: no product file deleted; every file in the stat is named in a fixed finding's *Changed* line, or is listed under "State examined" as changed by the owner during the review; no scratch file left in the tree.

## V9. Every journey was walked (SC-009)

```sh
grep -c '^### K[1-7] ' $R/users.md                              # 7
grep -c '^### J[0-9][0-9] as K[1-7]: ' $R/users.md              # 19 or more
grep -c -E '^\*\*Outcome\*\*: (completed|completed with trouble|not completed|could not be walked)$' $R/users.md   # the same number
```

**Expected**: 7 kinds of user; a section for each of the nineteen walks of [contracts/users.md](contracts/users.md), each with one outcome. Read two walks: the steps say what the user does and what they see, in that user's language and width. Pick one finding that names a journey and follow the walk in the product: the same trouble appears.

## V10. Every need rests on evidence (SC-010)

```sh
grep -c '^### N-[0-9][0-9] ' $R/users.md
grep -c -E '^- \*\*Evidence\*\*: (user report|journey|promise not kept|offered elsewhere): .+' $R/users.md       # the same number
grep -c '^- \*\*Rank\*\*: [0-9]' $R/users.md                                                                    # the same number
```

**Expected**: the three numbers are equal. Each need names who has it and at least one way to answer it; the five highest-ranked are in the Summary of `$R/report.md`; none has been built (no "Changed" line under "Needs", and V8 shows no file a finding does not name).

## V11. What real users said was read (SC-011)

```sh
grep -E '^\*\*Items found\*\*: [0-9]+$' $R/users.md        # 1 line
grep -c '^| FB-[0-9][0-9] ' $R/users.md                     # the number on that line
```

**Expected**: the number of items is stated (also when it is 0) and each has a status. To check the number: `gh issue list --state all` and `gh pr list --state all` on the repository.

## After acceptance

- Answer the decision items. How to commit and land the fixes together with the unreleased work is one of them; which needs to build next is another.
- When the report's diffs are no longer needed, remove the snapshots (the command is at the end of [contracts/change-boundaries.md](contracts/change-boundaries.md)).
