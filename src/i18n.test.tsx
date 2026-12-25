import { readdirSync, readFileSync } from 'node:fs'
import { read } from 'orca'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import ts from 'typescript'
import { currentLanguage, dictionaries, resolveLanguage, t, translate, UI_LANGUAGES } from './i18n.ts'
import { changeUiLanguage, enhanceNow, previewContext } from './panel/actions.ts'
import { contextNotes, contextShown, draft, put, run, say } from './panel/state.ts'
import { mountPanel } from './panel/testing.ts'
import { AGENT_STATE_LABELS, AUTO_MODE_HINTS, CAPABILITY_KIND_LABELS, DISCLOSURES, itemWhy, KEY_LABEL, OUTPUT_LANGUAGE_LABELS, PERSONAL_SKILLS_ROW, PRIVACY_GROUPS, PRIVACY_ROWS, PROJECT_LIST_HINT, QUICK_MODES, SDD_PHASE_LABELS, SECTION_LABELS, SEND_AFTER_ROW, STARTER_CAPABILITIES, STEP_LABELS } from './panel/view.ts'
import { english, MESSAGES, msg, raw, withMessage } from './messages.ts'
import { CONTEXT_LEVEL_LABELS, PRESETS } from './presets.ts'
import { STYLE_LABELS } from './prompts.ts'
import { BUILT_IN_STRUCTURES } from './rules.ts'
import * as main from './worker.ts'

/** The text of every source file under a folder, its subfolders included (not the tests). */
function sources(folder: URL): string[] {
  const out: string[] = []
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...sources(new URL(`${entry.name}/`, folder)))
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(readFileSync(new URL(entry.name, folder), 'utf8'))
  }
  return out
}

/** Every English text the plugin shows through t() or translate(): the keys the dictionaries need. */
function uiStrings(): Set<string> {
  // Written in place: the panel's state, actions and view (src/panel), the web UI that Orca shows
  // (web/src), and the worker's notification (src/worker.ts).
  const code = [...sources(new URL('./panel/', import.meta.url)), ...sources(new URL('../web/src/', import.meta.url)), readFileSync(new URL('./worker.ts', import.meta.url), 'utf8')].join('\n')
  const keys = new Set<string>()
  for (const match of code.matchAll(/\b(?:t\(|translate\(\s*\w+\s*,)\s*(['"`])((?:\\.|(?!\1)[^\\])+)\1/g)) keys.add(match[2].replace(/\\(['"`])/g, '$1'))
  // Kept in tables and passed to t() by variable. A new table of shown texts belongs in this list.
  const tables: string[] = [
    ...Object.values(STYLE_LABELS),
    ...Object.values(CONTEXT_LEVEL_LABELS),
    ...Object.values(STEP_LABELS),
    ...Object.values(KEY_LABEL),
    ...Object.values(OUTPUT_LANGUAGE_LABELS),
    ...Object.values(SECTION_LABELS),
    ...Object.values(AUTO_MODE_HINTS),
    ...[...PRIVACY_ROWS, SEND_AFTER_ROW, PERSONAL_SKILLS_ROW].flatMap((row) => [row.label, row.hint, row.risk, row.when]),
    ...PRIVACY_GROUPS.map((group) => group.title),
    ...Object.values(AGENT_STATE_LABELS),
    ...Object.values(CAPABILITY_KIND_LABELS),
    ...Object.values(SDD_PHASE_LABELS),
    ...QUICK_MODES.flatMap((mode) => (mode.hint ? [mode.label, mode.hint] : [mode.label])),
    ...STARTER_CAPABILITIES.map((item) => item.description),
    PROJECT_LIST_HINT,
    ...Object.values(DISCLOSURES).flat(),
    ...BUILT_IN_STRUCTURES.flatMap((structure) => [structure.name, ...structure.sections]),
    // Every message the worker sends by code (notes, labels, errors); 'raw' is outside text, never translated.
    ...Object.entries(MESSAGES).flatMap(([code, template]) => (code === 'raw' ? [] : [template]))
  ]
  for (const text of tables) keys.add(text)
  return keys
}

test('every UI string has a translation in every language (Vietnamese, Simplified and Traditional Chinese, Spanish)', () => {
  const keys = uiStrings()
  for (const [lang, dict] of Object.entries(dictionaries)) {
    const missing = [...keys].filter((key) => !(key in dict))
    assert.deepEqual(missing, [], `${lang} is missing translations`)
  }
  // The web UI alone has well over a hundred: far fewer means the scan above lost its files.
  assert.ok(keys.size > 300, `only ${keys.size} texts found`)
  // A text built from pieces cannot be looked up: use {params}.
  assert.deepEqual([...keys].filter((key) => key.includes('${')), [])
})

test('the dictionaries hold only texts the plugin still shows', () => {
  const keys = uiStrings()
  for (const [lang, dict] of Object.entries(dictionaries)) {
    const unused = Object.keys(dict).filter((key) => !keys.has(key))
    assert.deepEqual(unused, [], `${lang} translates texts nothing shows any more: delete these entries`)
  }
})

/** Attributes whose value is for the code: no person reads it. */
const CODE_ATTRIBUTES = new Set(['className', 'class', 'id', 'key', 'type', 'role', 'name', 'value', 'variant', 'size', 'side', 'align', 'position', 'theme', 'href', 'src', 'rel', 'target', 'htmlFor', 'dir', 'lang', 'aria-autocomplete'])

/**
 * Texts written straight into markup, which the scan of t() calls above cannot see: JSX text, a
 * literal attribute, and a literal in a child or an attribute expression, alone or as a piece of a
 * template, a sum or a choice (so also what is glued around a t() call). The file is parsed with the
 * TypeScript compiler, so code is never taken for text. Only pieces with a word in them count.
 */
function markupLiterals(name: string, code: string): string[] {
  const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const joins = [ts.SyntaxKind.PlusToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]
  const pieces = (node: ts.Expression): string[] => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text]
    if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)]
    if (ts.isConditionalExpression(node)) return [...pieces(node.whenTrue), ...pieces(node.whenFalse)]
    if (ts.isParenthesizedExpression(node)) return pieces(node.expression)
    if (ts.isBinaryExpression(node) && joins.includes(node.operatorToken.kind)) return [...pieces(node.left), ...pieces(node.right)]
    return []
  }
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) found.push(node.text)
    else if (ts.isJsxAttribute(node)) {
      const attribute = node.name.getText(source)
      const value = node.initializer
      if (value && !CODE_ATTRIBUTES.has(attribute) && !attribute.startsWith('data-')) {
        if (ts.isStringLiteral(value)) found.push(value.text)
        else if (ts.isJsxExpression(value) && value.expression) found.push(...pieces(value.expression))
      }
    } else if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) found.push(...pieces(node.expression))
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found.map((text) => text.trim()).filter((text) => /\p{L}{2,}/u.test(text))
}

/** Every .tsx file of the web panel, by its path under web/src (not the tests). */
function markupFiles(folder: URL, prefix = ''): [string, string][] {
  const out: [string, string][] = []
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...markupFiles(new URL(`${entry.name}/`, folder), `${prefix}${entry.name}/`))
    else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) out.push([`${prefix}${entry.name}`, readFileSync(new URL(entry.name, folder), 'utf8')])
  }
  return out
}

/**
 * Written in the markup and left there, by file: the same in every language. Only key names and
 * technical placeholders (AGENTS.md); anything else goes through t(), with an entry in every dictionary.
 */
const SAME_IN_EVERY_LANGUAGE: Record<string, string[]> = {
  // The names of keys as a keyboard prints them, and the folders of the agents' tools.
  'enhance.tsx': ['Tab', 'Enter', '(Ctrl+/)', '~/.claude · ~/.agents · ~/.codex · ~/.gemini'],
  // Examples of what to type in a model's form: an id, a name, an address, arguments.
  'sections.tsx': ['model-id', 'my-llm', 'https://…', 'run --quiet']
}

test('no text is written straight into the panel\'s markup: JSX text and literal attributes go through t() too', () => {
  // The scan sees what it must: a text, a literal attribute, a literal in an expression, a piece glued to a t() call.
  const crafted = 'const a = <p title="Plain words" className="flex gap-2" aria-pressed={kind === "all"}>Some text {ok ? "Yes please" : null} {`${t("All")} (of them)`}</p>'
  assert.deepEqual(markupLiterals('crafted.tsx', crafted), ['Plain words', 'Some text', 'Yes please', '(of them)'])
  const files = markupFiles(new URL('../web/src/', import.meta.url))
  // The panel's own files and its kit of components: far fewer means the scan lost its folder.
  assert.ok(files.length > 10, `only ${files.length} files found`)
  const found = files.flatMap(([name, code]) => markupLiterals(name, code).filter((text) => !(SAME_IN_EVERY_LANGUAGE[name] ?? []).includes(text)).map((text) => `${name}: ${text}`))
  assert.deepEqual(found, [], 'pass these through t(), with an entry in every dictionary')
})

/**
 * One thing, one name, in each language: the word its released texts use, each row the word kept
 * and the words that also named the same thing. "spec" stays in English.
 */
const ONE_NAME: Record<keyof typeof dictionaries, [kept: string, also: string[]][]> = {
  vi: [
    ['thư mục home', ['thư mục cá nhân']],
    ['luật khớp file', ['quy tắc khớp file']]
  ],
  zh: [
    ['spec', ['规范']],
    ['遮盖', ['脱敏']]
  ],
  'zh-TW': [
    ['spec', ['規範']],
    ['遮蓋', ['脫敏']]
  ],
  es: [
    ['caracteres', [' car.']],
    ['esta máquina', ['este equipo']],
    ['carpeta personal', ['directorio personal']]
  ]
}

test('each language calls one thing by one name: the word its released texts already use', () => {
  const found: string[] = []
  for (const [lang, rows] of Object.entries(ONE_NAME) as [keyof typeof dictionaries, [string, string[]][]][]) {
    const texts: string[] = Object.values(dictionaries[lang])
    for (const [kept, also] of rows) {
      assert.ok(texts.some((text) => text.includes(kept)), `${lang}: "${kept}" is in no text`)
      for (const word of also) for (const text of texts) if (text.includes(word)) found.push(`${lang}: "${word}" where the others say "${kept}": ${text}`)
    }
  }
  assert.deepEqual(found, [])
})

test('the worker has its own words in every language the dictionaries have: none falls back to the English ones', async () => {
  const tooltips: Record<string, string> = {}
  // With "Auto" the worker speaks the language Orca runs in, which a panel told it.
  for (const [language, locale] of Object.entries({ en: 'en-US', es: 'es-ES', vi: 'vi-VN', zh: 'zh-CN', 'zh-TW': 'zh-TW' })) {
    const host = mockHost({ settings: { uiLanguage: 'auto' }, storage: { [main.LOCALE_KEY]: locale }, results: { 'statusBar.update': { ok: true } } })
    const worker = await mountWorker(main, { host })
    await new Promise((resolve) => setTimeout(resolve, 30))
    tooltips[language] = (host.callsOf('statusBar.update').at(-1) as { tooltip: string }).tooltip
    await worker.deactivate()
  }
  assert.deepEqual(Object.keys(tooltips).sort(), ['en', ...Object.keys(dictionaries)].sort())
  // A language the worker has no words for gets the English ones (src/worker.ts): the same tooltip twice.
  assert.equal(new Set(Object.values(tooltips)).size, 5, JSON.stringify(tooltips))
  assert.match(tooltips.en, /^Click: open the right sidebar/)
  assert.match(tooltips.es, /^Clic: abre la barra lateral derecha/)
  assert.match(tooltips.vi, /^Bấm: mở thanh bên phải/)
  assert.match(tooltips.zh, /^点击：打开右侧边栏/)
  assert.match(tooltips['zh-TW'], /^點選：開啟右側邊欄/)
})

test('placeholders survive translation; auto follows the Orca locale', () => {
  assert.equal(translate('vi', 'Sent to {label}.', { label: 'Claude' }), 'Đã gửi tới Claude.')
  assert.equal(translate('zh', 'Saved {name}.', { name: 'GPT' }), '已保存 GPT。')
  assert.equal(translate('en', 'Not translated {x}', { x: 1 }), 'Not translated 1')
  for (const dict of Object.values(dictionaries)) {
    for (const [en, local] of Object.entries(dict)) {
      const want = [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
      const got = [...local.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
      assert.deepEqual(got, want, en)
    }
  }
  assert.equal(resolveLanguage('auto', 'vi-VN'), 'vi')
  for (const locale of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-HK']) assert.equal(resolveLanguage('auto', locale), 'zh', locale)
  // Auto picks Traditional Chinese by its script or by the places that write it.
  for (const locale of ['zh-TW', 'zh_TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-TW']) assert.equal(resolveLanguage('auto', locale), 'zh-TW', locale)
  assert.equal(translate('zh-TW', 'Saved {name}.', { name: 'GPT' }), '已儲存 GPT。')
  // Spanish comes with Auto when Orca runs in Spanish (Orca has an es locale).
  assert.equal(resolveLanguage('auto', 'es-ES'), 'es')
  assert.equal(translate('es', 'Send'), 'Enviar')
  assert.equal(resolveLanguage('auto', 'fr'), 'en')
  assert.equal(resolveLanguage('zh', 'vi'), 'zh')
  assert.ok(PRESETS.length > 10)
})

test('the language menu offers only values the uiLanguage setting can save', () => {
  // Orca refuses a setting value its enum does not list (settings.set fails), so a choice the
  // enum lacks would switch the panel until the next reload and never reach the worker.
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')) as { contributes: { settings: { key: string; enum?: string[] }[] } }
  const allowed = manifest.contributes.settings.find((setting) => setting.key === 'uiLanguage')?.enum ?? []
  assert.deepEqual(UI_LANGUAGES.filter((value) => !allowed.includes(value)), [])
})

test('the panel speaks Vietnamese from the uiLanguage setting, and the language menu switches it at once', async () => {
  const host = mockHost({
    settings: { uiLanguage: 'vi' },
    requests: {
      'models.get': { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'targets.list': { targets: [] }
    }
  })
  const view = await mountPanel(host)
  assert.equal(currentLanguage(), 'vi')
  assert.equal(t('Your prompt'), 'Prompt của bạn')
  assert.equal(t('No model yet'), 'Chưa có model')
  // The language menu in the header.
  await changeUiLanguage('zh')
  assert.equal(t('Your prompt'), '你的提示词')
  assert.equal(host.data().settings.uiLanguage, 'zh')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('worker notes, context labels and errors arrive as codes and show in the panel language', async () => {
  // English stays the same text as before codes existed.
  assert.equal(english(msg('error.all_failed', { list: [msg('error.attempt', { name: 'A', reason: msg('error.timeout') }), msg('error.attempt', { name: 'B', reason: raw('503: overloaded') })] })), 'All models failed. A: The request was cancelled or timed out. · B: 503: overloaded')
  // As the worker throws it (hostError): the message travels inside the error's text.
  const failing = Object.assign(new Error(withMessage(msg('error.all_failed', { list: [msg('error.attempt', { name: 'A', reason: msg('error.timeout') })] }))), { code: 'action_failed' })
  const host = mockHost({
    settings: { uiLanguage: 'vi' },
    requests: {
      'models.get': { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'targets.list': { targets: [] },
      'models.detect': { found: [] },
      'context.preview': {
        context: [
          { id: 'tree', kind: 'tree', label: 'Repository tree (3 files)', chars: 10, title: msg('label.tree', { count: 3 }) },
          { id: 'file:src/a.ts', kind: 'file', label: 'src/a.ts', chars: 5, note: 'picked by AI', why: msg('why.ai') }
        ],
        notes: [msg('note.picker_skipped', { reason: msg('error.no_key') })],
        chars: 15
      },
      'prompt.enhance': () => {
        throw failing
      }
    }
  })
  // A note saved by an older version (plain English) still shows.
  const view = await mountPanel(host, { persisted: { plugin: { contextNotes: ['An old saved note'], contextShown: [{ id: 'workspace', kind: 'workspace', label: 'Workspace', chars: 4 }] } } })
  assert.deepEqual(read(contextNotes).map(say), ['An old saved note'])
  // Opening the options gathers the context: its titles, reasons and notes read in Vietnamese.
  put(draft, 'sửa lỗi')
  await previewContext()
  const [tree, file] = read(contextShown)
  assert.equal(tree.title ? say(tree.title) : tree.label, 'Cây thư mục (3 file)')
  assert.match(itemWhy(file), /AI chọn/)
  assert.match(read(contextNotes).map(say).join('\n'), /^Bỏ qua AI chọn file: Chưa có API key\./)
  // A failed run: the worker's error is shown in Vietnamese on the run card.
  await enhanceNow()
  assert.equal(read(run)?.status, 'error')
  assert.match(read(run)?.error ?? '', /Tất cả model đều lỗi\. A: Yêu cầu đã bị huỷ hoặc hết thời gian chờ\./)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a message about a switch that is off sends the person to the gear tab by the name on that tab, in every language', () => {
  // The gear's section holds the switches (and auto-enhance, stored data, feedback): it is named Settings.
  const tab = SECTION_LABELS.privacy
  assert.equal(tab, 'Settings')
  const sent = Object.entries(MESSAGES).filter(([, text]) => /\b(?:is|are) off in /.test(text))
  // Project files, terminal output, sending to terminals, starting agents, opening files, online model lists.
  assert.ok(sent.length >= 6, `only ${sent.length} such messages found`)
  for (const [code, text] of sent) {
    assert.match(text, new RegExp(`\\b(?:is|are) off in ${tab}(?:[.:,]|$)`), code)
    for (const [lang, dict] of Object.entries(dictionaries)) {
      const named = (dict as Record<string, string>)[tab] ?? ''
      assert.ok(named !== '' && ((dict as Record<string, string>)[text] ?? '').includes(named), `${lang}: ${code} does not say "${named}"`)
    }
  }
})

test('"Read project files" says what is read and what is sent, where the switch is explained and where the list of skills and commands is: read on this machine at every context level, sent to a model only from Standard up', () => {
  const row = PRIVACY_ROWS.find((entry) => entry.key === 'allowProjectFiles')
  assert.ok(row)
  // The switch: the read is the switch's and happens at every level; the level says what is sent.
  assert.match(row.hint, /Read on this machine at every context level, for the Skills & commands list and to keep a command in front/)
  assert.match(row.hint, /sent to a model only from the Standard level up/)
  // The list (Rules tab, "Found in this project").
  assert.match(PROJECT_LIST_HINT, /at every context level while "Read project files" is on/)
  assert.match(PROJECT_LIST_HINT, /stay on this machine below the Standard level/)
  // No text of the switch ties the read itself to a level any more.
  for (const text of [row.hint, row.risk, row.when, PROJECT_LIST_HINT]) assert.ok(!/\(Standard level and above\)/.test(text), text)
  // Every language says both halves, in the words its other entries use.
  const words: Record<string, RegExp[]> = {
    vi: [/mọi mức ngữ cảnh/, /trên máy này/, /mức Chuẩn/],
    zh: [/每个上下文级别/, /本机/, /标准级别/],
    'zh-TW': [/每個上下文級別/, /本機/, /標準級別/],
    es: [/todos los niveles de contexto/, /en esta máquina/, /nivel Estándar/]
  }
  for (const [lang, dict] of Object.entries(dictionaries)) {
    for (const english of [row.hint, PROJECT_LIST_HINT]) {
      const said = (dict as Record<string, string>)[english] ?? ''
      for (const word of words[lang]) assert.match(said, word, `${lang}: "${english.slice(0, 48)}…"`)
    }
  }
})

test('Spanish: what can go wrong with "Read personal skills" says that the names of skills are shown, as the English does', () => {
  const spanish = (dictionaries.es as Record<string, string>)[PERSONAL_SKILLS_ROW.risk] ?? ''
  // The clause before the semicolon is the one about what the panel shows.
  assert.match(PERSONAL_SKILLS_ROW.risk.split(';')[0], /^Skill names and one-line descriptions from your home agent folders/)
  assert.match(spanish.split(';')[0], /habilidades/, `the first clause names no skill: "${spanish.split(';')[0]}"`)
  assert.match(spanish.split(';')[0], /de agentes/)
})

test('Chinese: the second point of the personal-skills consent says which file is read, and that it goes to your model', () => {
  const english = DISCLOSURES.personalSkills?.[1] ?? ''
  assert.match(english, /a personal skill or command file is read on this machine/)
  const chinese = (dictionaries.zh as Record<string, string>)[english] ?? ''
  assert.match(chinese, /个人技能或命令/, `no "personal skill or command file" in: "${chinese}"`)
  assert.match(chinese, /你的模型/)
})

test('"Read personal skills" says what is read: every listed file, for its name and description; only the text of an invoked one is sent', () => {
  // The switch's line and the second point of its confirmation said a file "is read only when your
  // prompt invokes it". Sent only then, yes; but every listed file is read when the list is made.
  const said = { en: /read on this machine for its name and description/, vi: /được đọc ngay trên máy này để lấy tên và mô tả/, zh: /在本机读取/, 'zh-TW': /在本機讀取/, es: /se lee en esta máquina para obtener su nombre y descripción/ }
  for (const english of [PERSONAL_SKILLS_ROW.hint, DISCLOSURES.personalSkills?.[1] ?? '']) {
    assert.ok(!/read only when|read and sent to your model only when/.test(english), `"read only when invoked" is not what the code does: "${english}"`)
    assert.match(english, said.en)
    assert.match(english, /sent to your model only when your prompt/)
    for (const language of ['vi', 'zh', 'zh-TW', 'es'] as const) {
      const text = (dictionaries[language] as Record<string, string>)[english] ?? ''
      assert.match(text, said[language], `${language} does not say that the file is read on this machine: "${text}"`)
    }
  }
})

test('a count or a value beside a label is part of the text, so each language has its own brackets and colon', () => {
  assert.equal(translate('zh', 'All ({count})', { count: 7 }), '全部（7）')
  assert.equal(translate('zh', '{label} ({count})', { label: '技能', count: 3 }), '技能（3）')
  assert.equal(translate('zh', 'Context: {level}', { level: '深入' }), '上下文：深入')
  assert.equal(translate('zh', 'Options: {summary}', { summary: '均衡' }), '选项：均衡')
  assert.equal(translate('es', 'Context: {level}', { level: 'Profundo' }), 'Contexto: Profundo')
  // Nothing in the panel glues a bracket or a colon to a t() call by hand.
  const code = [...sources(new URL('./panel/', import.meta.url)), ...sources(new URL('../web/src/', import.meta.url))].join('\n')
  const glued = code.match(/\$\{t\([^`\n]*?\)\}(?: \(|: )\$\{[^`\n]*/g) ?? []
  assert.deepEqual(glued, [], 'built from pieces')
})

test('with no model saved, the Models tab points to the subscription CLIs where they are: below the sentence', () => {
  const page = readFileSync(new URL('../web/src/sections.tsx', import.meta.url), 'utf8')
  const sentence = 'Use a subscription CLI below, or add OpenAI'
  const at = page.indexOf(`t('${sentence}`)
  const group = page.indexOf("t('Use your subscription, no API key')")
  assert.ok(at > 0 && group > at, 'the sentence does not say "below", or is no longer drawn before the group it names')
  const all = dictionaries as Record<string, Record<string, string>>
  const key = Object.keys(all.vi).find((text) => text.startsWith(sentence)) ?? ''
  for (const [lang, word] of Object.entries({ vi: 'bên dưới', zh: '下面', 'zh-TW': '下面', es: 'de abajo' })) assert.ok((all[lang][key] ?? '').includes(word), `${lang}: "${all[lang][key]}"`)
})

test('"Delete everything" says, before it is pressed, what it deletes beyond the four things counted above it', () => {
  const page = readFileSync(new URL('../web/src/sections.tsx', import.meta.url), 'utf8')
  const said = 'Also deletes your rules and structures, the confirmations, saved drafts and results, and attached files.'
  const button = page.indexOf("t('Delete everything')")
  const line = page.indexOf(`t('${said}')`)
  // In the same row as the button, under it.
  assert.ok(button > 0 && line > button && line - button < 600, 'no such line beside the button')
  for (const [lang, dict] of Object.entries(dictionaries)) assert.ok((dict as Record<string, string>)[said], `${lang} has no words for it`)
})

test('the brand "Enhance Prompt" is the same in every language', async () => {
  const { BRAND } = await import('./brand.ts')
  assert.equal(BRAND, 'Enhance Prompt')
  // Every translation of a text that names the plugin keeps the name as it is.
  for (const [lang, dict] of Object.entries(dictionaries)) {
    for (const [en, local] of Object.entries(dict)) {
      if (en.includes(BRAND)) assert.ok(local.includes(BRAND), `${lang}: "${local}"`)
    }
  }
  // The panel's header shows it as it is: the name is the constant, never a string passed to t().
  for (const dict of Object.values(dictionaries)) assert.ok(!(BRAND in dict), 'the brand has a translation entry')
  const header = readFileSync(new URL('../web/src/main.tsx', import.meta.url), 'utf8')
  assert.match(header, /<h1[^>]*>\{BRAND\}<\/h1>/)
  assert.ok(!/\bt\(\s*BRAND\b/.test(header) && !header.includes(`t('${BRAND}')`), 'the brand goes through t()')
})
