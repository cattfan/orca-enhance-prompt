# Full Project Review: Users

Whose place the review took, what real users have said, what happened on each journey, and what users need that the product does not give. Findings are in [findings.md](findings.md); the pictures and scratch files named here are under `.orca/review/`, which git ignores.

## Kinds of user

### K1 The new user
**Comes for**: A first enhanced prompt soon after installing: to see what the panel does, connect a model they already pay for, and send the result to their agent, guided by `README.md` and `docs/getting-started.md`.
**Set-up**: English, a 380 px panel, light theme, nothing set up (the preview with `fresh`, `nomodels=1` and `nokeys=1`: no model saved, no key, one subscription CLI found), every switch at its default.
**Journeys**: J01, J05, J12

### K2 The daily user
**Comes for**: Turning a rough line into a prompt grounded in the project many times a day, with the model and the context they choose, sent straight to the agent; rules, attachments and history that keep working at a narrow width.
**Set-up**: The owner's own: the panel in Vietnamese, a sidebar of 219 px, light theme, the Max context level, a model picked for each prompt in the composer, the result sent to an agent's terminal, "Send right after enhancing" on where the journey names it; two models with fallback on, three terminals, five history entries, two rules.
**Journeys**: J02, J04, J05, J07, J08, J09, J12, J13

### K3 The chat-view user
**Comes for**: The same enhanced prompt when their agent runs in Orca's chat view, which has no terminal to type into, and a clear way to get the prompt to that agent.
**Set-up**: English, a 300 px panel, light theme, two models, the agent in Orca's chat view and no terminal (the preview with `chat=1`); "Send right after enhancing" turned on during the walk.
**Journeys**: J03

### K4 The hands-off user
**Comes for**: Prompts that Orca submits (a launch prompt, a dispatched task, `orca terminal send`) improved without opening the panel, and a sign of what automatic enhancement did when something looks wrong.
**Set-up**: English, a 380 px panel opened only when needed, light theme, Claude Code and one API model set up, automatic enhancement on (Rules, then AI); guided by `docs/auto-enhance.md`.
**Journeys**: J06, J12

### K5 The careful user
**Comes for**: To see and limit what the plugin reads and what it sends: the context level, the list of what will be sent, the privacy switches, and "Delete everything"; they read `docs/privacy.md` sentence by sentence.
**Set-up**: English, a 380 px panel, light theme, Claude Code and one API model, a local model picked where the journey needs it, fallback off, privacy switches changed one at a time.
**Journeys**: J04, J11

### K6 The workflow user
**Comes for**: Prompts that respect the skills, slash commands and spec-driven workflow of their project (Spec Kit, Claude ECC, Agent Skills): a command typed first is kept, the branch's spec is read, the phase is respected. Everything they come for is in the unreleased work.
**Set-up**: English, light theme, 380 px and 219 px, a project with three slash commands, one skill, one subagent and a Spec Kit folder (the preview with `skills=1`, and `personal=1` for personal skills on); Claude Code as the target.
**Journeys**: J10

### K7 The user in another language
**Comes for**: The panel in Chinese or Spanish and, from a request written in their own language, a prompt in that language.
**Set-up**: A 300 px panel, light theme, two models, three terminals; Chinese picked in the language menu; Spanish through an Orca that runs in Spanish with the menu on "Auto" (the menu does not offer it); requests written in Chinese and in Spanish.
**Journeys**: J02, J14

## Feedback read
**Items found**: 2
**Where**: the public repository `cattfan/orca-enhance-prompt`: 0 issues (open and closed), 3 pull requests with their comments and reviews (#1 by a user, #2 and #3 the owner's own), and the thanks and reports named in `CHANGELOG.md` and the release notes (v2.8.0 credits the same pull request)

| id | source | said | status | maps to |
|----|--------|------|--------|---------|
| FB-01 | pull request #1 (a user on a Spanish workstation) | The panel should speak Spanish | answered | v2.8.0 (Español, following Orca's language) |
| FB-02 | pull request #1, the same user | The language picker should list Spanish, so that a person can choose it | open | N-07 |

## Journeys

The walks were made on the tree before the fixes, and their steps say what a user saw then. Of the 39 troubles they recorded as findings, 21 are fixed since, 4 wait for a decision and 14 (Low) are left with a reason; each finding in findings.md has its status. The journeys were not walked again after the fixes.

Nineteen walks. Each was walked in the preview with real mouse and key input in a headless browser at the width and in the language of that kind of user, and, where the preview's sample data hides what the product does, through the real worker in a scratch test. The real Orca was not driven.

### J01 as K1: The first run up to a first enhanced prompt
**Where**: the address above; pictures `walk-k1-j01-01-first-open.png`, `walk-k1-j01-02-hover-models.png`, `walk-k1-j01-03b-after-use-codex-true380.png`, `walk-k1-j01-07-model-menu-codex.png`, `walk-k1-j01-04-progress.png`, `walk-k1-j01-05-result.png`, `walk-k1-j01-08-terminal-menu.png`, `walk-k1-j01-09-sent.png`. Six of them (01, 03b, 04, 05, 09 and the Models tab of J05) are redrawn by `node .orca/review/walk-w1/walk-cdp.mjs .orca/review/walk-w1/k1-first-run.json` (RAN, from the repository root).
**Outcome**: completed with trouble

1. Reads `README.md` and `docs/getting-started.md` → learns that the panel is the lightbulb tab; that five icons sit at the top right ("Hover an icon to see its name"); that a model is added in the Models tab ("They show up under Use your subscription, no API key at the bottom of the tab. Click Add, then the test button (plug) on its card."); that the prompt box has "the model menu and the Options button (sliders) on the left, the paperclip and the Enhance button (↵) on the right"; that Enter enhances and a progress card shows each step.
2. Opens the panel → "Enhance Prompt v2.8.1", a language menu that reads "Auto", five icons; a line "storefront" and "Context: Deep"; a box "Describe what you want the agent to do..." with "Auto (fallback)" and four icons under the text; a row of six chips ("Balanced", "Concise", "Bug fix", "New feature", "Plan first", "Feature spec (SDD)"); under them a yellow card "No model yet / Found on this machine. It uses your subscription: no API key needed." with the buttons "Use Codex" and "Other models". The guide names three of the four icons, and neither the chips nor the line above the box (F-134).
3. Hovers the third icon at the top → a tooltip "Models", as the guide said.
4. Presses "Use Codex", the button in front of them (the guide's way through the Models tab is J05) → the yellow card goes; a notice at the bottom reads "Added Codex CLI (ChatGPT subscription). Use Test to check it is signed in.". Nothing on this screen is named Test, and 7 s later the notice is gone (F-145).
5. Opens the model menu under the box → "Auto (fallback)" and "Codex CLI · CLI default".
6. Types "login page is broken on mobile" and presses Enter → a card "29% Finding relevant code 1.4 s" with "✓ Reading workspace · storefront: main 100%", "✓ Reading project rules and stack · 214 files 100%", "✓ Reading git changes · 3 changed 100%", "● Finding relevant code 0%", "○ Writing the prompt 0%"; the Enter button turns into a stop square.
7. Waits about 5 s → "Enhanced prompt", "Done · 4.5 s", "616 chars · 14 lines", four icons (their tooltips: "Copy", "Save as a file", "Refine: use the enhanced prompt as the new input", "Clear"), the prompt in a box that can be edited; under it a menu "Claude Code · waiting", a switch "Enter" (off) and the button "Send".
8. Opens that menu → "Claude Code · waiting", "Codex · working", "pnpm dev".
9. Presses "Send" → "Sent to Claude Code · waiting."

**Findings**: F-134, F-145 · **Needs**: none
**Not verified**: the real Orca (the lightbulb tab, Ctrl+L, a real terminal that receives the text): `orca plugin dev` is outside the limits. A real CLI answering the first prompt: no CLI may be started here; it would take a signed-in CLI on a test account. In the preview "Use Codex", the run and the send are answered by the mock.

### J02 as K2: Enhancing and sending to an agent
**Where**: the K2 address, then with `&onestep=1`; pictures `.orca/review/shots/walk-k2-j02-00-open.png` to `walk-k2-j02-18-onestep-edit-then-ctrlenter.png` (24); runs 1 to 6, 35, 37 and 42; scratch tests "F-147 ..." and "K2 seen: once the notice is gone ...".
**Outcome**: completed with trouble

1. Opens the panel → "Enhance Prompt v2.8.1", "VI", five tab icons; a strip "storefront" and "Ngữ cảnh: Tối đa"; the box "Mô tả việc bạn muốn agent làm…" with the model picker, three icons and ↵ under it; six chips, "Cân bằng" dark. Nothing runs off the edge (`j02-00-open`).
2. Types "trang đăng nhập bị vỡ trên điện thoại" → it wraps in the box and ↵ turns dark (`j02-01-typed`).
3. Opens the model picker (it shows "Tự động") → "Tự động (dự phòng)", "Claude Code · sonnet (mới nhất) · mặc định", "Claude Code · opus (mới nhất)", "Claude Code · haiku (mới nhất)", "OpenAI · GPT-5 mini · mặc định", "OpenAI · GPT-5". The menu is wider than the panel and cut at the right (F-053) (`j02-02-modelmenu`).
4. Picks "Claude Code · sonnet (mới nhất) · mặc định" → the picker reads "Claude (" (F-052). Sonnet, opus and haiku all read "Claude (" there: this user, who picks the model for each prompt, cannot read back which one is picked without opening the menu again (`j02-03-modelpicked`).
5. Presses Enter → a card: "29%", "Tìm code liên q…", "1.4 s", then "✓ Đọc workspace · storefr…", "✓ Đọc luật và stack của d…", "● Tìm code liên quan", "○ Viết prompt" (line ends cut, F-059) (`j02-04-running`).
6. 4.5 s later → "Prompt đã cải thiện", a green "Xong · 4.5 s", "614 ký tự · 14 dòng", four icons (copy, save, move up, clear), the prompt in a box, then the "Gửi tới" picker, an "Enter" switch and "Gửi" (`j02-05-result`, `j02-06-result-full`). The model that wrote it is not named.
7. Reads the result before sending → at 219 x 760 the page is 928 px: "Gửi" is at y=883, one scroll down. The result box is 456 px high and holds 676 px: its last section, "## Xong khi", is under the box's edge, and nothing shows that the box scrolls (F-158).
8. Looks where it will go → the picker beside "Gửi" reads "Clau" (60 px wide: F-047). Opened, it lists "Claude Code · đang chờ", "Codex · đang làm", "pnpm dev" (`j02-07-targetmenu`, `j02-08-before-send`).
9. Presses "Gửi" → a notice at the bottom, "Đã gửi tới Claude Code · đang chờ." (run 3, where the preview drew it half off screen: see Set-up. After Ctrl+Enter in run 4 the same notice sits at 16 to 203 px and is readable: `j02-10a-ctrlenter-sent`). 4 s later it is gone and the panel is as it was before the press (`j02-10-sent-toast`).
10. Keyboard only: Enter, reads, Ctrl+Enter → the same notice. Changes a word of the request and presses Ctrl+Enter → the run card again, the old result still under it: a new enhance, not a send, as user-guide.md:32-34 says (`j02-10b-ctrlenter-after-edit`).
11. Adds "- Chạy thêm pnpm build." at the end of the result and presses Ctrl+Enter in the result box → "Đã gửi tới Claude Code · đang chờ."; the text that went ends with the added line (one `prompt.send` counted, `enter: false`; run 35).
12. Presses "Tinh chỉnh tiếp" (the up arrow above the result) → the result is now the text of the prompt box (638 characters; the box grows to 260 px) and the result card is gone (`j02-16-refined`).
13. With `onestep=1` → a second button next to ↵, "Cải thiện rồi gửi luôn, không đọc lại (Ctrl+Enter)" (an icon, 153 to 176 px); the model picker shrinks to "Tự" (F-052) (`j02-11-onestep-empty`).
14. Types the request and presses Ctrl+Enter → the same card as after a plain Enter, line for line (`j02-12-onestep-running` beside `j02-04-running`). Nothing on it says that the result will be typed into Claude Code unread (F-157).
15. The run ends → the result card, and the notice "Đã gửi tới Claude Code · đang chờ." (`j02-13a-onestep-sent`); one `prompt.send` counted: 614 characters, terminal t1, `enter: false` (run 37).
16. Looks again 9 s later → no notice. Result, "Clau", "Enter", "Gửi": nothing on the panel says the prompt went (`j02-14b-onestep-sent-after-notice`). A run that was held back looks the same (`j12-05b-heldback-after-notice`) (F-148).
17. Not sure it went, presses Ctrl+Enter once more → "Đã gửi tới Claude Code · đang chờ." again: the same 614 characters were typed a second time (`j02-15-onestep-twice`; test F-147: "the same prompt was typed 2 times into t1, t1") (F-147).
18. Still with `onestep=1`: presses Enter, reads the result, adds the word "nhỏ" to the request and presses Ctrl+Enter to send what was read → the run card appears above the result that was read, which stays on screen; a new prompt is written and, when it is done, typed into Claude Code: "Đã gửi tới Claude Code · đang chờ." (counted: a second `prompt.enhance`, then one `prompt.send` of 614 characters). The prompt that went is one K2 did not read (`j02-18a-running-over-old-result`, `j02-18-onestep-edit-then-ctrlenter`) (F-157).

**Findings**: F-047, F-052, F-053, F-059, F-147, F-148, F-157, F-158 · **Needs**: none
**Not verified**: what the agent's terminal holds after one send and after two (the preview has no terminal); the "Enter" switch against a real agent (only the request's `enter` field was read: J12 step 6); the dark theme.

### J02 as K7: Enhancing and sending to an agent
**Where**: Chinese: `?mock=1&fresh&lang=zh`; pictures `walk-k7-j02-01-zh-typed.png`, `walk-k7-j02-02-zh-progress.png`, `walk-k7-j02-03-zh-result.png`, `walk-k7-j02-04-zh-terminals.png`, `walk-k7-j02-05-zh-sent.png`. Spanish: `?mock=1&fresh` in an `es-ES` browser; pictures `walk-k7-j02-06-es-progress.png`, `walk-k7-j02-07-es-result.png`, `walk-k7-j02-08-es-sent.png`, redrawn by `node .orca/review/walk-w1/walk-cdp.mjs .orca/review/walk-w1/k7-es-output-menu.json` (RAN, from the repository root; 06 also by `k7-es-progress.json`).
**Outcome**: completed with trouble

1. Panel in Chinese; types "登录页面在手机上显示错乱，请修复" → the box holds it; under it "自动（回退）" and four icons; the chips read "均衡", "简洁", "修复 bug", "新功能", "先做计划", "功能规范（SDD）"; above the box "storefront" and "上下文: 深入".
2. Presses Enter → "29% 查找相关代码 1.4 s", "✓ 读取工作区 · storefront: main", "✓ 读取项目规则和技术栈 · 214 个文件", "✓ 读取 git 更改 · 3 处更改", "● 查找相关代码", "○ 编写提示词". All of it Chinese, nothing cut.
3. The result → "优化后的提示词", "完成 · 4.5 s", "616 字符 · 14 行"; under the prompt a menu "Claude Code · 等" (cut: the picker of F-047, here at 300 px), a switch "Enter", the button "发送". The button that made this prompt is named "增强" (its tooltip), the card "优化后的提示词" (F-173). The prompt in the box is English: that is the preview's sample, not the product (F-174).
4. Opens the menu → "Claude Code · 等待中", "Codex · 工作中", "pnpm dev".
5. Presses "发送" → "已发送到 Claude Code · 等待中。"
6. Panel in Spanish; types "la página de inicio de sesión se ve rota en el móvil, arréglala", presses Enter → "29% Buscando código relevante", then three lines that end in "...": "✓ Leyendo el espacio de trabajo · storefr...", "✓ Leyendo las reglas y el stack del proye...", "✓ Leyendo los cambios de git · 3 cambia...", then "● Buscando código relevante", "○ Escribiendo el prompt" (F-175).
7. The result → "Prompt mejorado", "Hecho · 4.5 s", "614 car. · 14 líneas"; the prompt in the box is Vietnamese ("Sửa bố cục trang đăng nhập..."): again the preview's sample (F-174).
8. Presses "Enviar" → "Enviado a Claude Code · esperando."

**Findings**: F-047, F-173, F-174, F-175 · **Needs**: none
**Not verified**: the text really arriving in a terminal (the real Orca); the prompt a model writes for these two requests (see J14).

### J03 as K3: Enhancing when the agent is in the chat view
**Where**: the address above, and `...&chat=1&onestep=1` for steps 8 to 10; pictures `walk-k3-j03-01-first-open.png`, `walk-k3-j03-02-progress.png`, `walk-k3-j03-03-result.png`, `walk-k3-j03-04-copied.png`, `walk-k3-j03-05-settings.png`, `walk-k3-j03-06-onestep-dialog.png`, `walk-k3-j03-07-composer-onestep.png`, `walk-k3-j03-07b-composer-onestep-typed.png`, `walk-k3-j03-08-onestep-running.png`, `walk-k3-j03-09-onestep-held.png`, `walk-k3-j03-10-ctrl-enter-copies.png`. Pictures 07b and 09 are redrawn by `node .orca/review/walk-w1/walk-cdp.mjs .orca/review/walk-w1/k3-onestep-chat.json` (RAN, from the repository root). The scratch test for steps 5, 9, 10 and 11.
**Outcome**: completed with trouble

1. Reads the guides → `docs/user-guide.md` speaks of "the terminal you picked", of Send and of Ctrl+Enter that "sends"; no page under `docs/` and no line of `README.md` has the word "chat" except in "ChatGPT" (`grep -n -i chat README.md docs/*.md`, RAN). `CHANGELOG.md:15` alone says: "When Orca's chat is the only target, **Send** becomes **Copy** (Ctrl+Enter too), because Orca does not let plugins type into the chat. **Send right after enhancing** skips the send there and shows why." (F-162)
2. Opens the panel → the name is cut to "Enh..." beside "v2.8.1" (F-058, seen here at 300 px); "storefront" and "Context: Deep"; the box, "Auto (fallback)", four icons, six chips. Nothing says where the agent is. (With a terminal it is the same: the place to send to comes with the result.)
3. Types "login page is broken on mobile" and presses Enter → the progress card, as for any user.
4. The result comes → "Enhanced prompt", "Done · 4.5 s", "616 chars · 14 lines", the four icons, the prompt; the last row reads "Orca does not let plugins type into its chat." beside one dark button, "Copy". No terminal menu, no "Enter" switch, no "Send". Why Send is Copy is said in one line; where to paste is not said yet.
5. Presses "Copy" → "Copied: paste it into Orca's chat." Now it is said. Real worker: the text handed to the copy is the prompt in the box, and nothing is typed into any terminal (`typed into a terminal: []`).
6. Presses Ctrl+Enter in the prompt box instead, the result still being the one for that text → the same "Copied: paste it into Orca's chat."
7. Opens Settings, finds "Send right after enhancing" ("asks to confirm"; "Ctrl+Enter, or the button next to Enhance, enhances the prompt and types it into the agent in one go, without showing it to you first. Enter alone still stops at the result. Off until you turn it on.") and turns it on → a dialog "Turn on "Send right after enhancing"?" with four points under "WHAT IT DOES". Each speaks of "the terminal you picked" or "the terminal"; none says what happens when the agent is in the chat view. "I understand, turn it on" turns it on (F-162).
8. Back on the Enhance tab → a second button, a paper plane, beside the Enter button; it is grey before and after text is typed, and hovering it shows no name (F-160).
9. Presses Ctrl+Enter with a new request → the progress card, the result, and a yellow notice at the bottom: "Not sent by itself. Orca does not let plugins type into its chat. Read the prompt and send it yourself." Nothing is copied by itself. In this 300 x 900 panel the notice lies over the last row of the result card, the line that explains and the "Copy" button, for the 8 s it stays (F-161).
10. Presses Ctrl+Enter again → "Copied: paste it into Orca's chat."
11. The same user with a shell open beside the chat (real worker, not the preview) → the panel no longer offers Copy: the "Send to" menu holds "pwsh", picked by itself. This is F-025, met from this user's side; the send itself was not repeated here.

**Findings**: F-025, F-058, F-160, F-161, F-162 · **Needs**: N-06, N-11
**Not verified**: the paste into Orca's real chat (does a prompt of 14 lines with Markdown headings arrive whole): it takes the real Orca. The real clipboard: the worker's copy runs the system's clipboard program, which was not run. What the real Orca answers from `agents.list` for a chat agent today: the test uses the recorded shape.

### J04 as K2: Choosing the context and seeing what was sent
**Where**: the K2 address (the `options=1` state was reached by pressing "Tuỳ chọn"); pictures `.orca/review/shots/walk-k2-j04-01-options-gathering.png` to `walk-k2-j04-05-after-run-full.png` (7); runs 19 and 20; scratch tests "K2 seen: at the Max level ..." and "F-150 ...".
**Outcome**: completed with trouble

1. Types the request and presses the sliders button ("Tuỳ chọn: Cân bằng · Tối đa") → four pickers under the box: "Kiểu", "Ngữ cảnh", "Ngôn ngữ đầu ra", "Cấu trúc". Each shows 48 px of its value (F-049): the level K2 lives on reads "Tối đa: +", the output language "Đầu ra: m" (`j04-01-options-gathering`, `j04-02-options-open`).
2. A moment later → "10/10 mục · 13.8k ký tự" and a list, every row ticked: "Workspace", "Agent đích", "AGENTS.md", "Stack và lệnh", "Cây thư mục (214 file)" in view; "Git status (3 thay đổi)", "Commit gần đây", "Thay đổi chưa commit" and two files under the box's edge (a 234 px box holding 434 px, no scrollbar: F-064). A row says a kind and a size ("git · 2,310 ký tự"), not what the text is (N-02).
3. Scrolls inside the box and unticks "Thay đổi chưa commit" → the row goes grey and the head reads "9/10 mục · 11.5k ký tự" (`j04-03-unticked`).
4. Presses Enter → with the options open the run card starts at y=711 of a 900 px view: the percent sits at the bottom edge (`j04-04-running-options-open`). The request that left carried `level: "max"` and `exclude: ["git:diff"]`: the unticked item was not asked for.
5. The run ends → the list still reads "9/10 mục · 11.5k ký tự", the unticked row grey. The result starts at y=721 and "Gửi" is at y=1369 of a 1414 px page (view 900): with the options left open it is two scrolls from the request to "Gửi" (`j04-05-after-run`, `j04-05-after-run-full`).
6. What Max adds. The sample list is the same at every level, so this is the real worker in the scratch test (a temporary project, one terminal, git off) → before a run: "workspace | rules:AGENTS.md | stack | file:src/login.ts (keyword match) | terminal | tree", with the notes "Not a git repository: no git context." and "Preview skips the AI file picker.". After the run one more row: "file:src/cart.ts (picked by AI)". So the terminal's output is listed, and can be unticked, before it is sent; an AI-picked file is listed only after it was sent, and the list says so in a note at its end (where notes are drawn: F-151).
7. Attaches a log, then opens the options before running (the real worker, scratch test F-150) → no row for the log: "workspace | rules:AGENTS.md | stack | tree". After the run the list starts with "attach:att-walk-k2/console.log" and the log's text has gone to the model. Unticked then, the next run leaves its text out (F-150).

**Findings**: F-049, F-064, F-150, F-151 · **Needs**: N-02
**Not verified**: the Max list in the real Orca on the owner's own projects (other agents' sessions, watched tools and saved files: those switches were left off); how long the gathering takes on a large repository (the sample answers at once).

### J04 as K5: Choosing the context and seeing what was sent
**Where**: `http://localhost:5174/?mock=1&fresh&options=1&demo=login%20page%20is%20broken%20on%20mobile` (and the same with `set=allowTerminalSend:false,allowOpenFiles:false`); pictures `.orca/review/shots/walk-k5-j04-unticked.png`, `.orca/review/shots/walk-k5-j04-reopened.png`; the scratch test's "F-122 J04 …" and "F-166 J04 …", run with `sh .orca/review/suite.sh walk-w3-test` (output `.orca/review/walk-w3-test.txt`, lines that start with "K5").
**Outcome**: completed with trouble

1. Types "login page is broken on mobile", presses Enhance, opens Options → four pickers (Style "Balanced", Context "Deep: + git + relevant code", Output language, Structure) and under them "10 of 10 · 13.8k chars" with a ticked list: Workspace (workspace · 30 chars), Target agent (agent · 16 chars), AGENTS.md (rules · 2,140 chars), Stack & commands (stack · 610 chars), Repository tree (214 files) (tree · 3,890 chars), Git status (3 changed) (git · 120 chars), Recent commits (git · 540 chars), Uncommitted changes (git · 2,310 chars), app/(auth)/login/page.tsx (file · 1,480 chars · keyword match), components/LoginForm.tsx (file · 2,650 chars · keyword match). Six rows are on screen; the other four are reached by scrolling inside the box, which draws no scrollbar (F-064, already raised).
2. Wants to read what "Uncommitted changes · 2,310 chars" holds before it goes to a provider → cannot. A row gives a title, a kind, a size, sometimes a reason, and for a file an "Open in Orca" button (AGENTS.md has one). The diff, the tree and the terminal lines as they are sent, after masking, cannot be read anywhere in the panel (N-02).
3. Unticks "Uncommitted changes" → the box clears and the line reads "9 of 10 · 11.5k chars" (picture walk-k5-j04-unticked.png).
4. Presses Enhance again → the worker is told to leave out `["git:diff"]` (printed by the scratch test).
5. Closes the panel and opens it again → the prompt, the result card and the context list are back as they were, except that "Uncommitted changes" is ticked again and the line reads "10 of 10 · 13.8k chars" (picture walk-k5-j04-reopened.png). Presses Enhance → the worker is told to leave out nothing (F-122).
6. Picks a local model in the composer, sets Context to Max, has fallback off, unticks "Repository tree", presses Enhance (scratch test: an OpenAI model first in the Models tab, "Ollama (local)" second and picked) → the first request goes to `https://api.openai.com/v1/chat/completions` with the prompt and the project's file paths (one of them `src/customers/acme-corp/contract-terms.ts`), the second to `http://localhost:11434/v1/chat/completions` with the rewrite. The result names only "Ollama (local) · qwen2.5-coder" and its list of attempts holds only that model (F-166).
7. Turns "Open files in Orca" off → no row has an open button any more (0 found by the `js:` step), as the page says.

**Findings**: F-064, F-122, F-166 · **Needs**: N-02
**Not verified**: what the context list holds for a real project at each level and with each switch off (the sample list is fixed); that an unticked terminal, agents, log or diff item is then not read at all (read in `src/context/index.ts`, not walked). Both need the live preview or the real Orca on a real project.

### J05 as K1: Setting up, testing and switching models, and a model that fails
**Where**: the same address; pictures `walk-k1-j05-02-models-fresh.png`, `walk-k1-j05-03-add-model-form.png`, `walk-k1-j05-04-preset-menu.png`, `walk-k1-j05-05-model-menu.png`, `walk-k1-j05-06-saved-no-key.png`, `walk-k1-j05-07-test.png`, `walk-k1-j05-01-models-after-use-codex.png` (redrawn by `k1-first-run.json`), and `walk-k1-j05-08-card-menu.png` at `?mock=1&fresh` (two models; redrawn by `node .orca/review/walk-w1/walk-cdp.mjs .orca/review/walk-w1/k1-card-menu.json`, RAN). The real worker: the lines `WALK-K1 J05 ...` of the scratch test. Only setting up and testing a first model was walked, as the task asked; switching between models was not.
**Outcome**: completed with trouble

1. Reads `docs/models.md` → "it appears under **Use your subscription**. Click it to add it, then click **Test** (✓) on its card." (line 7); "**Test** (✓) on a card sends a tiny request through that model alone" (85); "The **#** menu on each card sets its position (pick **#1** to try it first)" (62).
2. Presses "Other models" on the first-run card → the Models tab: a yellow box "API keys cannot be saved on this machine / Orca found no key store here to keep them in. Use a key from an environment variable (the switch for it is in Settings), or a subscription CLI."; "YOUR MODELS" with a dashed box "No models yet / Use a subscription CLI above, or add OpenAI, Anthropic, OpenRouter, Gemini, Groq, DeepSeek, Mistral, Ollama, LM Studio or any OpenAI-compatible endpoint."; "+ Add model"; "FALLBACK / Fallback to the next model when one fails"; and last "USE YOUR SUBSCRIPTION, NO API KEY / Codex / C:/bin/codex.exe / + Add". The CLI is below that sentence, not above it: F-060, seen here in English at 380 px.
3. Presses "+ Add model" → a form "Add a model": Preset "OpenAI", Name "OpenAI", Base URL "https://api.openai.com/v1", Model "gpt-4.1-mini" with a refresh button and "2 models from mock, refreshed daily.", API key (empty, in grey "Or set OPENAI_API_KEY"), Max tokens "8000 tokens", "Save", "Cancel". The key field is offered right under the box that says keys cannot be saved here.
4. Pastes a key and presses "Save" (real worker, no key store) → a red notice "Orca could not store the API key: this machine has no key store for it. Use a key from an environment variable, or a subscription CLI."; the form stays open with the key still in its field; no model is added. Sound: nothing is lost and the two ways out are named.
5. Empties the key field and presses "Save" → "Saved OpenAI." (green). Real worker: the card's label is "no key", the Enhance tab goes to its "No API key yet" state, and the box about the key store stays. The preview draws "key saved · https://api.openai.com/v1" for the same press (picture 06): its mock says "key saved" for every model.
6. Presses the plug on the card (its tooltip: "Test · https://api.openai.com/v1") → preview: "OK (840 ms)", the mock's own words. Real worker, a model that answers: "OpenAI · gpt-4.1-mini answered (key: secret). (0 ms)", on a card that reads "key saved" (F-143). Real worker, no key: red "OpenAI: no API key". Real worker, a wrong key: red "401: Incorrect API key provided: crafted-****." (the status, then the provider's own words).
7. Adds the subscription CLI instead ("+ Add" here, or "Use Codex" on the Enhance tab) → "Added Codex CLI (ChatGPT subscription). Use Test to check it is signed in."; a card "#1 Codex CLI" with a switch, a plug, ⋮ and "Model: CLI default". The small line under the name ends "· Codex CLI CLI" (F-144); its first words are "subscription" with the real worker and "key saved" in the preview. In the preview the row "Codex + Add" stays after adding; the real worker marks it as added (`src/worker.ts:1039-1041`), so that is the preview's doing.
8. Looks for "Test (✓)" and the "# menu" of `docs/models.md` → the test button is a plug, there is no ✓ on a card; "#1" is plain text; with two models the order is under ⋮: "Edit", "Move up", "Move down", "Delete" (F-146).
9. Presses the plug of a CLI that is not at its path (real worker) → red "Z:/no-such-folder/codex.exe was not found. Install it and sign in, or set its full path in the model."

**Findings**: F-060, F-143, F-144, F-146 · **Needs**: none
**Not verified**: a key kept in a real key store, and the "key saved" card the real worker then makes: it takes the real Orca on a machine with a key store. Test on a real CLI, signed in and not signed in: no CLI may be started here. The "No API key yet" card as drawn: the preview has no state for a model without a key (its `models.save` always answers "key saved").

### J05 as K2: Setting up, testing and switching models, and a model that fails
**Where**: the K2 address with `&fallback=1`, with `&tab=models`, and with `&onestep=1` and every model failing (patched); pictures `.orca/review/shots/walk-k2-j05-01-fallback-running.png` to `walk-k2-j05-10a-tryagain.png` (12); runs 11 to 15.
**Outcome**: completed with trouble

1. `fallback=1`. Types the request, opens the model picker and picks "Claude Code · opus (mới nhất)" → the picker reads "Claude (" (44 of 168 px, F-052).
2. Presses Enter → four reading steps tick, then the card's title reads "45% Viết prompt · Op…" and its last line "● Viết prompt · OpenAI · g…" (in full: "Viết prompt · OpenAI · gpt-5-mini · 2/2"; cut, F-059). That is the one sign, while it runs, that opus did not answer (`j05-01-fallback-running`, `j05-02-fallback-second`).
3. The run ends → "Prompt đã cải thiện", "Xong · 5.3 s", "614 ký tự · 14 dòng"; the picker above still reads "Claude (". Under the result box, at y=967 of the page (a 900 px view: below the fold), one grey line: "Đã chuyển model sau khi lỗi: Claude Code (usage limit reached)". It names the model that failed. The model that wrote the prompt, and that the project's context went to, is named nowhere on the tab (`j05-03-fallback-result`, `j05-03-fallback-result-full`) (F-152).
4. Opens the Models tab → "MODEL CỦA BẠN": "#1 Claude Co…", "subscription · C…", model "sonnet — Sonnet" (English in a Vietnamese panel: F-061); "#2 OpenAI", "đã lưu key · htt…", "GPT-5 mini"; "Thêm model"; "DỰ PHÒNG" with the switch "Chuyển sang model kế tiếp khi một model lỗi"; "MỨC NGỮ CẢNH TỐI ĐA" with "Model chọn file (mức ngữ cảnh Max)"; and Codex offered with "Thêm" (`j05-04-models`).
5. Presses the test button of Claude Code → the notice "OK (840 ms)" (`j05-05-models-tested`, `j05-07-models-test`).
6. Presses ⋮ on a card → "Sửa", "Chuyển lên", "Chuyển xuống", "Xoá" (`j05-06-models-menu`). "Sửa" opens the form; its fields and buttons fit (`j05-07-models-edit`, `j05-08-models-form`).
7. Every model fails (patched: Claude Code at its limit, OpenAI answering 429), started with Ctrl+Enter under `onestep=1` → the card gets a red edge: "46%", "Cải thiện thất bại", "✕ Viết prompt · Claude Code · sonnet", then "Tất cả model đều lỗi. Claude Code: claude thoát với mã 1: Claude usage limit reached. Your limit will reset at 3pm (Asia/Saigon). · OpenAI: 429: Rate limit reached for gpt-5-mini in organization org-abc on tokens per min (TPM): Limit 200000, Used 199800, Requested 4100.", and "Thử lại" and "Đóng". It wraps and can be read to the end; nothing was sent (`j05-09-allfailed`).
8. Presses "Thử lại" → the run starts again and fails the same way (`j05-10a-tryagain`, `j05-10-allfailed-onestep`). By the code (web/src/enhance.tsx:868) "Thử lại" is a plain enhance: after a start with Ctrl+Enter it would stop at the result. Not seen, because the patched run fails every time.

**Findings**: F-052, F-059, F-061, F-152 · **Needs**: none
**Not verified**: adding a model with a key, the online model list, a Test that fails and the order after "Chuyển lên" (the preview's Test always answers OK; setting up is the walk of K1); what a real `claude` prints at its usage limit.

### J06 as K4: Automatic enhancement from the terminal
**Where**: the preview at `http://localhost:5174/?mock=1&fresh&tab=privacy&hook=rewritten|appended|skipped&set=autoEnhanceMode:ai|rules` (plus `nomodels=1`, `tab=history`, `tab=history&entry=h4`); pictures `.orca/review/shots/walk-k4-hook-rewritten.png`, `walk-k4-hook-appended.png`, `walk-k4-hook-skipped.png`, `walk-k4-hook-rewritten-nomode.png`, `walk-k4-ai-nomodel.png`, `walk-k4-history.png`, `walk-k4-history-entry-h4.png`, `walk-k4-enhance-tab-ai-on.png` (same folder); the scratch test `src/zz-review-walk-k4.test.tsx` (the six commands, the status bar item and the hook, through `mountWorker`), run with `sh .orca/review/suite.sh walk-w3-test`, output in `.orca/review/walk-w3-test.txt` (lines that start with "K4").
**Outcome**: completed with trouble

1. Reads `docs/auto-enhance.md` → learns there are three modes (Off, Rules, AI), that they can be switched in the panel's Settings section, in the command palette and in Orca's Settings, that the status bar says On or Off, and that Orca waits 2 seconds.
2. Orca starts → the status bar item reads "Enhance: Off" (tone neutral). Its tooltip: "Click: open the right sidebar (Ctrl+L), then the lightbulb tab "Enhance Prompt"." / "Auto-enhance is off. Change it under the panel's gear icon or in the command palette." / "Settings and updates: Settings → Plugins → Enhance Prompt."
3. Runs "Enhance Prompt: Cycle auto-enhance (off / rules / AI)" three times → Orca answers "Auto-enhance is on (rules).", then "Auto-enhance is on (AI).", then "Auto-enhance is off."; the item reads "Enhance: On" (tone accent) for the first two and "Enhance: Off" for the third.
4. Runs "Auto-enhance with rules", "Auto-enhance with AI", "Auto-enhance off" → the same three answers and the same item.
5. Runs "Show / hide status bar item" twice → "Status bar item hidden." (the item is gone), then "Status bar item shown.". (Starting from "Icon only" this command gives "Icon and text": F-033, not walked again.)
6. "Show / hide the right sidebar (panel lives there)" → not walked: it is Orca's own action (`sidebar.right.toggle`), the worker has no part in it (the test printed: the worker registered no "panel.open").
7. Mode Rules; Orca sends "add a health check endpoint to the api" to an agent → the agent gets the prompt, an empty line, then "Before you finish: keep changes minimal and focused, follow the existing code style, run the relevant tests or type checks, and summarize what you changed." Nothing is shown outside the panel. With the panel open a note says "Auto-enhanced (rules) a prompt for claude." (F-165). In Settings, under the mode: "Adds your fixed text to the end of each prompt Orca sends to an agent. Instant, no model. The text is in Orca Settings → Plugins → Enhance Prompt." and "Last prompt (4 minutes ago): your text was added for claude." (picture walk-k4-hook-appended.png). The text itself cannot be read or changed here (N-05). Nothing is added to History.
8. Mode Rules; Orca sends "go on" → it goes out as it is, and no line, note or log says so (the minimum length of 8; this is F-032).
9. Mode AI, an OpenAI model set up; Orca sends the same prompt → the agent gets the model's text instead. With the panel open: "Auto-enhanced (ai, gpt-4.1-mini) a prompt for claude." (F-165). In Settings: "Last prompt (4 minutes ago): rewritten for claude with gpt-5-mini." (picture walk-k4-hook-rewritten.png). In History the entry reads "split the settings page into tabs" / "Refactor · haiku · auto · storefront · 2 days ago" (pictures walk-k4-history.png, walk-k4-history-entry-h4.png): "auto" is one word in the small line; the search field and the project filter cannot show only these (N-10). With "Save history" off the test printed no history entry.
10. Looks in Settings for the "Auto-enhance hook model" the page names (line 46: "shown when the mode is AI and you have two or more models") with Claude Code and OpenAI set up → there is no such picker (picture walk-k4-hook-rewritten.png) (F-164).
11. Mode AI from the command palette on a machine with only a subscription CLI (Claude Code) → Orca answers "Auto-enhance is on (AI)."; the item reads "Enhance: On" (accent); the tooltip says "Auto-enhance is on (AI). Change it under the panel's gear icon or in the command palette.". Orca sends three prompts → all three go out unchanged, and the item and its tooltip still say on (F-163).
12. Opens the panel after that → the Enhance tab says nothing about auto-enhance (picture walk-k4-enhance-tab-ai-on.png). Only under the gear icon: "Last prompt (4 minutes ago): left unchanged for codex. No enabled API model: a subscription CLI starts too slowly for the 2 s auto-enhance has." (picture walk-k4-hook-skipped.png) and, with no API model, a row "Auto-enhance (AI) has no model to use" / "It needs an enabled API model: subscription CLIs take too long for its 2 s limit. Add one in Models, or use Rules." with an "Open Models" button (picture walk-k4-ai-nomodel.png).
13. Mode Off → Settings says "Prompts Orca sends to agents go out as they are." and shows no last-prompt line (picture walk-k4-hook-rewritten-nomode.png).

**Findings**: F-032, F-033, F-163, F-164, F-165 · **Needs**: N-03, N-05, N-10
**Not verified**: how the real Orca draws the item ("bright while on and dimmed while off" was seen only as the tone the worker sends: accent, neutral); whether a click on the item closes a sidebar that is already open; the palette itself and Orca's Settings page; how often a real API model answers inside 1.7 s. These need the real Orca (the lead reviewer's part of T036).

### J07 as K2: Rules, structures and styles
**Where**: the K2 address with `&tab=rules`, and the Enhance tab's options and chips; pictures `.orca/review/shots/walk-k2-j07-01-rules.png` to `walk-k2-j07-13-style-menu-219-closed-list.png` (16); runs 21 to 23 and 38 to 41; scratch test "F-153 ...".
**Outcome**: completed with trouble

1. Opens the Rules tab → "QUY TẮC CỦA BẠN": "Always run the tests before finishing." marked "mọi nơi", "Use pnpm, never npm." marked "Chỉ storefront", each with a switch and a trash icon; a box for a new rule with "Chỉ storefront" under it and "Thêm quy tắc"; then "CẤU TRÚC PROMPT". Everything fits (`j07-01-rules`, `j07-01-rules-full`).
2. Types "Viết prompt bằng tiếng Việt, giữ tên hàm bằng tiếng Anh." and presses "Thêm quy tắc" → the rule joins the list, marked "Chỉ storefront"; no notice. There is no way here to make it a rule for every project, though one of the listed rules is marked "mọi nơi" (N-09) (`j07-02-rule-added`).
3. Wants to reword the rule → a rule has a switch and a trash icon only; there is nothing to edit it with (N-01).
4. Presses a rule's switch → the rule goes pale, the switch is off (`j07-03-rule-paused`).
5. Presses the trash icon (176 to 199 px; the switch ends at 173) → the rule is gone at once: no question, no notice, no "Hoàn tác" (`j07-04-rule-deleted`) (F-154).
6. Looks at the structures → four marked "có sẵn": "Brief nhiệm vụ", "Các bước", "Spec tính năng (SDD)", "Kế hoạch kỹ thuật (SDD)", and the own "Bug report". The guide and docs/rules-and-fixes.md say two are built in (F-135).
7. Presses "Thêm cấu trúc" → a form: "Tên cấu trúc" ("VD: Brief của tôi") and "Các mục, mỗi dòng một mục", the line "Viết bằng ngôn ngữ nào cũng được; khi viết lại sẽ dịch sang ngôn ngữ đầu ra.", then "Thêm cấu trúc" and "Huỷ". All of it fits (`j07-05-structure-form`, `j07-06-structure-saved`, which shows the form still open: saving was not walked). A built-in structure has a pencil only.
8. On the Enhance tab opens the options and the "Cấu trúc" picker → "Theo kiểu", "Brief nhiệm vụ", "Các bước", "Spec tính năng (SDD)", "Kế hoạch kỹ thuật (SDD)", "Bug report" (`j07-07-structure-menu`). Picks "Bug report" → the picker reads "Bug report"; no chip is dark any more (`j07-08-structure-picked`).
9. Presses the chip "Sửa lỗi" to have the bug-fix style with it → "Kiểu" reads "Sửa lỗi" and "Cấu trúc" is back at "Theo kiểu": the structure just picked is gone, with nothing said (`j07-09a-chip-pressed`; test F-153) (F-153).
10. Presses the chip "Spec tính năng (SDD)" → "Cấu trúc" reads "Spec tính năng (SDD)" and "Kiểu" stays "Sửa lỗi". Picks "Review code" in "Kiểu" → the SDD chip stays dark (`j07-09-chip-reset`).
11. Opens "Kiểu" to find the style of the guide's "Custom only" → the menu shows "Cân bằng" to "Review code" and half of "Lập kế hoạch trước", with a small arrow at its foot: the ninth style, "Chỉ dùng hướng dẫn riêng", is under the fold of a menu that is 234 px high on a 900 px view (`j07-11a-style-menu-open`) (F-159).
12. Reaches it with the arrow keys and Enter → "Kiểu" reads "Chỉ dùng" and a box "Hướng dẫn riêng" opens under the pickers ("VD: Viết prompt thành danh sách việc đánh số; luôn yêu cầu agent chạy test."); the strip reads "Chỉ dùng hướng dẫn riêng · Tối đa" and no chip is dark (`j07-11-style-menu`).

**Findings**: F-135, F-153, F-154, F-159 · **Needs**: N-01, N-09
**Not verified**: saving, editing and deleting a structure (the form was opened, not saved; the delete of an own structure was read in the code only, web/src/sections.tsx:655); that a rule or a structure changes what the model writes (the preview answers with fixed text); the limit on the number of rules.

### J08 as K2: Attaching a file or an image
**Where**: the K2 address with `&attach=1`; pictures `.orca/review/shots/walk-k2-j08-01-attached.png` to `walk-k2-j08-07-note-in-options.png` (8); runs 24, 25 and 34; scratch tests "F-150 ..." and "F-151 ...".
**Outcome**: completed with trouble

1. Opens the panel with a screenshot and a log attached → two chips above the text: a small thumbnail with "login-mobile.p…" and "178 KB", and "console.log" with "4 KB", each with an × (`j08-01-attached`). The full path is the chip's tooltip.
2. Pastes a picture into the box (a paste event made in the page) → a third chip, "pasted-2026-1…", "1 KB" (`j08-02-pasted`).
3. Presses the × of console.log ("Bỏ console.log") → the chip is gone (`j08-03-removed`).
4. Types the request and presses Enter → the run card as always; the request that left carried the picture's path. The result ends with "Attached files:" and the path "C:/Temp/enhance-prompt-attachments/att-1/login-mobile.png" (in English inside a Vietnamese prompt; the sample's text). The chip stays attached after the run (`j08-04-after-run`, `j08-04-after-run-full`).
5. Did the model see the screenshot? K2's first model is Claude Code, which gets the path only (user-guide.md:79-80). The run comes back with the worker's note for that (patched: the sample never sends notes) → nothing on the result card, nothing as a notice: the screen is the same as after any run (`j08-05-note-options-closed`; test F-151: no notice is set).
6. Opens the options to look → the list shows its first six rows; the note is not in view (`j08-06-note-options-open`). Scrolled to the end of the 234 px box, under the last file: "Model này không xem được ảnh: nó chỉ nhận đường dẫn, và prompt liệt kê các ảnh cho agent." and, for a file pick that timed out, "Bỏ qua AI chọn file: sonnet không trả lời trong 25 giây." (`j08-07-note-in-options`) (F-151).
7. Wants to keep the log's text out but leave the file attached: user-guide.md:83 says "Untick it there (Options)" → before the first run there is no row to untick (J04 step 7; F-150).

**Findings**: F-150, F-151 · **Needs**: none
**Not verified**: dropping a file and the paperclip's file dialog (the preview has no Orca dialog); the 8-file and 10 MB limits; a real picture reaching a model that reads images; the "trimmed" mark of a long log (read in src/worker.ts:357 only).

### J09 as K2: Finding, reusing and removing a past prompt
**Where**: the K2 address with `&tab=history`; pictures `.orca/review/shots/walk-k2-j09-01-history.png` to `walk-k2-j09-09-undo-gone.png` (10); runs 26 to 28; scratch test "F-155 ...".
**Outcome**: completed with trouble

1. Opens History → a search box, a switch "Mọi dự án" / "storefront", five entries. An entry is the request's first line and a grey line such as "Sửa lỗi · sonnet · storefront · 1 giờ trước", cut with "…" at this width (F-059), and three icons: open in the Enhance tab, copy, delete (134 to 202 px, side by side) (`j09-01-history`).
2. Types "dark" in the search → one entry, "1 / 5" (`j09-02-search`). By the code the search reads the enhanced prompt as well as the request (src/panel/state.ts:246-253); only a word of the request was tried.
3. Presses "storefront" in the switch → three of five entries.
4. Presses an entry → it opens in place and shows its enhanced prompt (`j09-03-entry-open`).
5. Presses copy → the notice "Đã sao chép.".
6. With "một yêu cầu đang viết dở" typed in the Enhance tab and the chip "Cân bằng" dark, presses "Mở trong tab Cải thiện" on the first entry → the Enhance tab shows the entry's request and its prompt (356 characters), and a notice: "Đã mở từ lịch sử. Nội dung đang soạn đã bị thay thế." with "Hoàn tác". The notice's text column is 59 px wide (the cause of F-046), so it stands 170 px tall, still readable (`j09-04-reused`).
7. Presses "Hoàn tác" → "một yêu cầu đang viết dở" is back in the box. The dark chip is now "Sửa lỗi", the entry's style, not "Cân bằng" (`j09-05-reuse-undone`; test F-155: "style=bugfix (it was concise)") (F-155).
8. Opens an entry written in billing-api → "Prompt này được viết ở billing-api: hãy đọc lại trước khi gửi ở đây." with "Hoàn tác" (`j09-06-other-project`).
9. Presses delete on the first entry → it leaves the list ("4 / 4") and a notice: "Đã xóa khỏi lịch sử." with "Hoàn tác" (`j09-07-removed`). Presses "Hoàn tác" → "Đã đưa lại vào lịch sử." and the entry is first again.
10. Deletes it again and reads on for 9 s → the notice is gone and with it the only "Hoàn tác"; the list has four entries and nothing else brings the fifth back (`j09-08-undo-gone`). user-guide.md:144 says "Removing an entry offers **Undo** for a minute" (F-156).
11. Presses "Xoá lịch sử" → the button now reads "Bấm lần nữa để xoá lịch sử" (24 to 209 px, it fits); not pressed again (`j09-09-clear-ask`).

**Findings**: F-046, F-059, F-155, F-156 · **Needs**: none
**Not verified**: "Lưu thành file" (Orca's save dialog is not in the preview); a history of hundreds of entries; whether the entry is still there after the second press on "Xoá lịch sử".

### J10 as K6: Skills, commands and spec-driven workflows
**Where**: `http://localhost:5174/?mock=1&fresh&skills=1` (and `&personal=1`, `&tab=privacy`, `&options=1&demo=…&run=0`), `?mock=1&fresh&demo=%2F&run=0`; pictures in `.orca/review/shots/`: walk-k6-380-closed.png, walk-k6-380-drawer.png, walk-k6-380-slash.png, walk-k6-380-specify.png, walk-k6-380-plan-tasks.png, walk-k6-380-sdd-mode.png, walk-k6-380-consent.png, walk-k6-380-personal-on.png, walk-k6-380-undo-settings.png, walk-k6-380-after-delete.png, walk-k6-380-after-delete-slash.png, walk-k6-380-no-skills.png, walk-k6-219-drawer.png, walk-k6-219-slash.png, walk-k6-219-consent.png, walk-k6-219-specify.png; the scratch test, run with `sh .orca/review/suite.sh walk-w3-test` (output `.orca/review/walk-w3-test.txt`, lines that start with "K6").
**Outcome**: completed with trouble

1. Looks for a page about skills, commands or spec-driven work → there is none: `rg -c -i "skill|slash|speckit|spec kit|spec-driven|SDD" docs/*.md README.md CHANGELOG.md` finds no line in the ten pages and the changelog (F-134).
2. Opens the panel in a project with commands (380 px) → under the title "storefront", the badges "Claude Code" and "Claude ECC", and "Context: Deep"; in the composer's toolbar, between the model picker and the options button, a small icon with the number "5" (its accessible name is "Skills & commands"; nothing visible names it); under the composer the pills Balanced, Concise, Bug fix, New feature, Plan first, Feature spec (SDD) (picture walk-k6-380-closed.png).
3. Presses the icon → a drawer inside the composer: a search field "Filter skills & commands…" with the cursor in it, the chips "All (5)", "Slash commands (3)", "Skills (1)", "Subagents (1)", five rows (/speckit.specify, /speckit.plan, /tdd, /frontend-design, @security-reviewer), each with one line of description and an "Open in Orca" button; under them "Personal skills" / "~/.claude · ~/.agents · ~/.codex · ~/.gemini" with "Turn on…", then "Type / in the prompt box for quick commands." and the badges Claude Code, Claude ECC, Spec Kit, Agent Skills (picture walk-k6-380-drawer.png).
4. Types "/" in the prompt box → a menu under the box: /speckit.specify (with a "Tab" key cap), /speckit.plan, /tdd, /frontend-design, each with its description; the subagent is not in it. Types "/sp" → three rows: the two speckit commands and /frontend-design (its description holds "sp"). Presses Esc → the menu closes and "/sp" stays (picture walk-k6-380-slash.png).
5. Presses Tab on "/" → the box holds "/speckit.specify " and a bar above it reads "/speckit.specify" with the badge "Spec · What & Why", an open button and a remove button; its tooltip is ".claude/commands/speckit.specify.md — Define feature behaviour and acceptance scenarios".
6. Types "let users reset their password by email" after it and presses Enhance → in the preview the result card shows the sample's login-page prompt (the sample data does not know commands; picture walk-k6-380-specify.png). Through the worker: the result is "/speckit.specify " followed by the model's rewrite; read for it: the command's own file, the constitution, the branch's spec.md, plan.md and tasks.md, the list of skills and commands, README.md and the tree; the model was given "let users reset their password by email" as the request.
7. "/speckit.plan use the existing mailer" → the bar reads "/speckit.plan" with "Technical plan"; through the worker the result begins "/speckit.plan ", with the same reads and `src/mailer.ts`.
8. "/speckit.tasks" with nothing after it → the bar reads "/speckit.tasks" with "Tasks & implement", although the sample project has no such command (its tooltip then reads "Preserved on enhance": F-088, already raised). Through the worker the model is given "/speckit.tasks" itself as the request, and what it writes is put after the command (F-028 and F-028, already raised; met here, see F-028).
9. "/speckit.implement" → the same as step 8, same badge "Tasks & implement" (picture walk-k6-380-plan-tasks.png).
10. Uses a project skill: "/frontend-design make the reset form responsive" → through the worker the result begins "/frontend-design ", the skill's SKILL.md is read and given to the model, and the request is the text after the trigger.
11. Presses the pill "Feature spec (SDD)" with Options open → the pill is dark, Structure reads "Feature spec (SDD)"; the context list reads "10 of 10 · 10.4k chars" with, among others, ".specify/memory/constitution.md" (spec · 1,420 chars), "specs/003-login-mobile/spec.md" (spec · 1,750 chars · branch spec), "Project skills & commands (5)" (skills · 480 chars) and ".claude/rules/ui-responsive.md" (rules · 540 chars · matching rule) (picture walk-k6-380-sdd-mode.png). Nothing says how this pill and the /speckit commands differ (F-134).
12. Personal skills: presses "Turn on…" in the drawer → a card in the drawer: 'Turn on "Read personal skills"?', "Read what this allows. Nothing is hidden: this is everything it does.", then "What it does". Its first two points say what is read: "Scans only the standard skill, command and agent folders inside your home directory (~/.claude, ~/.agents, ~/.codex, ~/.gemini) to list their names and one-line descriptions in the Skills & commands picker." and "Nothing from your home folder is added to prompts automatically: a personal skill or command file is read and sent to your model only when your prompt explicitly starts with its /command, $skill or @agent trigger." At 380 px these two are what is on screen: 156 px of 473; the third and fourth points (masking; "turn this switch off at any time in Settings"), "What can go wrong" and "When to turn it on" are under the fold, with "I understand, turn it on" live (picture walk-k6-380-consent.png; F-065, already raised). So before agreeing this user is told which folders and for what, in plain words; that every listed file is read when the list is built (F-091) and that the four folders hold more than skills (F-020) is already raised.
13. Presses "I understand, turn it on" → the drawer is back with "All (7)", "Slash commands (3)", "Skills (3)", "Subagents (1)"; the icon's number is 7; the two new rows (/rust-best-practices and /postgres-best-practices, each with a "personal" badge) are under the list's fold (F-067, already raised); the "Personal skills … Turn on…" row is gone and no note appears (picture walk-k6-380-personal-on.png) (F-169).
14. Wants to undo it → nothing in the drawer offers it. Under the gear icon: "Read personal skills" / "asks to confirm" / "Lists skills, slash commands and subagents from your home folder (~/.claude, ~/.agents, ~/.codex, ~/.gemini) in the composer picker. A skill body is read only when your prompt invokes it. Off until you turn it on." Presses the switch → off at once, no question; back on the Enhance tab the icon's number is 5 (picture walk-k6-380-undo-settings.png).
15. Presses "Delete everything" twice in Settings and goes back to the Enhance tab → the icon has no number; "/" offers six other commands (/speckit.specify, /speckit.plan, /speckit.tasks, /speckit.implement, /tdd, /code-review, with other descriptions) in place of the project's four (picture walk-k6-380-after-delete-slash.png) (F-170).
16. A project with no commands → "/" offers those same six, and the drawer is headed "Quick workflows (Spec Kit & Claude ECC)" (picture walk-k6-380-no-skills.png; U-03, already raised).
17. The same at 219 px → the strip reads "sto…" with the two badges, "Context: Deep" on a second line (F-068); the drawer's chips take two lines, a row shows its trigger and the start of its description ("Define feature behavi…"), five of seven rows are on screen (F-067) (picture walk-k6-219-drawer.png); the "/" menu shows each trigger and from one letter to about twenty of its description (F-069) (walk-k6-219-slash.png); the consent card shows the heading and the first point, 156 px of 824, and "Cancel" hangs outside the card's left edge (F-065) (walk-k6-219-consent.png); the bar shows "/speckit.specify" and, on a second line, "Spec · What & Why", with both buttons; the result card and "Send" fit (walk-k6-219-specify.png). Nothing new at 219 px beyond what is already raised.

**Findings**: F-020, F-028, F-065, F-067, F-068, F-069, F-088, F-091, F-134, F-169, F-170 · **Needs**: none
**Not verified**: what a real model writes at each phase (the scratch test's model answers one sentence, so only what is kept, read and sent was seen); personal skills read from a real home folder (not allowed here; the project's own `src/privacy.test.ts:89` walks a crafted home and passed in the run); a command typed with `$` or `@`; the real Orca.

### J11 as K5: The privacy switches and "delete everything"
**Where**: `http://localhost:5174/?mock=1&fresh&tab=privacy` (and with `set=allowOtherAgents:true`; `set=allowTerminalSend:false,allowOpenFiles:false&demo=…`; `set=saveHistory:false&tab=history`); pictures in `.orca/review/shots/`: walk-k5-settings-full.png, walk-k5-settings-lower.png, walk-k5-j11-watch-dialog.png, walk-k5-j11-unconfirmed.png, walk-k5-j11-send-off.png, walk-k5-j11-history-off.png, walk-k5-j11-delete-armed.png, walk-k5-j11-after-delete.png; the scratch test's three "K5 J11 …" tests.
**Outcome**: completed with trouble

1. Opens the gear icon → the Auto-enhance modes, then sixteen switches in groups (the first is headed "What it may read"; "Notifications" and "Feedback" hold one each) and the group "Stored on this machine". Two sentences stand behind the info buttons: "Orca asks once for everything this plugin may do. These switches decide what it actually uses; the plugin checks them every time." and "Nothing is sent anywhere except your prompt and the context you allow, to the model you run. No tracking or analytics."
2. Presses "Risk and when to use it" → fourteen switches have the link (all but "Notify when a long enhance finishes" and "Ask for feedback now and then"); each opens a dialog that says what can go wrong and when to turn it on (all read through a `js:` step).
3. Turns on "Watch what agents do" → a dialog: 'Turn on "Watch what agents do"?', "Read what this allows. Nothing is hidden: this is everything it does.", four points under "What it does", then "What can go wrong", "When to turn it on", "You can turn it off at any time here; turning it off also withdraws this confirmation.", and the buttons "Cancel" and "I understand, turn it on" (picture walk-k5-j11-watch-dialog.png). Confirms → the switch is on. Presses it again → off at once, no question.
4. A switch turned on only in Orca's Settings (`set=allowOtherAgents:true`) → in the panel it is still off, with "Turned on in Settings, but not confirmed here yet: still off." and a "Read and confirm" button (picture walk-k5-j11-unconfirmed.png), as the page says.
5. Turns "Read project files" and "Save history" off → both go off at once.
6. With "Send to terminals" off, looks at a result → the "Send" button and the terminal picker are still there and live (picture walk-k5-j11-send-off.png). Presses Send → the sample data answers "Sent to Claude Code · waiting." because it does not know the switch; the worker (scratch test) refuses with "Sending to terminals is off in Settings." and types nothing, as the page says ("**Send** is refused; use **Copy**").
7. With "Save history" off, opens History → the five older entries are listed with "Save as a file" and "Clear history"; nothing on the tab says that new prompts are not being kept (picture walk-k5-j11-history-off.png; the K4 scratch test printed no new entry with the switch off).
8. Reads "Stored on this machine" → "History 5", "Saved models 2", "API keys (encrypted by Orca) 1", "Cached model lists 2", two bin buttons ("Clear history", "Clear model lists") and "Delete everything" (picture walk-k5-settings-lower.png). The rules and structures, the confirmations, the saved drafts and results, the attached files and the terminal notes, which the page says are stored and deleted, are not in this list (F-168).
9. Presses "Delete everything" → the button turns red: "Press again to delete everything". Does not press; goes to History and back → still red and armed (picture walk-k5-j11-delete-armed.png) (F-125).
10. Presses again → a note "All plugin data deleted." (picture walk-k5-j11-after-delete.png). The preview's counts stay (History 0, the rest unchanged: the sample data does not delete them). In the scratch test the worker's answer went from `{"history":1,"profiles":2,"keys":1,"catalogs":0}` to `{"history":0,"profiles":0,"keys":0,"catalogs":0}`, its storage and its secrets were empty. The Orca switches stay where they were ("Read project files" and "Save history" still off).
11. After it → the worker still holds the project's context in memory: the scratch test found the text of AGENTS.md there (F-167). In a project with skills the picker's count is gone and "/" offers the built-in commands until the picker is opened (walked as K6: F-170).

### docs/privacy.md, sentence by sentence
Sentences that do not hold, or hold only in part, by line. "Already raised" means the first pass has it and the walk did not go over it again unless it says "met".
- **7** "The worker checks these switches before every read, send, save or download, so a switch that is off is never bypassed." Does not hold: already raised as F-006 (context made with git is still used after "Run git" is turned off) and F-008.
- **19** and **53** "…when the terminal, the project and the text are what they were at the start and the agent is idle; otherwise nothing is sent…", "it holds a prompt back whenever the terminal, the project, the text or the agent's state is in doubt". Do not hold: already raised as F-002 and F-023.
- **23** "CLI lists still come from your machine" (and the panel's "CLI lists are always local."). Does not hold: already raised as F-008.
- **51** "Turning it off withdraws the confirmation". Held in the panel (step 3); does not hold when the switch is turned off in Orca's Settings: already raised as F-007.
- **57** "The same section shows what is stored". Holds in part: four kinds are shown, of the nine the same sentence lists (met: F-168). "which workspace each terminal is in" as part of "Delete everything": already raised as F-044.
- **61** "Your prompt, plus the context items listed under **Options**, is sent **only to the model you run**". Does not hold at the Max level: the prompt and the file list also go to the file-picker model, which is the first enabled model unless one is set in the Models tab (met: F-166). And "the context items listed": an item unticked before the panel was closed is sent again (met: F-122).
- **63** "Only files you attached in the panel are read this way." Already raised as F-011.
- **68** "At the Standard level and above: the agent rule files, README, manifest files and file list of the focused workspace". Does not hold in the unreleased work: already raised as F-005 and F-005 (the skills list reads the project at every level).
- **69**, **70** (what is masked in terminal output, the diff and source lines). Already raised as F-012, F-015, F-019, F-016, F-017, F-014, U-01.
- **71** and **83** "removed after a day". Holds in part: by `src/attachments.ts:67-77` and `src/worker.ts:823, 826` the old copies are removed when the plugin starts or when another file is attached, not when the day is over; a file attached once stays in the temporary folder for as long as Orca runs and nothing else is attached (the scratch test printed, for a copy three days old: still there after another enhance in the same session, "removed" once the worker started again).
- **71** "Nothing else is read." and **73** (the three settings files as the only reads in the home folder). Do not hold in the unreleased work: already raised as F-010, F-020 and F-091 (personal skills) and F-001.
- **72** "**Never**: `.env*`, … and anything matching your exclude patterns." Already raised as F-004, F-013, F-001, F-004.
- **80** (what the plugin's own storage holds). The unreleased work adds whether "Read personal skills" is on: already raised as F-010.
- **87** "Nothing else is written to disk." Holds in part: the panel's saved state also holds the version whose "What's new" was seen (`enhance-prompt:seen-version`, read in the preview's storage; `web/src/whats-new.tsx:124-126`), which line 81 does not list.
- **87** "Project context … kept in memory only … Clear any of it from the panel's **Settings** section." Does not hold for the project context: nothing in the Settings section clears it, "Delete everything" included (met: F-167).

Held where the walk went: 14 and 15 (off by default, ask to confirm), 17 ("Send is refused": the worker's side, step 6), 18 (no start button while "Start new agents" is off), 20 ("Open files in Orca": no open button), 21 ("Nothing is added to History": for a prompt rewritten by auto-enhance, in the K4 scratch test), 27 ("The panel says this under every switch": the thirteen of the table and "Read personal skills"), 51 (the dialog, "it stays off (the panel says so and offers to confirm)", "Delete everything withdraws all of them": the storage was empty), 57 ("Clear history", "Clear model lists", "Delete everything … press twice"), 81 (with "Save history" on, the draft, the result and the context list are there when the panel opens again).
Not walked: 3 (no tracking, no server), 7 (Orca's own approval), 11, 12, 13, 16, 22, 55, 62, 64, 85, the Permissions table (93-104), Subscription CLIs (108) and Clipboard (112): they need the real Orca, a real CLI or real requests, which this walk may not make.

**Findings**: F-001, F-002, F-004, F-005, F-006, F-007, F-008, F-010, F-011, F-012, F-013, F-014, F-015, F-016, F-017, F-019, F-020, F-023, F-044, F-091, F-122, F-125, F-166, F-167, F-168, F-170 · **Needs**: none
**Not verified**: the lines listed as not walked; the switches' effect on a real project in the real Orca; that "what auto-enhance did with the last prompt" and the other in-memory items go when Orca restarts.

### J12 as K1: When something goes wrong
**Where**: pictures `walk-k1-j12-01-typed-no-model.png`, `walk-k1-j12-02-enter-no-model.png` (the preview, where the mock answers although no model is set); everything else from the real worker: the lines `WALK-K1 J12 ...` of the scratch test, which print the run card's title, its steps and the error under them as the panel's state holds them.
**Outcome**: completed with trouble

1. With nothing set up, types a request → the Enter button is live; the "No model yet" card is still under the chips.
2. Presses Enter anyway → real worker: "✓ Reading workspace · demo", "✓ Reading project rules and stack · 3 files", then "✕ Writing the prompt" and "Enhance failed / No model configured. Add one in the Models tab." The sentence names the cause and where to go; it comes after the project was read (F-142).
3. A model saved without a key, Enter → "Enhance failed / OpenAI: no API key", the failed step reads "Writing the prompt · OpenAI · gpt-4.1-mini".
4. A wrong key (the provider answers 401), Enter → "Enhance failed / 401: Incorrect API key provided: crafted-****."
5. Two models, both fail → "Enhance failed / All models failed. OpenAI: 401: Incorrect API key provided · Groq: 429: Rate limit reached"; the failed step reads "Writing the prompt · Groq · llama-3.3-70b-versatile · 2/2".
6. Two models, the first fails and the second answers → the prompt is there, answered by Groq; the run's record names OpenAI as failed with "401: Incorrect API key provided".
7. A subscription CLI that is not at its path, Enter → "Enhance failed / Z:/no-such-folder/codex.exe was not found. Install it and sign in, or set its full path in the model."
8. A pasted key on a machine with no key store → J05, step 4.

**Findings**: F-142 · **Needs**: none
**Not verified**: the failed card as drawn ("Enhance failed", "Try again", "Dismiss": `web/src/enhance.tsx:809-879`, read, not seen). The preview has no parameter for a run that fails; it would take one, or the real Orca with a wrong key. A CLI that is installed but not signed in, a real rate limit, and a run longer than 120 s were not walked.

### J12 as K2: When something goes wrong
**Where**: the K2 address with `&blocked=1`, with `&blocked=1&onestep=1`, with `&onestep=1` and no terminal (patched), with a model that is too slow (patched) and with a 75 s run (patched); pictures `.orca/review/shots/walk-k2-j12-01-blocked-targetmenu.png` to `walk-k2-j12-16-longrun-done.png` (16); runs 7 to 10, 16 to 18 and 36; scratch tests "F-149 ..." and "K2 seen: once the notice is gone ...".
**Outcome**: completed with trouble

1. `blocked=1`. Enhances, then looks at the target → the picker reads "Clau": that the agent "cần bạn" shows only in the opened menu, "Claude Code · cần bạn" (F-047) (`j12-01-blocked-targetmenu`).
2. Presses "Gửi" → a strip of single letters down the whole height of the panel: the notice "Claude Code đang chờ bạn trả lời, và nội dung gõ vào lúc này có thể bị coi là câu trả lời đó." one letter per line (F-046: its text column is 0 px wide, its top is 674 px above the screen). The button "Gõ vào, không nhấn Enter" is in reach at the top (62 to 219 px, y=23). Nothing was typed: the one `prompt.send` was refused (`j12-02-blocked-notice`).
3. Presses "Gõ vào, không nhấn Enter" → "Đã gõ vào Claude Code · cần bạn, không nhấn Enter." (readable); the second `prompt.send` carried `force: true, enter: false` (`j12-03-typed-without-enter`).
4. `blocked=1&onestep=1`, Ctrl+Enter → after the run a notice: "Chưa tự gửi. Claude Code đang chờ bạn trả lời. Hãy đọc prompt rồi tự gửi." (readable, 8 s); no `prompt.send` at all (`j12-04-heldback-notice`, `j12-05-heldback-after`). 9 s later the panel shows the result, "Clau", "Enter", "Gửi", exactly as after a one-step run that did send (`j12-05b-heldback-after-notice` beside `j02-14b-onestep-sent-after-notice`) (F-148).
5. Picks "Codex · đang làm" and presses "Gửi" → "Đã gửi tới Codex · đang làm."; a working agent is typed into without a question (`enter: false`) (`j12-06-working-send`).
6. Picks "pnpm dev", turns "Enter" on, presses "Gửi" → "Đã gửi tới pnpm dev." with `enter: true`: the prompt goes into a plain shell and Enter is pressed (the ground of F-025) (`j12-07-working-sent`).
7. No terminal in the workspace (patched), `onestep=1`, a request typed → the one-step button is grey, with nothing to say why (`j12-08-noterminal-typed`). Presses Ctrl+Enter all the same → the run starts and uses a model.
8. The run ends → "Chưa tự gửi. Terminal được chọn lúc bạn bắt đầu đã đóng hoặc không còn là terminal đang chọn. Hãy đọc prompt rồi tự gửi." No terminal was ever picked, and the advice cannot be followed: "Gửi" is grey, the picker beside it shows "Wo" (20 of 179 px of "Workspace này chưa có terminal") and opens an empty menu (`j12-09-noterminal-result`, `j12-10-noterminal-onestep`; test F-149) (F-149). The way left is the copy icon above the result (not pressed here).
9. Models that are too slow (patched) → the red-edged card: "Tất cả model đều lỗi. Claude Code: sonnet không trả lời trong 60 giây. · OpenAI: gpt-5-mini không trả lời trong 235 giây. Mức ngữ cảnh thấp hơn hoặc model nhanh hơn sẽ trả lời sớm hơn.", with "Thử lại" and "Đóng": it says what happened and what to change (`j12-12-tooslow`).
10. A run of 75 s (patched), started with Ctrl+Enter → at 10.4 s "66%", "Viết prompt · Claude Code · sonnet", "≈42%"; at 49.9 s "85%", "≈74%": the bar keeps moving and the card names the model (`j12-13-longrun-10s`).
11. Goes to History meanwhile → the list as always: no sign on that tab, or on the tab icons, that a prompt is being written (`j12-14-longrun-history-tab`) (N-04). Back on the Enhance tab the card is still running, at 52.9 s.
12. Looks again a few seconds after the end → "Xong · 75.0 s" and the result; no notice is left, so the panel does not say whether the prompt was typed into the agent (`j12-15-longrun-60s`, `j12-16-longrun-done`) (F-148). Settings has "Báo khi một lần cải thiện lâu chạy xong", off; not walked.

**Findings**: F-025, F-046, F-047, F-148, F-149 · **Needs**: N-04
**Not verified**: whether that 75 s run sent (its `prompt.send` was not counted in run 18; the 5 s one-step run of run 37 did send); the notification of a long run and what it says about sending; a terminal that closes during a run and an agent that starts waiting during a run (the panel tests cover the second: "K2 seen: once the notice is gone ..."); the real limits of 60 and 235 seconds.

### J12 as K4: When something goes wrong
**Where**: the same scratch test (the tests "K4 J12: the model is too slow for the 2 s" and "K4 J12: the prompt was rewritten"), and the pictures walk-k4-hook-skipped.png, walk-k4-ai-nomodel.png, walk-k4-enhance-tab-ai-on.png above.
**Outcome**: completed with trouble

1. Mode AI, the model takes 4 s; Orca sends a prompt → after about 1.7 s (printed: 1724 ms) the agent gets the original prompt. The status bar item still reads "Enhance: On" (accent); no notification is shown (printed: notifications []).
2. The panel happens to be open → a note: "Auto-enhance left a prompt for claude unchanged: gpt-4.1-mini did not answer within 2 s."
3. The panel is closed (this user's usual case) → nothing. Later, under the gear icon, the line under the mode ends "gpt-4.1-mini did not answer within 2 s."; the worker's log holds "auto-enhance skipped: gpt-4.1-mini did not answer within 2 s." (the page names `orca plugin logs cattfan.enhance-prompt` for it). The line tells of the last prompt only: one slow prompt among ten good ones is seen only if it was the last (N-03).
4. The hook had no model at all (step 11 of J06) → the same: the answer is two clicks inside a panel this user does not open (F-163).
5. The prompt was changed and the user wants to see how → with "Save history" on, History holds the original and the rewrite, marked "auto"; the Settings line names the agent and the model but does not lead to that entry (N-10). With "Save history" off, or in Rules mode, nothing shows what was sent.
6. A prompt went out untouched because it was short, or was started from the panel, or Rules had no text → no word, and the Settings line still tells of an earlier prompt (F-032: met, not raised again).

**Findings**: F-032, F-163 · **Needs**: N-03, N-10
**Not verified**: that "what auto-enhance did with the last prompt" is gone after Orca restarts (`docs/privacy.md` line 87): the scratch test starts a second worker in the same process, where the module's memory survives, so it cannot show a restart; it needs the real Orca. The `orca plugin logs` command itself was not run (the log line was read from the test's worker).

### J13 as K2: After an update, and sending feedback
**Where**: the K2 address with `&whatsnew=1`, with `&tab=privacy`, and five runs in a row; pictures `.orca/review/shots/walk-k2-j13-01-whatsnew.png` to `walk-k2-j13-06-feedback-note-full.png` (9); runs 29 to 33.
**Outcome**: completed

1. Opens the panel after the update → a dialog over the panel (12 to 207 px wide, 97 to 663 px high of 760): "Có gì mới trong 2.8.1", two tabs "Có gì mới" and "Nhật ký th…" (cut), the notes in Vietnamese, and "Gửi góp ý" (`j13-01-whatsnew`).
2. Presses "Nhật ký th…" → the full changelog in a box that scrolls (441 px in view of 39896); its links (@YuniorGlez, #1, CONTRIBUTING.md) are links (`j13-02-changelog`, `j13-03-changelog`).
3. Presses "Gửi góp ý" → the preview says "Mở https://github.com/cattfan/orca-enhance-prompt/issues/new trong trình duyệt." (`j13-04-feedback-url`).
4. Looks for feedback in Settings (gear) → the tab is 3660 px tall at 219 x 760; its groups start at 70 ("Tự cải thiện"), 192 ("Plugin được đọc gì"), 1747 ("Plugin được làm gì"), 2436 ("Plugin được lưu và tải gì"), 2980 ("Thông báo"), 3157 ("Lưu trên máy này") and 3400 ("Góp ý"): "Tạo issue trên GitHub" and the switch "Thỉnh thoảng mời góp ý" are the last things on it, about four and a half screens down, with no way to jump (`j13-04-settings-feedback`, `j13-05-settings-feedback`) (N-12).
5. Enhances five prompts → after the fifth a note under the result (y=1011 of a 1152 px page): an invitation with "Gửi góp ý", "Đừng hỏi lại" and ×; all three fit (`j13-06-feedback-note`, `j13-06-feedback-note-full`).

**Findings**: none · **Needs**: N-12
**Not verified**: what GitHub shows at `/issues/new`. The 2.8.0 notes say the issue page has four short forms; README.md and CONTRIBUTING.md link each form with `?template=`, the panel opens the bare address (src/panel/view.ts:702), and `.github/ISSUE_TEMPLATE/config.yml` keeps blank issues on. No request to an outside service was made, so whether the chooser with the four forms opens there was not seen. Also not seen: the update itself (the manifest question, the dialog opening by itself after a real update), "Đừng hỏi lại" and the three-day wait.

### J14 as K7: A request written in another language
**Where**: `?mock=1&fresh` (English, then "中文" picked), the same in an `es-ES` browser, and `?mock=1&fresh&set=outputLanguage:es`; pictures `walk-k7-j14-01-language-menu-en.png`, `walk-k7-j14-02-zh-picked.png`, `walk-k7-j14-03-es-auto.png`, `walk-k7-j14-04-es-language-menu.png`, `walk-k7-j14-05-es-output-menu-default-es.png`, `walk-k7-j14-zh-terms.png`, and one picture of every tab in each language: `walk-k7-j14-{en,zh,es}-{options,output-menu,history,models,rules,settings}.png`. Jobs that redraw the pictures the candidates rest on (all RAN): `k7-es-output-menu.json`, `k7-zh-terms.json`, `k7-zh-models.json`, `k7-es-settings-ai.json`, `k7-es-progress.json` (each as `node .orca/review/walk-w1/walk-cdp.mjs .orca/review/walk-w1/<name>`). What the rewriter is told: `src/prompts.ts:64-82` and `270-282`, and the lines `WALK-K7 J14 ...` of the scratch test.
**Outcome**: completed with trouble

1. Reads `README.md:95` → "The panel follows Orca's language or your pick (Español when Orca runs in Spanish). The enhanced prompt can be written in the language of your request, or in English, Vietnamese or Chinese, per prompt." And `docs/settings.md:9`: "Auto follows Orca (Español too, when Orca runs in Spanish), or English, Tiếng Việt, 中文."
2. Chinese speaker, Orca in English: opens the menu beside the version → "Auto" (ticked), "EN", "VI", "中文". Their language is the one written in its own script; two presses.
3. Picks "中文" → the panel is Chinese at once: the menu reads "中文", the box "描述你希望 agent 做什么...", "自动（回退）", "上下文: 深入".
4. Goes through Options, History, Models, Rules and Settings in Chinese → Chinese throughout. Left as they are: the brand and the sample data (as meant), the key names "Enter" and "Ctrl+Enter", "AI" in the auto-enhance switch ("关闭", "规则", "AI": the worker's own Chinese words write it so too), "sonnet — Sonnet, newest" in a model menu (F-061). Several things have two names on one screen (F-173): on the Models tab the heading "最大上下文级别" over the row "选文件模型（Max 上下文级别）"; on the Settings tab "agent" 3 times and "代理" 12 times, "API key" and "密钥".
5. Opens Options, then the Output menu ("输出语言") → "输出：默认 (与提示词相同)", "输出：与提示词相同", "输出：English", "输出：Tiếng Việt", "输出：中文". Closed, the menu shows "输出：默认 (与提" (the cut of F-049, here at 300 px).
6. Spanish speaker, Orca in Spanish, menu on "Auto" → the panel is Spanish: "Contexto: Profundo", "Auto (respaldo)", the chips "Equilibrado", "Conciso", "Corrección de errores", "Nueva funcionalidad", "Plan primero", "Spec de función (SDD)". The menu still reads "Auto"; opened: "Auto", "EN", "VI", "中文". There is no "Español". Picking "EN" turns the panel English, and only "Auto" brings Spanish back. With Orca in any other language there is no way to Spanish (N-07). The README says so in brackets.
7. Goes through every tab in Spanish → Spanish throughout, except the model menu of F-061 and "AI" in the auto-enhance switch ("Desactivado", "Reglas", "AI"), where the plugin's own Spanish elsewhere says "IA" (F-173).
8. Opens the Output menu ("Idioma del resultado") → "Resultado: por defecto (igual que el prompt)", "Resultado: igual que el prompt", "Resultado: inglés", "Resultado: vietnamita", "Resultado: chino". No Spanish for one prompt (N-08).
9. Picks "Español" for the Output language in Orca's Settings, where it is offered, and opens the menu again → its first line reads "Resultado: por defecto (es)" (F-171).
10. What the rewriter is told with a Chinese request and Output on "same as prompt" (real worker) → "Write the final prompt in Chinese (Simplified). The section names in the shape only say what each part holds: write the headings in Chinese (Simplified) too." The language is named.
11. The same with a Spanish request → "Write the final prompt in the language the text inside <request> is written in, even when the project context is in another language. The section names in the shape only say what each part holds: write the headings in that language too." Spanish is never named from the request (`detectLanguage` answers for Japanese, Chinese, Korean, Russian and Vietnamese only): the model judges. With "Español" set in Orca's Settings: "Write the final prompt in Spanish. ... write the headings in Spanish too."
12. A Chinese request that carries an English error message, as bug reports do → named when the error is in backticks ("保存时报错 `this is not a function` 请修复") or short ("登录页报错 Cannot read properties of undefined，请修复"); not named for "点击保存后提示 this is not a function 怎么办", "修复这个错误 TypeError: x is not a function" and "页面显示 this page could not be found 请修复", which get the sentence of step 11 (F-172).
13. Looks for the check that would catch a wrong language → the eval has 15 cases, 9 Vietnamese and 6 English; none Chinese, none Spanish (F-141).
14. A run that fails, a Test that fails and a Test that works, in Chinese and in Spanish (real worker) → "优化失败 / 401：Incorrect API key provided" and "No se pudo mejorar / 401: Incorrect API key provided" (the provider's own words stay as they came); a working Test: "OpenAI · gpt-4.1-mini 已回复（密钥：secret）。 (1 ms)" and "OpenAI · gpt-4.1-mini respondió (clave: secret). (1 ms)" (F-143).
15. Writes "在历史记录页面加一个把历史导出为 CSV 文件的按钮" and enhances it (counted by the lead reviewer: 12 runs through Claude Code with the haiku model, the project's own context) → 12 of 12 prompts in Chinese with "CSV" kept; 11 with every section name in Chinese, 1 with an English heading.
16. Writes "añade un botón para exportar el historial a un archivo CSV" and enhances it (12 runs, the same way) → 12 of 12 prompts in Spanish with "CSV" kept; in 4 of them one or more section names are English ("Constraints", "Done when", "Assumptions / questions"; in one run every heading) (F-141).

**Findings**: F-049, F-061, F-141, F-143, F-171, F-172, F-173 · **Needs**: N-07, N-08
**Not verified**: twenty runs a case, which the project asks before a change to the rewriter is judged (the budget of model calls allowed twelve); other models than Claude Code's haiku; a request that mixes two languages beyond the one case of F-172; the real Orca in Spanish (the preview took the language from the browser).

## Needs

Ranked: first what the user does without it, then how many kinds of user have it, then how often. N-01, N-02 and N-03 were built after decision D-25 (2026-12-04); the others are not.

### N-01 Let me reword a rule instead of deleting it and typing it again

- **Rank**: 1
- **Who**: K2, K6, K7
- **Situation**: A rule reads almost right ("Use pnpm, never npm." should name the workspace command too). A rule's row on the Rules tab has a pause switch and a trash icon; rewording means deleting it, which cannot be undone (F-154), and typing it again.
- **Evidence**: offered elsewhere: on the same tab every prompt structure has a pencil, and a model's menu starts with "Edit" (`web/src/sections.tsx`); a rule has neither. Met in J07 as K2, step 3 (picture `.orca/review/shots/walk-k2-j07-04-rule-deleted.png`).
- **Weight**: 3 kinds of user · sometimes · works around
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) A pencil on the rule's row that turns the row into the box a new rule is typed in | Small: the panel only, no worker change; three new texts in four languages | no |
| B The row's text becomes an editable field that saves on Enter | Small, but an edit can happen by accident and there is no cancel | no |

**Why A**: It is the pattern the tab already uses for structures, so nothing new has to be learned, and it gives a way to cancel.

**Built (2026-12-04)**: way A, commit d3cc508. A pencil on the rule's row turns it into the box a new rule is typed in; Enter or Save keeps the new words, Escape leaves the rule as it was; the rule keeps its place, its project and whether it is on. An emptied box saves nothing. Guard: src/rules.test.tsx. The guide's picture of the Rules tab does not show the pencil yet (D-17).

### N-02 Show me the text that will be sent for an item, not only its name and size

- **Rank**: 2
- **Who**: K2, K5
- **Situation**: Before a run at Deep or Max the user wants to check that the diff, the terminal lines or a file carry no key and no customer data. The list gives "Uncommitted changes · git · 2,310 chars"; a file's row opens the file in Orca, the other rows open nothing, and what masking left or cut cannot be seen before or after the run.
- **Evidence**: journey: J04 as K5, step 2, and J04 as K2, steps 2 and 6: the journey is "seeing what was sent" and it ends with a list of names and sizes. `docs/privacy.md:69` and the panel's risk texts say "Masking cannot catch everything", which leaves the check to the user and gives no means for it.
- **Weight**: 2 kinds of user · sometimes · works around
- **Touches**: Principle IV (privacy-first context): what is shown must be the masked text, the same as what is sent

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) A "copy what will be sent" button beside the list's refresh button | Small: the worker already holds each item's masked text; one new request, two texts in four languages | no |
| B Each row opens to show its text as it will be sent, masked and cut | Medium: a new request per item, a dialog that must work at 219 px | no |

**Why A**: It answers the need for every item at once at a tenth of the cost; B can follow if people ask to read in place.

**Built (2026-12-04)**: way A, commit b8b6e83. "Copy what will be sent" beside the list's refresh button copies the context as a run sends it: the Preview's own request (`context.preview` with `text: true`) writes it with `contextBlock`, the function that writes a run's message, so it is masked, cut and limited to the ticked items as a run is. At Max the files the AI picker would add are not in it, since the copy asks no model; the guide says so. Guards: src/privacy.test.ts (the copy equals the context part of what a run sent), src/panel.test.tsx.

### N-03 Tell me when auto-enhance is not doing its job, without my opening the panel

- **Rank**: 3
- **Who**: K2, K4
- **Situation**: The mode is on and prompts go out untouched: no API model (F-163), a model slower than the hook's time limit, an error. The panel is closed; the status bar item stays "Enhance: On".
- **Evidence**: journey: J06 as K4, step 11, and J12 as K4, steps 1 to 4: no notification, the reason is only in the panel's Settings section or the log. `docs/auto-enhance.md`, "Did it do anything?", answers only inside the panel.
- **Weight**: 2 kinds of user · sometimes · works around
- **Touches**: none for way A; way B as a new setting in `orca-plugin.json` would touch Principle II (every user approves the update again)

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) The status bar tooltip carries the last outcome ("Last prompt: left unchanged, the model did not answer in time") and the item takes the warning tone after a skip | Small: a run-time `statusBar.update`; texts in four languages | no |
| B An optional notification on a skip, its switch kept in the plugin's own storage | Small to medium; as a manifest setting instead it would cost a re-approval | no (yes as a manifest setting) |

**Why A**: The status bar is the one thing this user looks at, and it needs no new permission, setting or approval.

**Built (2026-12-04)**: way A, commit bb78ae0, corrected by commit 8353bca. While auto-enhance is on, the status bar item's tooltip says what it did with the last prompt, with the time, in the words of the Settings section; after a prompt AI mode left unchanged the item takes the warning tone until the next prompt it enhances or a switch to Rules. A prompt sent as typed because it may begin with a command is named in the tooltip and is no warning. Only the tooltip and the tone are set at run time; the manifest is untouched. Guard: src/worker.test.ts.

### N-04 From another tab, let me know whether the prompt is written yet, and whether it was sent

- **Rank**: 4
- **Who**: K2, K4
- **Situation**: A Max run takes a minute or more. The user goes to History or Rules meanwhile, or looks at the agent's terminal. Nothing on the other tabs, the tab icons included, shows that a prompt is being written, is done, or was sent or held back; the notice that says so lasts 4 or 8 s on whatever tab is open (F-148).
- **Evidence**: journey: J12 as K2, steps 11 and 12 (picture `.orca/review/shots/walk-k2-j12-14-longrun-history-tab.png`: 50 s into a run, the History tab shows nothing of it).
- **Weight**: 2 kinds of user · sometimes · works around
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) A running mark on the Enhance tab's icon while a run is under way, and a dot when a result is unread | Small: the panel only | no |
| B Rely on the long-run notification that exists | Nothing; it covers long runs only and not "was it sent" | no |

**Why A**: The mark costs little, and with the lasting "sent / not sent" line that F-148 asks for it closes the gap.

### N-05 Let me read and change the text Rules mode adds, where I turn Rules on

- **Rank**: 5
- **Who**: K1, K4
- **Situation**: In the panel's Settings section, on Rules, the user wants to know what is added to every prompt and to change it. The hint ends "The text is in Orca Settings → Plugins → Enhance Prompt."; the panel shows neither the text nor the minimum length.
- **Evidence**: journey: J06 as K4, step 7. The panel already edits an Orca setting in place for the "Custom only" style (`web/src/enhance.tsx:759-762`, the `customInstructions` box).
- **Weight**: 2 kinds of user · sometimes · works around
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) Show the current text, read-only, under the Rules hint, with the path to change it | Very small: one read of a setting the panel already has | no |
| B A text box under the hint that reads and writes `autoEnhanceAppend` | Small: the setting exists, the panel already writes settings | no |

**Why A**: Seeing the text answers most of the need; editing in two places (the panel and Orca's Settings) can wait until someone asks.

### N-06 With "Send right after enhancing" on, put the prompt on my clipboard: in the chat view I cannot do less than paste

- **Rank**: 6
- **Who**: K3
- **Situation**: This user turned the switch on to save the stop between enhancing and sending. In the chat view each prompt still takes Ctrl+Enter, a wait, the notice of F-161, a second Ctrl+Enter (or Copy), then the paste and Enter in the chat.
- **Evidence**: journey: J03 as K3, steps 8 to 10 (the scratch test printed `copied by itself: []` after the first Ctrl+Enter and the copy after the second).
- **Weight**: 1 kind of user · every use · works around
- **Touches**: Principle V (unread-prompt safety): the clipboard would be written without a press, so the consent dialog of the switch has to say so

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) With the switch on and only the chat as target, copy the result when it is ready and say "Copied: paste it into Orca's chat." | Small; the consent dialog needs one more point in four languages | no |
| B Leave it; Orca has no call that lets a plugin type into its chat | Nothing | no |

**Why A**: The user has already agreed to send unread; a copy is less than that, and it removes one of the two presses on every prompt.

### N-07 Let me pick Español in the language menu

- **Rank**: 7
- **Who**: K7
- **Situation**: The panel speaks Spanish only while Orca itself runs in Spanish and the menu is on "Auto"; the menu and Orca's Settings offer "Auto", "EN", "VI", "中文". A Spanish speaker whose Orca runs in English, or who tried "EN" and wants to go back by name, cannot.
- **Evidence**: user report: FB-02 (pull request #1: the picker should read "Auto / EN / ES / VI / 中文"); `CHANGELOG.md:22` says the menu will offer it "with a release that changes the plugin's settings anyway". Met in J14 as K7, step 6.
- **Weight**: 1 kind of user · sometimes · works around
- **Touches**: Principle II (manifest freeze): the list of languages is a setting in `orca-plugin.json`

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) Add `es` to the `uiLanguage` setting and to `UI_LANGUAGES` in the next release that has to change the manifest anyway | Small in code; every user approves the update again, which is why it waits | yes |
| B Keep the choice in the panel's own saved state, as "Send right after enhancing" is kept | Small to medium: Orca's Settings page and the panel's menu would disagree, and the worker's own words would have to read it too | no |

**Why A**: It is what the owner already promised the reporter, and it keeps one place of truth for the language.

### N-08 Let me have this one prompt in Spanish (or Japanese, Korean, French, German, Portuguese, Russian)

- **Rank**: 8
- **Who**: K7
- **Situation**: The panel's Output menu offers the default, "same as prompt", English, Vietnamese and Chinese. The other seven languages can only be set for every prompt, in Orca's Settings; then the menu reads "por defecto (es)" (F-171).
- **Evidence**: offered elsewhere: the setting "Output language" lists the seven (`orca-plugin.json:148-151`), the worker takes any of them for one prompt (`src/worker.ts:331`) and names each to the rewriter (`src/prompts.ts:28-39`); the panel's menu (`src/panel/view.ts:31-36`) does not. Met in J14 as K7, steps 8 and 9.
- **Weight**: 1 kind of user · sometimes · works around
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) Add the seven to the panel's Output menu | Small: seven labels in four languages, no worker change; at 219 to 300 px the menu already cuts its value (F-049), so short labels come with it | no |
| B Leave the seven to Orca's Settings and say so under the menu | One sentence in four languages | no |

**Why A**: The worker and the rewriter already do it; only the menu is missing, and it also mends F-171.

### N-09 Let this rule apply to every project, without my adding it again in each one

- **Rank**: 9
- **Who**: K2
- **Situation**: A personal rule ("write the prompt in Vietnamese, keep identifiers in English") belongs to every project. In a project Orca can name, a new rule is always "only <project>": the tab has no way to choose "everywhere" and no way to move a rule there.
- **Evidence**: offered elsewhere: the panel holds and shows rules marked "everywhere" (`docs/rules-and-fixes.md:15`; the caption at `docs/user-guide.md:119`), and makes one itself, but only while it cannot tell which project is open (`web/src/sections.tsx:495-498`). Met in J07 as K2, step 2.
- **Weight**: 1 kind of user · sometimes · works around
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) A two-way choice under the new-rule box: "Only <project> | Every project", the project first | Small: the scope exists already; two texts in four languages; must fit 219 px | no |
| B A "make it a rule for every project" action on a rule's row | Small; one more control on a row that is already tight at 219 px | no |

**Why A**: The choice is made once, where the rule is written, and it adds no control to the narrow rows.

### N-10 Show me what auto-enhance changed

- **Rank**: 10
- **Who**: K4
- **Situation**: A prompt was rewritten out of sight and the agent did something unexpected; the user wants the before and after of that prompt and of the ones before it. "Last prompt …: rewritten for claude with gpt-5-mini." leads nowhere; in History "auto" is a word in the small line and no filter shows only these; in Rules mode, or with "Save history" off, nothing records what was sent.
- **Evidence**: journey: J06 as K4, step 9, and J12 as K4, step 5.
- **Weight**: 1 kind of user · sometimes · works around
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) The "Last prompt" line becomes a button that opens that History entry when there is one | Small: the panel only | no |
| B An "auto" filter beside the project filter in History | Small; one more control in a header that is tight at 219 px | no |

**Why A**: It answers the question at the place where it is asked, with one press.

### N-11 Shape the prompt for the agent I talk to in the chat view, as you do for one in a terminal

- **Rank**: 11
- **Who**: K3
- **Situation**: With an agent in a terminal the rewriter is told which agent it writes for; with the same agent in the chat view it is told nothing, although the panel knows the agent (it lists it among the chats).
- **Evidence**: offered elsewhere: `docs/context-levels.md`, "Agent-aware prompts", and the setting "Adapt to the target agent" (`orca-plugin.json:239-240`) offer it for a terminal; the scratch test of J03 as K3 printed "(no line about the target agent)" for the chat view beside "Target is Claude Code: …" for a terminal.
- **Weight**: 1 kind of user · every use · minor
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) When no terminal is picked and Orca lists exactly one chat agent, name that agent to the rewriter and show it in the context list | Small: the worker already reads `agents.list` | no |
| B With several chat agents, a small menu in the result row to say which one | More work; one more control at 219 px | no |

**Why A**: One chat agent is the common case and needs no new control.

### N-12 Take me straight to the group I look for in Settings, without scrolling the whole page

- **Rank**: 12
- **Who**: K2
- **Situation**: At 219 x 760 px the Settings tab is 3,660 px tall. The feedback button and its switch are the last things on it, about four and a half screens down; nothing jumps to a group and no group folds.
- **Evidence**: journey: J13 as K2, step 4 (picture `.orca/review/shots/walk-k2-j13-05-settings-feedback.png`).
- **Weight**: 1 kind of user · rarely · minor
- **Touches**: none

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) Let each group fold, closed except the first | Small: the panel only; what is open has to be remembered | no |
| B A row of the seven group names at the top that scroll to their group | Small; seven names do not fit one row at 219 px | no |

**Why A**: Folding shortens the page at every width; a row of names would itself need two or three lines at 219 px.
