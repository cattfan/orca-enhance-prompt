# Settings

Open **Settings → Plugins → Enhance Prompt**. Model profiles, API keys and fallback are also in the panel's **Models** section; auto-enhance and the access switches in its **Settings** section (gear icon); the language in the menu at the top.

## Language

| Setting | Default | Meaning |
| --- | --- | --- |
| Panel language | Auto | Language of the panel: Auto follows Orca, or English, Tiếng Việt, 中文, 繁體中文, Español. Also in the language menu at the top of the panel. |
| Output language | Same as my prompt | Language of the enhanced prompt. The **Output** menu on the Enhance tab overrides it for one prompt. |

Code, identifiers, paths and error messages are always kept as they are.

The status bar's tooltip and the answers of the plugin's commands are in the panel's language too. With **Auto** they follow Orca's language from the first time the panel has opened (only the panel can see which language Orca runs in; until then they are in English).

## Prompt

| Setting | Default | Meaning |
| --- | --- | --- |
| Default style | Balanced | See [Styles](getting-started.md#styles) |
| Custom instructions | empty | Extra rules for the rewriter: your stack, conventions, "always ask the agent to run tests" |
| Adapt to the target agent | On | Shape the prompt for the agent in the target terminal. See [Agent-aware prompts](context-levels.md#agent-aware-prompts) |

The row of [quick modes](user-guide.md#quick-modes) under the prompt box picks a style for the panel, like the **Style** menu under **Options**; **Default style** is what the panel uses until you pick one.

## Context

| Setting | Default | Meaning |
| --- | --- | --- |
| Project context level | Standard | See [Context levels](context-levels.md) |
| Terminal lines (Max level) | 100 | Recent lines of the target terminal at the Max level; 0 turns it off |
| Always include files | empty | Paths relative to the workspace, one per line, such as `docs/architecture.md` |
| Exclude from code search | `dist/`, `build/`, `out/`, `coverage/`, lockfiles, `*.min.js`, `*.map`, `*.snap` | Glob-like patterns, one per line. A path that matches is held back from everything the plugin reads of the project, as described below |

**Exclude from code search** holds back more than its name says. A file or folder that matches one of its patterns is left out of the whole project context: it is not read as a rule file, a README, a branch spec, a skill, a command or a manifest, it is not in the repo tree, it is not searched or quoted, and it is not in the git status or the diff. A path you list under **Always include files** is left out as well when a pattern matches it. The files you attach in the panel are your own choice and are not held back.

- A pattern without a `/` in it matches a file or folder of that name anywhere (`*.snap`, `notes.md`); one that ends in `/` matches folders only (`build/`); one with a `/` inside starts at the workspace folder (`docs/internal/`). A `/` at the start means the workspace folder as well (`/notes.md` is only the one there), a `./` at the start is ignored, and a `\` counts as `/`. `*` stays within one name, `**` crosses folders, `{a,b}` stands for either (`*.{log,tmp}`), and a line that starts with `#` is a comment.
- The four folder names of the default (`dist/`, `build/`, `out/`, `coverage/`) stand for build output. Written like that they do not reach into the agent folders (`.claude`, `.agents`, `.codex`, `.gemini`, `.cursor`, `.specify`, `.openspec`, `.github`), where a folder of such a name is a skill or a group of commands (`.claude/skills/build/`). To hold one of those back, write its path: `.claude/skills/build/`.
- A lock file that matches is still asked whether it is there, so that **Stack & commands** names the right package manager. Nothing of it is read or listed.

**Read personal skills** is a switch of the panel, not of this page: gear icon → **What it may read**. Off by default, and it asks to confirm. On, the skills, commands and subagents you keep in your home folder (`~/.claude`, `~/.agents`, `~/.codex`, `~/.gemini`) are listed under **Skills & commands** on the Enhance tab, next to the project's own. See the [user guide](user-guide.md#skills-and-commands) and [Privacy & permissions](privacy.md).

## Models

| Setting | Default | Meaning |
| --- | --- | --- |
| Fallback to the next model | On | See [Fallback](models.md#fallback) |
| Fall back on | Any error | Or only network, timeout, rate limit and 5xx |
| Timeout per model | 60 s | How long a model may take before the next one is tried. The last model to try (the only one, when you have one) may use the rest of the run instead; a run in the panel may take up to 5 minutes |

## Sending

| Setting | Default | Meaning |
| --- | --- | --- |
| How to send multi-line prompts | Bracketed paste | Keeps line breaks in Claude Code, Codex and most agent CLIs. **Raw text** or **Single line** for terminals that need it. With **Raw text**, a prompt that is typed without Enter (see below) has its lines joined into one, as **Single line** does: a line break there would submit the first line |
| Press Enter after sending | Off | Off lets you review the prompt in the agent first. The switch on the Enhance tab overrides it |
| History size | 50 | Enhanced prompts to keep; 0 turns history off |

Shortcuts in the panel: **Enter** enhances, **Shift+Enter** is a new line, **Ctrl+Enter** (⌘+Enter on a Mac) sends the result once it is the one for the text in the box, and **Ctrl+/** (⌘+/ on a Mac) in the prompt box opens **Skills & commands**. An agent that is waiting for an answer from you is not typed into before you say so, and then without Enter. When Orca cannot say what an agent is doing, the prompt is typed without Enter as well, whatever **Press Enter after sending** says.

In an agent's own input, **Ctrl+Shift+L** (⌘⇧L on a Mac) puts the enhanced prompt in the place of what you typed, and a second press puts your text back. See the [user guide](user-guide.md#in-the-agents-own-input-one-shortcut).

**Send right after enhancing** is a switch of the panel, not of this page: gear icon → **What it may do**. Off by default; on, Ctrl+Enter in the prompt box (and a second button next to Enhance) enhances and sends in one go, without a read in between. See the [user guide](user-guide.md#in-one-go-enhance-and-send-without-reading).

## Status bar

| Setting | Default | Meaning |
| --- | --- | --- |
| Status bar item | Icon and text | Icon and text, icon only, or hidden |

The item reads **Enhance: On** or **Enhance: Off**: whether [auto-enhance](auto-enhance.md) is at work (its tooltip says with rules or with AI). While the mode is AI and no enabled API model is there for it to ask, every prompt goes out unchanged: the item still reads **Enhance: On**, but is marked as a warning, and its tooltip says **Auto-enhance (AI) is on, but has no API model to use: add one in the Models tab, or use Rules.** While auto-enhance is on, the tooltip also says what it did with the last prompt, and after a prompt it left unchanged the item is marked as a warning until the next one it enhances. Clicking it opens the right sidebar, where the panel lives. Orca's status bar right-click menu lists only Orca's own items, so use this setting, or the command **Enhance Prompt: Show / hide status bar item**, to hide it.

## Auto-enhance

See [Auto-enhance](auto-enhance.md#settings).

## Feedback

The switch **Ask for feedback now and then** is in the panel only, under **Feedback** in its Settings section (gear): a short note under the enhanced prompt invites your ideas, first after your fifth enhanced prompt, then at most once in 3 days. **Don't ask again** in the note turns it off too.

## Commands

| Command | Does |
| --- | --- |
| Enhance Prompt: Show / hide the right sidebar | Opens the sidebar that holds the panel |
| Enhance Prompt: Cycle auto-enhance | Off → Rules → AI |
| Enhance Prompt: Auto-enhance off / with rules / with AI | Sets the mode |
| Enhance Prompt: Show / hide status bar item | Toggles the status bar item |
| Enhance Prompt: Enhance the text in the agent's input | What **Ctrl+Shift+L** (⌘⇧L) does: [in the agent's own input](user-guide.md#in-the-agents-own-input-one-shortcut) |
