# Working on this plugin

Orca plugin (`trusted-worker`) with no build step: Orca transpiles `src/*.ts(x)` on load.
Docs: https://github.com/stablyai/orca/tree/main/docs/reference (plugin-*.md).

## Checks before every commit

```sh
orca plugin types .      # once, writes .orca/types
npx tsc -p .
orca plugin test .       # every *.test.ts(x) and *.test.mjs, src/ and scripts/
orca plugin check .
orca plugin validate .
```

The test suite usually finishes in seconds, but some tests start real processes (git, a fake CLI,
`taskkill`), and earlier runs on this machine have taken several minutes. Give it a generous timeout
(e.g. `timeout 300 orca plugin test .`) rather than assuming it hangs.

## Rules that must keep holding

- **Every UI string goes through `t('...')`** from `src/i18n.ts`, with its Vietnamese, Chinese
  (Simplified `ZH` and Traditional `ZH_TW`) and Spanish entries in the same change. `src/i18n.test.tsx` fails on a missing key, and on an entry nothing
  shows any more: it reads every `t('…')` in `src/panel/` and `web/src/`, and the tables of texts
  passed to `t()` by variable (a new table is added to its list). Worker messages the panel shows
  are translated there too, so keep their wording in step. Key names as a keyboard prints them (Enter,
  Tab, Ctrl) and technical placeholders (an id, a name, an address, arguments or folders shown as what to
  type) are not UI strings: they stay as written, and `SAME_IN_EVERY_LANGUAGE` in `src/i18n.test.tsx`
  allows exactly those.
  What the worker says itself (the status bar's tooltip, its commands' answers: `WORKER_WORDS` in
  `src/worker.ts`) is in `workerLanguage`: the panel's language, and with Auto the language Orca
  runs in, which only a panel can see and reports on start (`ui.locale`).
- **The name "Enhance Prompt" is a brand**: use `BRAND` from `src/brand.ts`, never `t()`; text that
  names the plugin keeps the name as it is in every language (`src/i18n.test.tsx` checks it).
- **Flat colours only**: no gradients in the logo (`assets/icon.png`, cut from `assets/art/logo-source.jpg` by `scripts/cut-icon.ps1`; vector in
  `assets/icon.svg`), the pictures (`scripts/make-listing.mjs`: listing, README and guide) or the panel. The
  panel's colours are its tokens (`web/src/index.css`): Orca's, the fixed neutrals, and three status colours
  from Tailwind's palette (green "done", yellow warning, violet badge); a component names them by token
  class (`bg-success/10`), never by a palette class. `src/brand.test.ts` reads `web/src` and
  `src/panel/view.ts` and allows by name only what has no token (DESIGN.md, Colors).
- **Attached files** are read only because the person attached them: the panel uploads them
  (`attachments.put`) and a run reads its `files` only from the attachments folder (`loadFiles` in
  `src/attachments.ts` refuses any other path). An image is recognised by its bytes (`sniffImage`),
  and every enhanced prompt lists the images' paths for the agent.
- **Every new read checks its Privacy switch** (`settings.privacy.*` in the worker: project files,
  git, terminal output, environment keys, online model lists, history). The Preview, the run and
  the auto-enhance hook must all go through the same check. Add a test in `src/privacy.test.ts`.
  "Copy what will be sent" is the Preview's own answer (`context.preview` with `text`): the same
  gather, the attached texts read as a run reads them (`readAttached`), written by `contextBlock`
  (`src/prompts.ts`) as a run writes it for the model. It is never put together another way.
  The context level says what is sent to a model, the switch what is read: while "Read project
  files" is on the project is read at every level for the panel's list of skills and commands and
  to keep a command in front (`listedCapabilities` in `src/worker.ts`), and nothing of it is sent
  below Standard. The panel's texts say exactly that (`PRIVACY_ROWS` and `PROJECT_LIST_HINT` in
  `src/panel/view.ts`); a text that ties a read to a level it does not depend on is a defect.
  A CLI's own listing that goes online is an online model list too: with that switch off Codex is
  asked with `--bundled` only, never again without it, and neither Claude Code nor Gemini CLI is
  started (`src/catalog.ts`). Claude Code's list is its own answer to `initialize` (stream-json, no
  message, so no model call), of which only `models` is read, never `account`. Each model is listed by
  the version it runs, never as "newest"; its short name (`haiku`) is the entry's `alias`, and
  `listedId` (`src/panel/view.ts`) shows a profile saved by it as that model. The one exception: when
  Claude Code gives no list and its program file names no model (npm's small `claude.cmd` on Windows),
  the short names themselves are offered (`CLAUDE_SHORT_NAMES`), and that list is not kept.
  A read of the project also holds back what the person's exclude patterns name: `staticParts`
  takes the patterns (`compileExcludes` in `src/context/files.ts`) and `cachedStatic` is asked with
  them and with the "Always include files" list, so nothing read under other patterns or another list
  is handed out.
- **Nothing is typed into an agent that is waiting for an answer** (Orca's states `blocked` and
  `waiting`): what is typed there could be taken as the answer, and Enter could approve what it
  asked. Orca says both states mean the agent needs a person, and which one appears depends on the
  agent: Claude Code and Codex report a permission request, an elicitation and a question as
  `waiting`, and the end of a turn as `done`. So only `done` is an agent at its prompt, and
  `needsPerson` (`src/protocol.ts`) is the one place that says which states ask for the person,
  for the worker and the panel alike.
  `prompt.send` refuses with `error.agent_blocked` until the panel sends `force`, which it does
  only from the notice's button, and then Enter is never pressed. A result is sent only by a press
  or a key of the person who has it in front of them (`enhanceOrSend`: Ctrl+Enter sends only the
  result made from the text the composer still holds).
- **Orca's chat view has no terminal**: `agents.list` gives its agent with `terminalId: null` (its
  pane is `structured-agent-session-…`), and host API 1.9 has no call that types into it. So
  `targets.list` lists such agents under `chats`, never as targets; with a chat agent listed and
  no terminal picked (`chatOnly`), Send and Ctrl+Enter copy the prompt for the person to paste, and
  the one-step send holds back. Beside a chat agent, a terminal that runs no agent is never picked
  by itself (a shell would run the prompt's first line as a command), also when it was picked
  before the chat agent started: `refreshTargets` leaves nothing picked, the row shows Copy and
  the menu, and only the person's own choice in the menu (`pickTarget`) makes it the target.
- **A prompt nobody has read goes out only when nothing is in doubt.** "Send right after
  enhancing" (`enhanceAndSend` in `src/panel/actions.ts`) is off until the person turns it on from
  its dialog, and it needs "Send to terminals". The terminal and the project are fixed when the run
  starts; after the run the terminals are read again, and `heldBack` gives the reason not to send:
  a project Orca could not tell from another (a `name:` key, at the start or now), another project
  in focus, a terminal that closed or is no longer the picked one, a plain terminal, an agent in
  any state but `done` (working, or needing the person: `blocked`, `waiting`) or with no state at
  all, or a text that changed meanwhile. A cancel, a closing panel or the
  switch turned off while the run goes stops the send as well. What is sent is the run's own
  answer, never what the result box holds. A prompt that went out this way is not typed again by
  the same key: while the result and its request are unchanged and the same terminal is picked,
  also after going to another project and back (`wentUnread` keeps it by terminal, and that
  terminal is picked again), Ctrl+Enter (`enhanceOrSend`) answers with the notice "This prompt
  already went to …" and its button "Send again" (`send.again`); the Send button stays a plain
  send, and a new run in that project forgets it. A new way to send unread text goes through `heldBack`,
  and a new condition gets a case in `src/send-after.test.tsx`. The switch is the panel's own
  (`sendAfterEnhance`, a `persist: 'plugin'` atom drawn from `SEND_AFTER_ROW`), because a new
  setting in the manifest asks every user to approve again.
- **The shortcut changes an agent's input only when it is sure of it** (`draft.enhance`:
  `src/draft.ts` does the steps, `src/input-box.ts` reads the box and writes the keys, with no Orca
  in it). It needs "Read terminal output" and "Send to terminals", an agent that is not waiting for
  the person, a box it recognises and can read whole. Both switches are read again right before the
  box is changed (`refused`): one can be turned off while the model works. It looks at the screen
  after every step:
  before it empties the box (the text may have changed), before it types (the box must be empty) and
  after. Whatever is in doubt leaves the text alone and is said in a notification. What the person types
  meanwhile is never cleared: the box is compared with the text that should stand there (`isPartOf`),
  and their own text is kept (`owed`) until the change is done, so a failed one can be undone. An agent
  outside the focused workspace is judged by Orca's last event about it, and with no word from Orca
  nothing is typed.
  A box that is empty after all of the new text was typed is most likely a prompt that was sent, not a
  failed change. Once a look has shown text in it, it was sent: no error. Before that only an agent that
  began to work since (`working`) tells so; with no such sign the person is told (`draft.not_seen`).
  No answer about the box, or a question over it, does not say that it is empty: unless the agent began
  to work, that is a failed change (`draft.not_filled`), and the next part of a long prompt is not typed.
  All this is so of a whole prompt only. The next part of a long one is typed only onto exactly what was
  typed so far: a box that is empty or holds another text before all of it is in gets nothing more, and
  the person is told (`draft.cut`), since the agent may have been sent a part of the prompt.
  Nothing is typed back into a box the person emptied, sent or changed (`THEIRS`), or the old request
  would stand before their next message; without a sign that it was sent their text stays `owed`, and a
  press on the empty box, or on just what the failed change typed there, brings it back. Only a terminal
  that took nothing of the new text, or still shows its beginning, gets the old one back by itself.
  A run works for the project whose input was read, also when another one is in focus by the time the
  screen is read or the model answers: it gets Orca through `withFocus` (`src/worker.ts`), where the
  focus is the one of the press. Nothing in such a run may ask Orca itself for the focused workspace, with
  one exception: `agentState` asks it what state the agent is in now (does it wait for the person, did it
  begin to work). Its answer decides whether something is typed, never whose files or rules are read.
  Never type a carriage return, not inside a paste either: Codex sends the prompt on it. A line
  break is a line feed inside a bracketed paste, and for OMP, which drops that one and takes a
  line feed outside a paste for Enter, it is Shift+Enter (`fillWrites`). On Windows Codex takes all that
  arrives without a pause for one paste and folds it from 1,000 characters on: it gets shorter writes,
  each once the one before is on the screen.
  The screen comes from Orca's command line (`orca terminal read --screen`), since the host API has
  neither the screen nor which terminal is shown. Orca takes the text it recognises as typed out of
  the rows and gives it as `draft`; the box is blank in the rows then. For Claude Code and Codex the
  draft alone says what is typed, since their suggestions look like text in the rows.
  A CLI's box changes with its version: look at the real one (every layout: at the start, in a
  session, scrolled) before changing how it is read, and write the test's rows by hand. A captured
  screen can hold the person's account.
- **A notice's button is plain data** (`NoticeAction` in `src/panel/state.ts`); `runNoticeAction`
  in `src/panel/actions.ts` does the work, so it is tested, and the web UI only draws the button.
  Undo of a removed history entry goes by its id (`history.restore`): the worker keeps the entry
  for a minute (the notice with the button is on screen for 8 s), so the panel never writes an
  entry of its own into the history.
- **Request inputs are plain JSON**: no `undefined` values (leave the key out), no class instances.
  Requests and events are declared once in `src/protocol.ts`.
- **`terminal.sendText` takes at most 4096 characters per call**: send through `terminalChunks`
  (`SEND_CHUNK` = 4000) and `sendPieces`, which also closes a bracketed paste left open. Text typed
  into a terminal goes through `terminalSafe` (no control characters from a model): what the panel
  sends, the prompt of a new agent, and the auto-enhance hook's rewrite, which Orca types. The hook
  never replaces a prompt with an empty one.
- **Project files are read with `readText`** (`src/context/files.ts`): it refuses secret files by
  name, and a link that leads out of the workspace or to a secret file. It refuses an agent tool's
  configuration and `CLAUDE.local.md`, a person's own notes, as well (`isAgentConfig`,
  `isPersonalNotes`). A new read of a project file goes through it. The list of a project's files
  comes from git, or from `walkFiles`, which keeps out what the project's `.gitignore` files name
  (`src/context/gitignore.ts`); a new way of listing files does the same. A pattern, the person's or
  the project's, is matched by `src/context/glob.ts`, never by a regular expression made from it: with
  many wildcards in it that runs for minutes, and a project's own file can hold one.
- **All words of a request are searched with one `git grep`** (`gitSearch` in `src/context/git.ts`),
  its lines counted per word as they come. One process for each word, side by side, ran out of time in
  a repository of 30,000 files, and what it had found by then was taken for all there is. A search that
  is cut says so (`cut`, `note.search_cut`), and so does any new read that can end early.
- **Text for a model is masked first** (`src/context/secrets.ts`), by one of two functions. What
  was printed (terminal output, command lines) goes through `redactSecrets`, which goes by the
  name and may cut too much. Source code (the diff, a file's lines) goes through `redactCode`,
  which must leave code readable: only a value in a known credential format, a quoted literal
  given to a name that says it holds a secret, or the password of a connection string (the password
  alone, and never a placeholder such as `${PASSWORD}` or an SQL parameter such as `$1`; a shape a
  password can have too, `@name` say, counts as one only in SQL). A file's lines and the diff go through `redactFile`
  and `redactDiff`, which add `redactSecrets` for a file that is not program code (`isConfigFile`:
  YAML, properties, INI, TOML, shell scripts, Dockerfiles, rc and env-example files), where a
  credential stands without quotes. Mask before cutting (a file's lines to width, a long
  diff to length: `maskedStart`), or a key the cut splits is shown in part. `redactSecrets` on code turns
  `const token = getToken()` into `token = [redacted]`; do not use it there.
  A part of a diff is masked by the name in its `diff --git a/… b/…` line, so every diff is asked for
  with `DIFF` (`src/context/git.ts`), which overrides what the person's own git settings would change:
  the prefixes, the colours, `textconv`, the files of a submodule, the rename limit. git is given the
  paths it may show (`gitDiff`), and beside them only the fixed names no read may show
  (`SAFE_PATHSPECS`), never the paths a pattern holds back: what does not fit on its command line is
  then missing, not shown. With a list of changed files that git did not finish there is no diff, and
  of any other list of git's that a limit cut, the last, half name is dropped (`entriesOf`).
- **A CLI model runs in an empty temporary folder** and knows that folder (its path, "not a git
  repository", the platform): `runCli` ends the instructions with `NOT_THE_PROJECT` (`src/cli.ts`),
  so none of it is taken for the person's project and written into a prompt.
- **The rewriter writes for an agent that has the whole project.** With little or no context (the
  Off level, a remote workspace, project files switched off) a model likes to say so in the prompt
  ("no project context was provided, so locate…"), and the agent reads that as a statement about
  its own project. A rule in `BASE` (`src/prompts.ts`) and the last sentence of `NOT_THE_PROJECT`
  forbid it; `scripts/eval-prompts.mjs` has a case with no context and checks every case for it.
  The agent also has its own conversation, which the rewriter does not: a message that continues it
  ("tiếp tục", "use option 2") stays a short message in every shape, never a new task with steps the
  rewriter guessed (the `follow-up` cases of the eval). With Auto, the language a request is plainly
  written in is named to the model (`detectLanguage`), and a prompt in another language than English
  translates the shapes' section names.
- **A rewrite never makes the job smaller, and is no longer than it needs.** Measured on 2026-12-23
  with real agents (Opus 5.6 and Gemini Helium, 116 runs on clear requests): no style was more often
  right than the request itself, each cost 1.3 to 2.2 times as much, and a rewrite that listed the
  user's examples as the whole job ("these three file types"), or asked for the same bug next door to
  be listed instead of fixed, got less done. So `BASE` passes examples on as examples, asks for the
  cause wherever it shows, and leaves out what a capable agent does by itself; the "Larger tasks"
  additions are only for a request with several things or stages. A new rule in `BASE` has to tell
  the agent something it would not do anyway. The `examples stay examples` and `one fix stays short`
  cases of the eval count this, old wording against new.
- **A first word is a command by the project's list, not by its look.** `splitLeadCommand`
  (`src/prompts.ts`) keeps a leading `/command`, `$skill` or `@agent` in front of the rewrite.
  Where the project's list was read for the prompt (`listRead`: the run's gather from Standard on,
  `listedCapabilities` below it, the hook's `cachedStatic`), only a trigger of that list is one, or
  the command the person picked in the panel (`pickedTrigger`, sent as `picked`: the "/" menu
  offers starters to a project with none of its own). Where no list could be read (a remote
  workspace, "Read project files" off, a read that failed), a missing name proves nothing: a name
  under a namespace still counts (`/speckit.plan`, `/opsx:apply`), never a bare word (`/tasks`,
  `/plan`, `/tdd`), a `$word` or a file's name. A request sent as the wrong command costs more
  than a command that was not recognised, so no list of common names is kept. The panel's command
  bar (`activeLead`) asks the same function with the same list (`project.capabilities` answers
  `known`), so what it shows as kept is kept. A prompt that is only a command goes out as it came
  (`isBareCommand`). The auto-enhance hook, whose rewrite nobody reads before the agent gets it,
  lets a prompt through unchanged when its first word has a command's shape and is not kept as one
  (`hook.may_be_command`): it may be the person's own or the agent's built-in command.
  The shortcut has a rule of its own (`commandInInput` in `src/draft.ts`), since in an agent's own
  input a leading `/word` is a command to the CLI whatever the project lists: one the lists do not
  know is never dropped. With a request after it (three words or more; `Intl.Segmenter` counts them
  in a script without spaces) it stays in front as it was typed, by the same way as a picked one
  (`picked`); with less, which is an argument (`/model opus`), the input is left alone and the person
  is told (`draft.command_short`). A path, a file's name (`FILE_ENDINGS`), a version, a port and a word
  with a colon or a full stop behind it (`/users:`) are no commands there either, and `$word` and
  `@name` go by the lists. The panel and the hook keep the rules above.
  `scripts/eval-prompts.mjs` holds the `not a command` cases, and a case that needs a bare command
  says the project lists it (`listed`).
- **Orca names a workspace two ways.** `workspace.list` answers `identity:…` for a Git worktree,
  while events and hooks (`agent.status.changed`, `agent.tool.after`, `editor.save.before`,
  `workspace.removed`) carry the worktree's own id, `<repository id>::<path>`, and the same folder
  comes with either kind of slash. Never compare two workspace ids with `===`: `namesWorkspace` and
  `workspaceKey` (`src/workspaces.ts`) meet at the path. `workspace.readContext` gives the focus no
  id at all, only a name and a branch that several projects share ("main" on "main"), so the
  focused workspace is found by its terminals (`src/context/terminals.ts`: what Orca's agent events
  said, kept in storage), and only then by what the panel noted or the person picked. Tests use
  both id shapes, as the real Orca does; a mock where they are equal hides this.
- **The auto-enhance hook works for the project its prompt goes to**, which need not be the one in
  focus: `hookPlace` (`src/worker.ts`) finds the workspace of the hook's terminal
  (`workspaceOfTerminal`), else takes the focused workspace only when the terminal is one of its
  own, else no project at all (no project's rules, no project context). A prompt the panel itself
  launched an agent with is let through unchanged (`wasLaunchedHere`).
- **What belongs to a project is kept under the project's name**, never under the workspace's:
  the workspace of every project's first checkout is called "main". A rule is `project:<name>`
  (`src/rules.ts`; `<name>` is the repository's name from `workspace.list`), and the panel calls a
  project by that name. While it is not known which of several same-named projects is open, the
  project is null: nothing of one project is used in another. Where Orca's list gives the workspace
  no project name, the workspace's name stands for the project only while no other listed workspace
  is called the same; when one is, and when the list could not be read or was cut short, the
  project is null as well (`projectNameOf` in `src/context/index.ts`, for a run, for the panel and
  for the hook), and the Rules tab says so (`unknownProjectNote`). Only an Orca with no
  `workspace.list` at all leaves the workspace's name as all there is. A scope without `project:` was saved
  before 2.6.5 and still means a workspace's name; it is not converted, since nothing says which
  project it was meant for.
- **One request of a panel waits at most 120 s** (`PANEL_REQUEST_LIMIT_MS`: Orca's limit), but a
  run is not tied to one request. The panel says it keeps waiting (`resumable`); a run that
  outlasts `RUN_LIMITS.sliceMs` is answered `pending` and goes on in the worker, and the panel asks
  again (`resume`) until it is done, `RUN_LIMITS.totalMs` at most (`enhanceRequest` in
  `src/worker.ts`). A run lives only while a panel waits for it: cancelled, or not asked about for
  `RUN_LIMITS.orphanMs`, it is stopped and nothing is saved. A caller that does not say it keeps
  waiting gets its answer within one request (`RUN_LIMITS.budgetMs`). Orca waits 2 s for the
  auto-enhance hook, so its work ends within 1.7 s (`HOOK_BUDGET_MS`). The per-model timeout keeps
  time for the model that comes next; the last model of a chain has no next and may use the rest of
  the run (`runChain` in `src/models.ts`).
- **A thrown error reaches the panel as its code and its text, nothing else**: Orca passes no other
  field of the error on (the test host does, which hid this). A worker error for the panel is made
  with `hostError`, whose text carries the message after the English sentence (`withMessage` in
  `src/messages.ts`); the panel reads it with `message()` (`src/panel/state.ts`) and shows it in
  its own language. A step's detail in the progress card is not translated: put names and counts
  there, never a sentence.
- **The manifest asks for nothing new without a decision**: when an update's manifest has a new
  capability, command, panel, hook, event, status bar item or setting, Orca asks every user to
  approve again and installs nothing until they do ("Update needs review"), so they miss the
  version's fixes too. "New" includes "changed": Orca tells a setting, a status bar item, a hook or
  an event apart by its whole JSON, so rewording a setting's description, changing its default, or
  giving the status bar item another text or icon asks again as well (a panel goes by its id, a
  command by its id, action and scope: their titles may change). So those entries are frozen:
  what the status bar shows is set at run time (`statusBar.update` in `src/worker.ts`; the
  manifest's own text shows only until the worker's first update: its tooltip also says what
  auto-enhance did with the last prompt, and its tone is the warning one after a prompt left
  unchanged, until the next one enhanced, as `noteHook` records them), and a preference of the panel
  lives in the panel's state (a `persist: 'plugin'` atom), not in `contributes.settings`.
  `src/manifest.test.ts` holds a fingerprint of every entry; when one must change or the manifest
  must grow, say in the changelog that Orca will ask (as 2.5.0 and 3.0.0 did). Newer versions of
  Orca (seen in 1.4.316) no longer ask for a reworded title, description or label of a setting, or
  for the status bar item's text; older ones do, so the rule stays. Orca also saves no setting value
  its enum does not list, so a language is offered in the menu only once the `uiLanguage` setting and
  `UI_LANGUAGES` (`src/i18n.ts`) both have it; until then it comes with Auto.
- **A status bar tooltip has at most 256 characters** (`TOOLTIP_MAX`): Orca refuses the whole update
  for a longer one, and the item stands still. `fitTooltip` cuts it; `src/worker.test.ts` checks it in
  every language and mode.
- **Never commit temporary files**: scratch tests or measurements (`src/zz-*.test.ts`, timing
  scripts) stay out of git. `scripts/release.mjs` refuses to run while anything but the version,
  the four changelogs and `src/web-dist` is changed or untracked.

## End-to-end in the real Orca

`node scripts/e2e.mjs` loads this folder into the running Orca as a development plugin
(`local.enhance-prompt`, next to the installed one, with its own empty storage), drives its worker,
hook and panel through Orca (`dev request`, `dev hook`, `shot`), then unloads it. It only reads: no
model call, no terminal send, nothing saved. The first run prints the approval fingerprint Orca asks
for; approve it yourself, then run `node scripts/e2e.mjs --approve <fingerprint>`.

## Live preview

`node scripts/eval-prompts.mjs` runs a few fixed cases through a real model (Claude Code, `haiku`, your
subscription) and checks the output mechanically (no preamble, right language, no invented paths,
details kept, length, structure headings). Run it after changing `src/prompts.ts` or what a CLI is
told in `src/cli.ts`.

A model answers differently each time, so one run proves nothing either way. To judge a wording,
count: `--only <part of a case's name> --runs 20 --parallel 4` runs one case many times and prints
how often it was right, how often each problem came and the lengths; `--root <folder>` takes the
rewriter's instructions from another tree, the last release for example
(`git archive vX.Y.Z src AGENTS.md | tar -x -C <folder>`), so both are measured by the same checks.
Lengths are told to a model in lines and words: it cannot count characters (2.6.8's "under ~600
characters" was kept in 10 of 20 runs, "four lines of at most about 25 words" in 20 of 20).

`npm run web:dev` serves the panel at http://localhost:5174 on sample data (`web/src/mock-orca.ts`),
redrawn on every save, with no worker, model or network. The address sets what to look at:
`?lang=vi&theme=dark&width=360` (language, theme, a sidebar's width), `?tab=models` (a section),
`?demo=<prompt>` (types the prompt and runs it: the run card plays its steps; `&run=0` only types it),
`?options=1`, `?attach=1`, `?fallback=1` (the first model fails, the next one answers),
`?blocked=1` (the first agent waits for an answer), `?chat=1` (the agent runs in Orca's chat view,
which has no terminal: Send becomes Copy; `?chat=shell` adds a terminal that runs no agent, which
the menu offers and nothing picks), `?nomodels=1` (a first run), `?nokeys=1` (no
key store), `?hook=rewritten|appended|skipped` (what auto-enhance did last), `?entry=h1` (a history
entry read in place), `?toast=undo` (a notice with its button), `?onestep=1` ("Send right after enhancing" is on;
`run` also sends the demo prompt through it, `0` turns it off again), `?details=allowGit` (a switch's
explanation),
`?ask=allowAgentLaunch` (a confirmation dialog; `sendAfterEnhance` for the panel's own switch), and `?mock=1` keeps the sample data even while Orca
has the development plugin loaded (without it the page talks to that plugin's real worker).
`node scripts/shot-web.mjs [out.png] [width] [height] [query]` saves a picture of it;
`node scripts/make-listing.mjs` redraws every listing, README and guide picture from it
(`LISTING_ONLY=cover,guide/7` only those).

The sample data is one project, the same in every picture: a Next.js storefront asked to fix its
login page on phones. It answers in the shapes the real worker does (context items with their
messages, a step's detail, `project` in `targets.list`), so keep it in step when those change: a
picture must show what a person will see. For pictures, `?fresh` starts from an empty saved state
(the shots share one browser profile), `?edge=0` leaves out the dashed line at the sidebar's edge,
and `?version=0` leaves the version out of the header: the listing's and the README's pictures are
drawn without it, since a number there is out of date with the next release (the guide's keep it).
A headless window lays out no narrower than 500 px, so a panel is drawn at `?width=380` in a wider
window and cut out, and a dialog, which centres in its window, is shot at 500 px.

## Releases

1. Bump `version` in `orca-plugin.json` and `VERSION` in `src/version.ts` (shown in the panel's header): patch for fixes, minor for features, major for breaking changes.
   Minor and patch are single digits 0-9 and carry over like an odometer: 1.8.9 -> 1.9.0,
   1.9.0 -> 2.0.0 (never 1.10.0), 13.9.9 -> 14.0.0.
2. Add a section at the top of `CHANGELOG.md` and its link at the bottom, in the form
   CONTRIBUTING.md sets (Keep a Changelog: Added, Changed, Deprecated, Removed, Fixed, Security;
   one change per bullet, for the person using the plugin). `scripts/changelog.test.mjs` checks it.
3. Translate that section into `docs/changelog/CHANGELOG.vi.md`, `CHANGELOG.zh-CN.md` and
   `CHANGELOG.zh-TW.md` (What's new reads them): the same groups and bullets, in the same order. Leave all six files uncommitted.
4. Run `node scripts/release.mjs X.Y.Z`. It refuses to start unless you are on `main`, nothing but
   those six files (and `src/web-dist`) is changed or untracked, and X.Y.Z is exactly the next
   patch, minor or major after the latest `v*` tag (odometer rule; see `scripts/release-lib.mjs`).
   It builds the panel (it bundles the version and the notes), runs tsc, the tests,
   `orca plugin check` and `orca plugin validate`, makes one commit `chore(release): vX.Y.Z` of the
   six files and `src/web-dist` with the section as body, tags, pushes `main` and the tag, and
   creates the GitHub release `vX.Y.Z` from the changelog section and a link to the full diff since
   the previous tag.
5. The catalog picks up the new tag by itself, so there is nothing to wait for. Open the listing
   (<https://orca.dev/plugins/cattfan/orca-enhance-prompt>) only when something suggests it is broken.

Commits follow Conventional Commits (`fix(panel): …`, `feat(prompts): …`, `docs: …`): the types,
scopes and rules are in CONTRIBUTING.md. Changes reach `main` through a pull request, merged with
**Rebase and merge** so each commit keeps its message; only the release commit goes to `main`
directly.

## Listing policy

The plugin must stay free, have no tracking or analytics, and contain no obfuscated code.
`publisher` is the repo owner, so leave it out of the manifest. Ids must not start with `orca-`.

## The panel (`enhance`, web)

The panel Orca shows is `ui: "html"`, built with React + Tailwind + shadcn/ReUI from `web/` into
`src/web-dist/` (committed: Orca runs no build step; minified, which the listing policy allows since the source is in `web/src`).
Run `npm run web:build` before committing a change under `web/`, and also after changing a file under
`src/` that the panel imports (`src/panel/*`, `src/i18n*.ts`, `src/messages.ts`, `src/presets.ts`,
`src/version.ts`…) or a changelog: they are all bundled. The build is reproducible, so a build that
leaves `src/web-dist` unchanged means it was up to date. It also writes `src/web-dist/sources.json`,
the SHA-256 of every file of the repository it bundled (`sourceHashes` in `web/vite.config.ts`), and a
test (`src/version.test.ts`) fails naming each file changed since: a stale panel fails `orca plugin test .`.

What the panel knows and does has no UI in it and lives in `src/panel/`: `state.ts` (the atoms),
`actions.ts` (what the buttons call), `view.ts` (labels, options and small decisions, as plain data)
and `setup.ts` (`wirePanel()`: Orca's events to the state, and the first requests). `web/src` only
draws that, and `web/src/orca-runtime.ts` stands in for the `orca` module inside the frame. The tests
run the same code on Orca's panel runtime with nothing drawn: `mountPanel()` from
`src/panel/testing.ts`, then call the actions and read the atoms. So anything worth a test goes in
`src/panel/`, not in a component: of `web/src`, `orca plugin test` covers only `store.ts`.
Pasted, dropped or picked files go to the worker in chunks (`attachments.put`, `src/attachments.ts`)
and reach the run as `files`. Their copies live in a temporary folder (`ATTACHMENTS_DIR`: a day at
most, and gone with Delete everything); under the test runner that folder is the test file's own.

```sh
npm run web:install   # once
npm run web:dev       # http://localhost:5174 with sample data (see Live preview)
npm run web:build     # then orca plugin dev load . to see it in Orca
```

Its strings go through `t()`; translations live in `src/i18n-dict.ts`.

## Agent skills

### Issue tracker

Issues and specs are GitHub issues on `cattfan/orca-enhance-prompt`, through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root, written when there is something to record. See `docs/agents/domain.md`.
