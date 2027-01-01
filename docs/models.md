# Models

Enhance Prompt runs on models you choose: the subscription CLIs already signed in on your machine, any API key, or a local server. Manage them in the panel's **Models** tab.

## Subscription CLIs

If Claude Code, Codex, Gemini CLI, Antigravity CLI or OMP is installed and signed in, it appears under **Use your subscription**. Click it to add it, then click the test button (plug) on its card.

| CLI | Plan it uses | How it runs |
| --- | --- | --- |
| Claude Code | Claude Pro or Max | `claude -p` with no tools and no saved session |
| Codex CLI | ChatGPT | `codex exec` in a read-only sandbox, ephemeral |
| Gemini CLI | Your Google account | `gemini -p` |
| Antigravity CLI | Your Google account | `agy` print mode (stream-json on stdin), every tool denied for the run |
| OMP | The providers you signed in to in OMP | `omp -p` with no tools, no saved session, none of its skills, rules or context files |
| Custom CLI | Any | Your command; it must read the prompt on stdin and print the answer |

The other agents Orca can start (OpenCode, Qwen Code, Cursor CLI, GitHub Copilot CLI, Kimi Code and the rest of Orca's list) are found too, and listed with **Set up**: it opens a **Custom CLI** with the program filled in, and you give the arguments that make it read one prompt on stdin and print only the answer, with its tools off. Enhance has no built-in way to run them yet, since each is added only once it has been tried with its tools off. OpenCode is one of them: its `run` goes through a background service with its own settings, and its tools stayed on.

The prompt is passed on stdin and the CLI runs in an empty temporary folder, so it loads none of your project's rules, hooks or files on its own. The project context Enhance gathered is in the prompt.

Notes:

- A CLI takes a few seconds to start, so [auto-enhance](auto-enhance.md) skips CLI models.
- Each call counts against the CLI's own limits. Codex adds a large system prompt of its own to every call.
- If Orca can't find the CLI (common for apps started from the dock on macOS), set its full path in **Command** when you edit the model.

## API models

Click **Add model** and pick a preset:

| Preset | Endpoint | Key |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `OPENAI_API_KEY` |
| Anthropic | `https://api.anthropic.com` | `ANTHROPIC_API_KEY` |
| OpenRouter | `https://openrouter.ai/api/v1` | `OPENROUTER_API_KEY` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `GEMINI_API_KEY` |
| Groq | `https://api.groq.com/openai/v1` | `GROQ_API_KEY` |
| DeepSeek | `https://api.deepseek.com/v1` | `DEEPSEEK_API_KEY` |
| Mistral | `https://api.mistral.ai/v1` | `MISTRAL_API_KEY` |
| Ollama | `http://localhost:11434/v1` | none |
| LM Studio | `http://localhost:1234/v1` | none |
| Custom | any OpenAI-compatible or Anthropic-style endpoint | optional |

- Keys you paste are stored in Orca's encrypted secrets and never shown again. Leave the field empty and the environment variable in the table is used instead, also at an address of your own (a gateway): the form then names the variable and the host its key is sent to, before you save. Type a key for that address if it must not get that one. A saved key goes only to the address it was saved for: when you give the model another provider or address and type no key, or make it a subscription CLI, the saved one is removed, and the form says so before you save.
- Endpoints must use `https`, except plain `http` to this machine (`localhost`) or to a machine on your own network: a private address (`192.168.x.x`, `10.x.x.x`, `172.16.x.x` to `172.31.x.x`, Tailscale's `100.64.x.x` to `100.127.x.x`, IPv6 `fd…` and `fe80…`), a name without a dot (`gpu-box`), or a name under `.local`, `.lan`, `.home.arpa`, `.internal` or `.ts.net`. A server there needs no key, as one on `localhost` does. Under a plain `http` address on your network the Models tab says that what goes there crosses the network unencrypted.
- If you have no saved models, the plugin uses any of those environment variables it finds, and the Models tab says so.
- **Max tokens** is the most one answer may take: 8,000 for a model you add now. Current models think before they answer, and that thinking counts too. When an answer stops at the limit, the panel says so (and fallback moves on) instead of showing half a prompt; raise the limit for that model then.
- The plugin sends no sampling settings such as temperature: current models refuse a request that sets them.

## Model lists stay current

You don't type model ids. The **Model** field lists what each source offers today:

| Source | Where the list comes from |
| --- | --- |
| Claude Code | Every model its `/model` menu shows, each by name and version (Opus 5.6, Fable 5.2, Sonnet 5.6, Haiku 5.5, then older ones such as Opus 5.5 or Opus 4.8). Claude Code is asked for the list itself, without calling a model. Limited to your `availableModels` if you set one, with your default marked. A model saved by its short name (`haiku`, `sonnet`, `opus`) shows as the model it stands for. |
| Codex CLI | `codex debug models`: the same catalog Codex shows, which it refreshes online, with your `config.toml` model marked. |
| Gemini CLI | `gemini models list` (Gemini CLI 0.67 and later), else known models; plus the one in `~/.gemini/settings.json`. |
| Antigravity CLI, OMP | No list yet: **CLI default** runs the CLI's own default model, or type an id (`agy models` and OMP's `--model` names). |
| API presets | The provider's `GET /models` (Anthropic: `/v1/models`), newest first. |

With **Fetch model lists online** off (gear icon → Privacy) nothing is asked over the network: an API preset lists nothing, Claude Code is not started, and its list is the models its program file names (or, where that file names none, as with Claude Code installed through npm on Windows, the short names `opus`, `sonnet`, `haiku` and `fable`), Codex is asked for the list shipped with it (`codex debug models --bundled`), and Gemini CLI is not started (known models). A Codex too old to know `--bundled` is not asked the other way: its list is then **CLI default** and the model in your `config.toml`.

Lists are cached for a day. Click **Refresh model list** (↻) next to the field to fetch them now. **Other (type the id)…** takes any id that is not listed. On each card, the model menu switches models in place.

## Fallback

Models are tried from top to bottom; the number on each card (**#1**, **#2**…) is its place. With two models or more, **⋮ → Move up** or **Move down** on a card changes its place (the one at **#1** is tried first), and the card's switch makes the chain skip it. A model that is switched off is not asked at all, also when it is still the one picked in the **Model** menu of the Enhance tab, the **File picker model** or the **Auto-enhance hook model**: the run then goes as with **Auto**. Only the test button on its own card still asks it.

> [!NOTE]
> Orca's plugin UI has no drag and drop, so a card moves one place at a time, from its menu.

- **Fallback to the next model when one fails** (on by default).
- **Fall back on**:
  - **Any error**: a bad key, an unknown model, a network error, a timeout, a rate limit, a server error.
  - **Only network, timeout, rate limit, 5xx**: a configuration mistake stops the chain, so you notice it.
- Models without a key are skipped.
- After an enhance, the panel shows which model answered and which ones failed first, for example *Fell back after: OpenAI (429: rate limit)*.

The **Model** menu on the Enhance tab can pick one model for a single prompt. With fallback on, the rest of the chain still backs it up.

## Models for special jobs

With two or more models:

- **Auto-enhance hook model** (in the panel's Settings section, with the auto-enhance mode): the model [auto-enhance](auto-enhance.md) uses. It must answer in under 2 seconds, so pick a fast API model such as Groq or a small OpenAI model.
- **File picker model**: the model that picks files at the [Max context level](context-levels.md#max). With none set, the model of the run picks them, so a run with one model and fallback off asks no other model.

## Test a model

The test button (plug) on a card sends a tiny request through that model alone and reports the time, or the exact error.
