# Contract: the record of a finding, a suspicion, a decision

Layouts used in `review/findings.md` and `review/report.md`. Field meanings and rules are in [../data-model.md](../data-model.md). Journeys, needs and feedback items are laid out in [users.md](users.md).

## Finding

```markdown
### F-NNN <the defect in one line>

- **Severity**: Critical | High | Medium | Low
- **Area**: ANN · **Principle**: P-X | none · **Journey**: JNN as KN | none
- **Applies to**: released | unreleased | both
- **Where**: <file:line or symbol> | <document, section>
- **Status**: fixed | not fixed | waiting for a decision (D-NN)

**What is wrong**: <one or two sentences>

**What a user experiences**: <what they see, lose or are exposed to; for a finding from a journey: stuck | confused | surprised | slowed down | left without an answer, what they expected, what they got>

**Demonstration**:
1. <step>
2. <step>
Expected: <...>. Actual: <...>.

**Proposed fix**: <what should change>

**Guard**: <test file and test name that fails without the fix> | <manual steps> | <counts before and after>     (when fixed)
**Changed**: <files> · snapshots `refs/review/001/before/F-NNN` → `refs/review/001/fix/F-NNN`                    (when fixed)
**Reason**: <why it was left>                                                                                  (when not fixed)
```

Rules a reader can check on any finding:

- The title names the defect, not the fix.
- The demonstration can be followed with nothing but the repository and the tools in [../quickstart.md](../quickstart.md). It never relies on a scratch file that may be gone.
- A demonstration never contains a real secret: crafted values only.
- `Applies to` was settled on tag `v2.8.1`, and says so when the demonstration differs there.
- A finding from a journey gives the user's set-up (language, width, theme) in its first step.

## Unverified suspicion

```markdown
### U-NN <what might be wrong>

- **Area**: ANN
- **Tried**: <what was done to demonstrate it>
- **Needed**: <what would settle it>
```

## Decision item

A stub, written the moment its finding is confirmed:

```markdown
### D-NN <the question, answerable with one choice>

**From**: F-NNN
```

Complete, once the decisions are worked out:

```markdown
### D-NN <the question, answerable with one choice>

**From**: F-NNN, F-NNN | N-NN, N-NN | the review as a whole

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | ... | ... |
| B | ... | ... |

**Why A**: <one or two sentences>

**Answer**: <empty until the owner answers>
```

At least two options. The recommended one is first. Each option states its consequence for users (for example "every user approves the update again") where it has one.

## Example

```markdown
### F-000 Example only: a key cut in half by a length limit is shown in part

- **Severity**: Critical
- **Area**: A04 · **Principle**: P-IV · **Journey**: none
- **Applies to**: both
- **Where**: src/context/example.ts:42
- **Status**: fixed

**What is wrong**: The text is cut to length before it is masked, so a key that straddles the cut keeps its first half.

**What a user experiences**: The first 20 characters of a key in their project reach the model they run.

**Demonstration**:
1. Run `orca plugin test .` with the test "a key the cut splits is masked whole".
Expected: no part of the crafted key in the output. Actual: its first 20 characters.

**Proposed fix**: Mask first, then cut.

**Guard**: src/context/context.test.ts, "a key the cut splits is masked whole"
**Changed**: src/context/example.ts · snapshots `refs/review/001/before/F-000` → `refs/review/001/fix/F-000`
```
