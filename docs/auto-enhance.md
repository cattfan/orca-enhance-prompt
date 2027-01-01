# Auto-enhance

Auto-enhance rewrites the prompts **Orca itself** sends to agents, before they reach the agent: launch prompts, task and issue prompts, orchestration dispatches, and `orca terminal send` to an agent.

> [!IMPORTANT]
> A prompt you type yourself into an agent is never changed on its own: Orca does not tell plugins about it. To enhance one, press [the shortcut](user-guide.md#in-the-agents-own-input-one-shortcut) before you send it, or use the panel.

## Modes

| Mode | What happens |
| --- | --- |
| **Off** (default) | Prompts go through unchanged. |
| **Rules** | Your text is appended to every prompt that is not only a command, instantly. Good for standing rules such as "run the tests and summarize what you changed". |
| **AI** | The prompt is rewritten by your **Auto-enhance hook model**, with the cached project context of the project the agent is in. |

In AI mode a command at the start of a prompt stays in front as it was written, and only the text after it is rewritten. Which first word is a command is told by the project's own list of commands, skills and subagents, which auto-enhance has while **Read project files** and **Auto-enhance: use cached project context** are on. With either switch off, or for a project that cannot be read, there is no list: then only a command under a namespace (`/speckit.plan …`, `/opsx:apply …`, a `/plugin:command`) counts. A prompt whose first word has the shape of a command and is not one of these (`/tasks returns 500 …`, `$HOME is not expanded …`, `/review …`, a command of your own such as `/graphify …`) is sent as you typed it, with no model asked: it may be a command auto-enhance cannot know (your own, the agent's built-in one, one of a project it has not read), and a rewrite would have lost it before anyone read it. The panel's Settings section says so. Skills and commands from your home folder (**Read personal skills**) are not in the list auto-enhance asks. A prompt that is only a command (`/compact`) is sent as it is in both modes: no model is asked, Rules mode appends nothing to it, and the panel's Settings section notes nothing for it (see [Did it do anything?](#did-it-do-anything)).

Switch modes in any of these places:

- The panel's **Settings** section (gear icon): **Auto-enhance** (Off, Rules or AI).
- The command palette: **Enhance Prompt: Auto-enhance off / with rules / with AI**, or **Cycle auto-enhance**.
- **Settings → Plugins → Enhance Prompt → Auto-enhance**.

The status bar item reads **Enhance: On** while auto-enhance is on (with rules or with AI) and **Enhance: Off** otherwise. It is bright while on and dimmed while off, and its tooltip says which of the two is on. With AI on and no enabled API model to ask, it is marked as a warning instead, and its tooltip and the answer of the command that set the mode say **Auto-enhance (AI) is on, but has no API model to use: add one in the Models tab, or use Rules.** It is marked as a warning as well after a prompt auto-enhance left unchanged (see [Did it do anything?](#did-it-do-anything)).

## Which project's rules and context

A prompt Orca sends gets the rules and the project context of **the project its agent is in**, not
of the one you happen to be looking at. The plugin knows a terminal's project from what Orca said
about that agent. For a terminal it knows nothing about, and that is not one of the focused
workspace's own, it uses no project's rules and no project context: only your rules for every
project.

A prompt you started an agent with from the panel (**Or start a new agent**) is enhanced already,
so auto-enhance lets it through as it is.

## Did it do anything?

Auto-enhance works out of sight, so the panel's **Settings** section says, under the mode, what it
did with the last prompt: rewritten (and with which model), your text added, or left unchanged and
why (no enabled API model, the model was too slow, an empty answer). With the panel open, a prompt
left unchanged also shows as a note.

With the panel closed, the status bar item says it: while auto-enhance is on, its tooltip carries
the same line, with the time (**Last prompt (14:32): left unchanged for claude. llama-3.3-70b-versatile
did not answer within 2 s.**), and after a prompt AI mode left unchanged the item is marked as a
warning until the next prompt auto-enhance enhances, or until you switch to Rules. A prompt it lets
through on purpose (one too short, one that is only a command, one you started an agent with from
the panel) changes neither; one sent as you typed it because it may begin with a command is named
in the tooltip and is no warning.

## The 2-second limit

Orca waits at most 2 seconds for a plugin before sending the prompt anyway. In AI mode:

- Use a fast API model as the **Auto-enhance hook model**. Its menu is in the panel's Settings section, shown when the mode is AI and two or more API models are enabled; a single enabled API model is used without a menu, and there is none while the models come from environment variables. Subscription CLIs are skipped because they take longer than that to start.
- Project context comes from a cache, so there is no extra wait: the plugin keeps it warm for the focused workspace, and reads another project the first time a prompt goes to it (that first prompt goes with the workspace's name alone). One kind of first prompt does wait: one whose first word looks like a command that only the project's list can tell (`/shipit …`, `/tdd …`) waits for the read, 0.6 seconds at most; read in time and in the list, the command stays in front and the project's context goes with it, otherwise the prompt is sent unchanged. Turn this off with **Auto-enhance: use cached project context**.
- If the model doesn't answer in time, or fails, the original prompt is sent unchanged; the reason is in the status bar item's tooltip, in the panel's Settings section and in `orca plugin logs cattfan.enhance-prompt`.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| Auto-enhance | Off | Off, Rules, or AI |
| Auto-enhance: text to append | "Before you finish: keep changes minimal…" | The text Rules mode appends |
| Auto-enhance: minimum prompt length | 8 | Shorter prompts are left alone |
| Auto-enhance: use cached project context | On | AI mode adds rules and stack context |

Prompts rewritten in AI mode are saved in **History** and marked **auto**.
