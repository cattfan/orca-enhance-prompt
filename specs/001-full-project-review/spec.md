# Feature Specification: Full Project Review

**Feature Branch**: `001-full-project-review` (name only: no branch was created, the work in progress is on `main`)

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "Review lại toàn bộ dự án"

**Refined 2026-12-04**: "đóng vai là user thì xem là họ cần gì" (take the user's place and see what they need): User Story 2, FR-025 to FR-030, SC-009 to SC-011. The same day the findings of the cross-artifact analysis were worked in.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Know whether the plugin keeps its promises to users (Priority: P1)

Before anything else ships, the project owner wants to know whether Enhance Prompt still keeps the promises its users rely on: nothing is read without its privacy switch, no secret leaves the machine unmasked, nothing is typed into an agent that is waiting for an answer, a prompt nobody has read is never sent when anything is in doubt, and an update never surprises users with a new approval request. The review checks each promise again from scratch, in the released product and in the unreleased work (the owner's uncommitted changes: the skills and commands picker, the personal skills switch that reads from the home folder, and the spec-driven workflows), and gives a clear verdict for each.

**Why this priority**: These are the failures that hurt users and cannot be taken back: a leaked secret, a command approved by accident, an update that stalls for everyone. The unreleased work adds a new kind of read, outside the open workspace, so it is the least proven part of the project.

**Independent Test**: Hand the owner the promises verdict alone. Each of the seven principles of the project constitution has a verdict with the evidence it rests on, each broken promise comes with steps that reproduce it, and the owner can decide from this alone whether the unreleased work is safe to ship.

**Acceptance Scenarios**:

1. **Given** the project as it stands, uncommitted work included, **When** the review of user promises completes, **Then** each of the seven constitution principles has exactly one verdict (holds, broken, or could not be verified) with the evidence it rests on.
2. **Given** a kind of information the product reads (for example project files, git, terminal output, other agents' sessions and activity, editor saves, open files, environment keys, online model lists, history, personal skills, attached files; the full list is taken from the product itself, not from this sentence), **When** the review examines it, **Then** the report states whether its privacy switch or opt-in governs it on every path (preview, run, automatic enhancement) and names any path where it does not.
3. **Given** a promise found broken, **When** it is reported, **Then** the finding states what a user would experience, the steps to reproduce it, and whether it affects the released version, the unreleased work, or both.
4. **Given** the unreleased work, **When** this part of the review completes, **Then** the report gives an explicit verdict for it, ready to ship or not yet, with the blocking findings listed. It is "ready to ship" only if the project's standard checks pass on it and its change to how prompts are rewritten has been counted over repeated runs.
5. **Given** a finding or a fix that comes later in the review and concerns the unreleased work, **When** it is recorded, **Then** the verdict is given again.

---

### User Story 2 - See the product as its users do (Priority: P2)

The owner wants the review to stand where a user stands. A reviewer takes the place of the people who use Enhance Prompt, one kind of user at a time (someone on their first run, someone who uses it all day in a narrow sidebar in Vietnamese, someone whose agent runs in Orca's chat view, someone who lets it enhance automatically and rarely opens the panel, someone careful about what leaves their machine, someone who works from skills and specs, someone who works in Chinese or Spanish), and walks each through what they came to do, from start to finish, in the product as it stands. Two lists come out of it. The first is where a user gets stuck, confused, surprised, slowed down or left without an answer: these are findings like any other. The second is what a user needs that the product does not give them yet: these are needs, each with who has it, in what situation, the evidence for it and at least one way to answer it. What real users have already said about the product is read first and counts as the strongest evidence.

**Why this priority**: A product can keep every promise and pass every check and still fail the person in front of it. The owner uses the plugin every day, but in one way; this part covers the ways they do not. It comes after the promises, because harm comes before inconvenience, and before the breadth, because a user who cannot finish what they came for is not helped by tidy internals.

**Independent Test**: For each kind of user, the report shows each journey step by step with what the user saw. Pick any finding that came from a journey and follow the same steps in the product: the same trouble appears. Pick any need: it names who has it and the evidence it rests on.

**Acceptance Scenarios**:

1. **Given** the kinds of user and their journeys, **When** the walk-through completes, **Then** every journey has one outcome (completed, completed with trouble, not completed, or could not be walked) and its steps with what the user saw.
2. **Given** a point where a user would be stuck, confused, surprised, slowed down or left without an answer, **When** it is reported, **Then** it is a finding with the steps, what the user expected and what they got, rated on the same scale as every other finding.
3. **Given** something a user needs that the product does not offer, **When** it is reported, **Then** it is a need that names who has it, the situation, the evidence, how much it matters, and at least one way to answer it with what that way costs.
4. **Given** something that could be better but that no user report, journey or promise of the product supports, **When** the needs are written, **Then** it is left out.
5. **Given** what real users have said about the product, **When** the review reads it, **Then** each item is marked answered, open (with the finding or need it became) or out of scope (with the reason), and the report says how many items there were.
6. **Given** the unreleased work, **When** it is walked as the user it is meant for, **Then** the journey says whether that user could find it, understand what it reads from their home folder before turning it on, and finish what they came to do with it.
7. **Given** the list of needs, **When** the owner reads it, **Then** the needs are ranked, the five highest are in the summary, and none has been built.

---

### User Story 3 - A complete, prioritized picture of the project's health (Priority: P3)

The owner wants one report that covers every part of the project, not only the promises: whether each feature behaves as described, how the panel looks in every language, theme and sidebar width, whether the documentation and its pictures match what the product does, whether the tests would catch the failures they exist for, and whether the release tooling and the repository are in order. Findings are ordered by how much they matter, and every area has an outcome, so an area with no findings can be told from an area nobody looked at.

**Why this priority**: Beyond the promises, defects gather in the corners nobody watches: a guide that describes an option that changed, a test that passes for the wrong reason, a screen that clips in a narrow sidebar. A complete picture lets the owner plan the next releases instead of meeting these one at a time through user reports.

**Independent Test**: Take the list of review areas and check that each one shows findings or an explicit "examined, nothing found" note saying what was examined. Then pick any five findings at random: each can be reproduced from the report alone.

**Acceptance Scenarios**:

1. **Given** the list of review areas, **When** the report is delivered, **Then** every area shows either its findings or an explicit "nothing found" note with what was examined.
2. **Given** a suspicion the reviewer could not demonstrate, **When** the report is written, **Then** it appears in a separate "unverified" list and is not counted among the confirmed findings.
3. **Given** the finished report, **When** the owner reads its summary, **Then** they see the number of findings at each severity, the five most important findings, and what could not be reviewed and why.
4. **Given** documentation and changelogs kept in several languages, **When** they are compared with what the product does, **Then** every mismatch is reported as a finding that says which side is wrong.

---

### User Story 4 - Confirmed problems are fixed where no decision is needed (Priority: P4)

The owner delegates technical choices and wants work finished, not a list to work through. Every confirmed finding that needs no decision from them is fixed during the review, most severe first, each fix guarded by a check that would catch the problem if it came back. At the end the project passes all of its standard checks and the owner's work in progress is intact.

**Why this priority**: A report alone leaves the project exactly as broken as before. Fixing what is safe to fix turns the review into an improvement the owner can ship. It comes after the first three stories because a fix is only as good as the finding behind it.

**Independent Test**: For each fixed finding, the report names the check that fails without the fix and passes with it. The project's standard checks all pass, and the changes made contain nothing that does not trace back to a finding.

**Acceptance Scenarios**:

1. **Given** a confirmed finding that needs no owner decision, **When** the fixing step completes, **Then** the finding is marked fixed with the check that guards it, or marked not fixed with the reason.
2. **Given** all fixes are applied, **When** the project's standard checks are run, **Then** all of them pass, and any check that already failed before the review started is either fixed or reported as a finding of its own.
3. **Given** a fix that changes text a user sees, **When** the fix is complete, **Then** the text exists in all four languages the panel speaks.
4. **Given** the owner's uncommitted work at the start of the review, **When** the fixes are complete, **Then** none of that work is lost and the review's own changes can be told apart from it.
5. **Given** a fix that changes how prompts are rewritten, **When** it is judged, **Then** it is judged over at least 20 repeated runs, before and after, never from a single run.

---

### User Story 5 - Decisions that belong to the owner are queued, not taken (Priority: P5)

Some findings can only be resolved by a choice the owner has reserved for themselves: a change that would make every user approve the plugin again, removing or changing a feature users have, building something new that users need, shipping a patch for a defect in the released version, or anything that cannot be undone. The review takes none of these. It presents them as a short decision list, each with a recommended option and what each option costs, so the owner can answer each with one word.

**Why this priority**: The owner's consent rules are part of how this project is run. A review that quietly changed what users must approve, or released on its own, would do more harm than the defects it found. It is last because it only has content once the earlier stories have produced findings.

**Independent Test**: Check that the update path for existing users is unchanged, no feature was removed, and nothing was pushed, merged or released. Then check that every decision item offers options, a recommendation, and the consequence of each option.

**Acceptance Scenarios**:

1. **Given** a finding whose fix would make existing users approve the plugin again, **When** the review handles it, **Then** no such change is made and the finding appears in the decision list.
2. **Given** the review is complete, **When** the state of the project is inspected, **Then** nothing has been pushed, merged into the main line or released.
3. **Given** the decision list, **When** the owner reads an item, **Then** it offers at least two options, marks one as recommended, states the consequence of each, and can be answered with a single choice.

---

### Edge Cases

- A standard check already fails before the review changes anything: it is recorded as a finding with the state it was found in, and is not blamed on the review's fixes.
- A suspected problem cannot be reproduced: it goes to the "unverified" list with what was tried, and is never presented as confirmed.
- An area has no findings: the report says so and says what was examined, so "clean" can be told from "not looked at".
- Part of the project cannot be verified without something the review does not have (a real paid model, a named access key, a second machine or operating system): it is listed as not verified, with what would be needed.
- Documentation and behaviour disagree and it is unclear which is intended: behaviour that the project's own automated checks protect is taken as intended and the documentation is corrected. Where nothing protects the behaviour, the mismatch goes to the decision list.
- Fixing one finding breaks another check or contradicts another principle: the fix is reworked or withdrawn, the project is never left with failing checks, and a real conflict between principles goes to the decision list.
- A defect exists in the released version, not only in the unreleased work: it is fixed in the project, and whether to ship a patch release for it is a decision item.
- The number of low-severity findings is very large: they are grouped by theme in the summary, with the full list kept in the report.
- The owner keeps working while the review runs: the report states which state of the project it examined, and findings refer to that state. A change the owner makes meanwhile is theirs: the review neither undoes it nor counts it as its own.
- There is little or no feedback from real users to read: the report says how much there was, and the needs then rest on the journeys and on what the product's own pages promise.
- A need would break a promise if it were answered as asked (for example sending a prompt the user has not read): it is recorded with the conflict stated, and no way of answering it may break the promise.
- Something looks improvable but no user report, journey or promise of the product supports it: that is the reviewer's taste, and it is left out.
- A journey cannot be walked to its end without a real model, a real agent or a second machine: it is walked as far as it goes and the rest is listed as not verified.
- A journey would touch the owner's real data or type into a real agent: it is walked only on sample data and in the development copy.
- A finding concerns the review's own yardstick (the constitution or the contributor guide says something the project does not do, or the two disagree): it is reported like any other finding, and the yardstick is corrected only where the project's automated checks settle which is right.

## Requirements *(mandatory)*

### Functional Requirements

**Scope and coverage**

- **FR-001**: The review MUST cover the project as it stands on the day the review starts, including uncommitted and untracked work that is part of the product, and MUST record which state of the project it examined.
- **FR-002**: The review MUST examine each of the following areas and record an outcome for each:
  1. Prompt rewriting: what the rewriter is told and what comes out, across styles, structures, output languages, short follow-up messages and requests with little or no context.
  2. Context gathering: the context levels, what is collected and why, its limits, and what the user is shown and can untick.
  3. Privacy switches and opt-ins for every kind of information the product reads.
  4. Secret masking, and the refusal of secret files and of links that lead outside the allowed folders.
  5. Sending to terminals and agents: agents waiting for an answer, chat-only agents, the one-step send of an unread prompt, long text, and characters that are unsafe to type.
  6. Automatic enhancement of prompts typed directly into an agent, and the plugin's other background parts: the hooks that only observe, its commands, the status bar item and the notifications.
  7. Models: choosing them, the fallback chain, time limits, long runs that continue in the background, and cancelling.
  8. Projects and workspaces: projects that share a name, rules kept per project, and switching between them.
  9. Saved data: history and its undo, rules, presets, attached files, stored keys, and "delete everything".
  10. The panel: what each control does and the state behind it, and every screen and dialog in all four languages, in light and dark themes, at sidebar widths from 219 px (the owner's own sidebar; the constitution asks for 220 px) to 380 px and wider, and by keyboard alone.
  11. The unreleased work: the skills and commands picker, personal skills read from the home folder, and the spec-driven workflows.
  12. The update path and the listing rules: what makes users approve again, the brand name, and the plugin staying free, without tracking and without obfuscated code.
  13. The tests: whether they would catch the failures they exist for, what has no test, and where a stand-in behaves differently from the real host application.
  14. Documentation and pictures: the README, the guides, the privacy page, troubleshooting and the changelogs, in each language they are kept in, and the contributor guide and constitution against what the project really does.
  15. Release and maintenance tooling, and the state of the repository: temporary files, and the shipped panel being in step with its source.
  16. Maintainability: code nothing uses, duplication, and parts that have grown too large to change safely.
- **FR-003**: The review MUST give each of the seven principles of the project constitution one verdict (holds, broken, or could not be verified) with the evidence for it.
- **FR-004**: For every kind of information the product reads, the review MUST state whether the matching privacy switch or opt-in governs it on every path that can trigger the read. The list of kinds MUST be taken from the product itself (every privacy switch and opt-in it has, and every read it makes), not from an example list.
- **FR-030**: The verdict on the unreleased work MUST be "ready to ship" only when all of this holds: no Critical or High finding applies to it, it breaks no constitution principle, the project's standard checks pass on it, and its change to how prompts are rewritten has been counted over at least 20 runs for each case it affects. The verdict MUST be given again whenever a later finding or fix concerns the unreleased work.

**The user's point of view**

- **FR-025**: The review MUST take the place of each of these kinds of user and walk the journeys that kind of user comes for, from start to finish, in the product as it stands, the unreleased work included:
  1. The new user: just installed, nothing set up.
  2. The daily user: a narrow sidebar, the panel in Vietnamese, a model picked for each prompt, the fullest context, prompts sent straight to an agent.
  3. The chat-view user: their agent runs in Orca's chat view, which has no terminal.
  4. The hands-off user: automatic enhancement on, the panel rarely open.
  5. The careful user: wants to see and limit what is read and what is sent.
  6. The workflow user: works from skills, commands and specs.
  7. The user in another language: the panel in Chinese or Spanish, requests written in their own language.
- **FR-026**: The journeys MUST include at least: the first run up to a first enhanced prompt; enhancing and sending to an agent; enhancing when the agent is in the chat view; choosing the context and seeing what was sent; setting up, testing and switching models, including a model that fails; automatic enhancement from the terminal; rules, structures and styles; attaching a file or an image; finding, reusing and removing a past prompt; skills, commands and spec-driven workflows; the privacy switches and "delete everything"; what happens when something goes wrong (no model, a time-out, an agent waiting for an answer, no terminal, a long run); what a user sees after an update and how they send feedback; and a request written in another language. Each journey MUST be recorded step by step with what the user saw, and given one outcome: completed, completed with trouble, not completed, or could not be walked.
- **FR-027**: Every point in a journey where the user is stuck (no way forward is shown), confused (a word, a label or a state is unclear, or one thing has two names), surprised (the product did something it had not announced), slowed down (more steps or more waiting than the task needs, or waiting with no sign of progress) or left without an answer (no feedback, or an error with no next step) MUST be reported as a finding under FR-005 to FR-007, with what the user expected and what they got. A fix for such a finding may change wording, feedback and layout; it may not add something the product could not do before.
- **FR-028**: Everything a user needs that the product does not give MUST be recorded as a need: the need in the user's words, who has it, in what situation, the evidence, how much it matters (how many kinds of user, how often, and what they do without it), at least one way to answer it with what each way costs and whether it would make users approve the plugin again, and whether answering it would touch one of the constitution's promises. A need MUST rest on evidence: something a real user reported, a journey that was not completed or was completed with trouble, something the product's own pages promise that it does not do, or something the product offers in one place and lacks in the matching place. The reviewer's preference alone is not a need. Needs MUST be ranked, and none is built during the review.
- **FR-029**: The review MUST read what real users have said about the product wherever the project keeps it (the issues, pull requests and their comments in the public repository, and the thanks and reports recorded in the changelogs) and give each item one status: answered (with the release that answered it), open (with the finding or need it became), or out of scope (with the reason). The report MUST say how many such items there were.

**Findings and the report**

- **FR-005**: Every confirmed finding MUST record: where it is, what is wrong, what a user or the owner would experience, the steps or evidence that demonstrate it, its severity, whether it affects the released version, the unreleased work or both, the proposed fix, and whether it needs the owner's decision.
- **FR-006**: Findings MUST be rated on one four-level scale: **Critical** (a secret or private content exposed, something typed or sent that the user did not intend, or data lost), **High** (a feature broken or misleading for users, or a constitution principle broken), **Medium** (wrong in an edge case, a missing safeguard or test, or documentation that is inaccurate), **Low** (cleanup with no effect a user would notice).
- **FR-007**: A finding MUST be demonstrated before it is reported as confirmed. Suspicions that could not be demonstrated MUST be listed separately as unverified, with what was tried.
- **FR-008**: The report MUST state, for every area with no findings, that nothing was found and what was examined.
- **FR-009**: The report MUST list what could not be reviewed or verified, with the reason and what would be needed.
- **FR-010**: The review MUST record the result of the project's standard checks before any change and again at the end.
- **FR-011**: The report MUST open with a summary: the number of findings at each severity, the five most important findings, the verdict on the unreleased work (ready to ship or not yet, and why), the five highest-ranked user needs, and the decision list. The summary MUST be at most 400 words, not counting its tables.

**Fixes**

- **FR-012**: Confirmed findings that need no owner decision MUST be fixed during the review, most severe first. A finding left unfixed MUST carry its reason.
- **FR-013**: Every fix MUST come with a check that fails without the fix and passes with it. Where no automatic check is possible, the manual steps that verify the fix MUST be recorded.
- **FR-014**: At the end of the review all of the project's standard checks MUST pass, no check may be removed or weakened to get there, and the panel shipped to users MUST match its source. A check that is itself wrong (it asserts the faulty behaviour) may be corrected, but only as part of a finding that says so.
- **FR-015**: Any text a user sees that a fix adds or changes MUST exist in all four languages the panel speaks, in the same change.
- **FR-016**: Changes MUST be limited to what the findings require. Every change MUST trace back to a finding, and unrelated rewrites are out of scope.
- **FR-017**: The owner's work in progress MUST be preserved, and the review's changes MUST be distinguishable from it.
- **FR-018**: A change to how prompts are rewritten MUST be judged over at least 20 repeated runs before and after, never from a single run.

**Boundaries**

- **FR-019**: Without the owner's explicit consent the review MUST NOT: change anything that makes existing users approve the plugin again, remove or change a feature users have or a rule of how the product behaves, add a feature (a user need is proposed, not built), push, merge into the main line, release, or do anything that cannot be undone.
- **FR-020**: Every item that FR-019 holds back MUST appear in the decision list with at least two options, a recommended option, and the consequence of each.
- **FR-021**: The review MUST NOT send the project's content or the owner's personal data to any outside service other than through the checks the project already uses, and MUST NOT need a credential the owner has not named. What cannot be verified for that reason is listed under FR-009. "Outside service" means anything beyond the owner's machine and the tools the owner already runs the review with; the reviewing agent and any second reader it starts are those tools. Reading the project's own public repository (its issues and pull requests) is allowed, and nothing is posted there.
- **FR-022**: The review MUST NOT delete or alter the owner's own saved plugin data or their installed copy of the plugin while testing.
- **FR-023**: The summary delivered to the owner MUST be in Vietnamese. Anything written into the repository MUST be in English, like the rest of the repository.
- **FR-024**: Temporary files made during the review MUST NOT remain among the files that ship or are kept in the project's history.

### Key Entities

- **Review area**: One of the parts of the project listed in FR-002. Has an outcome: its findings, or "nothing found" with what was examined.
- **Finding**: One demonstrated problem. Has a location, a description, the experience it causes, evidence, a severity, where it applies (released, unreleased or both), a proposed fix, a status (fixed, not fixed with reason, or waiting for a decision) and, when fixed, the check that guards it.
- **Unverified suspicion**: A possible problem that could not be demonstrated. Kept apart from findings, with what was tried.
- **Principle verdict**: The verdict for one constitution principle (holds, broken, could not be verified), with its evidence and the findings that belong to it.
- **Kind of user**: One of the seven of FR-025. Has what they come for and how their product is set up (language, sidebar width, models, switches).
- **Journey**: One thing a kind of user comes to do, walked from start to finish. Has its steps, what the user saw at each, one outcome, and the findings and needs it produced.
- **Need**: Something a user needs that the product does not give. Has the need in the user's words, who has it, the situation, the evidence and its kind, how much it matters, the ways to answer it with their cost, any promise it would touch, and a rank.
- **Feedback item**: Something a real user said about the product. Has where it was said, what was said, and a status (answered, open or out of scope) with what it maps to.
- **Decision item**: A choice reserved for the owner. Has the finding it comes from, the options, the recommended option and the consequence of each.
- **Check record**: The result of the project's standard checks at a point in time (before any change, and at the end).
- **Review report**: The summary, the principle verdicts, the journeys walked, the needs, the feedback read, the findings by area and severity, the unverified list, what was not reviewed, the decision list and the two check records.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the review areas listed in FR-002 have a recorded outcome: findings, or "nothing found" with what was examined.
- **SC-002**: 7 of 7 constitution principles have a verdict with evidence.
- **SC-003**: 100% of Critical and High findings include steps the owner can follow to see the problem without further explanation, and of any ten confirmed findings the owner spot-checks, at least nine turn out to be real.
- **SC-004**: 100% of confirmed Critical and High findings that need no owner decision are fixed by the end of the review, each with a check that guards it.
- **SC-005**: All of the project's standard checks pass at the end of the review, with zero checks removed, and none changed except where a finding shows the check itself was wrong.
- **SC-006**: Zero changes that would make existing users approve the plugin again, and zero pushes, merges or releases, happen without the owner's consent.
- **SC-007**: The owner can learn the overall state of the project and the verdict on the unreleased work from the summary in under 5 minutes (the summary is at most 400 words, not counting its tables), and can answer every decision item with a single choice.
- **SC-008**: Everything uncommitted at the start of the review is still present at the end, apart from lines changed by a recorded fix.
- **SC-009**: 100% of the journeys of FR-026 are recorded for each kind of user they belong to, each with its steps, what the user saw and one outcome.
- **SC-010**: 100% of the needs in the report name who has them, their evidence and at least one way to answer them; zero rest on preference alone; the five highest-ranked are in the summary.
- **SC-011**: 100% of the feedback items found are given a status, and the report states how many there were.

## Assumptions

- "The whole project" means everything in this repository that makes up the product, its tests, its documentation and its tooling, as it stands on 2026-12-03, including the large uncommitted change (skills and commands, personal skills, spec-driven workflows). It excludes the internals of third-party dependencies, the host application itself, and local analysis or agent-tool folders that are not part of the plugin.
- "Review again" means every area is checked from scratch. Conclusions of earlier reviews are not taken as still true.
- The review includes fixing what is safe to fix (User Story 4). This default follows the owner's habit of delegating technical choices and wanting work finished. If the owner wants a report only, User Story 4 is dropped and nothing else changes.
- "The unreleased work" and "the owner's uncommitted work" are the same thing: everything in the work tree that release v2.8.1 does not have.
- "Users" are the people who use the plugin inside Orca. The seven kinds of user come from what the project knows about them: its documentation, the feedback it has received and the owner's own daily use. The plugin collects nothing about how it is used and nobody is interviewed, so a journey is walked by the reviewer in the user's place, on sample data and in the development copy.
- On 2026-12-03 the project's public repository held no issues and three pull requests, one of them from an outside contributor. Direct feedback is therefore thin, and the report must say so rather than present journeys as if users had reported them.
- The yardstick is the project constitution (version 1.0.0, ratified 2026-12-03) together with the contributor guide. Where the two disagree, the project's automated checks and the contributor guide win, as the constitution itself says.
- No release is part of this feature. Whether and when to release the fixes, and the unreleased work, is the owner's decision after reading the report.
- The project's existing standard checks and its existing ways of trying the product (the sample-data preview, the development copy inside the host application, the repeated-run evaluation of rewriting) are available on the owner's machine and are enough to demonstrate most findings.
- The review is carried out on the owner's Windows machine. Behaviour specific to macOS or Linux is reviewed by reading only, and is listed as not verified where reading cannot settle it.
- The owner is the only stakeholder who must accept the report. The plugin's users are affected through what gets fixed and released, not consulted during the review.
