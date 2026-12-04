# Data Model: Full Project Review

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-12-03, revised 2026-12-04

The review keeps records, not program data. They live as Markdown in `review/` (shapes in [contracts/](contracts/)). This file says what each record holds, how the records relate, and which rules make a record valid.

## Identifiers

| Record | Identifier | Example |
|--------|------------|---------|
| Review area | `A01` to `A16`, in the order of FR-002 | `A04` |
| Principle verdict | `P-I` to `P-VII` | `P-IV` |
| Finding | `F-001` onwards, in the order confirmed; never renumbered | `F-012` |
| Unverified suspicion | `U-01` onwards | `U-03` |
| Decision item | `D-01` onwards | `D-02` |
| User kind | `K1` to `K7`, in the order of FR-025 | `K2` |
| Journey | `J01` to `J14`, in the order of FR-026; one record for each kind of user that walks it | `J02 as K7` |
| Need | `N-01` onwards | `N-03` |
| Feedback item | `FB-01` onwards | `FB-01` |
| Check record | `C-baseline`, `C-final` | |
| Snapshot | `refs/review/001/baseline`, `.../before/F-NNN`, `.../fix/F-NNN`, `.../final` | |

## Review area

One of the sixteen parts of the project listed in FR-002.

| Field | Meaning |
|-------|---------|
| id | `A01` to `A16`, in the order of FR-002 |
| name | The area's short name |
| examined | What was read, run or looked at: files, commands, pictures |
| outcome | `findings` or `nothing found` |
| findings | The ids of its findings (empty when nothing was found) |
| not verified | What in this area could not be settled, and what it would take |

**Rules**: every area has an outcome (FR-008, SC-001). `nothing found` is valid only with a non-empty *examined*.

## Finding

One demonstrated problem.

| Field | Meaning |
|-------|---------|
| id | `F-NNN` |
| area | One area id. A finding that spans areas, or that a journey met, is filed under the area where it is fixed |
| principle | The principle it breaks, or none |
| journey | The walk it was met in (`JNN as KN`), or `none` |
| title | One line: the defect, not its fix |
| severity | `Critical`, `High`, `Medium` or `Low`, as FR-006 defines them |
| applies to | `released` (present in v2.8.1), `unreleased` (only in the unreleased work) or `both` |
| location | File and line or symbol, or the document and section |
| what is wrong | The defect, in a sentence or two |
| experience | What a user or the owner would see or lose. For a finding from a journey: whether the user is stuck, confused, surprised, slowed down or left without an answer (FR-027), what they expected and what they got |
| demonstration | Numbered steps or a command with its output; a failing test's name; a picture's path under `.orca/review/` with the address that redraws it; or the counts of a repeated run |
| proposed fix | What should change |
| needs decision | `no`, or the id of its decision item, given when the finding is confirmed |
| status | See the states below |
| guard | When fixed: the test that fails without the fix, or the manual steps that verify it. For a change to the rewriter's instructions, also the counts before and after |
| changed | When fixed: the files touched and its two snapshots, `refs/review/001/before/F-NNN` and `refs/review/001/fix/F-NNN` |
| reason | When not fixed: why |

**States**:

```text
candidate ──demonstrated──► confirmed ──► fixed
    │                           ├──────► not fixed (with a reason)
    │                           └──────► waiting for a decision (D-NN)
    ├──not demonstrable──► unverified suspicion (U-NN)
    └──shown to be wrong──► dropped (counted, not listed)
```

**Rules**:
- A finding exists only from *confirmed* onwards; a candidate has no id (FR-007).
- Critical and High findings have numbered steps a person can follow without help (SC-003), and their demonstration was repeated by a reader who did not raise them.
- *fixed* requires a guard (FR-013) and both snapshots.
- *not fixed* requires a reason. Until the fixes are made, the reason is "its fix comes with the fixes (User Story 4)".
- *waiting for a decision* requires a decision item. Its id is given the moment the finding is confirmed, as a stub holding the question; the options come later.
- Severity follows the worst experience the finding can cause, not how hard the fix is.
- *applies to* is settled by trying the demonstration on tag `v2.8.1`.
- A fix for a finding from a journey may change wording, feedback and layout; it adds nothing the product could not do before (FR-027). What would need more is a need, not a finding.

## Unverified suspicion

A possible problem that could not be demonstrated.

| Field | Meaning |
|-------|---------|
| id | `U-NN` |
| area | One area id |
| suspicion | What might be wrong |
| tried | What was done to demonstrate it |
| needed | What would settle it (a machine, a key, a real host state) |

**Rules**: never counted in the severity totals; never presented as a finding (FR-007).

## Principle verdict

The verdict for one constitution principle.

| Field | Meaning |
|-------|---------|
| id | `P-I` to `P-VII` |
| verdict | `holds`, `broken` or `could not be verified` |
| evidence | What the verdict rests on: the checks run, the paths traced |
| findings | The findings that belong to it |
| scope note | Whether the verdict differs between the released version and the unreleased work |

**Rules**: exactly one verdict per principle (SC-002). `broken` lists at least one finding. `could not be verified` says what is needed. A principle with only fixed findings is reported as `broken` at the state examined, with a note that it holds at the final snapshot.

## Privacy read table

A table inside the verdict for P-IV (FR-004), not a record of its own. Its rows come from the product itself: every privacy switch and opt-in it has and every read it makes.

| Column | Meaning |
|--------|---------|
| read | A kind of information the product reads |
| switch | The privacy switch or opt-in that governs it, or `none` (itself a finding) |
| preview | `governed`, `not governed` (with a finding id) or `not applicable` |
| run | The same three values, for the run |
| hook | The same three values, for the automatic enhancement |

## User kind

One of the seven kinds of user of FR-025, whose place the review takes.

| Field | Meaning |
|-------|---------|
| id | `K1` to `K7`, in the order of FR-025 |
| name | The kind's short name |
| comes for | What this kind of user wants from the product |
| set-up | How their product is set up: language, sidebar width, theme, models, switches |
| journeys | The ids of the journeys walked as this kind of user |

**Rules**: all seven exist. Every journey is walked as at least one kind.

## Journey

One thing a kind of user comes to do, walked from start to finish. A journey walked as two kinds of user has two records.

| Field | Meaning |
|-------|---------|
| id | `J01` to `J14`, in the order of FR-026; a journey added during the review continues the numbering |
| name | The journey's short name |
| walked as | One user kind id |
| where | How it was walked: a browser that clicks and types on the preview, the preview state by state, the development copy, and the pages the user reads |
| steps | Numbered: what the user does, then what they see |
| outcome | `completed`, `completed with trouble`, `not completed` or `could not be walked` |
| findings | The ids of the findings it produced |
| needs | The ids of the needs it produced |
| not verified | What could not be walked, and what it would take |

**Rules**: every walk of [contracts/users.md](contracts/users.md) has a record with one outcome (SC-009). `completed with trouble` and `not completed` list at least one finding or need. `could not be walked` fills *not verified*. A step records what the user sees, not what the code does.

## Need

Something a user needs that the product does not give (FR-028).

| Field | Meaning |
|-------|---------|
| id | `N-NN` |
| need | One sentence in the user's words |
| who | The user kind ids that have it |
| situation | When the need arises |
| evidence kind | `user report`, `journey`, `promise not kept` or `offered elsewhere` |
| evidence | The reference: a feedback item id; a walk and its step; the page and sentence that promise it; or the two places in the product |
| weight | Three parts: how many kinds of user; `every use`, `sometimes` or `rarely`; and what they do without it: `cannot finish`, `works around` or `minor` |
| ways to answer | At least one, each with what it costs and whether it would make users approve the plugin again |
| recommended | One of the ways, with the reason |
| touches | The promise or principle that answering it would touch, or `none` |
| rank | Its place in the list; 1 is the highest |

**Rules**:
- A need has evidence of one of the four kinds. Without it, it is not recorded (SC-010).
- Ranks are unique. The order is: what the user does without it (`cannot finish` first), then how many kinds of user, then how often.
- No way of answering a need may break a constitution promise; where the need as asked would, *touches* says so.
- A need is never built during the review (FR-028). It reaches the owner through the report and one decision item.
- If the product already claims to do the thing and fails or hides it, that is a finding. If the product never offered it, that is a need.

## Feedback item

Something a real user said about the product (FR-029).

| Field | Meaning |
|-------|---------|
| id | `FB-NN` |
| source | Where it was said: an issue or pull request number, a comment, a changelog entry |
| said | One line |
| status | `answered`, `open` or `out of scope` |
| maps to | The release that answered it; the finding or need it became; or the reason it is out of scope |

**Rules**: every item found has a status (SC-011). The number of items found is stated, also when it is zero.

## Decision item

A choice reserved for the owner.

| Field | Meaning |
|-------|---------|
| id | `D-NN` |
| question | One sentence, answerable with one choice |
| from | The findings or needs it comes from, or "the review as a whole" |
| options | At least two, each with what it costs or causes |
| recommended | One option, with the reason |
| answer | Empty until the owner answers |

**Rules**: every item held back by FR-019 has a decision item (FR-020). It starts as a stub (id and question) when its finding is confirmed and is complete once it has its options. The recommended option is listed first.

## Check record

The result of the standard checks at a point in time.

| Field | Meaning |
|-------|---------|
| id | `C-baseline` or `C-final` |
| when | Date and time |
| state | The snapshot hash it was taken on |
| per check | Command, exit code, duration, and for the tests the numbers passed and failed |
| panel in step | Whether `npm run web:build` left `src/web-dist` unchanged |
| notes | Anything that failed and which finding it became |

**Rules**: two records exist at every delivery, also an early one (FR-010). `C-final` has every exit code 0. It has no fewer tests than `C-baseline`, and no test changed or removed except where a finding shows the test itself was wrong (FR-014, SC-005).

## Review report

| Part | Holds |
|------|-------|
| Summary | Counts by severity, the five most important findings, the verdict on the unreleased work, the five highest-ranked needs, the decision list in short; at most 400 words outside its tables (FR-011) |
| State examined | Branch, HEAD, baseline snapshot hash, date; anything the owner changed while the review ran |
| Principle verdicts | Seven, with the privacy read table under P-IV |
| Verdict on the unreleased work | `ready to ship` or `not yet`, with the blocking findings, the check record and the counted runs it rests on; given again after each later part of the review (FR-030) |
| What users need | The ranked needs in short, pointing to `users.md` |
| Decision list | Every decision item in full |
| Not reviewed or not verified | With reasons and what is needed (FR-009) |
| Method | Passes, what counts as a demonstration, how the journeys were walked, the evaluation budget used, the number of candidates dropped |

Findings by area and the unverified list are in `findings.md`; the kinds of user, the feedback read, the journeys and the needs in `users.md`; the two check records and the limits kept in `checks.md`.

## Relationships

```text
Review report ─┬─ 7 Principle verdicts ──► Findings
               ├─ 16 Review areas ───────► Findings, Unverified suspicions
               ├─ 7 User kinds ─► Journeys ─► Findings (journey), Needs
               ├─ Feedback items ────────► Findings, Needs
               ├─ Decision items ◄──────── Findings (needs decision), Needs (one item for all)
               └─ 2 Check records ───────► Snapshots (baseline, final)
Finding (fixed) ─► Snapshots (before/F-NNN, fix/F-NNN), guard test
```
