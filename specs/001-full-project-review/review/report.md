# Full Project Review: Report

## Summary

The product does what it promises on its main path, and the five standard checks pass before and after the review. It did not keep its own privacy and safety rules everywhere: the review confirmed 194 findings, 3 of them Critical. 126 are fixed, each with a guard (412 tests now pass, 267 before): 92 during the review, 34 after the owner answered the 27 decisions on 2026-12-04. 68 are not fixed: 67 Low left with a reason, and F-139 (Low), put off by D-17 to the next release that changes the manifest. Nothing waits for a decision. Everything, the unreleased work included, is in 41 commits on the local branch `fix/full-project-review` (each passes the checks on its own); nothing is pushed, merged or released.

| Severity | Confirmed | Fixed | Not fixed | Waiting for a decision |
|----------|-----------|-------|-----------|------------------------|
| Critical | 3 | 3 | 0 | 0 |
| High | 10 | 10 | 0 | 0 |
| Medium | 68 | 68 | 0 | 0 |
| Low | 113 | 45 | 68 | 0 |
| All | 194 | 126 | 68 | 0 |

At delivery, before the decisions: 92 fixed, 73 not fixed, 29 waiting (one Critical and two High among them).

Of the 113 Low findings, 43 are about the panel (most of them its layout at 219 px), 9 about documents and pictures, 16 about tests, tooling and maintainability, and 45 are edge cases of single features; 45 are fixed: 26 during the review, those whose fix is wording, a document or a missing test, and 19 after the decisions (13 that waited for one, and F-067, F-089, F-116, F-158, F-159 and F-188, which the decisions' work closed on the way).

The five most important findings:

| Finding | Severity | What | Status |
|---------|----------|------|--------|
| F-002 | Critical | An agent Orca reports as `waiting` (a permission question) is treated as idle: Send types the prompt and presses Enter | fixed (D-01, commit 1814ae7) |
| F-096 | Critical | The key saved for one model is sent to another provider's address when a model list is asked for, before Save | fixed |
| F-001 | Critical | The unreleased work lists, reads and quotes files git ignores in the agent folders, MCP configurations with their credentials among them | fixed |
| F-014 | High | v2.8.1 sends rule files and the README to the model unmasked, at the default level | fixed in the unreleased work, ships with it (D-03 answered B) |
| F-004 | High | "Exclude patterns" holds back the code search and the diff only; the privacy page says every read | fixed (D-02, commits 5cfc729 and cecbbec) |

**The unreleased work**: ready to ship by the four conditions of FR-030, once the owner says so (see "Verdict on the unreleased work"). At delivery it was not yet: F-002 and F-004 waited for D-01 and D-02.

The five highest-ranked needs (all twelve are in "What users need"; N-01, N-02 and N-03 were built after D-25):

| Need | What the user asks for | Who |
|------|------------------------|-----|
| N-01 | Let me reword a rule instead of deleting it and typing it again | K2, K6, K7 |
| N-02 | Show me the text that will be sent for an item, not only its name and size | K2, K5 |
| N-03 | Tell me when auto-enhance is not doing its job, without my opening the panel | K2, K4 |
| N-04 | From another tab, let me know whether the prompt is written yet, and whether it was sent | K2, K4 |
| N-05 | Let me read and change the text Rules mode adds, where I turn Rules on | K1, K4 |

Decisions, the recommended option first (all answered on 2026-12-04; each answer is under "Decision list"):

| Decision | Question | Recommended | Otherwise |
|----------|----------|-------------|-----------|
| D-01 | Should an agent that Orca reports as `waiting` be treated like one it reports as `blocked` (asked first, never given Enter, never sent to in one step)? | Treat `waiting` like `blocked` | Keep today's rule · Treat `waiting` as blocked only for the agents known to report it for a question |
| D-02 | What should "Exclude patterns" hold back: every read, as docs/privacy.md says, or the code search and the diff only, as the setting's title says? | An excluded path is held back from every read | Keep it to the code search and the diff, and correct `docs/privacy.md` |
| D-03 | Should the masking of rule files and the README, which the unreleased work already has, go to users as a patch release ahead of the rest? | A patch release now | Ship it with the unreleased work |
| D-04 | Should masking go further than the documented limit: values without quotes in key=value files? | Mask key=value files too (yml, ini, env-like, shell scripts) | Keep the documented limit |
| D-05 | Should `CLAUDE.local.md`, a personal file git ignores by convention, be read as a rule file? | Do not read `CLAUDE.local.md` | Read it, and say so where "Read project files" is explained · Read it only while "Read personal skills" is on |
| D-06 | May the panel read the project for its skills and commands list at the context levels Off and Basic? | Nothing of the project is read below Standard | Keep the read |
| D-07 | With "Fetch model lists online" off, should the Codex list be read without letting the CLI refresh it online (`codex debug models --bundled`)? | With "Fetch model lists online" off, ask Codex for its bundled list only | Keep it |
| D-08 | With the agent in Orca's chat view, should a plain terminal still be picked by itself as the place Send types into? | With a chat agent listed, a terminal without an agent is not picked by itself | Keep the automatic pick |
| D-09 | Should a long run that ends in an error send the desktop notification too? | A long run that fails is announced too, with its own sentence, under the switch that exists | Keep it, and say in the setting's text that only a finished prompt is announced |
| D-10 | What should a project be called when Orca lists its workspace without a project name: the workspace's name, or nothing (no project rules)? | The project is unknown until its folder is picked | Keep calling the project by its workspace's name |
| D-11 | May a confirmation be given while the part that says what can go wrong is out of view? | No: "What can go wrong" comes first, and the box shows that it scrolls | Yes, with a cue that the box scrolls · Confirm only after the risk part was in view |
| D-12 | Are a green "done", a yellow warning and a violet badge accepted exceptions to "neutral monochrome colours from Orca's tokens"? | Yes: write them down as the exceptions, and add a guard against others | No: neutral colours only |
| D-13 | Which words do the new texts use: Vietnamese "thư mục home" or "thư mục cá nhân", "spec" in English or translated, and are key names and technical placeholders exempt from "every string through t()"? | The new entries take the words the released entries already use | The owner names the word for each pair, and the released entries change where needed · Leave the wording as it is |
| D-14 | Should rule files that carry globs (Cursor rules, also with `alwaysApply: true`) be sent only when a file of the prompt matches, where v2.8.1 sent the first four always? | Always send a rule marked `alwaysApply` or catch-all; a narrower one only on a match | Keep the unreleased behaviour · Go back to v2.8.1 |
| D-15 | Which of the untracked folders and files (`.claude/`, `.specify/`, `specs/`, `DESIGN.md`, `.graphifyignore`) belong to the repository, and which are ignored? | Commit `specs/`, `.specify/memory/` and `DESIGN.md` | Commit everything · Ignore everything |
| D-16 | Where DESIGN.md and the panel disagree (every scrollbar hidden, text at 11 px, colours and tested widths), which one is right? | DESIGN.md follows the panel for the numbers | The panel follows DESIGN.md |
| D-17 | Are the listing caption and the pictures brought up to date (four languages, the current panel) with the next release that changes the manifest anyway? | Yes, with the release that adds Español to the menu | Redraw the pictures now and leave the caption · Leave both |
| D-18 | Do the Vietnamese and Chinese READMEs follow README.md section for section, or stay shorter on purpose? | They stay shorter on purpose, but list the same features | Section for section · Leave them |
| D-19 | Which five checks does every change run: the constitution's (with `npm run web:build`) or those of AGENTS.md and CONTRIBUTING.md (with `orca plugin types .`)? | Those of AGENTS.md and CONTRIBUTING.md; the build is its own rule when `web/` changed | The constitution's: the build on every change |
| D-20 | With "Run git" off, or in a folder that is not a repository, should the plugin keep the files `.gitignore` names out by itself, or say on the privacy page that it lists them? | The walk reads the project's `.gitignore` files itself and keeps those files out | Say on the privacy page and beside the switch that ignored files are listed when git may not run |
| D-21 | When the repository tree is unticked, may the file names still go to the model that picks the files to quote? | No: with the tree unticked the picker gets no list | Yes, and the context list says so |
| D-22 | After a one-step send, does a second Ctrl+Enter send the same prompt again, or ask first? | It asks first ("Send again") | It sends again, as today |
| D-23 | Is a style chip under the box a style only, or a whole mode that also replaces the structure picked under Options? | A style only; the two SDD chips alone set a structure | A whole mode, with a notice and Undo |
| D-24 | The Undo for a removed history entry is on screen for 8 seconds and the guide says a minute: which one changes? | The guide: it says "a few seconds" | The panel keeps Undo for the minute · The notice stays a minute |
| D-25 | Which of the twelve needs should be built next? | N-01, N-02 and N-03 (no user approves again) | N-01 to N-05 · N-07 first (Español; every user approves again) · None for now |
| D-26 | How should the fixes of this review and the unreleased work be landed? | Two steps: a patch release with the fixes that apply to v2.8.1, then the feature release | One branch and one pull request for everything · Keep everything uncommitted until the decisions are answered |
| D-27 | Is a first word such as `/tasks`, `/plan`, `/review` or `/verify` a command also in a project that lists no such command? | Only when the project lists it, or it was picked from the "/" menu or the Skills list | Keep it · Only the namespaced names |

Not reviewed: the real Orca with real agents, real keys and providers, an actual update, macOS and Linux, and 14 suspicions that could not be demonstrated; see "Not reviewed or not verified".

## State examined

- **Branch**: `main`
- **HEAD**: `7d07377` (`main` 7d07377, `origin/main` 7d07377), the commit of release `v2.8.1`
- **Baseline snapshot**: `refs/review/001/baseline` = `0f262ce33159dac6423d9414f261951abb6edd97`, written 2026-12-04: HEAD plus the owner's uncommitted work (27 tracked files modified, 113 files untracked and not ignored)
- **Installed plugin**: `cattfan.enhance-prompt` 2.8.1, left as it is; no development copy was loaded at the start
- **Final snapshot**: `refs/review/001/final` = `de0f36cab2ab0e06288c8320326d12724f23d11a`, written 2026-12-04 after the fixes and the cleanup: the baseline plus the review's fixes (67 product, test and document files; see "Limits kept" in checks.md) and the review's own files as they stood then. Their last wording came after it, since they name its hash; `refs/review/001/delivered` holds them as delivered, on the same product tree
- **Changed by the owner while the review ran**: nothing. Every difference between the two snapshots lies inside a pair of fix snapshots (`refs/review/001/before/F-NNN` → `refs/review/001/fix/F-NNN`)
- **Not committed**: the fixes are in the work tree beside the owner's unreleased work, uncommitted; nothing was committed, pushed, merged, tagged or released (D-26 asks how to land them)

## Principle verdicts

### P-I Zero-Build Runtime & Listing Integrity

**Verdict**: holds
**Evidence**: C-baseline in checks.md: the five checks exit 0 and `npm run web:build` leaves `src/web-dist` as committed, so the shipped panel matches its source. The manifest has no `publisher` and no id starting with `orca-`. Every network call in `src/`, `web/src/`, `scripts/` and the built panel was listed: the model endpoint of the profile the user set up, that provider's model list, and the public Claude Code settings schema while "Fetch model lists online" is on; no analytics, no obfuscated code. The real Orca loads the development copy and passes the 10 checks of `node scripts/e2e.mjs`.
**Findings**: F-092, F-094 (a missing guard and a declaration written three times; neither breaks the principle); from the later parts of the review: F-093, F-138, F-188
**Scope**: the same for v2.8.1 and the unreleased work.

**At the final snapshot**: holds but for Low findings. 3 of 5 findings under it are fixed. Open: F-138 (Low, D-19); Low, left with a reason: F-188.
**After the decisions** (2026-12-04): holds. 5 of 5 findings under it are fixed (F-138 by D-19, F-188 by the test of D-19).

### P-II Manifest Freeze & Silent Updates

**Verdict**: holds
**Evidence**: `git diff v2.8.1 -- orca-plugin.json` and `git diff HEAD -- orca-plugin.json` print nothing: the unreleased work leaves the manifest as released, and its one new preference (personal skills) lives in plugin storage. All 58 entries (10 capabilities, 1 panel, 6 commands, 1 status bar item, 3 hooks, 2 events, 35 settings) have a fingerprint in `src/manifest.test.ts`; changing each in turn in a copy was noticed for the 51 that Orca compares whole.
**Findings**: F-093 (the fingerprint misses a second entry placed before an approved one of the same name, and does not read `engines.orca`, `pluginApi` or `main`)
**Scope**: the same for both.

**At the final snapshot**: holds, as examined.
**After the decisions** (2026-12-04): holds, as examined; no decision changed the manifest.

### P-III Strict Four-Language i18n & Brand Immutability

**Verdict**: broken
**Evidence**: The dictionary is complete: `src/i18n.test.tsx` passes with no missing and no unused key, and the 62 entries the unreleased work adds exist in the four languages. But a few texts never reach it: the descriptions of Claude Code aliases and two preset names are English in every language, the status bar tooltip types the brand by hand four times, and the unreleased work adds a tooltip ("(Ctrl+/)"), a key name and counts glued around `t()`. Two new translations change the meaning of the personal-skills consent (Spanish, Chinese). The test that guards the rule cannot see any of this.
**Findings**: F-072, F-061, F-095, F-076, F-077, F-073, F-074, F-075, F-078, F-060, from the later parts of the review: F-107, F-140, F-143, F-171, F-173, F-182
**Scope**: v2.8.1: F-061, F-095, F-060 and the guard's blind spots. The unreleased work adds the rest. All are Low but the guard (Medium).

**At the final snapshot**: holds but for Low findings. 8 of 16 findings under it are fixed. Open: F-075 (Low, D-13), F-076 (Low, D-13), F-140 (Low, D-18), F-173 (Low, D-13); Low, left with a reason: F-061, F-078, F-107, F-171.
**After the decisions** (2026-12-04): holds but for Low findings. 12 of 16 findings under it are fixed (F-075, F-076, F-173 by D-13, F-140 by D-18); Low, left with a reason: F-061, F-078, F-107, F-171.

### P-IV Privacy-First Context & Secret Safety

**Verdict**: broken
**Evidence**: The switches themselves hold: on every path in the table below a read asks its switch, and six tests written for the review show it for git, history, environment keys, terminal reading, agent activity and personal skills. What breaks the principle is what is read and what is masked. The unreleased work reads files git ignores in the agent folders and quotes their credentials (F-001). In both versions the "stack" item, attached text files and several secret-named files (`.envrc`, `.env-production`, `.npmrc` …) go out unmasked or are not refused, exclude patterns stop only the code search, and v2.8.1 sends rule files and the README unmasked, which the unreleased work repairs.
**Findings**: F-001, F-004, F-011, F-012, F-013, F-014, F-080, F-015, F-016, F-017, F-018, F-006, F-007, F-009, F-010, F-005, F-008, F-019, F-020, F-091, F-050, F-064, F-065, from the later parts of the review: F-085, F-096, F-097, F-101, F-103, F-104, F-111, F-113, F-122, F-123, F-134, F-136, F-150, F-166, F-167, F-169, F-177, F-178, F-181, F-183, F-190, F-191, F-194
**Scope**: v2.8.1 is broken by F-014, F-012, F-013, F-011, F-004. The unreleased work repairs F-014 and adds F-001, F-080, F-010.

The privacy read table (one row per kind of information the product reads; "governed" means the read asks the switch on that path):

| read | switch | preview | run | hook |
|------|--------|---------|-----|------|
| Focused workspace's name and branch, the workspace list (index.ts:348, 127, 157) | none; documented (docs/privacy.md:11); level Off reads nothing (index.ts:343) | not applicable (no switch; level only) | not applicable (same) | not applicable (hookPlace needs it to find the prompt's project) |
| The picked agent's kind and state (agents.list, index.ts:358) | none; documented as "agent names" (docs/privacy.md:11) | not applicable (no switch) | not applicable (same) | not applicable (the event names its agent) |
| Project files, prompt-independent: file list and tree, rule files, README, manifests ("stack"), MCP server names, skills and commands list, toolkits (staticParts, index.ts:280-334) | allowProjectFiles | governed (worker.ts:774 -> 269) | governed (worker.ts:304 -> 269) | governed (worker.ts:1189 -> 470, 1192, 1203; warm-up 1274) |
| Project files, per prompt at Deep and Max: branch specs, lines of files found by the code search, scoped rules, the AI file picker's list (dynamicParts, index.ts:463-618) | allowProjectFiles; exclude patterns (`excludePatterns`) for the code search only (F-004) | governed (worker.ts:774) | governed (worker.ts:304) | not applicable (the hook sends cached prompt-independent items only, worker.ts:467-474) |
| The panel's skills and commands list (project.capabilities, worker.ts:835-851) | allowProjectFiles (839); no level check (F-005) | not applicable (own request) | not applicable (own request) | not applicable |
| git: status, log, diff, ls-files, grep | allowGit | governed (worker.ts:784 -> 257 -> index.ts:389 -> 292) | governed (worker.ts:305, 322 -> index.ts:389 -> 292) | governed (worker.ts:1197 and 1275 pass it to the warm reads; the hook itself runs no git) |
| The picked terminal's output (terminal.read, index.ts:424; Max only) | allowTerminalRead | governed (worker.ts:784 -> 258 -> index.ts:418-419) | governed (worker.ts:305 -> 258 -> index.ts:418-419) | not applicable (never read by the hook) |
| Other agents' sessions (index.ts:437; Max only) | allowOtherAgents, with allowTerminalRead and its confirmation | governed (worker.ts:255) | governed (worker.ts:255) | not applicable (never read; guarded by src/privacy.test.ts:533) |
| What agents did (agent.tool.after, agent.status.changed) | allowAgentActivity and its confirmation | governed (kept only while on: worker.ts:1369, 1373; used at index.ts:396) | governed (same) | not applicable (not sent by the hook) |
| Paths of files saved in the editor (editor.save.before) | allowEditorSaves | governed (kept only while on: worker.ts:1376; used at index.ts:379) | governed (same) | not applicable (not sent by the hook) |
| Personal skills of ~/.claude, ~/.agents, ~/.codex, ~/.gemini: names and descriptions for the panel, the body of an invoked one for the model | the panel's own opt-in (`allowPersonalSkills` in the worker; storage key personalSkills, worker.ts:62-67) | governed (worker.ts:775, 785 -> index.ts:385) | governed (worker.ts:311, 323 -> index.ts:385) | not applicable (the hook reads none: a test written for the review showed it); panel list: worker.ts:849 |
| API keys in environment variables | allowEnvKeys | not applicable (a preview calls no model) | governed (models.ts:94) | governed (models.ts:94; the same resolveKey); model lists: worker.ts:610; profiles made from the environment: models.ts:50 |
| Model lists fetched online | allowOnlineModelLists | not applicable (Models tab only) | not applicable | not applicable. API lists: worker.ts:608; Claude schema: catalog.ts:251; Gemini listing: catalog.ts:354; Codex listing: not governed (F-008) |
| History: written and restored | saveHistory | not applicable (a preview saves nothing) | governed (worker.ts:184, called at 711) | governed (worker.ts:184, called at 1243); restore: worker.ts:1080; the panel's saved draft and result: panel/state.ts:186-198, panel/actions.ts:176 |
| Attached files (the attachments folder only) | none; the person attaches each file (R04) | not applicable (a preview takes no files: protocol.ts:100) | not applicable (no switch by design; read at worker.ts:348) | not applicable |
| The CLIs' own settings, for the model's name: ~/.claude/settings.json, ~/.codex/config.toml, ~/.gemini/settings.json (catalog.ts:260, 296, 352) | none; documented in docs/privacy.md | not applicable (Models tab only) | not applicable | not applicable |
| Which workspace each terminal is in (learnTerminal) | none; documented as always kept (docs/privacy.md:15, 80) | not applicable | not applicable | kept by both observe-only hooks whatever the switches (worker.ts:1368, 1372); newest 500, in plugin storage |

Switches that govern an action, not a read:

| switch | governs | where it is asked |
|--------|---------|-------------------|
| allowTerminalSend | typing a prompt into a terminal (Send, the one-step send) | src/worker.ts:798 (`prompt.send` refuses with `error.send_off`); the one-step send also asks it in the panel, src/panel/actions.ts:536 |
| sendAfterEnhance (the panel's own switch, with its confirmation) | sending the result without showing it first | src/panel/actions.ts:536 and `heldBack`; it types nothing `allowTerminalSend` would not allow |
| allowAgentLaunch (with its confirmation) | starting a new agent with the prompt | src/worker.ts:1399 (`error.launch_off`) |
| allowOpenFiles | opening a file of the context list in an editor tab | src/worker.ts:1417 (`error.open_off`) |

**At the final snapshot**: still broken. 27 of 46 findings under it are fixed. Open: F-004 (High, D-02), F-005 (Low, D-06), F-008 (Low, D-07), F-014 (High, D-03), F-018 (Medium, D-04), F-050 (Medium, D-11), F-065 (Medium, D-11), F-080 (Medium, D-05), F-101 (Medium, D-20), F-103 (Low, D-21); Low, left with a reason: F-019, F-020, F-104, F-113, F-167, F-169, F-190, F-191, F-194.
**After the decisions** (2026-12-04): holds but for Low findings. 37 of 46 findings under it are fixed (the ten that waited: F-004, F-005, F-008, F-014, F-018, F-050, F-065, F-080, F-101, F-103); Low, left with a reason: F-019, F-020, F-104, F-113, F-167, F-169, F-190, F-191, F-194.

### P-V Terminal, Agent & Unread-Prompt Safety

**Verdict**: broken
**Evidence**: The mechanics hold as written: a `blocked` agent is refused until forced and a forced send presses no Enter; a chat-only agent is never a terminal target; the one-step send is held back when the workspace, the terminal, the text or the state changed (`src/send-after.test.tsx`); every write goes through `terminalSafe` and `terminalChunks`. The rule itself rests on a wrong reading of Orca's states: Orca reports an agent that asks for permission as `waiting`, which the plugin treats as idle (F-002). Around it: line breaks typed in Raw mode by "Type it without Enter", a check that fails open, a cancel that a second Ctrl+Enter undoes, and the notice that explains all this unreadable at 219 px.
**Findings**: F-002, F-046, F-021, F-022, F-023, F-025, F-026, F-030, F-031, from the later parts of the review: F-114, F-147, F-148, F-149, F-157, F-184
**Scope**: the same for both; the unreleased work changes none of it.

**At the final snapshot**: still broken. 9 of 15 findings under it are fixed. Open: F-002 (Critical, D-01), F-025 (Medium, D-08), F-147 (Medium, D-22); Low, left with a reason: F-026, F-030, F-031.
**After the decisions** (2026-12-04): holds but for Low findings. 12 of 15 findings under it are fixed (F-002 by D-01, F-025 by D-08, F-147 by D-22); Low, left with a reason: F-026, F-030, F-031.

### P-VI Flat Visual Discipline & Narrow-Sidebar Ergonomics

**Verdict**: broken
**Evidence**: No gradient was found, and the 124 pictures taken with the project's own tool show the screens whole at 380 px in both themes. At 219 px, the owner's own width, measured in a true 219 px viewport: the notice for a waiting agent wraps one letter per line, the "Send to" picker shows 5 to 20 px of its terminal's name, the row that starts a new agent runs off the panel, the Options pickers show 48 px of their value, and in Spanish several buttons leave their cards. The unreleased work adds a context list cut to 234 px with hidden rows and a type floor that makes the Rules tab scroll sideways in Spanish. Status colours come from Tailwind's palette, not Orca's tokens.
**Findings**: F-047, F-048, F-049, F-051, F-052, F-053, F-054, F-055, F-056, F-057, F-058, F-059, F-062, F-063, F-066, F-067, F-068, F-069, F-070, F-071, F-089, F-046, from the later parts of the review: F-129, F-130, F-131, F-132, F-133, F-158, F-159, F-175
**Scope**: v2.8.1 has the clipped controls; the unreleased work adds F-064, F-065, F-066, F-067, F-068, F-069, F-070, F-089.

**At the final snapshot**: still broken. 5 of 29 findings under it are fixed. Open: F-071 (Medium, D-12), F-132 (Low, D-16), F-133 (Low, D-16); Low, left with a reason: F-052, F-053, F-054, F-055, F-056, F-057, F-058, F-059, F-062, F-063, F-067, F-068, F-069, F-070, F-089, F-129, F-130, F-131, F-158, F-159, F-175.
**After the decisions** (2026-12-04): holds but for Low findings. 12 of 29 findings under it are fixed (F-071 by D-12, F-132 and F-133 by D-16, and F-067, F-089, F-158, F-159 by the panel's part of D-16); Low, left with a reason: F-052, F-053, F-054, F-055, F-056, F-057, F-058, F-059, F-062, F-063, F-068, F-069, F-070, F-129, F-130, F-131, F-175.

### P-VII Dual Workspace-ID & Resumable Execution Discipline

**Verdict**: broken
**Evidence**: No new `===` on workspace ids was found, ids are resolved through `namesWorkspace` and `workspaceKey`, and the resumable run holds: a run slower than one request is answered `pending`, fetched by the next request, stopped when cancelled or left alone, and survives a worker restart with a clear message (nine tests written for the review, six of them passing as "sound"). The project side does not hold in three cases: a project listed without a project name is called by its workspace's name ("main"), so its rules are followed in another such project; two projects Orca cannot tell apart share one composer; and a Max run reads the other agents of whatever project is in focus.
**Findings**: F-038, F-039, F-041, F-040, F-035, F-042, F-043, F-044, F-045, F-036, F-037, F-027, from the later parts of the review: F-121, F-179
**Scope**: the same for both.

**At the final snapshot**: still broken. 5 of 14 findings under it are fixed. Open: F-041 (Medium, D-10); Low, left with a reason: F-027, F-036, F-037, F-042, F-043, F-044, F-045, F-121.
**After the decisions** (2026-12-04): holds but for Low findings. 6 of 14 findings under it are fixed (F-041 by D-10); Low, left with a reason: F-027, F-036, F-037, F-042, F-043, F-044, F-045, F-121.

## Verdict on the unreleased work

**Verdict**: ready to ship, after the decisions; not yet at delivery (below, kept as given)

**After the decisions** (2026-12-04): the owner's answer to the 27 decisions was "Tự phản biện rồi làm đi" (challenge your own recommendations, then carry them out). Each answer is under "Decision list"; what was done for each is under "Decisions carried out" in [checks.md](checks.md). FR-030's four conditions, again: (1) No Critical or High finding is open: all 13 are fixed (F-002 by D-01, F-004 by D-02, F-014 in the unreleased work by D-03). (2) No principle is broken: each of the seven holds, five of them but for Low findings left with a reason. (3) The checks pass: on the tip of `fix/full-project-review` the five checks exit 0, 412 tests pass (267 at the baseline), `npm run web:build` leaves the committed panel unchanged and a test now notices a stale one, each of the branch's commits passes `npx tsc` and the suite on its own, and `node scripts/e2e.mjs` in the real Orca passes 10 of 10. (4) Changes to the rewriter were counted over 20 runs a case (Claude Code, haiku): "English request naming Vietnamese labels" 20 of 20 (0 of 20 before), "feature, Spanish" 19 of 20 (6 of 20 wrong before the review), "not a command: a /tasks route" 20 of 20, "not a command: $HOME" 20 of 20, "slash command /tdd, Vietnamese" 20 of 20, "follow-up behind a command" 18 of 20, "detailed spec, Vietnamese" 20 of 20, "reason kept, Vietnamese" 19 of 20, "feature, Chinese" 18 of 20, and the six cases that slipped in one pass of all 42 at three runs each: 17, 18, 19, 20, 20 and 20 of 20; every one at or above the review's line of 15 of 20. What is left for the owner: the word to push, open a pull request and release (the release would be 2.9.0, with its changelog in three languages), a native reader for the Chinese and Spanish texts the decisions added, and the pictures that D-17 puts off.

**Verdict at delivery**: not yet
**Rests on**: C-final in checks.md (the five checks exit 0 on the fixed tree, 374 tests passed, 107 more than at the baseline, the panel in step); `node scripts/e2e.mjs` in the real Orca on the baseline (10 of 10; not run again after the fixes, see "Not reviewed or not verified"); the counted runs of the rewriter (187 of 200 model calls): the 13 cases that exist in v2.8.1 get byte-identical instructions on both trees, the two new cases score 19 of 20 ("slash command /tdd, Vietnamese") and 16 of 20 ("Spec Kit /speckit.specify stays What & Why"), four released cases run with the skills list on score 17, 19, 20 and 20 of 20, and the one fix that changed the instructions (F-141) was counted 20 runs before and 20 after (14 and 17 right); given after the last part of the review, the fixes.

FR-030 asks four things. (1) No Critical or High finding applies to the unreleased work: 2 still do, also true of v2.8.1 and waiting for a decision. (2) No principle is broken by it: not so. Principles IV, V, VI and VII are still broken at the final snapshot, each by findings that wait for a decision (see "At the final snapshot" under each). Of what the unreleased work added to those breaks, the Critical one (F-001) and the Medium layout ones are fixed; F-065, F-080 and F-081 remain, each with its decision. (3) The checks pass: yes (C-final). (4) Changes to the rewriter were counted over 20 runs a case: yes for what was changed (see "Rests on"); the 27 cases the fixes added to `scripts/eval-prompts.mjs` have not been run.

**Blocking, from the unreleased work alone**: none; and its open Medium findings: F-065 (waiting for D-11), F-079 (waiting for D-27), F-080 (waiting for D-05), F-081 (waiting for D-14), F-153 (waiting for D-23).

**Blocking, and also true of v2.8.1** (shipping the unreleased work makes none of these worse, but a release that carries them is not "ready" by FR-030): F-002 (waiting for D-01), F-004 (waiting for D-02).

**Fixed during the review**: 92 findings (2 Critical, 8 High, 56 Medium, 26 Low); the Critical and High ones: F-001, F-011, F-012, F-013, F-038, F-039, F-046, F-096, F-097, F-166. Each has a guard (a test the finding names; for a document, the steps to check it by hand) and a pair of snapshots; three guards were tried against the tree before their fix and failed there (checks.md, C-final). None is committed.

**Given again after each part** (FR-030): after the seven principles: not yet (F-001). After the journeys: not yet (the walk as the owner of a project with skills found F-166 on top). After the remaining areas: not yet (F-096 and F-097 added, both also true of v2.8.1). After the fixes: not yet, by the rule. What stands between this tree and "ready to ship" is no longer work but answers: D-01 and D-02 for the two findings above, then D-05, D-11, D-14, D-23 and D-27 for the Medium findings that only the unreleased work has. Of the unreleased work's own Critical and High findings none is open; the two that remain are in v2.8.1 as well.

**What a user will notice after the fixes** (each is a finding's fix; the finding has the detail):

- More files are never read: `.env` in every spelling, SSH keys, `.npmrc`, `.netrc`, `kubeconfig`, `*.tfvars` and the like (F-013). MCP configuration and the agent tools' settings files are never listed, quoted or shown in the diff, and a file git ignores in an agent folder only serves to find rules, skills and commands (F-001).
- More is masked: attached text files (F-011), the "Stack & commands" item (F-012), the end of a private key when the text begins inside it (F-097), and more shapes in terminal output and source (F-015, F-016, F-017). Side effect: a dependency whose own name says "token" or "secret" can show `[redacted]` for its version.
- A saved key goes only to the address it was saved for. In the form of a saved model, after another provider is picked or another address typed, "Refresh model list" needs a key typed there or that provider's environment key (F-096).
- At the Max level the files are picked by the model picked for the run, or by the "File picker model" when one is set, and the step names that model (F-166). A model switched off in the Models tab is passed over and the composer shows Auto (F-105).
- Sending: when Orca cannot say what an agent is doing, the text is typed and Enter is not pressed (F-022); "Type it without Enter" types one line also in the Raw text mode (F-021); a new agent is not started with a prompt over 4096 characters, with a message that says so (F-024); a Max run reads the other agents of its own project, not of the one in focus (F-039).
- A prompt that is only a command (`/compact`) is left as it is and no model is asked (F-028); `$HOME …` and `/favicon.ico …` are no longer taken for commands (F-079, in part); a project's own command stays in front at every context level while "Read project files" is on (F-029).
- Auto-enhance (AI) with no API model says so in the status bar item (F-163). On a project not read yet, a prompt that begins with what may be one of its commands waits up to 0.6 s of the hook's 1.7 s for the read, or goes out as it came (F-029).
- Two projects of one name no longer share a composer (F-038). Side effect: in a project Orca cannot tell apart, closing every terminal and opening a new one puts the composer away.
- "Clear history", "Delete everything" and deleting a rule ask for a second press (F-124, F-154). A confirmation is withdrawn when its switch is turned off in Orca's Settings (F-007).
- At 219 px: the notice for a waiting agent is readable (F-046); the "Send to" picker, "Or start a new agent", the Options pickers and the confirmation dialogs fit (F-047, F-048, F-049, F-051, F-066); the list of what will be sent is drawn whole, at every width (F-064).
- A Spanish, French or Portuguese request is told to translate every section name (F-141: an English heading in 3 of 20 Spanish prompts, 6 of 20 before). Accented words of a request are searched whole (F-099).
- Eight guide pages say what the product does now (`docs/privacy.md` above all); no picture was redrawn.

**Choices a fixer made inside a fix, for the owner to look at**: a third of the rule budget is kept for the constitution and the unconditional modular rules, so `CONTRIBUTING.md` gets 2,000 characters where it got 4,000 (F-083); "kiểm", "tra" and "đang" joined the stop words of the file search (F-099); the 0.6 s wait in the hook (F-029); the list of what will be sent has no inner scroll any more (F-064); a switched-off model keeps its place as the composer's pick for when it is switched on again (F-105); the release script is guarded by a test that reads its text, which fails when the script is reworded (F-180); `scripts/eval-prompts.mjs` has 42 cases where it had 15, two of which fail until F-079 and F-116 are settled (F-003, F-119).

**New or changed sentences in four languages** were written by the fixers and want a native reader for Chinese and Spanish: the texts of F-024, F-028, F-148, F-149, F-154, F-157, F-163, F-143, F-073, F-074, F-077 and F-091 (each finding quotes its sentence).

## What users need

**Feedback read**: 2 items from real users (0 issues, 3 pull requests of which one by a user); one is answered by v2.8.0, one is open and became N-07.
**Journeys**: 19 walks as seven kinds of user, in the preview with real mouse and key input in a headless browser at each user's width and language, and through the real worker in scratch tests where the preview's sample data hides what the product does; 18 ended "completed with trouble", 1 "completed". The real Orca was not driven.

| Rank | Need | What the user asks for | Who | Evidence | Recommended way | Users approve again? |
|------|------|------------------------|-----|----------|-----------------|----------------------|
| 1 | N-01 | Let me reword a rule instead of deleting it and typing it again | K2, K6, K7 | offered elsewhere | A pencil on the rule's row that turns the row into the box a new rule is typed in | no |
| 2 | N-02 | Show me the text that will be sent for an item, not only its name and size | K2, K5 | journey | A "copy what will be sent" button beside the list's refresh button | no |
| 3 | N-03 | Tell me when auto-enhance is not doing its job, without my opening the panel | K2, K4 | journey | The status bar tooltip carries the last outcome ("Last prompt: left unchanged, the model did not answer in time") and the item takes the warning tone after a skip | no |
| 4 | N-04 | From another tab, let me know whether the prompt is written yet, and whether it was sent | K2, K4 | journey | A running mark on the Enhance tab's icon while a run is under way, and a dot when a result is unread | no |
| 5 | N-05 | Let me read and change the text Rules mode adds, where I turn Rules on | K1, K4 | journey | Show the current text, read-only, under the Rules hint, with the path to change it | no |
| 6 | N-06 | With "Send right after enhancing" on, put the prompt on my clipboard: in the chat view I cannot do less than paste | K3 | journey | With the switch on and only the chat as target, copy the result when it is ready and say "Copied: paste it into Orca's chat." | no |
| 7 | N-07 | Let me pick Español in the language menu | K7 | user report | Add `es` to the `uiLanguage` setting and to `UI_LANGUAGES` in the next release that has to change the manifest anyway | yes |
| 8 | N-08 | Let me have this one prompt in Spanish (or Japanese, Korean, French, German, Portuguese, Russian) | K7 | offered elsewhere | Add the seven to the panel's Output menu | no |
| 9 | N-09 | Let this rule apply to every project, without my adding it again in each one | K2 | offered elsewhere | A two-way choice under the new-rule box: "Only <project> | Every project", the project first | no |
| 10 | N-10 | Show me what auto-enhance changed | K4 | journey | The "Last prompt" line becomes a button that opens that History entry when there is one | no |
| 11 | N-11 | Shape the prompt for the agent I talk to in the chat view, as you do for one in a terminal | K3 | offered elsewhere | When no terminal is picked and Orca lists exactly one chat agent, name that agent to the rewriter and show it in the context list | no |
| 12 | N-12 | Take me straight to the group I look for in Settings, without scrolling the whole page | K2 | journey | Let each group fold, closed except the first | no |

The full records, with the other ways of answering each need and what they cost, are in [users.md](users.md). D-25 was answered A: N-01, N-02 and N-03 were built (commits d3cc508, b8b6e83, bb78ae0 and 8353bca); the others are not.

## Decision list

Answered on 2026-12-04. The owner's word was "Tự phản biện rồi làm đi": challenge your own recommendations, then carry them out. Each recommendation was questioned again before it was followed; three answers depart from it (D-03, D-06, D-26) and say why. What was done for each answer is under "Decisions carried out" in [checks.md](checks.md).

### D-01 Should an agent that Orca reports as `waiting` be treated like one it reports as `blocked` (asked first, never given Enter, never sent to in one step)?

**From**: F-002

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Treat `waiting` like `blocked`: Send asks first and offers "Type it without Enter"; the one-step send holds back | One more press on a Send to any agent that also reports `waiting` while it sits idle at its prompt; `AGENTS.md:41` and `:58` and two of the product's own tests change with it. No manifest change |
| B | Keep today's rule: `waiting` counts as idle | The first line of a prompt can answer an agent's permission question. F-002 stays open and has to be said on the privacy page |
| C | Treat `waiting` as blocked only for the agents known to report it for a question (Codex, Claude Code) | A table to keep up with every Orca release; a new agent is unsafe until it is added |

**Why A**: Orca's own reference says both states mean the agent needs a person. An extra press is cheap; an answer nobody meant to give to a permission question is not.

**Answer**: A. Checked once more in Orca's source before deciding (`claude-tool-events.ts`, `codex-state.ts`): for Claude Code and Codex `waiting` is set by a permission request, an elicitation or the ask-a-question tool and by nothing else, and the end of a turn gives `done`. Claude Code's permission question is reported as `waiting`, never as `blocked`, so today's rule does not protect it at all. The extra press falls on agents that really ask; an agent of another kind that reports `waiting` at its prompt is asked about on every send, and nothing Orca gives can tell the two apart.

### D-02 What should "Exclude patterns" hold back: every read, as docs/privacy.md says, or the code search and the diff only, as the setting's title says?

**From**: F-004

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | An excluded path is held back from every read: rule files, README, the branch's spec, skills and commands, the tree | A user who excluded `*.md` or `docs/` stops sending rule files they may count on; the change touches four readers. No manifest change |
| B | Keep it to the code search and the diff, and correct `docs/privacy.md` | A document change only; the page then promises less than it did |

**Why A**: Someone who types a pattern means "do not send this". A privacy page that promises more than the product does is the worse of the two errors.

**Answer**: A.

### D-03 Should the masking of rule files and the README, which the unreleased work already has, go to users as a patch release ahead of the rest?

**From**: F-014

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | A patch release now: the masking of rule files and the README, with the other fixes of this review that apply to v2.8.1 and need no decision | One more release to cut and test; the fixes have to be separated from the unreleased features. No manifest change, so the update is silent |
| B | Ship it with the unreleased work | Users of 2.8.1 keep sending rule files and the README unmasked, at the default level, until that release |

**Why A**: It is a High finding in the version people run today, and its fix is already written.

**Answer**: B, against the recommendation. The case for a patch release was the time the feature release would wait for these decisions. They are answered now, and D-01 and D-02 were what kept the unreleased work from "ready to ship". Separating the fixes from the features by hand would put the patch at more risk than one tested release: the two share files, and the fix snapshots overlap because the fixers worked side by side.

### D-04 Should masking go further than the documented limit: values without quotes in key=value files?

**From**: F-018

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Files that are not program code (yml, properties, ini, env-like, shell scripts, Dockerfiles, `.npmrc`) are masked by `redactSecrets` as well | More text is masked, some of it harmless (a value under a name that only sounds secret); `docs/privacy.md:70` is rewritten |
| B | Keep the documented limit | A quoted configuration file can carry its unquoted passwords to the model |

**Why A**: Files of that shape are where credentials usually live, and the function that handles them exists already.

**Answer**: A.

### D-05 Should `CLAUDE.local.md`, a personal file git ignores by convention, be read as a rule file?

**From**: F-080

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Do not read `CLAUDE.local.md` | A user who keeps instructions for their agent there no longer has them in the context |
| B | Read it, and say so where "Read project files" is explained (the panel and `docs/privacy.md`) | Personal notes that git ignores go to the model at the Standard level; three texts in four languages |
| C | Read it only while "Read personal skills" is on | No new switch, but the switch's name and disclosure no longer cover what it does |

**Why A**: It follows the rule the fix of F-001 restores: a file the project keeps out of git is not read.

**Answer**: A. Claude Code reads the file itself, so the agent loses nothing; only the rewriter no longer sees it.

### D-06 May the panel read the project for its skills and commands list at the context levels Off and Basic?

**From**: F-005

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Nothing of the project is read below Standard; at Off and Basic the Skills list says to raise the context level | The Skills and commands list is empty at Off and Basic; the run's own look-up of the project's commands at those levels, which the fix of F-029 added on the same rule, goes with it, so a project's command typed by hand there is rewritten as plain words |
| B | Keep the read (names and descriptions go to the panel only, nothing to a model) and change the switch's text and the privacy page to say so | "Off: prompt only" no longer means that nothing is read; texts in four languages |

**Why A**: "Off" is the level a careful user picks to be sure nothing is read; it should mean that.

**Answer**: B, against the recommendation. The levels say what is sent; the switch "Read project files" says what is read. That is how principle IV of the constitution is written and how `docs/context-levels.md` describes it since the fixes. Option A would have made a project's own command, typed at Off or Basic, lose its place in front, and more so with D-27 answered A. The read stays on the machine (names and descriptions for the panel's list), nothing of it is sent below Standard, and the panel says so where the list is.

### D-07 With "Fetch model lists online" off, should the Codex list be read without letting the CLI refresh it online (`codex debug models --bundled`)?

**From**: F-008

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | With "Fetch model lists online" off, ask Codex for its bundled list only (`codex debug models --bundled`) | The list can be older than what the account offers; an older Codex without the flag falls back to the built-in list |
| B | Keep it | The switch says nothing is fetched online while the CLI may refresh its list |

**Why A**: It makes the switch true for Codex as it already is for Gemini.

**Answer**: A.

### D-08 With the agent in Orca's chat view, should a plain terminal still be picked by itself as the place Send types into?

**From**: F-025

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | With a chat agent listed, a terminal without an agent is not picked by itself: Copy comes first, the terminal can still be chosen | A user who does want the shell picks it once by hand |
| B | Keep the automatic pick | Send and Ctrl+Enter can type a prompt into a shell, which runs its first line as a command |

**Why A**: The one-step send already refuses this target for that reason; the plain Send should not be less careful.

**Answer**: A.

### D-09 Should a long run that ends in an error send the desktop notification too?

**From**: F-034

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | A long run that fails is announced too, with its own sentence, under the switch that exists | One sentence in four languages; no new setting |
| B | Keep it, and say in the setting's text that only a finished prompt is announced | A user waits on a run that has already failed |

**Why A**: The notification exists for people who look away during a long run; a failure is the case they most need to hear about.

**Answer**: A.

### D-10 What should a project be called when Orca lists its workspace without a project name: the workspace's name, or nothing (no project rules)?

**From**: F-041

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | No project name from Orca and another workspace shares the name: the project is unknown, project rules do not apply, the panel asks which folder it is | In that case the user picks the folder once; rules marked for a project wait until then |
| B | Keep calling the project by its workspace's name | Rules and saved state of one "main" apply to another "main" |

**Why A**: It is the rule the project already states (what belongs to a project is never kept under the workspace's name); one person can have several projects named "main".

**Answer**: A.

### D-11 May a confirmation be given while the part that says what can go wrong is out of view?

**From**: F-050, F-065

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | No: "What can go wrong" comes first in the dialog and the card, and the box shows that it scrolls | The order of the texts changes in two places; nothing new is asked of the user |
| B | Yes, as long as the box shows that it scrolls (a fade at its lower edge) | The risk text can still be confirmed unread at 219 px |
| C | The confirm button is live only after the risk part was in view | One more scroll before every confirmation at a narrow width |

**Why A**: The confirmation exists so that the risk is read; putting it first costs nothing.

**Answer**: A.

### D-12 Are a green "done", a yellow warning and a violet badge accepted exceptions to "neutral monochrome colours from Orca's tokens"?

**From**: F-071

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Yes: write the three status colours into the constitution and DESIGN.md as the exceptions, and add a scan that fails on any other palette class or gradient | Two documents and one test; nothing changes for users |
| B | No: map them to Orca's neutral tokens | Done, warning and badge lose their colours for every user |

**Why A**: The colours carry meaning and are flat; what is missing is the rule that says so and a guard against the next one.

**Answer**: A.

### D-13 Which words do the new texts use: Vietnamese "thư mục home" or "thư mục cá nhân", "spec" in English or translated, and are key names and technical placeholders exempt from "every string through t()"?

**From**: F-075, F-076, F-173

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | The new entries take the words the released entries already use (one term per thing); "spec" stays in English; key names (Enter, Tab, Ctrl) and technical placeholders are outside "every string through t()", and AGENTS.md says so | About sixty entries are reread; a native reader should confirm the Chinese pairs (增强 or 优化, agent or 代理, key or 密钥) |
| B | The owner names the word for each pair, and the released entries change where needed | More entries change, including ones users know |
| C | Leave the wording as it is | One screen names the same thing two ways |

**Why A**: Released words are the ones users already know, so the new ones should follow them.

**Answer**: A. A native reader for the Chinese and the Spanish entries is still wanted.

### D-14 Should rule files that carry globs (Cursor rules, also with `alwaysApply: true`) be sent only when a file of the prompt matches, where v2.8.1 sent the first four always?

**From**: F-081

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | A rule with `alwaysApply: true` or a catch-all pattern is always sent; a rule with a narrower pattern only when a file of the prompt matches | Cursor users get their always-on rules back at Standard and in the hook |
| B | Keep the unreleased behaviour: any rule with a pattern is sent only on a match | Rules that v2.8.1 sent at the default level silently stop being sent |
| C | Go back to v2.8.1: the first four rule files, always | Scoped rules are sent where they do not apply |

**Why A**: It does what the rule's author wrote, and it takes nothing away from users of v2.8.1.

**Answer**: A.

### D-15 Which of the untracked folders and files (`.claude/`, `.specify/`, `specs/`, `DESIGN.md`, `.graphifyignore`) belong to the repository, and which are ignored?

**From**: F-090

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Commit `specs/`, `.specify/memory/` and `DESIGN.md`; ignore `.claude/`, the rest of `.specify/` and `.graphifyignore` | The constitution and the review travel with the repository; the tool folders and their bundled third-party scripts stay local; `.gitignore` gains three lines |
| B | Commit everything | Third-party scripts enter a repository whose listing policy forbids obfuscated code, and they must be kept up to date |
| C | Ignore everything | The constitution and the specs exist on one machine only |

**Why A**: The release script refuses to run until this is settled, and the split follows what is the project's own writing and what is a tool's.

**Answer**: A.

### D-16 Where DESIGN.md and the panel disagree (every scrollbar hidden, text at 11 px, colours and tested widths), which one is right?

**From**: F-132, F-133

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | DESIGN.md follows the panel for the numbers (the 11 px floor, the colours as they are computed, the widths that are really tested), and the panel gains a cue wherever a list is cut with its scrollbar hidden | A document change and a fade on five lists (F-064, F-067, F-158, F-159); no setting |
| B | The panel follows DESIGN.md: scrollbars are shown and no text is under 12 px | A visible change for every user; narrower room at 219 px |

**Why A**: The document is new and untracked; the panel is what users have. The one rule of the document that protects users (a cue when something is cut) is kept.

**Answer**: A.

### D-17 Are the listing caption and the pictures brought up to date (four languages, the current panel) with the next release that changes the manifest anyway?

**From**: F-139

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Yes: with the next release that has to change the manifest (the one that adds Spanish to the menu, N-07) | Every user approves that update once, which that release costs anyway; the pictures are redrawn with `scripts/make-listing.mjs` |
| B | Redraw the pictures now and leave the caption | No approval; the listing still names three languages |
| C | Leave both | The listing shows a panel two releases old |

**Why A**: The caption is a line of the manifest, so it should ride on a change that is already being paid for.

**Answer**: A. Nothing to do now: it rides on the release that changes the manifest.

### D-18 Do the Vietnamese and Chinese READMEs follow README.md section for section, or stay shorter on purpose?

**From**: F-140

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | They stay shorter on purpose, but list the same features: add the missing list items, and link to the English page for "Supported Models" and "Developing" | Four list items and one sentence in each translation |
| B | Section for section | Two more sections to translate and to keep in step at every release |
| C | Leave them | A Vietnamese or Chinese reader does not learn that the context can be seen before it is sent |

**Why A**: The missing items are features; the missing sections are for contributors, who read English.

**Answer**: A.

### D-19 Which five checks does every change run: the constitution's (with `npm run web:build`) or those of AGENTS.md and CONTRIBUTING.md (with `orca plugin types .`)?

**From**: F-138

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Those of AGENTS.md and CONTRIBUTING.md (types, tsc, test, check, validate), with the build as its own rule "when web/ changed"; the constitution is corrected | One paragraph of the constitution; F-188 (nothing notices a stale panel) is then closed by a test, not by a habit |
| B | The constitution's: the build runs on every change | A slower routine for changes that do not touch the panel; AGENTS.md, CONTRIBUTING.md and the pull request template change |

**Why A**: The constitution says itself that it gives way to AGENTS.md where the two disagree.

**Answer**: A.

### D-20 With "Run git" off, or in a folder that is not a repository, should the plugin keep the files `.gitignore` names out by itself, or say on the privacy page that it lists them?

**From**: F-101

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | The walk reads the project's `.gitignore` files itself and keeps those files out | A small reader of ignore patterns (not every pattern git knows); about a hundred lines and their tests |
| B | Say on the privacy page and beside the switch that ignored files are listed when git may not run | Texts in four languages; turning "Run git" off, a privacy switch, keeps widening what is read |

**Why A**: A switch a careful user turns off to read less should not read more.

**Answer**: A.

### D-21 When the repository tree is unticked, may the file names still go to the model that picks the files to quote?

**From**: F-103

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | No: with the tree unticked the picker gets no list, and the files are picked by the ranking alone | At Max with the tree unticked the model no longer adds files beyond the ranked ten |
| B | Yes, and the context list says so in a line of its own | Up to 600 file names leave although the item that shows them was unticked |

**Why A**: Unticking an item should mean that its content is not sent, to any model.

**Answer**: A.

### D-22 After a one-step send, does a second Ctrl+Enter send the same prompt again, or ask first?

**From**: F-147

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | It asks first: the notice says the prompt already went and offers "Send again"; the plain Send button still sends | One more press for a deliberate second send; two texts in four languages |
| B | It sends again, as today | A user who looked away sends the same prompt twice; with F-148 fixed the panel at least shows that it went |

**Why A**: Ctrl+Enter is the key that sends unread; it should not also be the key that repeats by accident.

**Answer**: A.

### D-23 Is a style chip under the box a style only, or a whole mode that also replaces the structure picked under Options?

**From**: F-153

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | A style only: it leaves the structure picked under Options alone; the two SDD chips alone set a structure, and say so | A small change in the unreleased chips |
| B | A whole mode: it replaces the structure, with a notice and Undo when it does | One more notice; a structure picked on purpose is still dropped by one press |

**Why A**: A chip reads as "write it shorter" or "as a bug fix"; nobody expects it to throw their own headings away.

**Answer**: A.

### D-24 The Undo for a removed history entry is on screen for 8 seconds and the guide says a minute: which one changes?

**From**: F-156

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | The guide: it says Undo is offered for a few seconds | One sentence in three documents; the entry is still gone after 8 s without an Undo |
| B | The panel: Undo stays reachable for the whole minute (in the History header, not as a notice) | A small new control in a header that is tight at 219 px |
| C | The notice stays a minute | It covers part of a 219 px list for a minute |

**Why A**: It is the smallest change that makes the page true; B is worth doing if people lose entries.

**Answer**: A.

### D-25 Which of the twelve needs should be built next?

**From**: N-01, N-02, N-03, N-04, N-05, N-06, N-07, N-08, N-09, N-10, N-11, N-12

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | The three highest-ranked: N-01 (reword a rule), N-02 (copy what will be sent), N-03 (the status bar says when auto-enhance left a prompt unchanged) | Three small changes, none touches the manifest, so the update stays silent |
| B | The five highest-ranked: these and N-04, N-05 | About twice the work; still no manifest change |
| C | N-07 first (Español in the menu), the one a user asked for | Every user approves the update again; worth joining with D-17 |
| D | None for now | Nothing; the needs stay recorded in users.md |

**Why A**: They reach the most kinds of user for the least work, and none of them costs an approval.

**Answer**: A, as commits of their own after the fixes.

### D-26 How should the fixes of this review and the unreleased work be landed?

**From**: the review as a whole

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Two steps: first a branch and pull request with the fixes that apply to v2.8.1, released as a patch (see D-03); then the unreleased work with its own fixes as the next feature release | The fixes have to be separated from the features (the snapshots `before/F-NNN` and `fix/F-NNN` give each fix as its own diff); two releases |
| B | One branch, one pull request: the unreleased work and every fix, with one commit per area in Conventional Commits | One release; users of 2.8.1 wait for the privacy fixes until the features are ready |
| C | Keep everything uncommitted until the decisions above are answered | Nothing lands; the work tree keeps growing |

**Why A**: It gets the privacy fixes to users soonest and keeps the feature release reviewable on its own.

**Answer**: B, against the recommendation, for the reason given under D-03. One branch, `fix/full-project-review`: the unreleased feature first, then the fixes, then one commit for each decision carried out. Every commit passes the checks, so the fixes of the review are grouped by what compiles and passes together (context, worker and panel, documents, scripts, tests), not one commit per finding. Nothing is pushed, merged or released without the owner's word.

### D-27 Is a first word such as `/tasks`, `/plan`, `/review` or `/verify` a command also in a project that lists no such command?

**From**: F-079

| Option | What it means | What it costs or causes |
|--------|---------------|-------------------------|
| A (recommended) | Only when the project lists it, or it was picked from the "/" menu or the Skills list; a typed one the project does not know leaves the prompt whole | Where the project could not be read (context Off or Basic, a remote workspace), `/tdd fix the login` typed by hand is rewritten as plain words and may lose its place in front; one test of the unreleased work ("recognised even without a repo scan") changes |
| B | Keep it: every name the plugin knows is a command anywhere | A request about a route or a path (`/tasks returns 500 when the list is empty`) is rewritten as the argument of a command, and the agent is told to run `/tasks` |
| C | Only the namespaced names (`/speckit.plan`, `/opsx:apply`) count without the project; the bare common words need the project | The Spec Kit and OpenSpec steps keep working everywhere; `/tdd` and `/plan` typed by hand need the project to list them |

**Why A**: A prompt that is sent as the wrong command costs the user more than a command the plugin failed to recognise, which only loses the help of the command bar.

**Answer**: A where the project's list is known, C where it is not. When the list was read, a typed first word is a command only if the list has it or it was picked from the "/" menu or the Skills list. When the list could not be read (a remote workspace, "Read project files" off, a read that failed), its absence proves nothing: there the namespaced names (`/speckit.plan`, `/opsx:apply`), whose shape no route or path has, still count, and the bare common words do not. With D-06 answered B the list is read at every level while "Read project files" is on, so the second case is rare.

## Not reviewed or not verified

| What | Why | What it would take |
|------|-----|--------------------|
| The fixes in the real Orca: `agents.list` asked with a workspace id (F-039), the send without Enter when Orca cannot say what an agent does (F-022), the warning tone of the status bar item (F-163, N-03), the composer of two same-named projects (F-038). `node scripts/e2e.mjs` was run on the tip of the branch after the decisions: 10 of 10 | The fixes were proved by tests against the test kit and, for the panel, in the preview | The four behaviours by hand, each with one agent |
| The sentences the fixers wrote in Chinese and Spanish (twelve findings, listed under "Verdict on the unreleased work") | No native reader took part | A reading by a native speaker of each |
| The 27 cases the fixes added to `scripts/eval-prompts.mjs` (F-003, F-119): after the decisions, all 42 cases ran three times each, and the ones that slipped or that the decisions touched ran 20 times (see "Verdict on the unreleased work") | Three runs prove nothing for a case that did not slip | `node scripts/eval-prompts.mjs --only <case> --runs 20` for the cases that matter to the next change |
| The real Orca with real agents: a prompt arriving in a real terminal, the state each agent reports while it asks a question and while it sits at its prompt (F-002, D-01), a paste into Orca's chat view, the real clipboard | The review may not type into a real terminal or agent, nor change the focused workspace | A session of the owner with each agent they use, reading `agents.list` while the agent asks for a permission and while it is idle |
| Real providers and real keys: "Test" on a model, a real model list, a key in the system's key store, fallback between two real providers | No credential may be read, printed or tested; demonstrations used crafted values and a replaced `fetch` | The owner naming a key to test with |
| What models other than Claude Code's haiku write; twenty runs for the Chinese and the Spanish request (twelve were counted); the cases F-119 names | The budget of 200 model calls | About 20 calls a case, a provider |
| An actual update from 2.8.1 to a build of this tree, and the approval question Orca would or would not ask | Installing a build is outside the review; the manifest was compared by its fingerprint only | An install by the GitHub link in a spare Orca profile |
| macOS and Linux: paths, the temporary folder's permissions (U-08), the clipboard program, the key names in tooltips | Everything ran on Windows 11 | The suite and three journeys on each system |
| Remote (SSH) workspaces | None was available | One remote workspace: the levels that read files must stay off there |
| A screen reader; the keyboard in Orca's own web view | Keyboard and roles were checked in a headless browser on the preview | A pass with NVDA or VoiceOver in Orca |
| The dark theme at 219 px on every screen | Pictures were taken in both themes at 380 px; the walks ran in the light theme | The walks' jobs again with the dark theme |
| How long the reads take on a large real project (F-142, U-07) | The walks used the sample project and small crafted ones | Timing one run at Max in a large repository |
| Whether `codex debug models` really makes a network request (F-008) | No outside request was allowed | Watching the program's connections once |
| v2.8.1 for the six scratch tests of the walk as the daily user | The test file imports a name of the unreleased work; the same code was read in the exported release | Rewriting that file without the import |
| The listing, README and guide pictures against the panel | They were looked at (F-134, F-139) but may be redrawn only by the owner's script | `scripts/make-listing.mjs` at release time |
| 14 suspicions that could not be demonstrated | Each is listed under "Unverified suspicions" in findings.md with what was tried | What each entry names under "Needed" |
| Rules whose guard was not broken on purpose | 132 rule-breaking changes were tried in a copy; 4 turned out to change nothing | More changes, for the rules outside principles IV, V and VII |

## Method

**Passes**: (1) the baseline: the state frozen as `refs/review/001/baseline`, the five checks, the end-to-end script in the real Orca; (2) the seven principles and the unreleased work, by eight readers of the code with a scratch test each, every Critical and High demonstrated again by a reader who had not raised it; (3) the journeys, walked by three readers as seven kinds of user; (4) the remaining areas, by three readers, with 132 rule-breaking changes tried in a copy outside the repository; (5) the fixes, by seven fixers working side by side on files of their own (context safety, worker and models, panel, documents and scripts, context gathering, panel layout, documents after the fixes) and the lead reviewer, each fix with a snapshot before and after, a guard, the type check and the whole suite; (6) the final checks, with the review's own demonstrations run once more on the fixed tree and three guards tried against the tree before their fix.

**What counted as a demonstration**: a test that fails for the stated reason on the tree it is claimed for (run on the work tree and on an export of v2.8.1), a measurement in a true viewport with its picture, counted runs of a real model, or, for a document, the two places read side by side. A suspicion without one of these is in the unverified list, not among the findings. The scratch tests are kept in `refs/review/001/demos` and `refs/review/001/demos2`; none is left in `src/`.

**Journeys**: in the preview on sample data, driven with real mouse and key input in a headless browser at 219, 300 and 380 px, in Vietnamese, English, Chinese and Spanish; where the sample data hides the product, through the real worker in a scratch test. The steps record what the user sees.

**Model calls**: 187 of 200 (Claude Code, the haiku model): one run of the release's 15 cases, 20 runs each of the two new command cases and of four cases with the skills list on, 12 runs each of a Chinese and a Spanish request, 8 more and then 20 of the Spanish request for the fix of F-141.

**Candidates**: 237 raised (108 in the first pass, 75 in the remaining areas, 40 troubles and 14 needs on the journeys); 194 findings after merging the ones that named the same defect, 14 unverified, 12 needs; 0 dropped as wrong. One severity was lowered on the second reading (F-028, High to Medium).

**The review's own mistakes**: a first version of the fix of F-185 did not work with a real browser and was reworked after it was tried; the fix of F-001 left the diff of a tracked MCP file open, which the fixer of the documents found and the lead reviewer closed with a test. Earlier: its helper scripts left about 950 headless browser processes running for two hours, which slowed the machine and made some suite runs fail falsely; they were stopped, the runs repeated on the quiet machine, and the drivers corrected. An early note to the owner said the preview has no `fresh` parameter; it has (`web/orca-bridge.ts:48-49`).
