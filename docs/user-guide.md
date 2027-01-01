# User guide

How to use Enhance Prompt day to day, from a rough idea to a prompt in your agent's terminal. The
pictures use sample data; your panel shows your own projects and models.

- [1. Write, enhance, send](#1-write-enhance-send)
- [2. Attach files and screenshots](#2-attach-files-and-screenshots)
- [3. Follow the progress](#3-follow-the-progress)
- [4. Options and the context sent](#4-options-and-the-context-sent)
- [5. Your rules and prompt structures](#5-your-rules-and-prompt-structures)
- [6. Models](#6-models)
- [7. History, projects and privacy](#7-history-projects-and-privacy)
- [8. What's new](#8-whats-new)

Open the panel from the right sidebar (`Ctrl+L`, `⌘L` on macOS): the lightbulb tab **Enhance Prompt**.
The icons at the top right switch between Enhance, History, Models, Rules and Settings (privacy,
auto-enhance, stored data and feedback). The language menu sits just left of them.

## 1. Write, enhance, send

![The Enhance tab: a rough request, the enhanced prompt, the target terminal and Send](assets/guide/1-enhance-and-send.png)

1. Type what you want in a sentence or two, in any language.
2. Pick a model in the menu under the text (or **Auto**, which tries your models in order). The
   row under the box sets the style in one press (see [Quick modes](#quick-modes)).
3. Press **Enter** (or the ↵ button). Shift+Enter starts a new line. The panel reads your project at
   the chosen context level and rewrites the request into a prompt with a goal, requirements and how
   to check the result.
4. Read and edit the result, pick the agent terminal, then press **Send**. Nothing reaches the agent
   before you press Send; turn on the **Enter** switch next to Send to submit it too. After a send,
   a line on the result card keeps when the prompt went and where (**14:02 · Sent to Claude Code ·
   done.**: the time, then the agent as the terminal menu names it), until you change the text
   or enhance again.

Without the mouse: **Enter** enhances, you read the result, **Ctrl+Enter** (⌘+Enter on a Mac) sends
it. Ctrl+Enter sends only a result that was made from the text still in the box (in the result box
it sends what the box holds, your edits included); after you change the request it enhances again
instead, so an old prompt never goes out by a slip of the hand.

The terminal menu names each agent with its state (working, needs you, done). An agent that is
**done** has ended its turn and sits at its prompt. One that **needs you** is waiting for an
answer, a permission for example, and would take whatever is typed as that answer (Orca reports
this as "blocked" or as "waiting", depending on the agent; the panel treats the two alike). Send
does not type into it: a note says so and offers **Type it without
Enter**, which puts the prompt in its input and leaves the Enter to you. When Orca cannot say what
the agent in the picked terminal is doing, Send types the prompt without Enter too, also with the
**Enter** switch on, and says so (**Typed into …, without Enter.**): the agent may be asking
something.

![Send pressed for an agent that needs you: the note says it is waiting for an answer and offers Type it without Enter](assets/guide/12-agent-waiting.png)

The buttons above the result: copy, save as a file (Orca's save dialog asks where; the plugin never
learns the place), move the result up into the prompt box to refine it, and clear. The last two offer
**Undo** for a few seconds, which brings back what they replaced. When an answer came in before you
pressed it, the note after it offers that answer back.

### Skills and commands

Agents have commands of their own: a slash command (`/tdd`, `/speckit.plan`), a skill, a subagent.
The panel lists the ones your project has, puts one at the start of your prompt, and keeps it there
while the rest is rewritten.

- **Skills & commands** is the button with a slash in a square, between the model menu and
  **Options**; the number on it says how many were found. It opens a list under the box: type to
  filter it, or narrow it to **Slash commands**, **Skills** or **Subagents**. `Ctrl+/` (`⌘/` on a
  Mac) in the prompt box opens it too. Press an entry and it goes to the start of your prompt.
- Or type `/` as the first character of the prompt (`$` for a skill, `@` for a subagent): up to
  six matches show under the box. The arrow keys move, **Tab** or **Enter** takes one, **Esc**
  closes the list.
- While the prompt starts with a command, a bar above the text names it, with its one-line
  description or **Preserved on enhance**: the command stays the first word of the enhanced
  prompt, as you wrote it, and only the text after it is rewritten. The × on the bar takes the
  command away and keeps your text.
- A first word is taken as a command when the list has it (the context level makes no
  difference), or when you picked it from the list or from the matches under the box. Where the
  project's list was read, any other first word is text and is rewritten with the rest:
  `/login is broken`, `/tasks returns 500`, a `$NAME`, an `@name` that is not a listed subagent,
  and also a common command name (`/plan`, `/tdd`, `/review`, `/speckit.plan`) that the project
  does not have. The bar does not show for it.
- Where the project's list could not be read (**Read project files** is off, the workspace is on
  another machine, or Orca cannot tell which project is open), a missing name proves nothing. A
  command under a namespace still counts when you type it (`/speckit.plan`, `/opsx:apply`, a
  `/plugin:command`), because no route or path looks like that; a bare word (`/tasks`, `/plan`,
  `/tdd`), a `$name` and a file's name (`/speckit.md`) do not, and neither does a command of your
  project's own. Pick the command from the list to keep it in front there.
- A prompt that is only a command, with no request after it (`/compact`, `/speckit.implement`), is
  left as it is: no model is asked, and a line under the result says so. With a file attached it
  is rewritten like any other prompt.
- For the steps of Spec Kit and OpenSpec the bar names the step instead (**Spec · What & Why**,
  **Clarify spec**, **Technical plan**, **Tasks & implement**, **Project principles**), and the
  prompt is written for that step: a specification says what and why and leaves file names out, a
  plan covers the design, its risks and how to check it. For a first word that is taken as a
  command, the step is told from its name alone (`/specify`, `/clarify`, `/plan`, `/tasks`,
  `/implement`, `/converge` and `/constitution`, with or without `speckit.` in front;
  `/openspec.proposal`, `/openspec.new` and `/openspec.apply`).

The list is read from the project's own files at every context level, so it needs **Read project
files**: skills (a folder
with a `SKILL.md` under `.claude/skills`, `.agents/skills`, `.codex/skills` or `.gemini/skills`),
commands (`.claude/commands`, `.codex/prompts`, `.gemini/commands`) and subagents
(`.claude/agents`). Each file is read for its name and its one-line description. From the Standard
level on, those names and descriptions go to the model as the context item **Project skills &
commands**, so the prompt does not spell out what a skill already covers. The text of a file itself
is sent only when your prompt starts with its command: the context list then shows that file,
marked **active command/skill** (its first 2,500 characters). Untick either item to leave it out.
The **Rules** tab lists the same entries under **Found in this project**, each with **Use**.

In a project with none of these, the list offers six common ones instead (**Quick workflows (Spec
Kit & Claude ECC)**: `/speckit.specify`, `/speckit.plan`, `/speckit.tasks`,
`/speckit.implement`, `/tdd`, `/code-review`). They are names only: each does something when your
agent has a command of that name. One you pick from the list stays in front of the enhanced prompt
like a command of the project; typed by hand in a project that does not have it, it is text.

Skills and commands you keep in your home folder, for every project, are left out until you turn
on **Read personal skills**: the last row of the list offers **Turn on…**, and the switch is in
**Settings** (gear) → **What it may read**. Their entries carry the mark **personal**. See
[Switches that read or do more](#switches-that-read-or-do-more-all-off-until-you-turn-them-on).

### Quick modes

Under the prompt box is a row of one-press choices. **Balanced**, **Concise**, **Bug fix**, **New
feature** and **Plan first** pick that [style](getting-started.md#styles) and nothing else: a
structure you picked under **Options** stays. **Feature spec (SDD)** is the one that sets a
[prompt structure](rules-and-fixes.md#prompt-structures), the built-in one of that name, and it
leaves the style as it is (its tooltip says so); press it again to go back to **By style**. The
style in use is filled in, and so is **Feature spec (SDD)** while its structure is on. A structure
takes the place of the style's own sections, so while one is on the prompt is written under its
headings. **Options** holds the same choices, and the styles and structures that are not in the
row.

The line above the box names the project you are in and the toolkits found in it (**Spec Kit**,
**OpenSpec**, **BMAD**, **Claude ECC**, **Claude Code**, **Agent Skills**; two at most). On its
right is the context level (**Context: Standard**). What the prompt is written under stands
before it when no filled-in quick mode shows it: a structure picked under **Options** (**Steps ·
Standard**), whatever style is pressed in the row, or a style that is not in the row. Press it to
open the options.

### In one go: enhance and send without reading

Off until you turn it on: **Settings** (gear) → **What it may do** → **Send right after enhancing**.
Its dialog says what it does and what can go wrong before it turns on. With it on, a second button
sits next to Enhance, and **Ctrl+Enter** in the prompt box enhances and then types the result into
the terminal you picked, with or without Enter as the **Enter** switch says. **Enter** alone still
stops at the result, so you choose for each prompt. While such a run goes, its card says where the
answer will go (**When it is done, it goes to Claude Code unread.**), and the square button still
stops it.

The agent then gets a prompt you have not read, so it goes out by itself only when nothing is in
doubt: the terminal is still open and still the one picked, Orca can tell which project this is and
it is the one you started in, the agent there is idle (not working, not waiting for an answer from
you), and you did not change the text meanwhile. Otherwise nothing is sent: the result stays in the
box, a note says why (**Not sent by itself. …**), and you send it yourself. The reason stays on
the result card, with the time, after the note has gone. It needs **Send to terminals** to be on.

Once a prompt has gone out this way, **Ctrl+Enter** does not type it into the same terminal a
second time, also after you went to another project and came back: a note says **This prompt already
went to …** and offers **Send again**. The **Send** button sends it again without asking, and so
does Ctrl+Enter once you edit the request or the result, or enhance again.

![The second button next to Enhance, and a prompt that was enhanced but held back: the agent is waiting for an answer](assets/guide/5-in-one-go.png)

### In the agent's own input: one shortcut

You can also stay in the agent. Type your request in its input as usual and, instead of Enter, press
**Ctrl+Shift+L** (⌘⇧L on macOS). The enhanced prompt takes the place of your text in the same input:
read it, change it, and press Enter yourself. The shortcut never presses Enter.

- **Press it again** on the enhanced prompt to get your own text back. Once you have changed the prompt,
  the press enhances it instead. A prompt taller than the input is known by the part you can see: a
  change you made further up is not noticed, and goes when your own text comes back.
- A long prompt takes Codex a few seconds: it goes in part by part, so Codex does not fold it into
  "[Pasted Content]". Press Enter once all of it is there. Pressed earlier, it sends only a part: the rest
  is not typed then, and a notification says so.
- **Press it while it works** to stop: your text stays as you typed it. Meanwhile the status bar item
  reads **Enhance…**.
- It works in Claude Code, Codex, Antigravity CLI, OpenCode and OMP, in the terminal you have in
  view. For another agent, or one in Orca's chat view, use the panel.
- It uses the style, context level and language set under **Settings → Plugins → Enhance Prompt**, your
  rules, and your models in their order. It works for the project that agent is in, also when you
  look at another project meanwhile.
- A command at the start (`/review the login page for phones`) stays in front as you typed it, also one
  the project does not list: in an agent's input it is a command. Only what follows is rewritten. With
  fewer than three words after it (`/model opus`) the text is left as it is, unless the project lists
  the command. A path (`/api/users`) is no command.
- When something is in doubt it leaves your text alone, and a notification says why: you typed on
  meanwhile, the agent is asking you something, or the input holds more than it shows (a folded
  paste, an image, a text that scrolls). Your text and a prompt that was written are in **History**.
- It needs **Read terminal output** and **Send to terminals**. Of the terminal's screen only the text
  you typed goes to the model.

The command palette has it too: **Enhance Prompt: Enhance the text in the agent's input**. Other keys
can be set in Orca's shortcut settings, under **Plugins**.

**Agent in Orca's chat view?** Orca gives a plugin no way to type into its chat. When the workspace
has an agent there and no terminal, the row under the result says so and has **Copy** where **Send**
would be (Ctrl+Enter copies too): paste the prompt into the chat yourself. A terminal that runs no
agent (a shell, a dev server) does not change that: beside an agent in the chat view it is not
picked by itself, since a shell would run the prompt's first line as a command, and the **Send
to** menu under **Copy** still lets you choose it. **Send right after
enhancing** cannot send there either: the prompt is enhanced, held back, and the note says why
(**Not sent by itself. Orca does not let plugins type into its chat. …**).

**First time, no model yet?** When Claude Code, Codex, Gemini CLI, Antigravity CLI or OMP is installed, the Enhance tab
offers it right under the box (**Use Claude Code**): one press, and it runs on the subscription you
already have.

![A first run: No model yet, and a button to use the agent CLI found on this machine](assets/guide/14-first-run.png)

## 2. Attach files and screenshots

![A screenshot and a log attached to a request](assets/guide/2-attach-files.png)

- **Paste** a screenshot into the prompt box (Ctrl+V), **drop** files on it, or press the
  **paperclip** to pick them.
- Up to **8 files**, **10 MB** each. The × on a file removes it.
- You need not wait for a file to be ready: press Enter, and the run starts once it is. The button
  shows that it waits; a second press takes the run back. If the file cannot be attached, nothing
  runs, and a note says why.
- A file belongs to the project you attached it in, also when you go to another one before it is ready.
  A run that waits for it starts only if you are back by then. Otherwise nothing runs: the prompt and
  its file wait in their own project, and a note names it. Go back there and press Enter.

What happens to them:

- **Images** go to the models that read images (the Anthropic API, the OpenAI, OpenRouter and Gemini
  presets, and Codex CLI); other models get their paths.
- **Text files** (logs, configs, code) are added to the context. A long one goes in as its beginning
  and its end, 20,000 characters in all, with a line saying how much was left out between them; the
  context list marks it as trimmed. Untick it there (**Options**) to leave its text out. Keys,
  tokens and passwords in the text are masked before it is sent (see
  [Privacy & permissions](privacy.md#where-your-prompt-goes)).
- The enhanced prompt **lists every file by its path**, so the agent in the terminal can open them.

The files are kept on this machine, in a temporary folder that is cleaned after a day: a file
attached more than a day ago is not sent, and the panel asks you to attach it again.

## 3. Follow the progress

![A run at 43%: four steps done, with what each one found, and Claude Code's sonnet writing the prompt](assets/guide/3-progress.png)

While a prompt is written, the card shows the **total percentage** and every step with its own:

- reading the workspace, the project's rules and stack, git changes, the code that matches your
  request, the AI file picker and the terminal output, depending on the context level;
- steps that can be counted move as they go (git commands done, words searched, files read);
- the model call reports no progress of its own, so its share is an **estimate** from the time it
  has run, marked **≈**, and reaches 100% only when the answer arrives;
- `–` marks a step this run skips (for example git outside a repository).

![Early in a run: the workspace and the project are read, git changes are being read](assets/guide/4-progress-early.png)

The square button stops the run; the card keeps the percentage it had reached.

## 4. Options and the context sent

The sliders button under the text (**Options**) opens the options:

- **Style** (Balanced, Bug fix, Plan first…, or **Custom only** with your own instructions);
- **Context**: how much of the project is read;
- **Output language** of the prompt;
- **Structure**: the headings to write under.

Below them, the **context** that will be sent is listed, item by item (opening the options, or
picking another context level, gathers it, without calling a model). Untick what you do not want;
after a run, the list shows what was used. While **Save history** is on, an item you unticked is
still unticked when the panel opens again. What a run could not read or do (a remote workspace, no
git repository, a skipped file pick, a model that cannot see the pictures) is said in the list
and, in a muted line, under its result.

The copy icon at the top of the list, beside its refresh, is **Copy what will be sent**: it copies
the context exactly as a run sends it to the model, the ticked items only (attached text files
included), masked and cut as they will go, so you can paste it anywhere and check that it holds no
key or customer data before you enhance. The list is read again as it copies. At the Max level the
files the AI file picker would add or find are not in it, since the copy asks no model.

## 5. Your rules and prompt structures

![The Rules tab: a rule for every project, a rule for this project only, the built-in structures and one of your own](assets/guide/6-rules-and-structures.png)

- **Your rules** are followed in every enhanced prompt and by AI auto-enhance, in the project you
  add them in. The switch pauses one. The pencil rewords one where it is: its row becomes the box a
  rule is typed in, holding its words; Enter keeps the new words, in the same place, for the same
  project and paused or not as before, and Escape leaves the rule as it was.
- **Prompt structures** are the headings a prompt is written under. The four built-in ones (Task
  brief, Steps, Feature spec (SDD), Technical plan (SDD)) can be edited (and restored); add your
  own with one heading per line, in any language.
- **Found in this project** (there when the project has any) lists the skills, commands and
  subagents the panel read from the project and the toolkits it recognised; **Use** puts one at
  the start of your prompt (see [Skills and commands](#skills-and-commands)).

More in [Rules and prompt structures](rules-and-fixes.md).

## 6. Models

![The Models tab: subscription CLIs and API models, in order](assets/guide/7-models.png)

Add a model in the **Models** tab: a subscription CLI found on your machine (Claude Code, Codex,
Gemini CLI, Antigravity CLI, OMP) in one click, or an API with its key. The other agents Orca starts
are found too, and set up as a Custom CLI. Models are tried top to bottom when one fails (the
**Fallback** switch). Each card has a test button and, under ⋮, edit, move up or down, and delete. See
[Models](models.md).

## 7. History, projects and privacy

![The History tab: every project or this one, and an entry opened to read its enhanced prompt](assets/guide/8-history.png)

- **History** keeps your enhanced prompts: search them, copy one, open one again. Click an entry to
  read its enhanced prompt in place. With several projects, the switch above the list narrows it to
  the project you are in (entries made before this was kept show under **Every project** only).
  Removing an entry offers **Undo** for a few seconds; clearing the whole history takes a second
  press (the button then reads **Press again to clear history**), in this tab and under **Stored on
  this machine** in the gear section alike.
  **Save as a file** under the list writes what the list shows (the search and the project switch
  apply) as one Markdown file: each entry with its date, project, style and model, your request
  and the enhanced prompt.
  Opening an entry in the Enhance tab replaces what the composer held, the attached files and the
  unticked items with it, and offers **Undo**. Open several in a row and **Undo** still brings back your
  own text, until you change what you opened. While a prompt is being written here, no entry opens: the
  answer would land under it. An entry written in another project says so before you send it here.

  ![The History tab after an entry was removed: the note offers Undo, and Save as a file is under the list](assets/guide/13-undo.png)

- **Projects**: each project (workspace) keeps its own draft, files and result. Switch projects while
  a prompt is being written and it waits for its own project; it is never shown, or sent, in
  another one.
- **Settings** (gear): auto-enhance, the switches in three groups (what the plugin may read, what
  it may do, what it may keep and fetch), what is stored, and **Delete everything**. Under each
  switch, **Risk and when to use it** opens what can go wrong, what it does and when it is worth
  turning on. See [Privacy & permissions](privacy.md).
- **Auto-enhance** works out of sight, so the status bar item says what it did with the last prompt
  Orca sent: hover it for the line (rewritten and with which model, your text added, or left
  unchanged and why), and after a prompt AI mode left unchanged (not one sent as typed because it
  may begin with a command) the item is marked as a warning until the next one auto-enhance
  enhances. See [Did it do anything?](auto-enhance.md#did-it-do-anything).

### Switches that read or do more (all off until you turn them on)

![The Settings section: the switches in groups, with Read other agents' sessions on, set to 2 agents and 120 lines](assets/guide/9-other-agents-settings.png)

- **Read other agents' sessions** (Max level): the other agents in the workspace and the last lines of
  their terminals. Under the switch, pick **Agents read** (1 to 8, 4 by default) and **Lines per
  agent** (10 to 300, 80 by default); they do nothing while the switch is off.
- **Watch what agents do** (Deep and Max): the tools agents run and their targets, never the output.
- **Read personal skills**: the skills, commands and subagents you keep in your home folder
  (`~/.claude`, `~/.agents`, `~/.codex`, `~/.gemini`) join the
  [Skills & commands](#skills-and-commands) list, marked **personal**. Their files are read on this
  machine for the names and one-line descriptions; the text of one goes to the model only when your
  prompt starts with its command. This one lives in the panel only, not in Orca's Settings.
- **Notice files you save** (Deep and Max): the paths of files you save in Orca's editor.
- **Start new agents** and **Open files in Orca**: buttons under the result and in the context list.
  A new agent starts with a prompt of 4,096 characters at most; with a longer one the panel says so
  and nothing is started: start the agent first, then send the prompt to it.
- **Send right after enhancing**: one press from request to agent, with no read in between (see
  [In one go](#in-one-go-enhance-and-send-without-reading)). This one lives in the panel only, not
  in Orca's Settings.

![Turning on Watch what agents do: what it does, what can go wrong and when to turn it on, then I understand, turn it on or Cancel](assets/guide/10-confirm-dialog.png)

The switches that send more of your work to the model, or start programs, first show everything they
allow, beginning with what can go wrong, and ask you to confirm. In a narrow sidebar the text
scrolls: while more of it is below, **More below** under it says so. Turned on in Orca's Settings
alone, they stay off until you confirm in the panel. Turning one off, in the panel or in Orca's Settings, withdraws the confirmation: it asks
again the next time.

![A result with the open buttons in the context list and Or start a new agent](assets/guide/11-new-agent.png)
- **Feedback** (gear): something broken, confusing, or a prompt that came out wrong? [Open an issue
  on GitHub](https://github.com/cattfan/orca-enhance-prompt/issues/new).
- Now and then a short note under the result asks for your ideas: first after your fifth enhanced
  prompt, then at most once in three days. **Send feedback** opens the same issue page, × closes the
  note for now, and it goes away by itself with your next prompt. **Don't ask again** turns the
  notes off; the switch **Ask for feedback now and then**, under Feedback in the gear section,
  turns them back on. Nothing is sent or counted anywhere but in the panel on this machine.

## 8. What's new

Click the version next to the title for **What's new** in this version and the full **changelog**.
After an update, What's new opens once by itself.

The pictures in this guide are drawn from the panel itself with sample data: start the web panel's
dev server (`npm run web:dev`) and run `node scripts/make-listing.mjs`.
