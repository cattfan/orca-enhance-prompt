<h1 align="center">
  <img src="../../assets/icon.png" alt="Enhance Prompt" width="64" valign="middle" /> Enhance Prompt
</h1>

<p align="center">
  <a href="https://github.com/cattfan/orca-enhance-prompt/releases"><img src="https://img.shields.io/github/v/release/cattfan/orca-enhance-prompt?style=flat&amp;label=release&amp;color=08C" alt="最新版本" /></a>
  <a href="https://orca.dev/plugins/cattfan/orca-enhance-prompt"><img src="https://img.shields.io/badge/Orca-plugin-4493F8?style=flat" alt="Orca 插件" /></a>
  <img src="https://img.shields.io/badge/license-MIT-08C?style=flat" alt="MIT 许可证" />
  <img src="https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-4493F8?style=flat-square" alt="支持 macOS、Windows 和 Linux" />
</p>

<p align="center">
  <sub><a href="../../README.md">English</a> · <a href="README.vi.md">Tiếng Việt</a></sub>
</p>

<p align="center">
  <strong>粗略的想法进去，懂项目的提示词出来。</strong><br/>
  一个 <a href="https://github.com/stablyai/orca">Orca</a> 插件：把你的需求改写成清晰的提示词，基于仓库里真实的文件、规则和命令，然后直接发送给 Claude Code、Codex 或任何 agent 终端。
</p>

<h3 align="center"><a href="#安装"><ins>安装 Enhance Prompt</ins></a></h3>

<p align="center"><sub>有不对劲的地方，或者有新想法？<a href="#反馈与问题">告诉我们</a>：每一条反馈都会影响下一个版本。</sub></p>

<p align="center">
  <img src="../../assets/cover.jpg" alt="Enhance Prompt 面板把 “login page is broken on mobile” 改写成包含文件和测试命令的修复提示词" width="960" />
</p>

## 功能

<table>
<tr>
<td width="50%" valign="middle">

### 优化并发送

用一句话描述需求。优化后得到包含目标、要求和完成标准的提示词，发送到你选择的 agent 终端；在你确认前不会自动回车。

[文档 →](../getting-started.md)

</td>
<td width="50%">
  <img src="../assets/readme-features/enhance-and-send.jpg" alt="一句话的请求和由它优化出的提示词，以及要发送到的终端" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 基于你的仓库

五个上下文级别：从仅提示词，到 agent 规则、技术栈、git 变更以及与需求匹配的代码：相关函数、文件其余部分的大纲及其测试。每一项发送内容都可查看，也可取消勾选。

[文档 →](../context-levels.md)

</td>
<td width="50%">
  <img src="../assets/readme-features/project-context.jpg" alt="选项：风格、上下文级别、输出语言和结构，以及发送的每一项上下文，从工作区和 AGENTS.md 到 git 更改和两个相关文件" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 使用你的订阅

自动发现本机的 Claude Code、Codex、Gemini CLI、Antigravity CLI 和 OMP，一键添加；Orca 能启动的其他 agent 也会被发现，可设置为 Custom CLI。直接使用你已付费的订阅，无需 API key。

[文档 →](../models.md#subscription-clis)

</td>
<td width="50%">
  <img src="../assets/readme-features/subscription.jpg" alt="模型标签页：使用你的订阅的 Claude Code、一个 OpenAI key，以及在本机找到的 Codex，无需 API key 即可添加" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 任意模型，自动回退

OpenAI、Anthropic、OpenRouter、Gemini、Groq、DeepSeek、Mistral、Ollama、LM Studio 或任何 OpenAI 兼容端点。模型列表自动保持最新；一个模型失败时，下一个接手。

[文档 →](../models.md)

</td>
<td width="50%">
  <img src="../assets/readme-features/models-fallback.jpg" alt="深色主题下的一次结果：第一个模型失败后回退到了下一个模型" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### English、Tiếng Việt、中文、繁體中文、Español

面板跟随 Orca 的语言或你的选择。优化结果可以与需求同语言，也可以按次选择英文、越南语或中文。

[文档 →](../settings.md#language)

</td>
<td width="50%">
  <img src="../assets/readme-features/languages.jpg" alt="越南语面板与中文历史标签" width="100%" />
</td>
</tr>
<tr>
<td width="50%" valign="middle">

### 历史

每条优化过的提示词都会连同风格和模型一起保存，可搜索、重新打开或复制。

[文档 →](../getting-started.md#5-reuse-from-history)

</td>
<td width="50%">
  <img src="../assets/readme-features/history.jpg" alt="历史标签页，包含五条用过的提示词" width="100%" />
</td>
</tr>
</table>

**另外还有：**

- **[在 agent 自己的输入框中用一个快捷键](../user-guide.md#in-the-agents-own-input-one-shortcut)**：照常在 Claude Code、Codex、Antigravity、OpenCode 或 OMP 中输入，然后按 `Ctrl+Shift+L`（`⌘⇧L`）：优化后的提示词会替换你的文字，由你阅读并发送。再按一次即可恢复原文。
- **[文件和截图](../user-guide.md#2-attach-files-and-screenshots)**：粘贴截图、拖放或附加文件；能看图的模型会使用图片，文本文件加入上下文（长文件只取开头和结尾），提示词会为 agent 列出每个文件路径。
- **[规则与提示词结构](../rules-and-fixes.md)**：适用于当前项目的规则，以及提示词要使用的标题（内置结构也可编辑）。
- **[技能与命令](../user-guide.md#skills-and-commands)**：在一个列表中查看项目的斜杠命令、技能和子代理，或直接输入 `/`；你选的命令会原样保留在优化后提示词的开头。输入框下方的快捷模式一键切换风格。
- **[新功能](../user-guide.md#8-whats-new)**：点击面板中的版本号，查看本版说明和完整更新日志。
- **[自动优化](../auto-enhance.md)**：改写 Orca 自己发给 agent 的提示词（启动、任务、编排），使用你的规则或快速模型。
- **[按 agent 定制](../context-levels.md#agent-aware-prompts)**：针对 Claude Code、Codex、Gemini CLI 或 Aider 调整格式。
- **[九种风格](../getting-started.md#styles)**：均衡、简洁、详细规格、修复 bug、新功能、重构、代码审查、先做计划、仅自定义指令。
- **[查看上下文](../context-levels.md#see-what-is-sent)**：在调用任何模型之前，选项中就会列出将要发送的内容。
- **[一步完成](../user-guide.md#in-one-go-enhance-and-send-without-reading)**：对小请求，按一次即可优化提示词并发送给代理。默认关闭，需你手动开启；只要终端、项目或代理状态有任何不确定，提示词就会被留下。
- **[保存提示词](../user-guide.md#1-write-enhance-send)**：把优化后的提示词，或你正在查看的历史记录，保存为 Markdown 文件。
- **[默认安全](../privacy.md)**：从不读取 `.env`、密钥和凭据文件；提示词只发送到你配置的模型。

---

## 安装

### 在 Orca 中

**[在 Orca 中打开](https://orca.dev/plugins/cattfan.enhance-prompt?catalog=community)** 会直接打开插件页面。或手动安装：

1. 打开 **Settings → Plugins**。首次使用时，用 **Add marketplace** 添加社区目录：URL `https://github.com/stablyai/orca-community-plugins.git`，ref `main`。并开启允许完全访问插件的设置。
2. 搜索 **Enhance Prompt** 并点击 **Install**。
3. 查看并批准插件请求的权限。
4. 用 `Ctrl+L`（macOS 上为 `⌘L`）打开右侧边栏，点击 **灯泡** 标签。也可以点击状态栏的 **Enhance**。

### 通过 CLI

```bash
orca plugin install cattfan/orca-enhance-prompt
# 之后更新
orca plugin update cattfan.enhance-prompt
```

这样安装的插件直接来自本仓库，Orca 不会自动更新它：有新版本时请运行更新命令。从 Orca 的目录安装的插件会自动更新。参见[在哪里更新？](../troubleshooting.md#where-do-i-update-it)

然后按照 **[第一条优化提示词](../getting-started.md)** 操作。

> [!NOTE]
> 需要 Orca 1.4.248 或更高版本。

---

## 文档

详细文档为英文：

| 页面 | 内容 |
| --- | --- |
| [User guide](../user-guide.md) | 带图片的完整使用指南：优化并发送、技能与命令、快捷模式、文件和截图、进度、选项、规则、模型、历史、新功能 |
| [Your first enhanced prompt](../getting-started.md) | 打开面板、添加模型、优化、发送 |
| [Context levels](../context-levels.md) | 每个级别读取什么，如何控制 |
| [Models](../models.md) | 订阅 CLI、API key、模型列表、回退 |
| [Rules and prompt structures](../rules-and-fixes.md) | 规则、提示词结构、提示词的写法 |
| [Auto-enhance](../auto-enhance.md) | 改写 Orca 发给 agent 的提示词 |
| [Settings](../settings.md) | 所有选项及默认值 |
| [Privacy & permissions](../privacy.md) | 运行什么、读取什么、发送到哪里 |
| [Troubleshooting & FAQ](../troubleshooting.md) | 常见问题与解决办法 |

[支持的模型](../../README.md#supported-models)列表和[插件开发](../../README.md#developing)说明（运行检查、预览面板）只在英文页面提供。

---

## 反馈与问题

插件不收集任何使用数据，所以你告诉我们的内容就是它改进的方式。每一条反馈都会被阅读。

- **提示词写得不对：**[反馈](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=1-prompt-came-out-wrong.yml)你输入的内容和得到的结果。这类反馈最有帮助。
- **出错、太慢或难以理解：**[提交 bug](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=2-something-is-broken.yml)。
- **想法或愿望**，小的也欢迎：[分享](https://github.com/cattfan/orca-enhance-prompt/issues/new?template=3-idea.yml)。
- **翻译：**面板支持英文、越南语、简体中文、繁体中文（感谢 [@TW199501](https://github.com/TW199501)）和西班牙语（感谢 [@YuniorGlez](https://github.com/YuniorGlez)）。改进措辞或添加语言：见 [CONTRIBUTING.md](../../CONTRIBUTING.md)。
- **在面板里：**齿轮图标 → 反馈，或每次更新后 What's new 下方的按钮。用中文写也可以。
- **更新日志：**[CHANGELOG.zh-CN.md](../changelog/CHANGELOG.zh-CN.md) 和[发布页](https://github.com/cattfan/orca-enhance-prompt/releases)。
- **隐私：**无追踪、无统计。参见 [Privacy & permissions](../privacy.md)。
- **支持我们：**给本仓库点个 [Star](https://github.com/cattfan/orca-enhance-prompt)。

---

## 许可证

Enhance Prompt 基于 [MIT 许可证](../../LICENSE) 免费开源。与 Orca、Anthropic、OpenAI、Google 无关联。
