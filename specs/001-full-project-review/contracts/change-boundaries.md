# Contract: what the review may change

The limits of FR-016 to FR-022, FR-024 and FR-028, each with the proof that it was kept. "Baseline" is `refs/review/001/baseline`, written before anything else (research.md, R1).

Every `orca plugin dev ...` call and every `gh` call the review makes is appended, as typed, to `.orca/review/calls.txt`. Several proofs below read that file.

## May change without asking

| What | Condition |
|------|-----------|
| `src/` (not `src/web-dist`, not `src/version.ts`) and `web/src/` | Only as the fix of a confirmed finding, with its test. A fix for a finding from a journey may change wording, feedback and layout, and adds nothing the product could not do before |
| Test files | New cases for findings. An existing test is changed only when a finding shows the test itself is wrong, and is never removed or weakened to make a check pass |
| `src/web-dist/` | Only by `npm run web:build`, as part of a fix |
| `src/i18n-dict.ts` | Entries in all four languages in the same change |
| `scripts/` | As the fix of a confirmed finding |
| `README.md`, `docs/` guides and their translations, `AGENTS.md`, `CONTRIBUTING.md`, `DESIGN.md` | To make them say what the product does, where the automated checks settle which side is right. Where nothing settles it, the mismatch needs a decision |
| `.specify/memory/constitution.md` | Only where it disagrees with `AGENTS.md` or the automated checks, as its own Governance section says |
| `specs/001-full-project-review/`, `.orca/review/` | The review's own files |

## Must not change without the owner's word

| What | Why | Proof it was kept |
|------|-----|-------------------|
| `orca-plugin.json`, any byte | A new or changed entry makes every user approve the update again; the version belongs to a release | `git diff --quiet refs/review/001/baseline -- orca-plugin.json` exits 0 |
| `src/manifest.test.ts` | It is the fingerprint of the manifest | `git diff --quiet refs/review/001/baseline -- src/manifest.test.ts` exits 0 |
| `src/version.ts` and the released sections of the three changelogs | The version and the notes belong to a release; old sections stay as released | `git diff --quiet refs/review/001/baseline -- src/version.ts CHANGELOG.md docs/changelog` exits 0 |
| A feature users have, or a rule of how the product behaves | The owner reserved it | Every changed product file is named by a finding whose fix removes or alters no feature (read `git diff --stat refs/review/001/baseline -- . ':!specs'` against the findings) |
| A new feature | A user need is proposed, not built | No section of `review/users.md` under "Needs" carries a "Changed" line, and no fix does more than its finding says |
| A commit on `main`, a merge, a tag | The owner reserved it | `git rev-parse main` and `git tag --list 'v*'` equal their values at the start |
| A push, a pull request, a release, an issue, a comment | Outward actions. Reading the public repository's issues and pull requests is allowed | `git rev-parse origin/main` equals its value at the start and `git reflog show origin/main` has no new entry; every `gh` line of `.orca/review/calls.txt` is a `list`, a `view` or a `GET` |
| The owner's uncommitted work | SC-008 | `git diff --diff-filter=D --name-only refs/review/001/baseline refs/review/001/final` lists no product file, and every other difference lies inside a `before/F-NNN` to `fix/F-NNN` pair |
| The installed plugin `cattfan.enhance-prompt` and its saved data | FR-022 | `orca plugin list` shows the installed plugin at the same version, running; no line of `.orca/review/calls.txt` names it, and none calls `data.clear` with `all` |
| A real terminal or agent | Principle V | No line of `.orca/review/calls.txt` names `prompt.send` or starts an agent; journeys were walked on sample data |
| The focused workspace in Orca | It is the owner's working state | No line of `.orca/review/calls.txt` names `workspace.open` |
| A credential | FR-021 | The row states "none read": no key was read, printed or tested, and demonstrations use crafted values. Nothing proves this but the review's own account, and the row says so |
| Listing, README and guide pictures | They are redrawn for a release | `git diff --stat refs/review/001/baseline -- assets docs/assets` lists only pictures a confirmed finding names |

## Whose change it is

The owner may keep working while the review runs. A difference from the baseline that lies in no `before/F-NNN` to `fix/F-NNN` pair was not made by the review: it is the owner's. It is listed under "State examined" in `review/report.md` and is never undone, also when it touches one of the files above.

When a limit is found crossed by the review's own change, that fix is withdrawn (its paths are put back from its `before/F-NNN` snapshot) and the crossing is reported as a Critical finding against the review itself.

## Must not leave behind

| What | Proof |
|------|-------|
| Scratch tests `src/zz-*.test.ts(x)` | `git status --porcelain --untracked-files=all` lists none |
| Pictures and logs outside `.orca/`; exported trees anywhere | The same listing shows no untracked file except `specs/`, new test files a finding names, and what was already untracked at the baseline; the scratch folder outside the repository is removed |
| A loaded development plugin | `orca plugin list` shows no `local.enhance-prompt` |
| A running preview server | Nothing listens on port 5174 |

## Kept on purpose

The snapshots under `refs/review/001/` stay until the owner has read the report, because the report's diffs refer to them. They are local, are not pushed by `git push` or by `scripts/release.mjs`, and are removed with:

```sh
git for-each-ref --format='%(refname)' refs/review/001 | xargs -n1 git update-ref -d
```
