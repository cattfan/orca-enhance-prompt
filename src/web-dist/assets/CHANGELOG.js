var e=`# Changelog

All notable changes to Enhance Prompt are documented in this file.

The format is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Versions are
\`MAJOR.MINOR.PATCH\`, where \`MINOR\` and \`PATCH\` are single digits that roll over (1.9.9 is followed by
2.0.0). Each version has a \`vX.Y.Z\` tag and a [GitHub release](https://github.com/cattfan/orca-enhance-prompt/releases).
Translations: [Tiếng Việt](docs/changelog/CHANGELOG.vi.md), [中文](docs/changelog/CHANGELOG.zh-CN.md),
[繁體中文](docs/changelog/CHANGELOG.zh-TW.md).

## [3.0.2] - 2027-01-01

### Fixed

- The shortcut in an agent's input keeps a command at the start (\`/review\`, \`/my-plugin:deploy\`) as you typed it, also one your project does not list. One of those with only an argument (\`/model opus\`) is left alone, and a notification says so.
- Pressing Enter as soon as the enhanced prompt appears no longer types your old request back into the agent's input.
- The shortcut works for the project of the agent you pressed it in, also when you switch to another project while it runs.
- A long prompt you send to Codex before all of it is in the input gets nothing typed after it any more, and a notification says that the agent got only a part.
- The shortcut gives your own text back in more cases: after a long prompt in Codex, when the agent empties its input late, and when you press it on a prompt, or half of one, that a failed change left there.
- With **Notify when a long enhance finishes** on, a run you stopped with the shortcut is no longer announced as ready.
- Auto-enhance with rules no longer adds its text to a prompt that is only a command, such as \`/compact\`.
- A file you attach stays with the project you attached it in, and a prompt you enhance while it is still being attached waits for it instead of going without it. If you are in another project by then, nothing runs: the prompt waits in its own project, and a note says so.
- The list of what will be sent always belongs to the project in front of you, and Enter works while that list is still being read.
- Opening a history entry no longer keeps items you unticked, or files you attached, for the prompt before it. **Undo** brings them back.
- **Undo** gives back your own text, and the style you had picked, even after you open several history entries in a row or go to another project and back. **Clear** and **Refine** offer it too, and an answer that came in meanwhile is offered back.
- An item you unticked that had gone from the context list shows there again, still unticked, so you can tick it.
- While a prompt is being written, a history entry no longer opens over it: the answer used to land under the entry.
- With **Send right after enhancing** on, Ctrl+Enter no longer sends the same prompt again after you go to another project and back.
- A prompt you typed before Orca could name the project is there again when you come back to it.
- Holding Enter or Ctrl+Enter a moment too long no longer enhances or sends the prompt again and again.
- A command typed in full is the first one offered, so Enter picks that one.
- The panel no longer jumps back to the project you just left when you switch quickly.
- An opened history entry and **What's new** show when there is more below.
- In very large repositories the code search finds the files your request names, and a note says so when it had to stop early.
- The code search finds files again when your git settings have \`submodule.recurse\` on.
- At the Max level, the last lines of the agent's terminal have room of their own, also when many files match.
- During a merge conflict, a conflicted file is listed once instead of three times.
- In a workspace that is a folder of a larger repository, the git status lists only that folder's files, your exclude patterns apply to them, and the files you changed rank higher in the code search.
- With very many changed files, the git status lists the first ones and says how many more there are.
- Rules for some paths apply when their pattern has braces (\`src/**/*.{ts,tsx}\`) or their list is not indented.
- A pattern with many \`**/\` in it, yours or a rule's, no longer freezes the plugin.
- On Windows, hundreds of changed files that your patterns exclude no longer end the run, and the diff of the other files is kept.
- A file you add to **Always include files**, or take off the list, counts from the next prompt on.
- Without git, a large folder no longer hides \`package.json\`, the README and your source files.
- When Codex fails, the panel shows Codex's own error instead of a piece of your prompt, and a usage limit moves on to the next model.
- With a picture attached, Codex is no longer told to read a file named \`-\` as well.
- A model's reasoning no longer ends up in the prompt when its server sends only the closing \`</think>\` tag at the end of a line, and a prompt that names these tags in code, in quotes or inside a sentence is no longer cut.
- Claude Code installed through npm on Windows offers opus, sonnet, haiku and fable when its model list cannot be read.
- Changes to two models made at the same moment are both kept.
- When a model has an address of its own and no key, its form says which environment variable's key is sent there, and to which host.

### Security

- A saved API key no longer goes to another provider: when you give a model another provider or address and type no key, the saved key is removed, and the form says so before you save. If you moved a model this way in an earlier version, type the new provider's key for it once.
- Asking a server on your own network for its models no longer sends it a key from your environment that it does not need.
- An API address that redirects to another address gets an error that names it, and neither your prompt nor your key is sent there. Only a step from \`http\` to \`https\` on the same host is still followed.
- Exclude patterns written as \`/internal/\`, \`./internal/\`, \`internal\\notes.md\` or with braces (\`*.{log,tmp}\`) now hold the files back. Before, they matched nothing and the files could be sent.
- A file under **Always include files** is held back by your exclude patterns however its path is written (\`./docs/a.md\`, \`docs\\a.md\`).
- Exclude patterns with accented letters match whichever way the file's name is stored.
- Passwords in changed configuration files are masked whatever your git settings are (\`diff.noprefix\`, \`diff.mnemonicPrefix\`, colours and others).
- When git cannot finish the list of your changed files in time, no diff is sent, since a file your patterns hold back could be in it.
- Passwords in connection strings (\`postgres://user:…@host\`, \`Server=…;Password=…\`) are masked in source code and JSON files too. Placeholders such as \`\${PASSWORD}\` stay readable.
- **Delete everything** first stops a prompt that is being enhanced, in whichever project, and deletes a model that is being saved and drops a model list that is being loaded at that moment, so nothing of them comes back afterwards.
- After **Delete everything**, what you type stays in its project instead of showing in the next one you open.
- Turning off **Send to terminals** or **Read terminal output** while the shortcut works stops it before it changes the agent's input.

## [3.0.1] - 2027-01-01

### Changed

- The model menu lists every Claude Code model by name and version (**Opus 5.6**, **Haiku 5.5** and the older ones), without the separate entries for the "newest" one. A model saved by its short name (\`haiku\`) shows as the model it stands for and keeps working.
- With **Fetch model lists online** off, Claude Code is not started for its list: the models its program file names are shown.

### Fixed

- The latest Claude Code models are in the list again: with recent versions of Claude Code it showed only short names such as \`haiku\` and \`opus\`.

## [3.0.0] - 2026-12-25

### Added

- **Ctrl+Shift+L** (⌘⇧L on macOS) in the input of Claude Code, Codex, Antigravity CLI, OpenCode or OMP puts the enhanced prompt in the place of what you typed, for you to read and send; a second press brings your own text back. It adds a command and a shortcut, so Orca asks you to approve this update once.
- **Antigravity CLI** and **OMP** are detected and added in one click, and run on your own account with their tools off.
- The other agents Orca can start (OpenCode, Qwen Code, Cursor CLI and more) are found too, with **Set up**: it opens a **Custom CLI** with the program filled in.
- **繁體中文**: the panel speaks Traditional Chinese, thanks to [@TW199501](https://github.com/TW199501) ([#6](https://github.com/cattfan/orca-enhance-prompt/pull/6)), and the language menu offers it and **Español**.
- In a repository of several packages, the stack and commands of the packages the quoted files are in join the context.

### Changed

- Enhanced prompts are shorter: a clear request for one fix gets a few lines, without the steps any agent takes anyway.
- The examples you give stay examples, and the agent is asked to fix the cause wherever it shows, not only where you saw it.
- Code in the context is quoted by function: a file that defines a name ranks first, its lines come under the function or class they are in, with an outline of the rest of the file, and its tests are named.
- At the Max level the file picker sees more of the project and names what else to search for, which helps a request written in another language than the code.
- **Read terminal output** and **Send to terminals** say what the shortcut reads and types.

### Fixed

- A model on your own network over plain \`http\` (Ollama or LM Studio on a home server) is no longer refused, and needs no key; the Models tab says when what goes there is unencrypted ([#9](https://github.com/cattfan/orca-enhance-prompt/issues/9)).
- **Copy** works on Wayland desktops whose display is not \`wayland-0\`, thanks to [@oxakromax](https://github.com/oxakromax) ([#8](https://github.com/cattfan/orca-enhance-prompt/pull/8)).
- A clipboard tool that quits at once no longer stops the plugin.
- The status bar item no longer stands still when its tooltip would be longer than Orca takes.

## [2.9.0] - 2026-12-04

### Added

- **Skills & commands**: the panel finds the project's Agent Skills, slash commands, subagents and modular rules (under \`.claude/\`, \`.agents/\`, \`.codex/\`, \`.gemini/\` and \`.cursor/rules\`), its Spec Kit and OpenSpec specs and the names of its MCP servers, and offers them in a **/** menu. A command a prompt begins with stays in front of the rewritten text.
- Quick-mode chips under the prompt box set the style in one press; **Feature spec (SDD)** sets the structure of a feature spec.
- **Read personal skills**, off until you turn it on, adds the skills and commands of your home folder (\`~/.claude\`, \`~/.agents\`, \`~/.codex\`, \`~/.gemini\`).
- A pencil on a rule's row in **Rules** rewords the rule in place; it keeps its place, its project and its switch.
- **Copy what will be sent**, beside the context list's refresh button, copies the context exactly as a run sends it, masked and cut, so you can check it before a run.
- While auto-enhance is on, the status bar item's tooltip says what it did with the last prompt, and when.

### Changed

- **Read project files** says what it does: the project's files are read on this machine at every context level, for **Skills & commands**, and sent to a model only from the Standard level up.
- Auto-enhance sends a prompt that begins with a command it cannot find in the project's list (\`/review …\`, a command of your own) as you typed it, instead of rewriting it.
- After a prompt that AI mode left unchanged, the status bar item shows a warning until the next prompt it enhances.
- A switch's confirmation begins with **What can go wrong**, and a box or list with more below its edge says **More below**.
- Pick lists take the window's height, so the style menu shows all nine styles.
- **Notify when a long enhance finishes** also announces a long run that failed, with its time only.
- With **Send right after enhancing** on, Ctrl+Enter on a result that already went to the same agent asks before sending it again.
- **Clear history**, **Delete everything** and deleting a rule ask for a second press.
- A request in Spanish, Portuguese, French or German is named to the model, so its section headings stay in that language; an English request that names Vietnamese labels gets an English prompt.

### Fixed

- Send no longer types into an agent that is asking you a question or for a permission (Orca reports it as waiting): it waits until you press **Type it without Enter**, and a one-step send holds back.
- With an agent in Orca's chat view and a shell open, the shell is no longer picked by itself as the place Send types into.
- Projects whose workspaces share a name, such as "main", no longer share a composer, project rules or history.
- When Orca cannot say what an agent is doing, Send types the prompt without pressing Enter.
- A launch prompt over 4,096 characters is refused with a message.
- At the Max level, files are picked by the run's own model, and a switched-off model is passed over.
- Auto-enhance in AI mode with no API model to use says so on the status bar.
- In a 219 px sidebar, the notice for a waiting agent, the **Send to** picker, the Options pickers and the confirmations fit, and no text is smaller than 11 px.
- With **Fetch model lists online** off, the Codex model list no longer refreshes online.
- The Vietnamese, Chinese and Spanish texts call each thing by one name.

### Security

- A saved API key is sent only to the address it was saved for.
- **Exclude from code search** applies to every read of a project, auto-enhance included: a rule file, README, spec or manifest it matches is no longer read or sent.
- Files that \`.gitignore\` names stay out also with **Run git** off or outside a repository.
- More secret files are never read (\`.env\` in every spelling, SSH keys, \`.npmrc\`, \`.netrc\`, kubeconfig, \`*.tfvars\`), also after a rename in the diff.
- Unquoted secrets in configuration files, scripts and Dockerfiles (\`POSTGRES_PASSWORD: …\`, \`export API_TOKEN=…\`) are masked, and so are attached text files and the **Stack & commands** item.
- At the Max level with the repository tree unticked, no list of file names goes to a model.

## [2.8.1] - 2026-11-15

### Fixed

- The panel now recognizes agents running in Orca's chat view instead of reporting "No terminals in this workspace".
- When Orca's chat is the only target, **Send** becomes **Copy** (Ctrl+Enter too), because Orca does not let plugins type into the chat. **Send right after enhancing** skips the send there and shows why.
- Links in **What's new** open in the browser instead of showing as raw Markdown.

## [2.8.0] - 2026-11-15

### Added

- **Español**: the panel speaks Spanish. Thanks to [@YuniorGlez](https://github.com/YuniorGlez), who translated all of it ([#1](https://github.com/cattfan/orca-enhance-prompt/pull/1)). It shows with the panel language on **Auto**, the default, when Orca runs in Spanish, the status bar's tooltip and the commands' answers included. The language menu will offer it with a release that changes the plugin's settings anyway: such a change makes Orca ask every user to approve the update again.
- **Feedback is one press away, and quicker to write.** What's new, which opens after each update, has a **Send feedback** button, and the issue page offers four short forms: a prompt that came out wrong, something broken, an idea, a translation. The plugin collects nothing about how it is used, so what you report is how it improves.

### Changed

- A short message that continues the agent's conversation ("continue", "yes, use option 2", "fix that error too") stays a short message. It used to become a new task of 1,400 to 5,000 characters, with steps to search git and the TODOs, which pulled the agent away from what it was doing: in 10 of 10 measured runs before, short in 10 of 10 now.
- A prompt in Vietnamese, Chinese or any language other than English has its section headings in that language too. They were often left in English: Claude Sonnet did it in 7 of 8 measured runs, 0 of 8 now.
- With the output language on **Same as my prompt**, a request plainly written in Vietnamese, Chinese, Japanese, Korean or Russian is named to the model, which no longer answers in English now and then because the project around it is in English. A request whose sentence is English, with a label of another language in it, stays the model's to judge.

### Fixed

- In a narrow sidebar (about 220 px), the version was drawn over the language menu and the plugin's name was cut away. The section icons now move to a second row when they do not fit, and the history's footer wraps instead of squeezing its count into a column.

### Notes

- Nothing new is asked of Orca: the update keeps its approval.
- [CONTRIBUTING.md](https://github.com/cattfan/orca-enhance-prompt/blob/main/CONTRIBUTING.md) says how to help without code, and how to add a language.

## [2.7.0] - 2026-11-13

### Added

- **Ctrl+Enter** sends the enhanced prompt (⌘+Enter on a Mac). From the prompt box it sends the result only while that result was made from the text still in the box, and enhances again otherwise, so an old prompt never goes out by a slip of the hand; from the result box it sends what the box holds, your edits included.
- **Send right after enhancing**, a switch under the gear icon (**What it may do**), off until you turn it on from its dialog. With it on, Ctrl+Enter in the prompt box, or a second button next to Enhance, enhances the prompt and types it into the agent in one go; Enter alone still stops at the result. A prompt nobody has read goes out only when nothing is in doubt: the terminal is still open and still the one picked, Orca can tell which project this is and it is the one you started in, the agent there is idle, and you did not change the text meanwhile. Otherwise nothing is sent, the result stays in the box, and a note says why.
- **Save as a file**: the enhanced prompt (a button above the result), or the history the list shows (under the list), as a Markdown file through Orca's save dialog. The plugin never learns where the file went.
- The History tab reads an entry in place (click it), can show only the project you are in, and offers **Undo** after you remove an entry.
- With no model yet, an agent CLI found on this machine (Claude Code, Codex, Gemini CLI) is one press away in the Enhance tab.
- Every switch under the gear icon says what it does, what can go wrong and when it is worth turning on (**Risk and when to use it**). The switches are in three groups: what the plugin may read, what it may do, what it may keep and fetch.
- The Settings section says what auto-enhance did with the last prompt Orca sent, and a note says why when it left a prompt unchanged. It used to be in the log only.

### Changed

- An agent that is waiting for an answer from you (a permission, a question) is not typed into when you press Send: what is typed there could be taken as the answer, and Enter could approve what it asked. A note says so and offers **Type it without Enter**, which puts the prompt in its input and leaves the Enter to you.
- Auto-enhance takes the rules and the context of the project its prompt goes to, not of the project you happen to be looking at. A terminal whose project is not known gets no project's rules, and a prompt you started an agent with from the panel is not rewritten a second time.
- The **Concise** style is concise: at most four short lines. Measured over 20 runs with Claude Haiku, the prompt stayed under 800 characters in 20 of 20 (10 of 20 before), with a median of 467 characters (801 before).
- A prompt for a larger task tells the agent to complete every part before it ends its turn, and to work through a failing command, every time: in 20 of 20 measured runs, where it was 9 of 20.
- Opening a history entry in the Enhance tab says that it replaced what the composer held and offers **Undo**. An entry written in another project says so before you send it here.
- The terminal menu names each agent with its state in the panel's language: working, waiting, needs you, done.
- With the panel's language on **Auto**, the status bar's tooltip and the answers of the plugin's commands follow Orca's language once the panel has opened. They were in English.
- A warning stays on screen for 8 seconds instead of 4, long enough to read.

### Fixed

- On a machine with no key store (some Linux setups), saving a model with an API key failed without a useful word. The Models tab now says that keys cannot be saved here, and no model is saved without its key.
- "Online model lists are off" was shown in English whatever the panel's language.
- A count of tokens in terminal output or a command line (\`max_tokens: 200000\`) was masked as if it were a secret.

### Security

- A key pasted into a source file is masked in the diff and in the file lines sent to the model, where it is certainly a key: a known key format, or a quoted value of 12 characters or more, with letters and digits, given to a name that says it holds a secret (password, token, secret, credential, API key, private key, access key). The code around it stays as it is.
- The output of the terminal you picked (the Max level) is masked for keys, tokens and passwords, as other agents' sessions already were.
- More key formats are recognised everywhere masking applies: Stripe, GitLab, npm and Google API keys.
- A remembered pairing of a terminal with a project is dropped when Orca now lists that terminal in a project of another name or branch, so auto-enhance does not follow the rules of a project the terminal used to belong to. Among projects that share both name and branch this cannot be checked.

### Notes

- This update asks Orca for nothing new: no permission, setting, command or hook was added or changed, so it installs without a new approval. **Send right after enhancing** is kept by the panel for that reason and has no entry in Orca's own Settings.
- Masking cannot catch everything: a secret in an unusual shape, under a name that does not say what it is, still goes to the model. Turn **Run git** or **Read project files** off where that matters.
- The pictures of the listing, the README and the guide are drawn again from the panel as it is now, and the guide has four new ones.
- Orca's plugin directory moved to orca.dev; the links follow.
- For contributors: \`node scripts/eval-prompts.mjs --only <case> --runs 20\` runs one case many times and counts the outcomes, and \`--root <folder>\` measures another tree's wording by the same checks.

## [2.6.8] - 2026-11-11

### Changed

- The gear tab of the panel is named **Settings**. It was still called Privacy, from when it held only the access switches; it also holds auto-enhance, stored data and feedback, and the guide already called it Settings.
- A message about a switch that is off points there by that name: "Sending to terminals is off in Settings." The same goes for project files, terminal output, starting agents, opening files and online model lists.

### Notes

- In Orca's own **Settings → Plugins → Enhance Prompt**, these switches keep their names ("Privacy: …"): renaming them there would make Orca ask everyone to approve the update again.

## [2.6.7] - 2026-11-11

### Changed

- The status bar item reads **Enhance: On** or **Enhance: Off**. It used to show the mode's own word ("Enhance: rules", "Enhance: AI", translated with the panel), which told less at a glance. On means auto-enhance is at work, with rules or with AI; the tooltip says which.
- Its icon is always the plugin's lightbulb. The lightning bolt it switched to is gone: the item is bright while auto-enhance is on and dimmed while it is off.

### Fixed

- The tooltip of the status bar item pointed to the Models tab for changing auto-enhance; it is under the panel's gear icon.

## [2.6.6] - 2026-11-11

### Changed

- A run can take up to 5 minutes instead of about 2. Orca ends one request of the panel after 120 seconds, and that was also the end of a run. Now a run that takes longer goes on in the plugin and the panel keeps asking for it until the prompt is there; the progress card keeps counting, and **Cancel** stops it at any time. A slow model on a large context (the Max level) no longer fails only because it needed more than two minutes.
- The progress bar keeps moving through a long run. The share of the step that writes the prompt is an estimate from its running time; it reached 95% after about half a minute and stayed there. It now rises quickly at first and then slowly for as long as a run may take.

### Notes

- A run still lives only while the panel waits for it: cancel it, close the panel or quit Orca, and it is stopped within 10 seconds and nothing is saved.

## [2.6.5] - 2026-11-11

### Changed

- A rule you add in the Rules tab now belongs to the project, not to the workspace's name. Orca names a project's first checkout after its branch, so a rule added in one project was kept under "main" and followed in every project whose workspace is called main. A new rule is kept under the project's own name (its repository's name in Orca): it follows the project into each of its worktrees and stays out of your other projects. The line under the box shows it: "Only" and the project's name.
- While several of your projects share a name and Orca has not yet said which one is open, the Rules tab asks for the project's folder, as the Enhance tab does. Until it is known, no project's own rule is followed, and a rule you add is for every project.
- The panel calls a project by its own name where it used to say "main": "The enhanced prompt is kept for Reup".

### Fixed

- A slow model is no longer cut off at 60 s when it is the only one to try. **Timeout per model** keeps time for the model that comes next; the last model of the chain (or your only one) now gets the rest of the run, about 110 s in the panel, instead of failing with "The request was cancelled or timed out" after a minute.
- When a model does run out of time, the error names it and how long it had ("claude-fable-5-2 did not answer within 109 s") and says what helps: a lower context level or a faster model.
- Errors from a run are shown in the panel's language. They came out in English whatever the language, because Orca passes on only an error's code and text; the failed step in the progress card now names the model that was tried instead of repeating the error in English.
- A project that Orca removed and that is open again is no longer treated as closed: an enhanced prompt that finished after you had moved to another project was dropped instead of kept for it.

### Notes

- Rules you saved before this version are not changed: they were kept under the workspace's name and are still followed wherever a workspace has that name ("Only main" means every project whose workspace is called main). To tie one to a single project, delete it and add it again in that project.

## [2.6.4] - 2026-11-11

### Fixed

- The panel recognises which project you are in when several of your projects have the same name in Orca. Orca names a project's first checkout after its branch, so each of those projects is "main" on "main", and the panel kept asking **Which folder is this project?**, also after you had picked one. Orca does say which workspace an agent's terminal is in, but by another id than its list of workspaces uses, and the plugin could not match the two. Now the project is known as soon as an agent has run in one of its terminals, it is remembered, and the folder you picked is no longer forgotten. When it still has to ask (no agent has run there yet), the list shows each project's name before its folder.
- With several projects of one name, the rewriter and the progress card name the project ("Reup: main") instead of only "main".
- **Watch what agents do** and **Notice files you save** found nothing in a Git worktree, for the same reason: what Orca reported was kept under one id and looked up by the other. Both are off by default.

### Notes

- To tell projects apart, the plugin keeps which workspace each agent's terminal is in (two ids per terminal, the newest 500) in its own storage. **Delete everything** removes it, and the Privacy page of the docs lists it under "What is stored".

## [2.6.3] - 2026-11-11

### Fixed

- With the context level **Off**, the enhanced prompt no longer tells your agent that no project context was provided. The model wrote what it had not been given into the prompt, often as a reason ("no project files were provided, so locate the login button yourself"), and your agent, which has the whole project in front of it, could only misread that. The prompt now simply says what to find first. Measured live at the level Off, about half of the prompts had it, from Claude Code and from current Claude models over an API; now fewer than one in ten. The same rule applies whenever the plugin can read little of the project (a remote workspace, **Read project files** switched off).

### Notes

- A copy installed from the GitHub link (\`orca plugin install cattfan/orca-enhance-prompt\`) is not updated by Orca on its own: run \`orca plugin update cattfan.enhance-prompt\`. Only a copy installed from the catalog updates automatically, about 12 hours after a release. The README and the troubleshooting page now say so.

## [2.6.2] - 2026-11-10

### Fixed

- Updating no longer asks you to approve the plugin again. 2.6.1 added the switch for the feedback note to Orca's Settings, and Orca counts a new setting as more access, so the update waited for a review. The switch now lives only in the panel (under Feedback in the gear section, and **Don't ask again** in the note). If you turned the note off in 2.6.1, turn it off once more.

## [2.6.1] - 2026-11-10

### Changed

- The note that asks for feedback comes back after 3 days instead of 14. You can turn it off: **Don't ask again** in the note, or the switch **Ask for feedback now and then** under Feedback in the gear section (also in Orca's Settings), where you can turn it back on.

## [2.6.0] - 2026-11-10

### Added

- Now and then a short note under the result asks for your ideas and feedback: first after your fifth enhanced prompt, then at most once in two weeks. **Send feedback** opens the plugin's issue page on GitHub, × closes the note, and it goes away by itself with your next prompt. Nothing is sent or counted anywhere but in the panel on this machine.

## [2.5.4] - 2026-11-10

### Fixed

- Newer Claude models on the Anthropic API no longer refuse the request because of its temperature: the plugin sends no temperature to any model. Opus 4.7 and later and Fable 5 reject a request that sets one. The Temperature field is gone from the model form; saved models keep working.
- An answer that stops at the model's token limit is no longer shown as if it were whole. The panel names the model and its limit and says to raise **Max tokens** in the Models tab, and fallback moves on to the next model. New models start at 8,000 max tokens instead of 2,000 (a model you saved earlier keeps its own limit), and requests to OpenAI's own API use \`max_completion_tokens\`, which its current models require.
- With a CLI model (Claude Code, Codex, Gemini CLI), the enhanced prompt no longer repeats what the rewriter knows about the temporary folder it runs in, such as "the directory is not a git repository".
- With several projects of one name on the same branch, the draft and its answer are no longer lost when Orca learns which project you are in while the prompt is being written.
- Auto-enhance (AI): control characters in the model's answer are removed before Orca types it, and an empty answer never replaces your prompt.
- Unticking an attached text file in the context list leaves its text out (the file stays listed by its path); it used to be sent all the same. Two attached files of one name are listed apart, and removing a file takes it out of the list.
- **Delete everything** also deletes the files you attached.
- The run card no longer shows a negative time for a moment when a run starts.
- The confirmation dialog shows the bullets of its list, and the screen-reader labels of the close button, the spinner and the notifications follow the panel's language.

### Changed

- A long attached text file goes to the model as its beginning and its end, 20,000 characters in all, with a line saying how much was left out, instead of its first 200,000 bytes. The context list marks it as trimmed; the agent still gets the file's path and can open all of it.
- An attached file that is no longer there (attachments are kept for a day) is named, and the panel says to attach it again.

### Security

- Project files are not read through a link that leads out of the workspace or to a secret file (\`.env\`, keys).
- A run reads attached files only from the plugin's own attachments folder, so a request cannot have another file of this machine read.

### Notes

- **Fix this error** and attaching an image by its path have had no button since the web panel replaced the old one (2.4.0). Their code is now removed; paste, drop and the paperclip attach images as before.
- The old panel's code, its preview tools and the translations nothing showed any more are gone, and the tests now run the state and actions the panel really uses. The panel's files are about 55 KB smaller.

## [2.5.3] - 2026-11-10

### Fixed

- Typing in the middle of the prompt or of the enhanced prompt no longer moves the cursor to the end of the text.

## [2.5.2] - 2026-11-10

### Changed

- Enhanced prompts follow Anthropic's guide for Claude Fable 5.2. For a task with several steps, the agent is asked to finish every part, working through failing commands and timeouts instead of stopping; to change only what the task needs and list nearby problems at the end; and to say what it is about to do, then close with a summary that stands on its own. A small change gets none of this. Approvals name the actions they cover, an action you already approved is written as approved, and the agent is no longer told how to think, plan or delegate.

### Fixed

- When a Claude model declines a request, the panel says which model and why, instead of "empty answer"; fallback moves on to the next model.

## [2.5.1] - 2026-11-10

### Fixed

- New Claude models show up in the Claude Code (subscription) model list as soon as Claude Code knows them: Fable 5.2 was missing because Claude Code's own /model menu still ended at Fable 5.1. The newest model is listed first, and cached lists are refreshed.

## [2.5.0] - 2026-11-10

### Added

- More of what Orca knows, each behind its own switch in Settings, all off until you turn them on: **Read other agents' sessions** (Max level: the other agents in the workspace and the last lines of their terminals, with keys and passwords masked; you pick how many agents, 1 to 8, and lines, 10 to 300), **Watch what agents do** (Deep and Max: the tools agents run and their targets, never the output, kept in memory for 45 minutes), **Notice files you save** (the paths of files saved in Orca's editor rank first in the code search), **Start new agents** (a button that starts Claude Code, Codex or Gemini with the enhanced prompt), **Open files in Orca** (from the context list) and a notification when a long run finishes.
- The switches that send more of your work to the model or start programs show everything they allow and ask you to confirm before they turn on. Turned on in Orca's Settings alone, they stay off until confirmed in the panel.

### Fixed

- Pasting, dropping or attaching an image or a file failed with "message too large": the panel sent it in pieces of 768 KB, and Orca accepts at most 64 KiB per request. Pieces are now 44 KiB, so every image up to 5 MB and file up to 10 MB attaches; a file over the limit is refused at once with its size and the limit.

### Changed

- No scrollbars in the panel (it still scrolls).
- Orca asks to approve the plugin again: this version adds access to start agents, open files in Orca, show notifications, and two hooks that observe agent tools and editor saves (they never change or block anything).

## [2.4.5] - 2026-11-09

### Changed

- The logo and the cover art are drawn again with gpt-image-2.6-sunburst: a larger, clearer spark at small sizes, and a lighter cover. Every listing, README and guide picture uses them.

## [2.4.4] - 2026-11-09

### Changed

- What's new and the changelog read in the panel's language: Vietnamese, Chinese or English.

## [2.4.3] - 2026-11-09

### Changed

- The logo keeps its shape on dark backgrounds: the icon has a thin light edge, and the logo next to the title turns white in the dark theme.
- The README, the user guide and the docs show and describe the new panel: paste, drop or attach files, Enter to enhance, the options with the context list, rules per project, editable structures and What's new.

## [2.4.2] - 2026-11-09

### Added

- What's new and the changelog: click the version next to the title. After an update, What's new opens once by itself.
- The logo next to the panel's title.

### Changed

- The context sent is always listed in the options (opening them gathers it); the fold and its title are gone.
- The model menu in the composer is wider.

### Fixed

- The listing pictures show whole panels instead of cutting off their bottom corners.

## [2.4.1] - 2026-11-09

### Changed

- A new logo: a flat, monochrome tile with a terminal prompt and a spark, drawn with gpt-image-2.5-sunburst.
- New listing pictures: a cover and three screenshots taken from the new panel.
- History times read in the panel's language.

## [2.4.0] - 2026-11-09

### Changed

- The web panel replaces the old panel: Orca now shows one Enhance Prompt panel (lightbulb icon) with paste, drop and file attachments, Enter to enhance, toasts and editable structures.

## [2.3.1] - 2026-11-09

### Changed

- The web panel's sidebar icon is a lightning bolt instead of a globe, so it reads as a tool rather than a web page.

## [2.3.0] - 2026-11-09

### Added

- A new web panel, Enhance Prompt (web), drawn with React and shadcn/ReUI next to the existing one: paste a screenshot, drop files or attach them with the paperclip, and press Enter to enhance (Shift+Enter for a new line).
- Attached files of any kind (up to 8, 10 MB each): images go to models that read images, short text files join the context, and the enhanced prompt lists every file's path so your agent can open it.
- Built-in prompt structures can be edited, and restored to their default.
- The Custom only style's instructions can be written in the panel's options.

### Changed

- In the web panel, rules apply to the project you are in, notices are toasts, and the colours are neutral black and white.
- A project can keep up to 1000 rules instead of 50.

### Notes

- Translations now live in src/i18n-dict.ts, shared by both panels. The web panel's source is in web/ and builds into src/web-dist (npm run web:build).

## [2.2.2] - 2026-11-09

### Changed

- The composer's tools are labelled buttons under the prompt box (Images, Fix error, Options, Preview) instead of four bare icons; Enhance sits next to the model menu.
- Notices are a compact tinted line with a close button, without the untranslated "Note" heading.
- Preview unfolds the context list (whose title already gives the items and characters) instead of showing a notice with the same counts.

## [2.2.1] - 2026-11-09

### Fixed

- Project context works again on current Orca: Orca now names this machine's workspaces "local" instead of leaving the host empty, so every workspace was taken for an SSH/WSL one and the rules, git, code search and AI file picker steps were all skipped.
- Several workspaces with the same name and branch (several checkouts on "main") are told apart: the panel learns each terminal's workspace from Orca's agent events, and when it still cannot tell, asks once which folder the project is in.

### Changed

- The explanation line under the progress steps is gone; the ≈ next to the model's share still marks the estimate.

## [2.2.0] - 2026-11-09

### Added

- Attach images to a prompt: press the upload icon and paste the full path of a PNG, JPEG, GIF or WebP file (up to 4 images, 5 MB each). Models that read images get them (Anthropic, and the OpenAI, OpenRouter and Gemini presets; Codex CLI with \`-i\`), others get their paths, and the enhanced prompt always lists the paths so your agent can open them. A missing, wrong-type or too large file is refused with the reason before any model call.
- The progress card shows percentages: the total and every step, with a small bar under the running step. Steps that can be counted move as they go (git commands, words searched, project read); the model call is an estimate marked ≈ that reaches 100% only with the answer. A cancel or error keeps the percentage reached.
- A user guide with pictures: docs/user-guide.md.

### Changed

- New flat logo (indigo tile, white prompt, amber spark) and flat colours in the listing pictures: no gradients.
- "Enhance Prompt" is a name, so it stays the same in every language: the panel's header shows it in English, Vietnamese and Chinese, and so does the status bar.

### Notes

- \`npm run mock:progress\` (or http://localhost:5173/mock-progress with \`npm run dev\`) plays the progress card through simulated runs; \`node scripts/make-guide-images.mjs\` draws the guide's pictures.

## [2.1.1] - 2026-11-09

### Fixed

- An enhanced prompt stays in the project it was written in. Switching projects keeps each project's draft and result apart, so Send can no longer paste one project's prompt into another project's agent; an answer that arrives after you switched waits for its own project, and one for a project that was closed is dropped.

### Added

- The panel shows its version next to the title (for example "Enhance v2.1.1").
- A Feedback section (gear icon) with a button to open an issue on GitHub; the READMEs ask for issues too.

## [2.1.0] - 2026-11-09

### Added

- Fix this error: press the bug icon, pick the terminal where the build, tests or dev server failed, and Enhance reads the latest error (up to 150 lines) and writes a bug-fix prompt for the agent you send to. It follows Privacy → Read terminal output.
- A Rules tab: your own rules for the rewriter, for every workspace or only one, used by every Enhance and by AI auto-enhance; and prompt structures, the headings a prompt is written under (built-in Task brief and Steps, or your own in any language), picked under Options in the composer.

### Changed

- Enhanced prompts follow Anthropic's and OpenAI's prompting guidance: the reasons you give are kept, instructions say what to do rather than what not to do, the tone is plain (no MUST / IMPORTANT), the agent is told when to stop and ask and to report the commands it ran with their output, and contradictory instructions are avoided.
- Enhanced prompts no longer copy your AGENTS.md or CLAUDE.md (the agent reads them itself), name one or two check commands instead of every one, leave open choices to the agent, and stay short when the request is small; Concise really is concise; Claude Code gets Markdown headings only.
- Deep and Max context is faster on large repositories: git status, log and diff run side by side.

### Notes

- \`scripts/eval-prompts.mjs\` checks the rewriter on fixed cases with a real model. Delete everything also deletes your rules and structures.

## [2.0.2] - 2026-11-09

### Fixed

- Cancel and timeouts now really stop a run: a subscription CLI is stopped with everything it started (also npm \`.cmd\` installs of Codex and Gemini on Windows), running git commands are stopped, and no step starts after a cancel.
- A run answers within the panel's 120 s wait, however many models the fallback chain tries; an answer that arrives after the panel gave up is dropped and not saved to history.
- "CLI default" really runs the CLI with its own default model (Claude Code used to get \`--model haiku\`). Disabling, enabling or switching a model from its card no longer writes the preset's URL and model into the profile.
- AI auto-enhance offers only enabled API models (subscription CLIs are too slow for its 2 s), and the panel warns when none can run instead of silently doing nothing.
- A model endpoint that answers with an HTML page or nothing (a proxy, a Wi-Fi sign-in page) gives a clear error and fallback moves on, also with "transient errors only".
- A \`claude --help\` that failed once is asked again; a cancelled CLI run leaves no temporary folder behind.

### Security

- Uncommitted changes to secret files (credentials, secrets, private keys, certificates) and to your exclude patterns are left out of the git diff sent at Deep and Max levels, including a secret file that was renamed.
- Git reads never run a repository's \`core.fsmonitor\` program.
- With "Save history" off, the draft and the last result are no longer kept on disk between panel runs; "Delete everything" clears them too.
- A context item you untick is not read at all (for example the terminal output).

### Changed

- History: deleting an entry and Clear history go through the worker, in order with new entries (none lost); Clear history asks for a second press; very long prompts are kept trimmed and the whole history is capped by size; the History tab shows 50 entries at a time with Show more.
- Errors, context notes and labels from the worker are shown in the panel's language (Vietnamese and Chinese included).
- Gemini CLI models come from \`gemini models list\` (Gemini CLI 0.67 and later) while online model lists are allowed.
- The Claude Code model list is fetched again as soon as Claude Code is updated, instead of after a day.

### Notes

- New tests (99 in all) and an end-to-end check in the real Orca (\`scripts/e2e.mjs\`); the release script commits only the manifest and the changelog, from a clean \`main\`, with the next version only.

## [2.0.1] - 2026-11-08

### Fixed

- The panel opens faster. Claude Code's model list is read straight from its program file bytes and remembered until that file changes, \`claude --help\` is read once per version, and the panel's simultaneous requests for one list share a single fetch. Stored-data counts load only when Privacy is opened.
- Text sent to a terminal no longer carries control characters (ESC, Ctrl-C, DEL and the like) from the model's answer, so it cannot type keystrokes into the agent.
- A send that fails part-way still closes its bracketed paste, so the agent is not left stuck in paste mode.
- Preview context now obeys the Privacy switches (project files, git, terminal output) exactly like a run.
- Auto-enhance (AI) no longer adds cached project context while "Read project files" is off.
- Model lists use API keys from environment variables only while that Privacy switch is on.
- History no longer loses an entry when a panel run and auto-enhance finish at the same time.
- Closing the panel during a run stops the model call; a cancelled run shows its open step as skipped, not failed.

## [2.0.0] - 2026-11-08

### Fixed
- **Sending a long prompt failed** with "text: Too big: expected string to have <=4096 characters": Orca
  accepts at most 4096 characters per terminal write, so prompts are now sent in pieces of up to 4,000
  characters, in order, still as one bracketed paste (cuts fall on line breaks and never split an emoji).

### Added
- **Live progress while enhancing**: a card shows each step as the worker really reaches it (workspace, project
  rules and stack, git, relevant code, AI file picker, terminal, then the model with its name and any fallback
  attempt), a bar that fills as steps finish, and a running timer. The model call reports no percentage of its
  own, so it is one step with the timer. It ends as done (the result shows "Done · x s"), failed (the card keeps
  the error with **Try again**) or cancelled; each run starts fresh, and progress from an older run is ignored.

### Changed
- **Privacy holds the settings**: the panel language and auto-enhance (mode and hook model) moved there from
  the Models section, next to the access switches and stored data. Its icon is the settings gear. Saved values
  are unchanged.
- **Composer redesign**: the prompt box and its toolbar sit in one card; the options button uses a filter icon
  (so it is not confused with the settings gear); Cancel replaces Enhance while running.
- Context item names, kinds and the worker's notes are shown in the panel's language.

## [1.9.0] - 2026-11-08

### Added
- **Every Claude model by name**, not just aliases: Opus 5.5, Sonnet 5.5, Fable 5.1, Haiku 5.5, then older ones
  (Opus 4.8, 4.7, 4.6, Sonnet 4.6, Haiku 4.5…), with their descriptions. Read from the model table built into
  the installed Claude Code (the list its /model menu shows), so it always matches your version. The aliases
  stay at the end as "sonnet (latest)" and so on.
- Menus show display names: "Claude Code · Fable 5.1" in the composer, "Fable 5.1 — For your toughest
  challenges" on the model card.

### Changed
- Cached model lists from earlier versions are ignored, so the new list shows up right away.

## [1.8.2] - 2026-11-08

### Fixed
- **Nothing is hidden in a narrow sidebar**: Orca's tab strip hid the tabs that did not fit, so the panel now
  uses an icon navigation (Enhance, History, Models, Privacy) with the section name on the left; it fits any
  width. The send row and the model card rows wrap instead of clipping.

### Added
- **Open in Orca** button and community-catalog install steps in the READMEs (English, Vietnamese, Chinese).
- The live preview takes \`?width=\` and \`?theme=\` in its URL.

## [1.8.1] - 2026-11-08

### Fixed
- Tabs no longer overflow a narrow sidebar: short names without counts ("Privacy" is "Riêng tư" in Vietnamese).
- Privacy switches are checkboxes, so every row lines up (Orca draws a switch right after its label).

### Changed
- **The plugin is about 6x smaller** (7.8 MB to 1.3 MB): the cover, screenshots and README pictures are JPEG,
  README pictures at 1.5x. The community directory holds large updates for review.

## [1.8.0] - 2026-11-08

### Added
- **Privacy tab with a switch for each kind of access**: read project files, run git, read terminal output,
  send to terminals, save history, use environment API keys, fetch model lists online. Orca approves access
  as a whole; these switches decide what the plugin actually uses, and the worker checks them before every
  read, send, save or download. Also in Settings as "Privacy: …".
- **What is stored, and wiping it**: counts of history entries, saved models, encrypted keys and cached model
  lists, with Clear history, Clear model lists and Delete everything (press twice).

### Changed
- **Much more compact panel** (about half the height):
  - No header; the language menu moved to the bottom of the Models tab.
  - The prompt box has no label; one toolbar row holds the model menu, Options (⚙), Preview (🔍) and Enhance.
  - Style, context, output language and "Press Enter after sending" open from ⚙.
  - The result card has copy, refine and clear as icons, and one row for the terminal and **Send**.
  - Model cards take two rows: position, name and actions; then the model menu and key status. Enable or
    disable with the pause/play icon.
  - The composer's model menu shows short names, such as "Claude Code · sonnet".

## [1.7.0] - 2026-11-08

### Changed
- **Reorder models in one click**: the number on each model card is now a position menu (#1, #2…); pick #1 to
  try a model first. The up/down arrows are gone. Orca's plugin UI has no drag and drop, so this is the
  fastest way to move a model.
- **Detailed model names** everywhere: the header shows the model that will answer, such as
  "Claude Code · sonnet" or "Auto: Claude Code · haiku"; the menus show the id and its description,
  such as "sonnet — Sonnet, newest".
- The model menu has its own row above **Enhance**, so long names never push the buttons around.

## [1.6.2] - 2026-11-08

### Changed
- Long help texts moved behind an info icon (ⓘ): hover to read, press to show it as a notice. Applies to the
  Models tab sections, its footer (now "More settings and privacy ⓘ") and the subscription CLI note in the
  model form.
- The live preview takes \`?scenario=<name>\` in its URL.

## [1.6.1] - 2026-11-08

### Added
- **Live UI preview on localhost** for development: \`npm run dev\` serves http://localhost:5173 with every
  panel scenario side by side, dark/light, adjustable width and folds, redrawn on every save in \`src/\`.

## [1.6.0] - 2026-11-08

### Added
- **Model menu next to Enhance**, like the model picker in ChatGPT or Claude: every model of every enabled
  profile, from its live list (Claude Code · Haiku / Sonnet / Opus / Fable, Codex · each catalog model,
  API models), plus **Auto**. The profile's own model is marked **default**.
- The picked model is used for that prompt only; the saved profile and the rest of the fallback chain keep
  their own models. The header badge shows the picked model.

### Changed
- The options fold now holds style, context and output language; **Preview context** is an icon button.

## [1.5.0] - 2026-11-08

### Changed
- **Redesigned Enhance tab** around one flow: write, enhance, review, send.
  - **Enhance** is the primary button; **Preview context** sits beside it.
  - Style, context, output language and model fold into one line that shows the current choice
    ("Bug fix · Deep · Auto"); open it for a labeled two-column picker.
  - The result is a card: the prompt, copy and clear at the top, then **Send to**, the Enter switch,
    **Send to agent** (primary) and **Refine**.
  - An empty state explains that nothing reaches the agent until you click Send, with **Send as is**.
- **Models tab in sections**: Your models, Fallback, Auto-enhance (with its hook model), Max context level.
- **New logo**: a dark tile like Orca's own icons, a prompt chevron and cursor, and a violet-to-cyan spark.
- Listing images and README pictures are now in the dark theme, matching the panel in Orca.

### Fixed
- "No terminals in this workspace", "Choose a terminal" and the Models tab footer were not translated.

## [1.4.0] - 2026-11-08

### Added
- **Model lists that stay current**: the Model field is a list of what each source offers today, so you no
  longer type model ids.
  - Claude Code: its aliases (\`haiku\`, \`sonnet\`, \`opus\`, \`fable\`…), which always point at the newest model.
    Read from \`claude --help\` and the Claude Code settings schema on schemastore.org, limited to your
    \`availableModels\`, with your default marked.
  - Codex CLI: \`codex debug models\`, the catalog Codex itself shows, with your \`config.toml\` model marked.
  - Gemini CLI: known models plus your \`~/.gemini/settings.json\` model.
  - APIs: the provider's \`GET /models\` (Anthropic \`/v1/models\`), newest first.
  - Cached for a day, with a Refresh button, and **Other (type the id)…** for anything unlisted.
- **Switch a model in place** from the menu on each model card.
- **Auto-enhance mode in the panel** (Models tab), next to fallback.
- **New icon**, from \`assets/icon.svg\`.
- **Docs in Orca's format**: a README with the same layout as Orca's (feature table, supported models,
  install), Vietnamese and Chinese READMEs, and pages for getting started, context levels, models,
  auto-enhance, settings, privacy and troubleshooting.

### Changed
- **Clicking the status bar item now opens the right sidebar**, where the panel lives; its tooltip explains
  where the panel, settings and updates are. To cycle auto-enhance, use the panel or the command palette.
- New command **Enhance Prompt: Show / hide the right sidebar**.

### Fixed
- The "CLI default" model option was dropped by Orca because its value was empty.
- Two strings in the model form were not translated.

## [1.3.0] - 2026-11-08

### Added
- **Panel in English, Tiếng Việt and 中文**: a language picker at the top right of the panel, and a
  "Panel language" setting (Auto follows Orca's language). Every label, button, hint and message is translated.
- **Output language per prompt**: same as the prompt, English, Vietnamese or Chinese, next to Style and
  Context (the setting still offers more languages as the default).
- **Status bar options**: Orca's status bar right-click menu only lists Orca's own items, so the new
  "Status bar item" setting shows the item with icon and text, icon only, or hides it. The item now shows a
  zap icon while auto-enhance is on, and its text and tooltip follow the panel language.
- Commands: \`Auto-enhance with rules\`, \`Auto-enhance with AI\`, \`Show / hide status bar item\`.
- **Listing images**: a cover and 3 screenshots (context, models, languages), plus a real capture in the README.
  \`scripts/make-images.mjs\` regenerates them from the panel's own component trees with sample data.

### Changed
- The selected tab, the last run, and the context list are kept when you switch to another sidebar tab and back.
- CLI models show "model · Claude Code CLI" instead of an empty URL.

## [1.2.0] - 2026-11-08

### Added
- **Use your subscription, no API key**: new model type that runs an agent CLI already signed
  in on this machine, in one-shot mode:
  - Claude Code (Claude Pro/Max): \`claude -p\`, no tools, no session saved, default model \`haiku\`.
  - Codex CLI (ChatGPT plan): \`codex exec\`, read-only sandbox, ephemeral session.
  - Gemini CLI (Google account): \`gemini -p\`.
  - Custom CLI: any command that reads the prompt on stdin and prints the answer.
- The Models tab detects installed CLIs (PATH plus common install folders) and adds one in one click.
- CLI models join the fallback chain like API models. The prompt is passed over stdin and the CLI runs
  in an empty temporary folder, so it loads no project rules, hooks or files of its own.

### Changed
- Relevant-code search is much more precise:
  - Each keyword is grepped separately and weighted by how rare it is in the repo (IDF), so a specific
    name like \`agent.prompt.before\` outweighs common words like "timeout" or "agent".
  - Dotted names (\`agent.prompt.before\`, \`user.profile.update\`) are kept as exact search terms.
  - Path matches count by keyword specificity.
  - Snippets are cut around the matching lines of only the chosen files.

### Notes
- Auto-enhance (2 s hook budget) skips CLI models because they take a few seconds to start.
- A CLI call uses the CLI's own quota. Codex adds its own large system prompt (about 45k tokens per call).

## [1.1.0] - 2026-11-08

### Added
- **5 project context levels** (Off, Basic, Standard, Deep, Max), as a default and per prompt:
  - Standard: agent rule files (\`AGENTS.md\`, \`CLAUDE.md\`, \`GEMINI.md\`, \`.cursorrules\`, \`.cursor/rules\`,
    Copilot instructions), a README digest, stack and real commands, repo tree. Cached per workspace.
  - Deep: git status, recent commits, uncommitted diff, code relevant to the prompt.
  - Max: AI-picked files (two-step) and recent output of the target agent terminal.
- "Context used" list with per-item exclusion, and **Preview context**.
- **Multiple models**: 10 presets (OpenAI, Anthropic, OpenRouter, Gemini, Groq, DeepSeek, Mistral,
  Ollama, LM Studio, custom), reorder, enable/disable, test, per-prompt choice, a model for the hook,
  and a model for the file picker.
- **Fallback** between models, on any error or only on network/timeout/429/5xx.
- Agent-aware prompts for Claude Code, Codex, Gemini CLI and Aider.
- Settings: always-include files, exclude patterns, terminal lines, adapt to agent.

### Security
- \`.env*\`, \`*.pem\`, \`*.key\`, credential and secret files are never read, listed, grepped or diffed.

## [1.0.0] - 2026-11-08

### Added
- Enhance panel: write, enhance, edit, then send to an agent terminal, copy or refine.
- OpenAI-compatible and Anthropic APIs, with the key in Orca's encrypted secrets.
- 9 styles, output language, custom instructions.
- History with search, reuse, copy and delete.
- Auto-enhance hook for prompts Orca sends to agents (rules or AI), toggled from the status bar.
- Bracketed paste for multi-line prompts.

[3.0.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v3.0.2
[3.0.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v3.0.1
[3.0.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v3.0.0
[2.9.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.9.0
[2.8.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.8.1
[2.8.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.8.0
[2.7.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.7.0
[2.6.8]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.8
[2.6.7]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.7
[2.6.6]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.6
[2.6.5]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.5
[2.6.4]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.4
[2.6.3]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.3
[2.6.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.2
[2.6.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.1
[2.6.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.6.0
[2.5.4]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.5.4
[2.5.3]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.5.3
[2.5.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.5.2
[2.5.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.5.1
[2.5.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.5.0
[2.4.5]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.4.5
[2.4.4]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.4.4
[2.4.3]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.4.3
[2.4.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.4.2
[2.4.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.4.1
[2.4.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.4.0
[2.3.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.3.1
[2.3.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.3.0
[2.2.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.2.2
[2.2.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.2.1
[2.2.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.2.0
[2.1.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.1.1
[2.1.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.1.0
[2.0.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.0.2
[2.0.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.0.1
[2.0.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v2.0.0
[1.9.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.9.0
[1.8.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.8.2
[1.8.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.8.1
[1.8.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.8.0
[1.7.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.7.0
[1.6.2]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.6.2
[1.6.1]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.6.1
[1.6.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.6.0
[1.5.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.5.0
[1.4.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.4.0
[1.3.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.3.0
[1.2.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.2.0
[1.1.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.1.0
[1.0.0]: https://github.com/cattfan/orca-enhance-prompt/releases/tag/v1.0.0
`;export{e as default};