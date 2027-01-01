# Troubleshooting & FAQ

## I can't find the panel

- Press `Ctrl+L` (`⌘L` on macOS) to open the right sidebar, then click the **lightbulb** tab.
- Make sure the plugin is enabled under **Settings → Plugins → Enhance Prompt**.

## Where do I update it?

It depends on how you installed it.

- **From the catalog** (Settings → Plugins, or **Open in Orca**): Orca updates it by itself while its setting **Update plugins automatically** is on. A new version installs about 12 hours after Orca first sees it in the catalog; Orca looks at startup and every 6 hours. To have it sooner, open **Settings → Plugins → Enhance Prompt** and click **Update**.
- **From the GitHub link** (`orca plugin install cattfan/orca-enhance-prompt`, or the repository's address): Orca never updates it by itself. Run the command below, or install the same link again: both move it to the newest release.

```bash
orca plugin update cattfan.enhance-prompt
# If it prints an --approve command, run that command to confirm.
```

An update that asks for nothing new keeps your approval. One that adds commands or settings waits for you: Orca shows **Update needs review**, and the command above prints what it asks for instead of installing. Open the plugin and approve it.

## It asks which folder the project is in

Orca tells a plugin the open workspace's name and branch, not its folder. When several of your projects share both (every project's first checkout is "main" on "main"), that is not enough to tell them apart.

- The plugin knows the folder as soon as an agent has run in one of that workspace's terminals: Orca reports which workspace an agent's terminal is in, and the plugin remembers it.
- Until then it asks once. Pick the project in the list (each entry is the project's name and its folder); the answer is kept for that workspace's terminals.
- When Orca's list of workspaces is cut short, or does not hold the workspace Orca names as the one in focus, the plugin does not look for the project by its name: another "main" could be taken for it. Until an agent has run in one of the workspace's terminals, a run there gets Basic context and says **Could not tell which folder the workspace is in; project files skipped.**, and no rule kept for one project is followed.
- A project is called by its repository's name in Orca. Where Orca gives a workspace no such name, the workspace's own name is used only while no other workspace is called the same; when one is, or when Orca's list of workspaces cannot be read, the project has no name: no rule kept for one project is followed, History cannot be narrowed to that project, and the **Rules** tab says so. Picking a folder does not change that; rules for every project are followed as always.
- Before 2.6.4 it kept asking, also in a project you had already picked: update the plugin.

## The status bar menu has no entry for Enhance Prompt

Orca's status bar right-click menu lists only Orca's own items. Use **Status bar item** in [Settings](settings.md#status-bar), or the command **Enhance Prompt: Show / hide status bar item**.

## "No model yet" or "No API key yet"

Open the **Models** tab and add a model: click a CLI under **Use your subscription**, or **Add model** with an API key. See [Models](models.md).

## A subscription CLI fails

- Run it once in a terminal (`claude`, `codex`, `gemini`) and sign in. An error ending in "run it once in a terminal to sign in" means exactly that.
- "was not found": Orca can't see the CLI on its `PATH`. Edit the model and set the full path in **Command** (for example `~/.local/bin/claude`).
- A quota or rate-limit error comes from your plan. With [fallback](models.md#fallback), the next model answers.

## "… did not answer within … s"

The model took longer than the run could wait. A run in the panel may take up to 5 minutes in all (it is not held to the 2 minutes Orca gives one request: the panel keeps asking until the prompt is there, and **Cancel** stops it at any time). A model with another one after it gets **Timeout per model** (60 s by default, in [Settings](settings.md#models)) so the next still has time, and the last one to try gets what is left.

- Press **Try again**: a model that usually answers in half a minute can be slow for one run.
- Pick a lower context level (the Max level sends the most), or a faster model for this prompt.
- With several models, raise **Timeout per model** if the first one is cut too early.

## "… reached its limit of … tokens before it finished"

The answer stopped at the model's **Max tokens**. Models that think before they answer use part of that limit for thinking. Open the model in the **Models** tab (⋮ → **Edit**) and raise **Max tokens**; models added before 2.5.4 were created with 2,000, new ones get 8,000.

## "The API base URL must use https"

The address of an API model is plain `http` and points outside this machine and your own network.
A server on your network (Ollama or LM Studio on a home server, `http://192.168.1.50:11434/v1`) is
allowed, also by a name without a dot or under `.local`, `.lan`, `.home.arpa`, `.internal` or
`.ts.net`. A name of your own under a public domain is not told apart from a server on the internet:
use its address, or https. See [Models](models.md).

## The model list is empty or old

- API presets need a key before they can list models: paste it in the form, or save it and reopen.
- Click **Refresh model list** (↻). Lists are cached for a day.
- **Claude Code** lists what its own `/model` menu shows for your account. If the list cannot be read, only the short names `opus`, `sonnet`, `haiku` and `fable` may be offered: run `claude` once in a terminal to check that it starts, then refresh.
- With **Fetch model lists online** off, Claude Code shows the models its program file names, or only the short names where it names none (installed through npm on Windows), Codex shows the list shipped with the installed Codex, which can be older than what your account offers, and Gemini CLI shows the known models. A Codex that does not know `codex debug models --bundled` shows only **CLI default** and the model in your `config.toml`: update Codex, or turn the switch on.
- You can always pick **Other (type the id)…**.

## The prompt names the wrong files

- Use **Deep** or **Max** and write the names you know, such as `` `LoginForm` `` or `src/auth/`.
- Untick unrelated items in the context list (**Options**) and enhance again.
- For a remote (SSH or WSL) workspace, project files are not readable; see [Remote workspaces](context-levels.md#remote-workspaces).

## Sending puts each line in a separate message

Your agent's terminal doesn't support bracketed paste. Set **How to send multi-line prompts** to **Single line** in [Settings](settings.md#sending).

## The shortcut leaves my text alone

`Ctrl+Shift+L` (`⌘⇧L` on macOS) in an agent's input changes the text only when it is sure of what it sees. A notification, and the status bar item's tooltip, say what was in the way:

| It says | What to do |
| --- | --- |
| No agent's input was found in the terminal on screen | The shortcut knows Claude Code, Codex, Antigravity CLI, OpenCode and OMP, at their prompt and not in a menu or a question. For another agent, use the panel. |
| Could not tell which terminal is on screen | Click into the agent's terminal and press it again. This also comes when the computer is so busy that Orca's own command line does not answer in time. |
| The agent's input does not show all of its text | It holds a folded paste, an image, or more lines than fit. Enhance that one in the panel. |
| Your text begins with a command, and what follows is too short to be a request | A command with an argument (`/model opus`) has nothing to rewrite. Write what you want in three words or more after it. |
| The text in the agent's input changed meanwhile | You typed on, or sent it, before the enhanced prompt was ready. The prompt is in **History**. |
| Orca could not say whether the agent is waiting for an answer | Go to the agent's workspace, look at the agent, and press it again. |
| The agent's input could not be emptied / did not take the new text | The agent was busy or its keys are set up differently. The prompt is in **History**; when the input was emptied already, your own text is typed back. If your text is not there, empty the input and press the shortcut: it brings your text back. |
| The new text was typed, but the agent's input is empty now | Most likely you pressed Enter at once and the agent has the prompt: look at the agent. If it has not, press the shortcut in the empty input: it brings your own text back. |
| The agent's input was emptied or changed before all of the new text was in it | A long prompt goes into Codex part by part, and you pressed Enter or typed before it was complete. The rest was not typed. If you pressed Enter, the agent has only a part of the prompt: stop it, and send the whole prompt from **History**. To get your own text back, press the shortcut in the empty input. |

Nothing happens at all? Orca or another plugin may use the same keys: pick others in Orca's shortcut settings, under **Plugins**, or run **Enhance Prompt: Enhance the text in the agent's input** from the command palette.

## Auto-enhance does nothing

- It only changes prompts Orca sends (launch, task, orchestration). Prompts you type are never hooked.
- AI mode with no enabled API model changes nothing. The status bar item is then marked as a warning, and its tooltip says **Auto-enhance (AI) is on, but has no API model to use: add one in the Models tab, or use Rules.**
- In AI mode, the hook model must answer within 2 seconds, and CLI models are skipped. The status bar item's tooltip and the panel's **Settings** section (under the mode) say what happened to the last prompt and why, and the item is marked as a warning after a prompt left unchanged; the same is in `orca plugin logs cattfan.enhance-prompt`.
- A prompt you started an agent with from the panel is left alone on purpose: it is enhanced already.

## "API keys cannot be saved on this machine"

Orca keeps a plugin's keys in the system's key store, and found none here (some Linux setups have none). The Models tab says so, and saving a model with a key answers "Orca could not store the API key". Put the key in an environment variable instead (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`…, with **Use API keys from environment variables** on), or use a subscription CLI, which needs no key.

## "This prompt is too long to start an agent with"

Orca takes at most 4,096 characters as the prompt a new agent starts with, so **Or start a new agent** refuses a longer one and starts nothing. Start the agent yourself, pick its terminal in **Send to** and press **Send**: a sent prompt goes in pieces and may be longer.

## Send says the agent "is waiting for an answer from you"

The agent in that terminal asked you something (a permission, a question), and whatever is typed now could be taken as the answer. Answer it in the terminal first, or press **Type it without Enter** in the note: the prompt is put in its input and you press Enter when it is ready.

The terminal menu shows such an agent as **needs you**. Orca reports it in one of two states, "blocked" or "waiting", and the panel treats both this way: Claude Code and Codex report a permission request or a question as "waiting". If an agent of another kind reports "waiting" while it only sits at its prompt, the note comes on every send to it, since nothing Orca gives tells the two apart: press **Type it without Enter**, then Enter in the terminal.

## Send says "Typed into …, without Enter" although Enter is on

Orca could not say what the agent in that terminal is doing: its list of agents could not be read, or the terminal is neither one of the listed agents nor a terminal of the workspace in focus. An agent that is asking something would take Enter as its answer, so the prompt is put in its input and the Enter is left to you: look at the terminal, then press Enter there.

## "Not sent by itself"

With **Send right after enhancing** on, a prompt goes to the agent unread, so the panel sends it only when nothing is in doubt, and says which doubt it was otherwise. The enhanced prompt is in the box either way: read it and press **Send** (or **Copy**, when the agent is in Orca's chat view).

| The note says | What it means |
| --- | --- |
| Orca could not tell which project this is | Several projects share this workspace's name and branch, and Orca had not yet said which one this is. Pick its folder when the panel asks; once an agent of the project has reported in, it is known. |
| The project in focus changed while it ran | You opened another project before the prompt was ready. It waits in the project it was written in. |
| No terminal was picked when you started | There was none to send to when the run began; one that opened or was picked meanwhile does not count. Copy the prompt, or pick a terminal and press **Send**. |
| The terminal picked when you started is closed or no longer the one picked | The prompt was written for that terminal, so it is not sent to another one. |
| … is a plain terminal, not an agent | A shell would run the prompt's first line as a command. |
| … is still working / is waiting for an answer from you | A working agent can ask for an answer at any moment, and what is typed then could be taken as that answer. |
| Orca does not say whether … is idle | The agent has not reported a state yet. |
| The text changed while it ran | You edited the request or the result meanwhile, so the result is no longer the one for the box. |
| Orca does not let plugins type into its chat | The agent runs in Orca's chat view and no terminal is picked: the workspace has none, or only terminals that run no agent, which are not picked by themselves beside an agent in the chat view. Press **Copy** and paste the prompt into the chat. |

## Save as a file does nothing

Orca shows its save dialog only right after a press in the panel, and only in the desktop app. If the dialog does not open, the panel says "The file could not be saved"; press the button again. A dialog you close without saving leaves no note.

## The status bar's tooltip is in English

With the panel's language on **Auto**, the tooltip follows Orca's language once the panel has opened (the panel tells the plugin which language Orca runs in). Open the panel once, or pick a language in the menu at its top.

## Where are the logs?

```bash
orca plugin logs cattfan.enhance-prompt
```
