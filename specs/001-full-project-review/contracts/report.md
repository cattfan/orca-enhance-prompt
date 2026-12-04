# Contract: the review's deliverables

What `/speckit-implement` must leave behind, and the shape of each file. Record fields are defined in [../data-model.md](../data-model.md); a finding's layout in [finding.md](finding.md); the users file in [users.md](users.md).

## Files

| File | Language | Holds |
|------|----------|-------|
| `specs/001-full-project-review/review/report.md` | English | Summary, state examined, principle verdicts, verdict on the unreleased work, what users need, decision list, what was not reviewed, method |
| `specs/001-full-project-review/review/findings.md` | English | The sixteen areas with their outcomes and findings; the unverified list |
| `specs/001-full-project-review/review/users.md` | English | The kinds of user, the feedback read, the journeys walked, the needs |
| `specs/001-full-project-review/review/checks.md` | English | `C-baseline`, `C-final` and the limits kept |
| The closing message to the owner | Vietnamese | The summary, in the order below |

Nothing else is a deliverable. Pictures and logs a finding points to are under `.orca/review/` and are redrawn by the finding's own steps.

Every delivery has all four files, also one that stops early: parts not reached say "not examined in this delivery" instead of staying empty.

## report.md

Headings, in this order and with these exact texts (the checks in [../quickstart.md](../quickstart.md) search for them):

```markdown
# Full Project Review: Report

## Summary
## State examined
## Principle verdicts
### P-I Zero-Build Runtime & Listing Integrity
### P-II Manifest Freeze & Silent Updates
### P-III Strict Four-Language i18n & Brand Immutability
### P-IV Privacy-First Context & Secret Safety
### P-V Terminal, Agent & Unread-Prompt Safety
### P-VI Flat Visual Discipline & Narrow-Sidebar Ergonomics
### P-VII Dual Workspace-ID & Resumable Execution Discipline
## Verdict on the unreleased work
## What users need
## Decision list
## Not reviewed or not verified
## Method
```

**Summary** holds, in this order:

1. One or two sentences: the overall state.
2. A table of counts: one row per severity, with columns *confirmed*, *fixed*, *not fixed*, *waiting for a decision*.
3. The five most important findings: id, severity, one line each, status.
4. The verdict on the unreleased work in one line.
5. The five highest-ranked needs: id, one line each, who has it.
6. The decision items, one line each, recommended option first.
7. What could not be reviewed, in one line, pointing to its section.

It is at most 400 words, not counting its tables (FR-011, SC-007): no finding or need is explained here beyond its one line.

**State examined**: branch, `HEAD`, the baseline snapshot's hash and date, the release it sits on (`v2.8.1`), and any file the owner changed while the review ran.

**Each principle section** starts with a line `**Verdict**: holds`, `**Verdict**: broken` or `**Verdict**: could not be verified`, then `**Evidence**:`, `**Findings**:` (ids or "none") and, where the released version and the unreleased work differ, `**Scope**:`. Under P-IV comes the privacy read table: one row per kind of information the product reads, one column per path (preview, run, hook).

**Verdict on the unreleased work** starts with `**Verdict**: ready to ship` or `**Verdict**: not yet`, then `**Rests on**:` (the check record, the counted runs of the rewriter with their numbers, and the last part of the review it was given after), then the blocking findings by id, then what was fixed during the review. It is "ready to ship" only under the four conditions of FR-030, and it is written again after each later part of the review.

**What users need**: how many feedback items were read and how the journeys were walked, in two lines; then a table of all needs in rank order with columns *rank*, *id*, *need*, *who*, *evidence*, *recommended way*, *users approve again?*. The full records are in `users.md`.

**Decision list**: one `### D-NN` section per item, laid out as in [finding.md](finding.md). One of them asks which needs to build next.

**Not reviewed or not verified**: a table with columns *what*, *why*, *what it would take*.

**Method**: the passes made, what counted as a demonstration, how the journeys were walked, the number of model calls used out of 200, the number of candidates dropped as wrong.

## findings.md

```markdown
# Full Project Review: Findings

## A01 Prompt rewriting
**Examined**: ...
**Outcome**: findings | nothing found

### F-NNN ...            (zero or more, most severe first)

## A02 Context gathering
...
## A16 Maintainability

## Unverified suspicions
### U-NN ...
```

All sixteen `## ANN` sections are present, in order, each with its `**Examined**` and `**Outcome**` lines. Low-severity findings of one kind in one area may share a single finding with a list of places.

## checks.md

```markdown
# Full Project Review: Checks

## C-baseline
## C-final
## Limits kept
```

`C-baseline` and `C-final` each hold: date and time, the snapshot hash, and a table with one row per check (`npx tsc -p .`, `orca plugin test .`, `orca plugin check .`, `orca plugin validate .`, `npm run web:build`) and columns *exit code*, *time*, *result* (for the tests: passed and failed; for the build: whether `src/web-dist` changed).

`Limits kept` is a table with one row per limit of [change-boundaries.md](change-boundaries.md) and columns *limit*, *proof*, *result*. Where a limit has no command, *proof* names what was looked at instead.

## The closing message (Vietnamese)

Same order as the Summary: overall state; counts by severity; the five most important findings; the verdict on the unreleased work; what was fixed; what users need most; the decisions to make, each answerable with one choice and with the recommended option first; what could not be checked. It names the four files. It says plainly that nothing was pushed, merged or released, that nothing new was built, and that the changes are uncommitted.
