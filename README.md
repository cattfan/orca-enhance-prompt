<h1 align="center">
  <img src="assets/icon.png" alt="Enhance Prompt" width="64" valign="middle" /> Enhance Prompt
</h1>

<p align="center">
  <a href="https://github.com/cattfan/orca-enhance-prompt/releases"><img src="https://img.shields.io/github/v/release/cattfan/orca-enhance-prompt?style=flat&amp;label=release&amp;color=08C" alt="Latest release" /></a>
  <a href="https://orca.dev/plugins/cattfan/orca-enhance-prompt"><img src="https://img.shields.io/badge/Orca-plugin-4493F8?style=flat" alt="Orca plugin" /></a>
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="License: MIT" />
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-4493F8?style=flat-square" alt="Supported platforms: macOS, Windows, and Linux" />
</p>

<p align="center">
  <sub><a href="docs/readme/README.vi.md">Tiếng Việt</a> · <a href="docs/readme/README.zh-CN.md">中文</a></sub>
</p>

<p align="center">
  <strong>Rough idea in, project-aware prompt out.</strong><br/>
  An <a href="https://github.com/stablyai/orca">Orca</a> plugin that rewrites what you want into a clear prompt grounded in your repo's real files, rules and commands, then sends it straight to Claude Code, Codex, or any agent terminal.
</p>

<h3 align="center"><a href="#install"><ins>Install Enhance Prompt</ins></a></h3>

<p align="center"><a href="https://orca.dev/plugins/cattfan.enhance-prompt?catalog=community"><img src="https://img.shields.io/badge/Open%20in%20Orca-community%20catalog-4493F8?style=for-the-badge" alt="Open in Orca" /></a></p>

<p align="center"><sub>Something not right, or an idea? <a href="#feedback--contributing">Tell us</a>: every report shapes the next release.</sub></p>

<p align="center">
  <img src="assets/cover.jpg" alt="The Enhance Prompt panel turning “login page is broken on mobile” into a structured bug-fix prompt that names the files and the test command" width="960" />
</p>

## Features

<table>
<tr>
<td width="50%" valign="middle">

### Enhance and Send

Write what you want in a sentence. Enhance rewrites it into a prompt with a goal, requirements and a clear "done when", then sends it to the agent terminal you pick, without pressing Enter until you say so.

[Docs →](docs/getting-started.md)

</td>
<td width="50%">
  <a href="docs/getting-started.md"><img src="docs/assets/readme-features/enhance-and-send.jpg" alt="A one-line request and the enhanced prompt it became, with the terminal to send it to" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Grounded in Your Repo

Five context levels, from the prompt alone to your agent rules, stack, git changes and the code that matches the request: the functions it is about, an outline of the rest of the file, its tests. See every item that was sent, and untick what you don't want.

[Docs →](docs/context-levels.md)

</td>
<td width="50%">
  <a href="docs/context-levels.md"><img src="docs/assets/readme-features/project-context.jpg" alt="The options: style, context level, output language and structure, then every item of context sent, from the workspace and AGENTS.md to git changes and two relevant files" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Use Your Subscription

Claude Code, Codex, Gemini CLI, Antigravity CLI and OMP are detected on your machine and added in one click; the other agents Orca starts are found and set up as a Custom CLI. Enhance runs them one-shot on the plan you already pay for. No API key.

[Docs →](docs/models.md#subscription-clis)

</td>
<td width="50%">
  <a href="docs/models.md#subscription-clis"><img src="docs/assets/readme-features/subscription.jpg" alt="The Models tab: Claude Code on your subscription, an OpenAI key, and Codex found on this machine, to add without an API key" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### Any Model, With Fallback

Add OpenAI, Anthropic, OpenRouter, Gemini, Groq, DeepSeek, Mistral, Ollama, LM Studio or any OpenAI-compatible endpoint. Model lists stay current on their own. When one model fails, the next one answers.

[Docs →](docs/models.md)

</td>
<td width="50%">
  <a href="docs/models.md"><img src="docs/assets/readme-features/models-fallback.jpg" alt="A result in the dark theme that fell back to the next model after the first one failed" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### English, Tiếng Việt, 中文, 繁體中文, Español

The panel follows Orca's language or your pick. The enhanced prompt can be written in the language of your request, or in English, Vietnamese or Chinese, per prompt.

[Docs →](docs/settings.md#language)

</td>
<td width="50%">
  <a href="docs/settings.md#language"><img src="docs/assets/readme-features/languages.jpg" alt="The panel in Vietnamese next to the history tab in Chinese" width="100%" /></a>
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### History

Every enhanced prompt is kept with its style and model. Search it, open it again, or copy it.

[Docs →](docs/getting-started.md#5-reuse-from-history)

</td>
<td width="50%">
  <a href="docs/getting-started.md#5-reuse-from-history"><img src="docs/assets/readme-features/history.jpg" alt="The History tab with five past prompts" width="100%" /></a>
</td>
</tr>
</table>

**Also in the box:**

- **[One shortcut in the agent's own input](docs/user-guide.md#in-the-agents-own-input-one-shortcut)**: type in Claude Code, Codex, Antigravity, OpenCode or OMP as usual and press `Ctrl+Shift+L` (`⌘⇧L`): the enhanced prompt takes the place of your text, for you to read and send. A second press brings your own text back.
- **[Files and screenshots](docs/user-guide.md#2-attach-files-and-screenshots)**: paste a screenshot, drop files or attach them; models that read images see them, text files join the context (a long one as its beginning and its end), and the prompt lists every path for the agent.
- **[Your rules and prompt structures](docs/rules-and-fixes.md)**: rules for the project you are in, and the headings you want prompts written under (the built-in ones can be edited).
- **[Skills and commands](docs/user-guide.md#skills-and-commands)**: the slash commands, skills and subagents of your project in one list, or type `/`; the one you pick stays in front of the enhanced prompt. Quick modes under the box set the style in one press.
- **[What's new](docs/user-guide.md#8-whats-new)**: click the version in the panel for this version's notes and the full changelog.
- **[Auto-enhance](docs/auto-enhance.md)**: rewrite the prompts Orca itself sends to agents (launch, task and orchestration prompts), with your rules or a fast model.
- **[Agent-aware prompts](docs/context-levels.md#agent-aware-prompts)**: shaped for Claude Code, Codex, Gemini CLI or Aider when you pick the target terminal.
- **[Nine styles](docs/getting-started.md#styles)**: Balanced, Concise, Detailed spec, Bug fix, New feature, Refactor, Code review, Plan first, or only your own instructions.
- **[See the context](docs/context-levels.md#see-what-is-sent)**: the options list what would be sent before any model is called.
- **[In one go](docs/user-guide.md#in-one-go-enhance-and-send-without-reading)**: for small requests, one press enhances the prompt and sends it to the agent. Off until you turn it on, and it holds a prompt back whenever the terminal, the project or the agent's state is in doubt.
- **[Keep a prompt](docs/user-guide.md#1-write-enhance-send)**: save an enhanced prompt, or the history you see, as a Markdown file.
- **[Safe by default](docs/privacy.md)**: `.env` files, keys and credentials are never read; prompts go only to the models you set up.

---

## Supported Models

Works with **your subscription CLI** or **any API key**.

<p>
  <kbd>Claude Code (Pro / Max)</kbd> &nbsp;
  <kbd>Codex CLI (ChatGPT)</kbd> &nbsp;
  <kbd>Gemini CLI (Google)</kbd> &nbsp;
  <kbd>OpenAI</kbd> &nbsp;
  <kbd>Anthropic</kbd> &nbsp;
  <kbd>OpenRouter</kbd> &nbsp;
  <kbd>Google Gemini</kbd> &nbsp;
  <kbd>Groq</kbd> &nbsp;
  <kbd>DeepSeek</kbd> &nbsp;
  <kbd>Mistral</kbd> &nbsp;
  <kbd>Ollama</kbd> &nbsp;
  <kbd>LM Studio</kbd> &nbsp;
  <kbd>+ any OpenAI-compatible endpoint or stdin CLI</kbd>
</p>

---

## Install

### From Orca

**[Open in Orca](https://orca.dev/plugins/cattfan.enhance-prompt?catalog=community)** takes you straight to the plugin's page in Orca. Or by hand:

1. Open **Settings → Plugins**. Once, add the community catalog with **Add marketplace**: URL `https://github.com/stablyai/orca-community-plugins.git`, ref `main`. Turn on the setting that allows full-access plugins.
2. Search for **Enhance Prompt** and click **Install**.
3. Review what it asks for and approve it.
4. Open the right sidebar with `Ctrl+L` (`⌘L` on macOS) and click the **lightbulb** tab. Clicking **Enhance** in the status bar does the same.

### From the CLI

```bash
orca plugin install cattfan/orca-enhance-prompt
# Update later
orca plugin update cattfan.enhance-prompt
```

Installed this way, the plugin comes straight from this repository and Orca does not update it by itself: run the update command when a new version is out. Installed from Orca's catalog, it updates by itself. See [Where do I update it?](docs/troubleshooting.md#where-do-i-update-it)

Then follow **[Your first enhanced prompt](docs/getting-started.md)**.

> [!NOTE]
> Requires Orca 1.4.248 or later.

---

## Docs

| Page | What's in it |
| --- | --- |
| [User guide](docs/user-guide.md) | Every feature with pictures: enhance and send, skills and commands, quick modes, files and screenshots, progress, options, rules, models, history, what's new |
| [Your first enhanced prompt](docs/getting-started.md) | Open the panel, add a model, enhance, send |
| [Context levels](docs/context-levels.md) | What each level reads and how to control it |
| [Models](docs/models.md) | Subscription CLIs, API keys, live model lists, fallback |
| [Rules and prompt structures](docs/rules-and-fixes.md) | Your rules, prompt headings (editable), how prompts are written |
| [Auto-enhance](docs/auto-enhance.md) | Rewriting prompts Orca sends to agents |
| [Settings](docs/settings.md) | Every option, with defaults |
| [Privacy & permissions](docs/privacy.md) | What runs, what is read, where it goes |
| [Troubleshooting & FAQ](docs/troubleshooting.md) | Common problems and fixes |

---

## Feedback &amp; contributing

The plugin collects nothing about how you use it, so what you tell us is how it gets better. Every report is read.

- **A prompt came out wrong:** [report it](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=1-prompt-came-out-wrong.yml) with what you typed and what came out. These help the most.
- **Something broken, slow or confusing:** [open a bug report](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=2-something-is-broken.yml).
- **An idea or a wish**, small ones too: [share it](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=3-idea.yml).
- **Translations:** the panel speaks English, Tiếng Việt, 中文, 繁體中文 (thanks to [@TW199501](https://github.com/TW199501)) and Español (thanks to [@YuniorGlez](https://github.com/YuniorGlez)). Better wording or a new language: see [CONTRIBUTING.md](CONTRIBUTING.md).
- **In the panel:** gear icon → Feedback, or the button under What's new after each update.
- **Changelog:** [CHANGELOG.md](CHANGELOG.md) and [releases](https://github.com/cattfan/orca-enhance-prompt/releases).
- **Privacy:** no tracking or analytics. See [Privacy &amp; permissions](docs/privacy.md).
- **Show support:** [Star](https://github.com/cattfan/orca-enhance-prompt) this repo.

---

## Developing

```bash
npm install          # TypeScript and Node types, for type checking only
orca plugin types .  # writes .orca/types
npx tsc -p .
orca plugin test .
orca plugin check .
orca plugin dev watch . --check
```

**Live UI preview:** `npm run web:install` once, then `npm run web:dev` opens the panel at http://localhost:5174 on sample data and redraws on every save. Add `?lang=vi&theme=dark&width=360` for the language, the theme and a sidebar's width, `?tab=models` for a section, `?demo=<prompt>` to type a prompt and run it. To see the real panel in Orca instead, run `orca plugin dev watch .`: the development folder is loaded as a second plugin, `local.enhance-prompt`, next to the installed one and with its own empty storage (none of your models, rules or history).

The panel is built from `web/` into `src/web-dist` (`npm run web:build`); the worker has no build step. `node scripts/make-listing.mjs` regenerates the listing pictures from the web panel's sample data (with `npm run web:dev` running). Releases follow [AGENTS.md](AGENTS.md).

## License

Enhance Prompt is free and open source under the [MIT License](LICENSE). Not affiliated with Orca, Anthropic, OpenAI or Google.
