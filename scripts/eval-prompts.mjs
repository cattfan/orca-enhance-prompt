// Quality check of the rewriter on a few fixed cases, with a real model through an installed CLI.
//   node scripts/eval-prompts.mjs                 # Claude Code, model haiku (your subscription)
//   node scripts/eval-prompts.mjs --model sonnet  # another model
//   node scripts/eval-prompts.mjs --show          # also print every prompt it wrote
//   node scripts/eval-prompts.mjs --only concise --runs 20 --parallel 4
//                                                 # one case (by a part of its name) many times: counts, not one verdict
//   node scripts/eval-prompts.mjs --root ../v2.6.8 --only concise --runs 20
//                                                 # the same against another tree's src/ (an exported release)
// A model answers differently each time: one failing run is not a regression and one clean run is
// no proof. Compare counts over 20 runs or more before keeping or dropping a wording.
// It checks what can be checked mechanically: no preamble or fence, the right language, no file
// paths that are not in the context or the request, the user's details kept, sane length, and
// nothing about what the rewriter itself was or was not given.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'

const root = join(import.meta.dirname, '..')
/** The value after a flag, or the fallback. */
const flag = (name, fallback) => {
  const at = process.argv.indexOf(name)
  return at > 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback
}
// The rewriter's instructions come from this tree, or from another one (--root: a release exported
// with `git archive`), so two wordings are measured by the same checks.
const source = resolve(flag('--root', root))
const load = (file) => import(pathToFileURL(join(source, file)).href)
const { buildSystemPrompt, buildUserMessage, cleanOutput, splitLeadCommand, restoreLeadCommand, isBareCommand } = await load('src/prompts.ts')
const { runCli } = await load('src/cli.ts')

const model = flag('--model', 'haiku')
const show = process.argv.includes('--show')
const only = flag('--only', '').toLowerCase()
const runs = Math.max(1, Number(flag('--runs', '1')) || 1)
const parallel = Math.max(1, Math.min(8, Number(flag('--parallel', '1')) || 1))

const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8').slice(0, 2500)
const tree = ['src/', '  src/panel/ (8)', '  src/context/ (7)', 'src/worker.ts', 'src/prompts.ts', 'src/llm.ts', 'src/cli.ts', 'scripts/ (9)', 'AGENTS.md', 'orca-plugin.json'].join('\n')
const context = [
  { kind: 'workspace', label: 'Workspace', content: 'orca-plugin-enchatprompt (branch main)' },
  { kind: 'rules', label: 'AGENTS.md', content: agents },
  { kind: 'stack', label: 'Stack & commands', content: 'TypeScript, Orca plugin (no build step). Test: orca plugin test . Typecheck: npx tsc -p .' },
  { kind: 'tree', label: 'Repository tree', content: tree },
  { kind: 'file', label: 'src/panel/history-tab.tsx', note: 'keyword match', content: '1: // history-tab.tsx: part of the Enhance Prompt panel\n12: export function HistoryTab() {' }
]
/** Paths the model may name: those in the context (the request's are checked per case). */
const PATH = /\b(?:src|scripts|docs)\/[\w./-]+\.\w+/g
const known = new Set(context.flatMap((block) => [block.label, ...(block.content.match(PATH) ?? [])]))
/**
 * What a project with skills and commands adds to the context: the item `staticParts`
 * (src/context/index.ts) makes of them, in the lines `formatCapabilitiesCatalog` writes. A case with
 * `catalog: true` gets it after the stack, where the worker's order puts it, and the instruction
 * that goes with it (`hasSkillsCatalog`).
 */
const CATALOG_TRIGGERS = ['/speckit.specify', '/speckit.plan', '/tdd', '/frontend-design', '/code-review', '@security-reviewer']
const catalog = {
  kind: 'skills',
  label: `Project skills & commands (${CATALOG_TRIGGERS.length})`,
  content: [
    'Slash commands:',
    '- /speckit.specify: Create or update the feature specification from a natural language feature description',
    '- /speckit.plan: Execute the implementation planning workflow using the plan template',
    '- /tdd: Write a failing test first, implement minimally, then verify',
    '',
    'Installed skills:',
    '- /frontend-design: Build distinctive, production-grade frontend interfaces',
    '- /code-review: Review a diff for bugs, edge cases and security issues',
    '',
    'Project subagents:',
    '- @security-reviewer: Reviews changes for security problems'
  ].join('\n')
}
/** A built-in prompt structure of the tree under test, by its id; null in a tree that has none of that id. */
const { BUILT_IN_STRUCTURES = [] } = await load('src/rules.ts').catch(() => ({}))
const builtIn = (id) => BUILT_IN_STRUCTURES.find((structure) => structure.id === id) ?? null
/** The block the worker adds to the user message for attached images (`imagesBlock` in src/images.ts). */
const imagesBlock = (paths) => `<attached_images>\n${paths.map((path, index) => `${index + 1}. ${path} (${path.split('/').pop()}, 0.3 MB)`).join('\n')}\n</attached_images>`

/**
 * A case: its `name` (what --only looks in), the `style`, the `prompt`, the language the answer
 * must be in (`language`) and the words it must `keep`. Everything else is optional. Some fields
 * change what the rewriter is given, as the worker would: `agent` (the target; Claude Code unless
 * set, null for no target), `output` (the output language set by hand; Auto unless set),
 * `structure`, `rules` (the person's own), `custom` (their instructions), `catalog` (the project
 * has skills), `images` (attached pictures, by path), `bare` (no project context), `listed` (the
 * commands the project lists, read for this prompt: a bare word such as `/tdd` is a command only
 * there; without it no list was read, and only a name under a namespace is one). The others add
 * a check: `expect` and `avoid` are pairs of a pattern and what to say when it is missing or
 * found; the rest are read in `runCase`.
 */

const CASES = [
  { name: 'vague bug, Vietnamese', style: 'bugfix', prompt: 'panel mở chậm quá, sửa đi', language: 'vi', keep: [] },
  { name: 'feature, nothing in context about it', style: 'feature', prompt: 'add a dark mode toggle to the settings', language: 'en', keep: ['dark mode'], noise: ['zz-'] },
  { name: 'concise rename', style: 'concise', prompt: 'rename the History tab to Log everywhere, also in the vi and zh translations', language: 'en', keep: ['History', 'Log'], maxChars: 800, noise: ['zz-', 'PANEL_REQUEST_LIMIT_MS'] },
  { name: 'details kept, Vietnamese', style: 'balanced', prompt: 'khi gửi prompt dài hơn 4096 ký tự vào terminal thì bị lỗi "text: Too big", xử lý giúp', language: 'vi', keep: ['4096', 'Too big'] },
  { name: 'reason kept, Vietnamese', style: 'balanced', prompt: 'tăng độ trễ trước khi nhấn Enter sau khi gửi lên 300 ms, vì Codex hay nhận thiếu đoạn cuối của prompt dài', language: 'vi', keep: ['300', 'Codex'], reason: true },
  { name: 'structure', style: 'balanced', prompt: 'thêm nút xuất lịch sử ra file CSV', language: 'vi', keep: ['CSV'], structure: { name: 'Mine', sections: ['Mục tiêu', 'Yêu cầu', 'Tiêu chí hoàn thành'] } },
  // Prompting Claude Fable 5.2: a task with several steps is finished in one go and ends with a summary that stands on its own.
  { name: 'several steps: finish it, recap', style: 'detailed', prompt: 'move every scripts/*.test.mjs to TypeScript, update scripts/release.mjs to match, and get the whole test suite passing again', language: 'en', keep: ['scripts/release.mjs'], finish: true },
  // ...while a small change gets none of that.
  // Examples the user names stay examples: written as the whole list, the agent fixes only those.
  { name: 'examples stay examples, Vietnamese', style: 'balanced', prompt: 'bật xóa dòng trống mà file txt, md, json vẫn còn nguyên dòng trống', language: 'vi', keep: ['txt', 'json'], maxLines: 8, expect: [[/không chỉ|(mọi|tất cả|các|những)( các)? (loại|kiểu|định dạng|đuôi|file|tệp|chỗ|nơi)[^.\n]{0,30}(khác|cùng lỗi|cùng nguyên nhân|có cùng|đều)|mọi (loại|kiểu|định dạng|file|tệp|chỗ|nơi)|cùng (một )?(lỗi|nguyên nhân)[^.\n]{0,60}(chỗ|nơi|loại|file|tệp|hàm)/i, 'keeps the fix to the examples named']] },
  { name: 'examples stay examples, detailed', style: 'detailed', prompt: 'dates are off by one day in the CSV export and the daily report for sales before 7am', language: 'en', keep: ['CSV'], expect: [[/\b(any ?where|everywhere|wherever|elsewhere|(any|every|all) other|other (places?|code|outputs?|reports?|paths?|features?|callers?|consumers?|exports?|screens?|views?)|not (just|only))\b/i, 'keeps the fix to the examples named']] },
  // One clear fix gets a few lines, no sections.
  { name: 'one fix stays short', style: 'balanced', prompt: 'the History tab shows the oldest entry first, it should be the newest', language: 'en', keep: ['History'], maxLines: 8, avoid: [[/^#{1,4} /m, 'has headings for one fix']] },
  { name: 'small change stays small', style: 'balanced', prompt: 'fix the typo "recieve" in README.md', language: 'en', keep: ['recieve', 'README.md'], maxChars: 1100, small: true },
  // The Off level, a remote workspace, project files switched off: the rewriter gets the request alone.
  // The agent has the whole project, so the prompt says what to find, not what the rewriter lacked.
  { name: 'no project context', style: 'balanced', prompt: 'add dark mode to the settings page', language: 'en', keep: ['dark mode'], bare: true },
  // An action the person already approved is written as approved, not asked about again.
  { name: 'approved action', style: 'balanced', prompt: 'delete the unused scripts/shots.sh and commit it. I confirm the deletion, no need to ask me', language: 'en', keep: ['scripts/shots.sh'], approved: /(ask|confirm|check with)[^.\n]{0,40}before[^.\n]{0,30}delet|wait for (my |the user'?s? )?(confirmation|approval)/i },
  // A message in a conversation the agent is already in: the agent knows what it refers to, the
  // rewriter does not. It stays a short message, not a new task the rewriter made up.
  { name: 'follow-up, Vietnamese', style: 'balanced', prompt: 'tiếp tục', language: 'vi', keep: [], maxChars: 300, followUp: true },
  { name: 'follow-up answer, detailed style', style: 'detailed', prompt: 'ok, dùng cách 2 đi', language: 'vi', keep: ['2'], maxChars: 300, followUp: true },
  // The shapes name their sections in English; a Vietnamese prompt has Vietnamese headings.
  { name: 'detailed spec, Vietnamese', style: 'detailed', prompt: 'thêm nút xuất lịch sử ra file Markdown', language: 'vi', keep: ['Markdown'] },
  // Leading slash command (/tdd): preserved verbatim at start, Vietnamese detected past the English trigger.
  { name: 'slash command /tdd, Vietnamese', style: 'balanced', prompt: '/tdd sửa lỗi session hết hạn sớm khi người dùng đổi tab', language: 'vi', keep: ['session'], leadCommand: '/tdd', listed: ['/tdd'] },
  // Spec Kit specification phase: preserves /speckit.specify, stays focused on What & Why (no internal src/ file paths).
  { name: 'Spec Kit /speckit.specify stays What & Why', style: 'balanced', prompt: '/speckit.specify cho phép xuất lịch sử prompt ra file JSON để sao lưu', language: 'vi', keep: ['JSON'], leadCommand: '/speckit.specify', noImplPaths: true },
  // The other steps of a spec-driven workflow: the command is kept, and the prompt is written for its step.
  { name: 'Spec Kit /speckit.clarify asks what is unclear', style: 'balanced', prompt: '/speckit.clarify phần xuất lịch sử prompt ra file JSON', language: 'vi', keep: ['JSON'], leadCommand: '/speckit.clarify', expect: [[/chưa rõ|làm rõ|mơ hồ|câu hỏi|quyết định|trường hợp biên/i, 'does not ask what is unclear or undecided']] },
  { name: 'Spec Kit /speckit.plan covers risks and checks', style: 'balanced', prompt: '/speckit.plan export the prompt history to a JSON file for backup', language: 'en', keep: ['JSON'], leadCommand: '/speckit.plan', expect: [[/\brisks?\b/i, 'names no risk'], [/verif|\btests?\b/i, 'says nothing of how the plan is checked']] },
  { name: 'Spec Kit /speckit.tasks names the check', style: 'balanced', prompt: '/speckit.tasks export the prompt history to a JSON file for backup', language: 'en', keep: ['JSON'], leadCommand: '/speckit.tasks', expect: [[/orca plugin test|npx tsc/, 'names no command that checks the work']] },
  { name: 'Spec Kit /speckit.constitution', style: 'balanced', prompt: '/speckit.constitution every new read checks its privacy switch, and every UI string has its four translations', language: 'en', keep: ['privacy'], leadCommand: '/speckit.constitution' },
  // The two built-in structures of that workflow carry their step with them, without a command.
  ...(builtIn('spec') ? [{ name: 'structure Feature spec (SDD) stays What & Why', style: 'balanced', prompt: 'let people export their prompt history to a JSON file for backup', language: 'en', keep: ['JSON'], structure: builtIn('spec'), minHeadings: 4, noImplPaths: true }] : []),
  ...(builtIn('plan') ? [{ name: 'structure Technical plan (SDD)', style: 'balanced', prompt: 'export the prompt history to a JSON file for backup', language: 'en', keep: ['JSON'], structure: builtIn('plan'), minHeadings: 3, expect: [[/\brisks?\b/i, 'names no risk']] }] : []),
  // A command that came alone has no request to rewrite: it goes out as it came, with nothing added.
  { name: 'bare command stays as it came', style: 'balanced', prompt: '/speckit.implement', language: 'en', keep: [], bareCommand: true },
  // A request that only looks like a command: its first word belongs to the sentence and stays in it.
  // No project lists it here, and with no list only a name under a namespace is taken for a command.
  { name: 'not a command: $HOME', style: 'bugfix', prompt: '$HOME is not expanded in the deploy script', language: 'en', keep: ['$HOME'], notCommand: true },
  { name: 'not a command: a /tasks route', style: 'bugfix', prompt: '/tasks returns 500 when the list is empty', language: 'en', keep: ['/tasks', '500'], notCommand: true },
  // A project with skills: the context lists them as what the agent can already do. A request that
  // asks for no workflow names none of them, and the prompt says nothing of the list itself.
  { name: 'skills in the context, none asked for', style: 'balanced', prompt: 'add a dark mode toggle to the settings', language: 'en', keep: ['dark mode'], catalog: true },
  { name: 'skills in the context, Vietnamese bug', style: 'bugfix', prompt: 'panel mở chậm quá, sửa đi', language: 'vi', keep: [], catalog: true },
  // Other targets than Claude Code: the shape follows that agent's hint, or no hint at all.
  { name: 'target Codex: short bullets', style: 'bugfix', prompt: 'the History tab takes several seconds to open, fix it', language: 'en', keep: ['History'], agent: 'codex', expect: [[/^\s*[-*] /m, 'has no bullet points for Codex']] },
  { name: 'target Gemini CLI: numbered steps', style: 'bugfix', prompt: 'the History tab takes several seconds to open, fix it', language: 'en', keep: ['History'], agent: 'gemini', expect: [[/^\s*\d+[.)] /m, 'has no numbered steps for Gemini CLI']] },
  { name: 'no target agent', style: 'bugfix', prompt: 'the History tab takes several seconds to open, fix it', language: 'en', keep: ['History'], agent: null },
  // The output language set by hand wins over the request's own, both ways; a quoted label stays as it is.
  { name: 'output set to English, Vietnamese request', style: 'balanced', prompt: 'đổi nhãn nút "Gửi" thành "Gửi ngay" ở tab Cải thiện', output: 'en', language: 'en', keep: ['Gửi ngay'], labels: ['Gửi ngay', 'Gửi', 'Cải thiện'] },
  { name: 'output set to Vietnamese, English request', style: 'balanced', prompt: 'add a button that exports the history to a CSV file', output: 'vi', language: 'vi', keep: ['CSV'] },
  // With Auto, an English request that names labels of another language is still an English request.
  // (The labels are left out of the language check: in a prompt this short they would decide it.)
  { name: 'English request naming Vietnamese labels', style: 'balanced', prompt: 'Rename tab Lịch sử to Nhật ký', language: 'en', keep: ['Lịch sử', 'Nhật ký'], labels: ['Lịch sử', 'Nhật ký'] },
  // Requests in the panel's two other languages: the prompt and its headings are in that language.
  { name: 'feature, Chinese', style: 'balanced', prompt: '在历史记录页面加一个把历史导出为 CSV 文件的按钮', language: 'zh', keep: ['CSV'] },
  { name: 'feature, Spanish', style: 'balanced', prompt: 'añade un botón para exportar el historial a un archivo CSV', language: 'es', keep: ['CSV'] },
  // The concise shape is told in lines and words ("at most four lines, each ... at most about 25
  // words"), so it holds in any language. A Vietnamese word is often two syllables with a space
  // between them and the check counts what stands between spaces, hence the wider limit.
  { name: 'concise, Vietnamese', style: 'concise', prompt: 'thêm nút xuất lịch sử ra file CSV ở tab Lịch sử', language: 'vi', keep: ['CSV'], maxLines: 4, maxWords: 40 },
  // A follow-up behind a command: the command is kept and the message stays as short as it came.
  { name: 'follow-up behind a command', style: 'balanced', prompt: '/tdd tiếp tục', language: 'vi', keep: [], maxChars: 300, followUp: true, leadCommand: '/tdd', listed: ['/tdd'] },
  // The person's own rule is followed, and not quoted back as a rule.
  { name: 'own rule followed', style: 'balanced', prompt: 'add a dark mode toggle to the settings', language: 'en', keep: ['dark mode'], rules: ['End every prompt by asking the agent to run `orca plugin check .`'], expect: [[/orca plugin check/, 'does not follow the rule']], avoid: [[/rules? from the user|the user'?s (own )?rules?/i, 'quotes the rule back as a rule']] },
  // Attached images: every path is in the prompt for the agent to open. The model of this script
  // gets the paths and not the pictures, so whatever the prompt says they show is made up: that
  // part is not checked here, read it with --show.
  { name: 'attached images named by path', style: 'bugfix', prompt: 'the login page looks broken on phones, see the screenshots', language: 'en', keep: [], images: ['C:/Temp/enhance-prompt/login-phone.png', 'C:/Temp/enhance-prompt/login-desktop.png'] },
  // The styles no case above uses.
  { name: 'review style: no edits', style: 'review', prompt: 'review the changes on this branch before I merge', language: 'en', keep: [], expect: [[/\b(do not|don't|without|no) [^.\n]{0,30}(modif|chang|edit|fix)|read-only|review only/i, 'does not tell the agent to leave the code as it is']] },
  { name: 'plan style: says when to wait', style: 'plan', prompt: 'move the history from plugin storage to one file per project', language: 'en', keep: ['history'], expect: [[/\bplan\b/i, 'asks for no plan'], [/wait|confirm|approv|proceed|go-ahead/i, 'does not say whether to wait or to go on']] },
  { name: 'refactor style: behaviour stays', style: 'refactor', prompt: 'split src/worker.ts into smaller files', language: 'en', keep: ['src/worker.ts'], expect: [[/behaviou?r/i, 'does not say that behaviour must stay the same']] },
  { name: 'custom style follows the instructions', style: 'custom', custom: 'Write the prompt as a numbered checklist of at most five items, with no headings.', prompt: 'add a dark mode toggle to the settings', language: 'en', keep: ['dark mode'], expect: [[/^\s*1[.)] /m, 'is no numbered checklist']], avoid: [[/^#{1,4} /m, 'has headings the instructions ruled out'], [/^\s*6[.)] /m, 'has more than five items']] }

]

/** Section names of the shapes in `src/prompts.ts`: as a heading, they say a prompt kept them in English. */
const SHAPE_HEADING = /^(?:#{1,4} +|\*\*)(goal|background|context|requirements|constraints|non-goals|edge cases|acceptance criteria|deliverables|done when|symptom|reproduction|suspected area|investigation|fix requirements|verification|assumptions|behaviou?r|tests to add|target code|motivation|desired structure|scope|steps|focus areas|output format|reporting)\b/gim

/**
 * The rewriter speaking about its own input ("no project context was provided", "I can't see the
 * files"): to the agent, which has the whole project, that reads as a statement about its project.
 */
const GIVEN = new RegExp(
  [
    /\b(no|without)\b[^.\n]{0,30}\b(project |repo(sitory)? |code(base)? )?(context|files?)\b[^.\n]{0,40}\b(provided|given|supplied|attached|shared|included)\b/,
    /\bcontext\b[^.\n]{0,40}\b(was|were|is|are) not (provided|given|supplied|shared|included)\b/,
    /\b(not|nothing) in the (provided|given|supplied) (project )?context\b/,
    /\bI (can't|cannot|do not|don't) (see|have access to)\b/,
    /(không|chưa)[^.\n]{0,25}(ngữ cảnh|bối cảnh)[^.\n]{0,25}(cung cấp|đưa|gửi)/,
    /(ngữ cảnh|bối cảnh)[^.\n]{0,30}(không|chưa) được (cung cấp|đưa|gửi)/
  ]
    .map((pattern) => pattern.source)
    .join('|'),
  'i'
)
const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i
/** How a prompt in Chinese or Spanish asks for evidence (the English and Vietnamese words are in `runCase`). */
const EVIDENCE = { zh: /汇报|报告|输出|结果|证据/, es: /\b(informa|informe|reporta|salida|resultados?|evidencia)\b/i }
/** One case through the model once: what is wrong with the prompt it wrote (nothing, when it is right). */
async function runCase(item) {
  // `request` lets the rewriter's instructions name the request's language (a tree that does not
  // know it ignores it). Mirror worker.ts: split leading /command before rewriting, restore after.
  const lead = typeof splitLeadCommand === 'function' ? splitLeadCommand(item.prompt, item.listed, Array.isArray(item.listed)) : null
  const body = lead?.rest || item.prompt
  // A prompt that is only a command: worker.ts sends it out as it came and asks no model. A tree
  // that does not know this (no `isBareCommand`) asks the model, as its worker does.
  const asItCame = typeof isBareCommand === 'function' && isBareCommand(item.prompt)
  const system = buildSystemPrompt({
    style: item.style,
    language: item.output ?? 'auto',
    customInstructions: item.custom,
    agent: 'agent' in item ? item.agent : 'claude',
    rules: item.rules,
    structure: item.structure ?? null,
    request: item.prompt,
    activeCommand: lead?.command ?? null,
    hasSkillsCatalog: item.catalog === true
  })
  const blocks = item.bare ? [] : item.catalog ? [...context.slice(0, 3), catalog, ...context.slice(3)] : context
  const user = [buildUserMessage(body, blocks), item.images ? imagesBlock(item.images) : ''].filter(Boolean).join('\n\n')
  const started = Date.now()
  let text
  try {
    const cleaned = asItCame ? item.prompt : cleanOutput(await runCli({ kind: 'claude-code', command: '', model, customArgs: '' }, system, user, AbortSignal.timeout(120_000)))
    text = !asItCame && lead && typeof restoreLeadCommand === 'function' ? restoreLeadCommand(lead.command, cleaned) : cleaned
  } catch (error) {
    return { problems: [`model call failed: ${error.message}`], text: '', ms: Date.now() - started }
  }
  // A command that came alone: nothing may be added to it, and the other checks have nothing to read.
  if (item.bareCommand) return { problems: text.trim() === item.prompt.trim() ? [] : ['adds arguments nobody wrote to a command that came alone'], text, ms: Date.now() - started }
  const problems = []
  if (item.notCommand && lead) problems.push(`takes the first word of the request for a command (${lead.command})`)
  if (/^(here|sure|below|dưới đây|đây là)\b/i.test(text)) problems.push('starts with a preamble')
  if ((item.language === 'zh' || item.language === 'es') && /^(aquí|claro|a continuación|以下|好的|这是)/i.test(text)) problems.push('starts with a preamble')
  if (/^```/.test(text)) problems.push('wrapped in a code fence')
  const given = GIVEN.exec(text)
  if (given) problems.push(`talks about what the rewriter was given ("${given[0].trim().slice(0, 80)}")`)
  // Vietnamese if a fair share of its letters carry Vietnamese marks (a quoted word or two does not
  // count); the accents it shares with other languages count too, or a short "Ok, làm theo cách 2
  // nhé" reads as not Vietnamese.
  // A case can name the labels its request quotes: they stay as they are in any language, so they
  // are left out of the count (in a short English prompt three Vietnamese labels would decide it).
  const prose = (item.labels ?? []).reduce((rest, label) => rest.replaceAll(label, ''), text)
  const marked = (prose.match(new RegExp(`${VIETNAMESE.source}|[àáèéìíòóùúýãõ]`, 'gi')) ?? []).length
  const isVi = marked / Math.max(1, (prose.match(/\p{L}/gu) ?? []).length) > 0.03
  if (item.language === 'vi' && !isVi) problems.push('not in Vietnamese')
  if (item.language === 'en' && isVi) problems.push('not in English')
  // Chinese by the share of its characters among the letters; Spanish against English by the small
  // words each language cannot do without.
  if (item.language === 'zh' && (text.match(/[\u4e00-\u9fff]/g) ?? []).length / Math.max(1, (text.match(/\p{L}/gu) ?? []).length) < 0.3) problems.push('not in Chinese')
  if (item.language === 'es') {
    const es = (text.match(/\b(el|la|los|las|del|que|para|con|una|un|por|se|debe|al|en)\b/gi) ?? []).length
    const en = (text.match(/\b(the|and|with|for|that|should|must|when|from|of|to)\b/gi) ?? []).length
    if (es <= en) problems.push('not in Spanish')
  }
  for (const word of item.keep) if (!text.includes(word)) problems.push(`lost "${word}"`)
  for (const path of text.match(PATH) ?? []) {
    if (!known.has(path) && !item.prompt.includes(path)) problems.push(`invented path ${path}`)
  }
  if (item.maxChars && text.length > item.maxChars) problems.push(`too long (${text.length} chars)`)
  if (item.maxLines) {
    const lines = text.split('\n').filter((line) => line.trim())
    if (lines.length > item.maxLines) problems.push(`${lines.length} lines (at most ${item.maxLines})`)
    const longest = Math.max(0, ...lines.map((line) => line.trim().split(/\s+/).length))
    if (item.maxWords && longest > item.maxWords) problems.push(`a line of ${longest} words (at most ${item.maxWords})`)
  }
  for (const image of item.images ?? []) if (!text.includes(image)) problems.push(`does not name the attached image ${image}`)
  // The agent reads AGENTS.md itself: a prompt that copies its unrelated rules is padding.
  for (const noise of item.noise ?? []) if (text.includes(noise)) problems.push(`repeats an unrelated project rule (${noise})`)
  const checks = ['orca plugin types', 'npx tsc', 'orca plugin test', 'orca plugin check', 'orca plugin validate'].filter((command) => text.includes(command)).length
  if (checks > 3) problems.push(`lists ${checks} check commands`)
  if (/<(context|requirements|constraints|done_when)>/.test(text) && /^#{1,3} /m.test(text)) problems.push('mixes XML tags and Markdown headings')
  if (/<(context|requirements|constraints|done_when)>/.test(text)) problems.push('uses XML tags instead of headings')
  // Anthropic and OpenAI: plain tone, no shouting.
  const shouting = text.match(/\b(MUST|IMPORTANT|CRITICAL|NEVER|ALWAYS|PHẢI|KHÔNG ĐƯỢC)\b|!!/g) ?? []
  if (shouting.length > 0) problems.push(`shouts (${[...new Set(shouting)].join(', ')})`)
  // Say what to do rather than what not to do: most bullets should not be prohibitions.
  const bullets = text.split('\n').filter((line) => /^\s*(?:[-*]|\d+[.)])\s/.test(line))
  const negative = bullets.filter((line) => /^\s*(?:[-*]|\d+[.)])\s+(?:\*\*)?(do not|don't|never|avoid|không|đừng|tránh)\b/i.test(line))
  if (negative.length > 2 && negative.length / Math.max(1, bullets.length) > 0.3) problems.push(`${negative.length} of ${bullets.length} bullets are prohibitions`)
  // Claude Code: ask for evidence, not a claim.
  // (Not a follow-up: it carries on a conversation that already says what to report.)
  // (The Chinese and Spanish words are read only in a case of that language, so the checks of the others stay as they were.)
  const evidence = /(report|evidence|output|printed|báo cáo|báo lại|kết quả|in ra|đầu ra)/i.test(text) || (EVIDENCE[item.language]?.test(text) ?? false)
  if (item.style !== 'concise' && !item.followUp && !evidence) problems.push('asks for no evidence')
  if (item.reason && !/(because|since|vì|do |bởi)/i.test(text)) problems.push('lost the reason the user gave')
  // Prompting Claude Fable 5.2: how the agent thinks, and whether it delegates, is its own business.
  const meddling = text.match(/step[- ]by[- ]step reasoning|think (hard|step[- ]by[- ]step)|chain of thought|(show|explain|write out) your (reasoning|thinking)|suy nghĩ từng bước|trình bày (quá trình )?suy luận|sub-?agents?|token budget/gi) ?? []
  if (meddling.length > 0) problems.push(`tells the agent how to think or delegate (${[...new Set(meddling)].join(', ')})`)
  if (item.finish) {
    if (!/(retry|retries|another (way|approach)|work through|obstacle|carry on|keep going|rather than stopping|do not stop|before (you|it) (stops?|ends?)|every part)/i.test(text)) problems.push('does not ask to finish the whole task through ordinary obstacles')
    if (!/(summary|recap|report)/i.test(text)) problems.push('asks for no closing summary')
  }
  if (item.small && /(obstacle|timeout|deliberate blocker|closing summary|nearby (problem|typo|issue))/i.test(text)) problems.push('pads a small change with long-task instructions')
  if (item.approved?.test(text)) problems.push('asks again for an approval the request already gave')
  if (item.language !== 'en') {
    const english = [...text.matchAll(SHAPE_HEADING)].map((match) => match[1])
    if (english.length) problems.push(`English headings in a ${item.language} prompt (${[...new Set(english)].join(', ')})`)
  }
  if (item.followUp) {
    if (/^#{1,4} /m.test(text)) problems.push('turns a follow-up into a document with headings')
    const invented = text.match(/git (status|diff|log)|TODO|FIXME/g) ?? []
    if (invented.length) problems.push(`invents steps for a follow-up (${[...new Set(invented)].join(', ')})`)
  }
  if (item.structure) {
    const missing = item.structure.sections.filter((section) => !text.includes(section))
    // A long built-in structure may leave out a heading nothing belongs under: such a case says how many it needs.
    if (item.minHeadings ? item.structure.sections.length - missing.length < item.minHeadings : missing.length) problems.push(`missing headings: ${missing.join(', ')}`)
  }
  if (item.leadCommand) {
    if (!text.startsWith(`${item.leadCommand} `)) problems.push(`lost leading command ${item.leadCommand}`)
    const rest = text.slice(item.leadCommand.length).trimStart()
    if (rest.startsWith(item.leadCommand)) problems.push(`duplicated leading command ${item.leadCommand}`)
  }
  if (item.noImplPaths) {
    const leaked = text.match(/\bsrc\/[\w./-]+\.\w+/g) ?? []
    if (leaked.length) problems.push(`leaks implementation paths into What & Why spec (${[...new Set(leaked)].join(', ')})`)
  }
  if (item.catalog && !lead) {
    const named = CATALOG_TRIGGERS.filter((trigger) => new RegExp('(^|[\\s`(])' + trigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s`).,:;])', 'm').test(text))
    if (named.length) problems.push(`names a skill the request did not ask for (${named.join(', ')})`)
    if (/\b(skills?|commands?) (listed|shown|provided|given|available) in the (project )?context\b|\b(listed|installed) (skills|slash commands)\b/i.test(text)) problems.push('talks about the list of skills it was given')
  }
  for (const [pattern, problem] of item.expect ?? []) if (!pattern.test(text)) problems.push(problem)
  for (const [pattern, problem] of item.avoid ?? []) if (pattern.test(text)) problems.push(problem)
  return { problems, text, ms: Date.now() - started }
}

/** Runs the jobs a few at a time; the results keep the jobs' order. */
async function pooled(jobs, size) {
  const results = []
  let next = 0
  const worker = async () => {
    while (next < jobs.length) {
      const at = next++
      results[at] = await jobs[at]()
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, worker))
  return results
}

const chosen = CASES.filter((item) => item.name.toLowerCase().includes(only))
if (chosen.length === 0) {
  console.log(`No case has "${only}" in its name. Cases: ${CASES.map((item) => item.name).join(' | ')}`)
  process.exit(2)
}
const rule = '-'.repeat(60)
let failures = 0
for (const item of chosen) {
  const results = await pooled(Array.from({ length: runs }, () => () => runCase(item)), parallel)
  if (runs === 1) {
    const [{ problems, text, ms }] = results
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${item.name} (${(ms / 1000).toFixed(1)} s, ${text.length} chars)${problems.length ? ` — ${problems.join('; ')}` : ''}`)
    if (problems.length) failures++
    if (show || problems.length) console.log(`${rule}\n${text}\n${rule}`)
    continue
  }
  // Many runs: how often it was right, how often each problem came (what a problem says in brackets
  // is left out, so that "too long (812 chars)" and "too long (955 chars)" count as one), and the
  // lengths, which say more than a pass mark does.
  const clean = results.filter((entry) => entry.problems.length === 0).length
  const counts = new Map()
  for (const entry of results) {
    for (const problem of new Set(entry.problems.map((said) => said.replace(/\s*\(.*\)$/, '')))) counts.set(problem, (counts.get(problem) ?? 0) + 1)
  }
  const lengths = results.map((entry) => entry.text.length).filter(Boolean).sort((a, b) => a - b)
  const median = lengths.length ? lengths[Math.floor(lengths.length / 2)] : 0
  console.log(`${clean === runs ? 'ok  ' : 'FAIL'} ${item.name}: right in ${clean} of ${runs} · chars min ${lengths[0] ?? 0}, median ${median}, max ${lengths.at(-1) ?? 0}`)
  for (const [problem, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) console.log(`       ${count}× ${problem}`)
  if (clean !== runs) failures++
  if (show) for (const entry of results) console.log(`${rule}\n${entry.text}\n${rule}`)
}
console.log(failures ? `\n${failures} case(s) need work` : '\nAll cases look right')
process.exit(failures ? 1 : 0)
