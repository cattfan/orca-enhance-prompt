# Rules and prompt structures

## Your rules

The **Rules** tab holds short rules the rewriter always follows, on top of the style: "Always tell
the agent to run `pnpm test` before finishing", "Keep code identifiers in English".

- A rule you add applies to **the project you are in**. It is kept under the project's own name
  (its repository's name in Orca), so it follows the project into each of its worktrees and stays
  out of your other projects, also when Orca shows several of them as "main". The line under the
  box says where the rule will go: "Only" and the project's name.
- When several of your projects share a name and Orca has not yet said which one is open, the tab
  asks for the project's folder. Until it is known, no project's own rule is followed, and a rule
  you add is for every project (the line under the box says so).
- The same holds where Orca gives the project no name of its own and another workspace is called
  the same, and while Orca's list of workspaces cannot be read: there is no folder to pick then,
  and the tab says **Orca does not say which project main is, so no project's own rules are
  followed here and a rule you add is for every project.** A rule that was saved as "Only main"
  for such a project waits, and is followed again once that name stands for one project only.
- A rule marked "everywhere" is followed in every project. A rule saved before 2.6.5 was kept
  under the workspace's name and is still followed wherever a workspace has that name: "Only main"
  there means every project whose workspace is called main. To tie such a rule to one project,
  delete it and add it again in that project.
- Type a rule and press Enter (Shift+Enter for a new line), or **Add rule**.
- The switch pauses a rule; the trash icon deletes it, on the second press: after the first the
  trash turns red and the row says **Press again to delete**.
- **Edit** (pencil) rewords a rule in place: its row becomes the box a rule is typed in, holding its
  words. Enter saves them (Shift+Enter for a new line); Escape or **Cancel** leaves the rule as it
  was. The rule keeps its place in the list, its project and its switch, so one that reads almost
  right need not be deleted and typed again.
- Rules are used by every Enhance and by [AI auto-enhance](auto-enhance.md).
- They win over the style's shape when the two disagree.

The style **Custom only** follows your own instructions instead of a built-in shape; write them in
**Options → Custom instructions** when that style is picked (they are also the setting **Custom
instructions** in Settings → Plugins → Enhance Prompt).

## Prompt structures

A structure is a list of headings the prompt is written under, in that order. Four are built in:

| Structure | Headings |
| --- | --- |
| Task brief | Goal, Background, Requirements, Constraints / out of scope, Edge cases, Acceptance criteria, Assumptions / questions |
| Steps | Goal, Steps, Verify |
| Feature spec (SDD) | Goal & user value, User scenarios, Functional requirements, Out of scope, Edge cases, Success criteria, Open questions |
| Technical plan (SDD) | Context & spec reference, Architecture & affected areas, Data & API contracts, Risks & mitigations, Verification plan |

The two SDD structures are for spec-driven work. With **Feature spec (SDD)** the prompt says what
is wanted and why and leaves the code out (no file paths, no symbol names, unless you named them);
with **Technical plan (SDD)** it covers the affected areas, the data and interface contracts, the
risks and how to verify.

- **Edit** (pencil) changes any structure, a built-in one too: an edited built-in is marked
  "edited", and **Restore the default** (↺) brings the original back.
- **Add structure**: a name and one heading per line, in any language. The trash on a structure
  of your own deletes it on the second press, like a rule's; **Restore the default** acts at once.
- Pick one under **Options → Structure** in the composer. "By style" uses the style's own shape.

Built-in structures are shown in the panel's language. Headings may be in any language: the
rewriter translates them into the prompt's output language, and leaves out a heading only when
nothing belongs under it. So changing the panel language never changes what a structure means.

## How prompts are written

The rewriter follows the prompting guidance of Anthropic (Claude, Claude Code, [Claude Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2)) and OpenAI (GPT-5):

- specific: real files, the symptom, what "done" looks like, one or two commands that check it;
- grounded: no invented files or commands; files found by search are "likely relevant";
- no copy of your `AGENTS.md` / `CLAUDE.md`: the agent reads them itself;
- the reasons you gave are kept; instructions say what to do rather than what not to do;
- a calm, plain tone (no MUST / IMPORTANT);
- it says when the agent should stop and ask (blocking unknowns, actions that are hard to undo) and
  otherwise decide and note the assumption;
- it asks the agent to report the commands it ran and what they printed;
- no instructions that pull against each other;
- approvals name the exact actions they cover, and an action you already approved in your request is
  written as approved; a hard limit says what it covers and why, without a bare "never" or "always";
- for a task with several steps, the agent is told to finish every part and to work through ordinary
  obstacles (a failing command, a timeout) instead of stopping, to change only what the task needs
  and list unrelated problems at the end, and to close with a summary that stands on its own. One
  fix or one change of behavior gets none of this;
- short: a clear request gets a few lines with what the agent could not know, not the steps it takes
  anyway;
- the examples you give stay examples: the agent is asked to fix the cause wherever it shows, not
  only in the places you happened to name. Write "only" when you do mean only those;
- the agent is not told how to think: no "think step by step", no request to write out its reasoning
  (newer Claude models can refuse that), no token budget, no order to use subagents.
