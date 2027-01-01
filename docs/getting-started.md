# Your first enhanced prompt

From a fresh install to a prompt in your agent's terminal in about two minutes.

## 1. Open the panel

Enhance Prompt lives in Orca's **right sidebar**.

- Press `Ctrl+L` (`⌘L` on macOS), or click **Enhance** in the status bar.
- Click the **lightbulb** tab.

If you don't see the lightbulb, check that the plugin is enabled under **Settings → Plugins → Enhance Prompt**.

The icons at the top right of the panel switch between **Enhance** (sparkles), **History** (book), **Models** (robot), **Rules** (scroll) and **Settings** (gear: auto-enhance, access switches, stored data and feedback). The language menu sits just left of them, and the version next to the title opens **What's new**. Hover an icon to see its name.

## 2. Add a model

**You already use Claude Code, Codex, Gemini CLI, Antigravity CLI or OMP?** Then the panel's first screen has what you need: under the prompt box, **No model yet** comes with a button for the CLI found on your machine, such as **Use Claude Code**. One press, and it runs on the subscription you already have. No API key needed.

For anything else, open the **Models** tab:

- **Another CLI?** Each one found is listed under **Use your subscription, no API key** at the bottom of the tab. Click **Add**, then the test button (plug) on its card. See [Subscription CLIs](models.md#subscription-clis).
- **You have an API key?** Click **Add model**, pick a preset (OpenAI, Anthropic, OpenRouter, Groq…), pick the model from the list, paste the key, and **Save**. The key is stored encrypted by Orca.

Add a second model to get [fallback](models.md#fallback): when the first one fails, the next one answers.

## 3. Enhance

In the **Enhance** tab, describe what you want, as roughly as you like:

```text
login page is broken on mobile
```

The prompt box and its tools sit in one card: under the text, the model menu, the **Skills & commands** button (a slash in a square) and the **Options** button (sliders) on the left, the **paperclip** and the **Enhance** button (↵) on the right. Paste a screenshot or drop files on the box to attach them.

Above the card, one line names the project and the context level. Under it, a row of quick modes picks a style in one press (**Balanced**, **Concise**, **Bug fix**, **New feature**, **Plan first**) or the **Feature spec (SDD)** structure. **Skills & commands** lists the slash commands, skills and subagents of your project; pick one, or type `/` at the start of the prompt, and it stays in front of the enhanced prompt. See [Skills and commands](user-guide.md#skills-and-commands) and [Quick modes](user-guide.md#quick-modes) in the user guide.

The model menu lists every model you can use right now, like the model menu in ChatGPT or Claude: **Auto** runs your models in order with fallback, or pick one, such as **Claude Code · Sonnet 5.6** or **Codex · GPT-6.1-Sol**. The lists come from each CLI or API and stay current; see [Model lists stay current](models.md#model-lists-stay-current).

**Options** opens the other options (hover it to see the current ones), with the list of context that will be sent below them:

- **Style**: what kind of prompt you need. See [Styles](#styles).
- **Context**: how much of your project the model sees. **Standard** is a good default; **Deep** finds the code that matches your request. See [Context levels](context-levels.md).
- **Output language**: the language of the result, or the same language as your request.
- **Structure**: headings to write the prompt under (see [Rules and prompt structures](rules-and-fixes.md)).

Press **Enter** (Shift+Enter for a new line) or click ↵. A model API takes a few seconds; a subscription CLI usually takes 5 to 15.

While it runs, a progress card shows each step as it really happens: reading the workspace, the project's rules and stack, git changes, finding relevant code, the AI file picker, the terminal, then the model writing (with its name, and the next one when it falls back). The bar shows the total percentage and each step its own; the model call reports no progress of its own, so its share is an estimate marked ≈. The square button stops it; if it fails, the card stays with the error and **Try again**.

## 4. Review and send

The result opens in the **Enhanced prompt** card. Edit it freely, then:

- Pick the agent's terminal at the bottom of the card. Agent terminals come first.
- Click **Send**. The prompt is pasted, not submitted, unless the **Enter** switch next to Send is on. Long prompts are sent in pieces of up to 4,000 characters, still as one paste.

Other actions:

- **Copy**, **Refine** (arrow up) and **Clear**: the icons at the top of the card. Refine moves the result up into the prompt box, to enhance it again with another style or level. After Refine and Clear, **Undo** in the note brings back what was there.
- **Context** (under Options): lists everything the model saw. Untick an item to leave it out next time.

> [!TIP]
> Prefer to type in the agent itself? Write your request in its input and press `Ctrl+Shift+L` (`⌘⇧L` on macOS): the enhanced prompt takes its place, and a second press brings your text back. See [In the agent's own input](user-guide.md#in-the-agents-own-input-one-shortcut).

## 5. Reuse from history

The **History** tab keeps every enhanced prompt with its style, model and time. Search it, open one in the Enhance tab with the pencil, or copy it. Prompts rewritten by [auto-enhance](auto-enhance.md) are marked **auto**.

## Styles

| Style | Shape of the prompt |
| --- | --- |
| Balanced | One clear fix or change: a few lines with what the agent could not know. A larger task: one-line goal, then Context, Requirements, Constraints and Done when, only where useful |
| Concise | A few tight sentences or bullets |
| Detailed spec | Goal, background, numbered requirements, non-goals, edge cases, acceptance criteria |
| Bug fix | Symptom, reproduction, root-cause investigation first, the cause fixed wherever it shows, regression test |
| New feature | User value, behavior, API or UI surface, tests, done when |
| Refactor | Target, motivation, behavior must not change, small steps, verification |
| Code review | What to review, focus areas, findings by severity with `file:line`, no edits |
| Plan first | Explore, write a plan with risks and questions, then wait or proceed |
| Custom only | Only your own instructions (**Options → Custom instructions**) |

Every style keeps your intent: it never adds scope you didn't ask for, and it names a file or command only when it appears in your request or the project context.

> [!TIP]
> That's the whole flow: describe → enhance → review → send. Every other page goes deeper into one of those steps.
