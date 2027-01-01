# Context levels

The more of your project the model sees, the more specific the prompt it writes: real file paths, the commands your repo actually uses, the conventions in your agent rules. Pick a level per prompt in the **Context** menu, or set the default under **Settings → Plugins → Enhance Prompt → Project context level**.

| Level | Adds | Typical time |
| --- | --- | --- |
| **Off** | Only your prompt | — |
| **Basic** | Workspace name and branch, the target agent | instant |
| **Standard** (default) | Agent rule files, a README digest, stack and commands, the repo tree | ~0.5 s, then cached |
| **Deep** | Git status, recent commits, uncommitted diff, up to 6 files relevant to your request | ~1 s |
| **Max** | Up to 10 files from the search and up to 8 more picked by a model from the file list, plus recent output of the target terminal | one extra model call |

A level says what is sent; what is read is the switch **Read project files**. Below Standard nothing of the project's files is sent, but while that switch is on they are still read on your machine: for the panel's **Skills & commands** list, at every level, and by a run at Off or Basic whose first word looks like a command, to tell whether the project has it. See [Privacy & permissions](privacy.md#what-is-read-on-your-machine).

## What each level reads

### Basic

- The focused workspace's name and branch.
- The agent in the terminal you picked in **Send to** (Claude Code, Codex…), so the prompt can be [shaped for it](#agent-aware-prompts).

### Standard

- **Agent rules**: `AGENTS.md`, `CLAUDE.md`, `.claude/CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules` and `CONTRIBUTING.md`. Not `CLAUDE.local.md`: your own notes for Claude Code are never read ([Privacy & permissions](privacy.md#what-is-read-on-your-machine)). Of the rule files under `.claude/rules`, `.cursor/rules` and `.github/instructions`, up to 24 are read: one without a path pattern is included (six at most), and so is one marked `alwaysApply: true` or with a pattern that covers every file (`**`, `**/*` or `*`), whatever other patterns it has; one with a narrower path pattern waits for Deep and Max, where it is included when a file it covers is among those found or changed (four at most). Where the project has them, also the Spec Kit constitution (`.specify/memory/constitution.md`) and the OpenSpec files `openspec/config.yaml` and `openspec/project.md` (or the same two under `.openspec/`). What is sent of these at Standard shares 9,000 characters with the README digest (4,000 at most for one file, 1,500 for one of the modular rules); up to a third of that is kept for the constitution, the OpenSpec files and the modular rules that are always included, so long rule files do not push them out.
- **README digest**: the intro plus the sections about install, setup, usage, development, tests, build and architecture, not just the first few kilobytes.
- **Stack and commands**: package manager and scripts from `package.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`, Maven, Gradle, .NET, Flutter, Docker, Makefile and justfile targets, CI workflows. This is how the prompt ends with a test command that works in your repo.
- **Repo tree**: folders two levels deep with file counts.
- Any files you list in **Always include files** (not one that a pattern of **Exclude from code search** matches).

This part does not depend on your prompt, so it is cached per workspace and refreshed when you switch workspaces.

### Deep

- **Git**: `git status`, the last 6 commits, and the uncommitted diff (trimmed). In a workspace that is a folder of a larger repository, the status and the diff are those of that folder.
- **Relevant code**: keywords, identifiers, paths and dotted names such as `agent.prompt.before` are taken from your request. They are searched with `git grep` and weighted by how rare each one is in the repo, so a specific name beats a common word like "timeout". In a very large repository a search that is not through after 8 seconds is stopped, and a line in the context list says that files may be missing. File names that match count too, and so do files you changed. A file that defines the name (a function, a class, a type) ranks above one that only mentions it. Of each of the best files the prompt gets the lines that say most about your request, numbered, each under the function or class it is in, then an outline of the file's other functions and classes; a short file is quoted whole. The tests that belong to a file are named with it.
- **The package's own commands**: in a repository of several packages, the stack and commands of the packages the first three files are in (two packages at most), beside those of the root.

Write the names you know, in backticks if you like (`` `validateSession` ``, `src/auth/session.ts`), and Deep will find them. Requests in Vietnamese or Chinese work too: identifiers and paths are matched as they are. A word with accented letters (Vietnamese `đăng nhập`, Spanish `sesión`) is searched whole, like an English word; words in Chinese or another script that is not Latin are not searched, so there the names and paths you write are what finds the files.

### Max

- Everything in Deep, with up to 10 files from the search instead of 6.
- A model reads the file list and picks the files it thinks matter: up to 8 of its picks go in front of those 10, so a prompt at Max can quote up to 18 files. The level's size limit holds for all of them together, and cuts from the end. This uses the **File picker model** from the Models tab or, when none is set, the models the run itself uses. Your prompt and a list of file paths (the search's best first, then files from every part of the project, 36,000 characters at most) go to it, and the step **AI picking files** on the progress card names it. It also answers up to six names it would search the code for; they are searched too and the files are ranked again, which helps a request that is not in the language of the code. With **Repository tree** unticked in the context list the model is not asked, since the list is what the tree shows: the files are the ten from the search, and the step shows as skipped.
- The last lines of the target agent's terminal (100 by default, see **Terminal lines** in [Settings](settings.md#context)), useful when the agent just failed and you want to tell it what to do next.
- With **Read other agents' sessions** on (a switch in the panel's Settings; it starts off): the other agents running in the same workspace (kind, title, state) and the last lines of their terminals, so the prompt knows what the other agents are doing. The workspace is the one the run was started in, also when you look at another one before the run gets there. How many agents (1 to 8, 4 by default) and how many lines of each terminal (10 to 300, 80 by default) is set right under that switch, or in Orca's Settings; keys and passwords are masked, and the sessions are listed after everything else so they never push out project context. Untick **Other agents** to leave them out of a run.

  ![Settings: Read other agents' sessions with its agents and lines](assets/guide/9-other-agents-settings.png)

## See what is sent

- Opening **Options** gathers everything for the current level without calling a model, and lists it below the options. Picking another level there reads the list again, for that level.
- After each enhance, that list shows each item used, with its size. Untick an item and it is left out of the next enhance.
- Items are kept in priority order (rules, stack, files, git, terminal, tree) and trimmed to fit a budget per level, so a huge README cannot crowd out your code. The item that crosses the budget is cut at its end and marked as trimmed; terminal output (yours and other agents') is cut at its start instead, so its newest lines stay. At Max the files and git leave room for the last 4,000 characters of the target terminal's output, so a project with much to show does not push out what the agent just printed.

## Never sent

- `.env` files in every spelling (`.env.local`, `.envrc`, `prod.env`), `*.pem`, `*.key`, `*.p12` and the other key and certificate files, keystores, SSH keys, the sign-in files of tools (`.npmrc`, `.netrc`, `.pgpass`, `kubeconfig`, Terraform variables and state) and any file named like `secret` or `credentials` are never read, listed, searched or diffed. The whole list is in [Privacy & permissions](privacy.md#what-is-read-on-your-machine).
- MCP configuration and agent settings files (`.mcp.json`, `.claude/settings.json`, `settings.local.json` and the like) are left out of the file list and are never quoted as files: only the names of the MCP servers are taken from them. Their changed lines are left out of the git diff as well; a changed one is still named in the git status ([Privacy & permissions](privacy.md#what-is-read-on-your-machine)).
- Binary files.
- Anything matching **Exclude from code search** (by default `dist/`, `build/`, `out/`, `coverage/`, lockfiles, minified files and source maps). Such a path is held back from every read on this page, not from the code search alone: rule files, the README, the branch's spec, skills and commands, the stack, the repo tree, the git status and the diff. See [Settings](settings.md#context) for how a pattern is read. Files you attach in the panel are not held back.

## Agent-aware prompts

With a target terminal picked and **Adapt to the target agent** on, the prompt is shaped for that agent:

| Agent | Shape |
| --- | --- |
| Claude Code | Sections as Markdown headings (no XML tags), the exact verification command; how it plans and tracks the work is left to it |
| Codex | Short imperative bullets, explicit paths, the exact test or lint command |
| Gemini CLI | Numbered steps, explicit paths, what to verify |
| Aider | The files to add first, then the change |
| Others | Explicit paths, clear steps, a verification command |

## Remote workspaces

For SSH and WSL workspaces, the plugin can't read files on the remote host. These get **Basic** context; the panel says so in the context list under **Options** and, after a run, in a line under the result.
