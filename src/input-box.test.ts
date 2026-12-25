// The input boxes of the agents' CLIs as their screens show them, written by hand after the real ones
// (Claude Code, Codex 0.179, Antigravity, OpenCode, OMP), and what is typed into them.
import { assert, test } from 'orca/testing'
import { clearKeys, fillWrites, readInputBox, type BoxKind } from './input-box.ts'

const RULE = '─'.repeat(80)
const LONG = ['fix the login page on mobile because the button is cut off on small phones and', 'the keyboard covers the password field']
/** A screen with something above the box, as a session has. */
const screen = (...rows: string[]) => ['● Done.', '', ...rows]
const claude = (...rows: string[]) => screen(RULE, `❯ ${rows[0] ?? ''}`, ...rows.slice(1).map((row) => (row ? `  ${row}` : '')), RULE, '  ? for shortcuts')
const codex = (...rows: string[]) => screen(RULE, `› ${rows[0]}`, ...rows.slice(1).map((row) => (row ? `  ${row}` : '')), RULE, '  gpt-5 · 98% left')
const antigravity = (...rows: string[]) => screen(RULE, `> ${rows[0]}`, ...rows.slice(1).map((row) => (row ? `  ${row}` : '')), RULE, '  Gemini 3 Pro')
const opencode = (...rows: string[]) => screen('  ┃', ...rows.map((row) => `  ┃  ${row}`), '  ┃', '  ┃  Build · Some Model', `  ╹${'▀'.repeat(82)}`, '  ctrl+p commands')
const omp = (...rows: string[]) => screen(` π > model > ~/project ▶${'─'.repeat(56)}`, `╰─ ${rows[0]}`, ...rows.slice(1).map((row) => (row ? `   ${row}` : '')), '', '')

test('the text typed in each agent\'s input is read, its lines as typed: a line the box broke is one line again', () => {
  const typed = ['Fix the login page.', '', 'Steps:', '- keep the desktop layout']
  const boxes: [BoxKind, (...rows: string[]) => string[]][] = [['antigravity', antigravity], ['opencode', opencode], ['omp', omp]]
  for (const [kind, draw] of boxes) {
    const box = readInputBox({ rows: draw(...typed) })
    assert.equal(box?.kind, kind)
    assert.equal(box?.text, typed.join('\n'), kind)
    assert.equal(box?.height, 4, kind)
    assert.equal(box?.partial, false, kind)
    assert.equal(readInputBox({ rows: draw(...LONG) })?.text, LONG.join(' '), kind)
  }
  // Claude Code's and Codex's come from Orca's own reading of the draft.
  assert.equal(readInputBox({ rows: codex(...LONG), draft: LONG.join(' ') })?.text, LONG.join(' '))
  assert.equal(readInputBox({ rows: claude(...LONG), draft: LONG.join(' ') })?.text, LONG.join(' '))
  assert.equal(readInputBox({ rows: claude(...typed), draft: typed.join('\n') })?.text, typed.join('\n'))
  // Orca blanks the rows it read a draft from: the box still shows that text, for all that follows.
  const blanked = readInputBox({ rows: claude(''), draft: 'fix the login page' })
  assert.deepEqual([blanked?.text, blanked?.shown, blanked?.partial], ['fix the login page', 'fixtheloginpage', false])
  // A session with a name has it in the upper line of the box.
  const named = claude('fix it').map((row, index) => (index === 2 ? '─ You have 1 orchestration message (Branch) ─' : row))
  assert.equal(readInputBox({ rows: named, draft: 'fix it' })?.text, 'fix it')
})

test('a column beside OpenCode\'s box is not part of the text, and what a scrolled box shows can be read', () => {
  const beside = opencode(...LONG).map((row, index) => (/[┃╹]/.test(row) ? `${row.padEnd(85)}   ${['Context', '12,345 tokens', 'LSP', '~/project'][index % 4]}` : row))
  assert.equal(readInputBox({ rows: beside })?.text, LONG.join(' '))
  const scrolled = readInputBox({ rows: screen(`─── ↑ 6 more ${'─'.repeat(60)}`, '  line 7', '  line 8', RULE) })
  assert.deepEqual([scrolled?.text.replace(/\s+/g, ' '), scrolled?.partial], ['line 7 line 8', true])
  assert.equal(readInputBox({ rows: antigravity('↑ 25 more lines', 'line 26') })?.text.trim(), 'line 26')
})

test('Chinese text that the box broke is joined without a space', () => {
  const first = '修'.repeat(38)
  assert.equal(readInputBox({ rows: antigravity(first, '复登录页面') })?.text, `${first}复登录页面`)
})

test('a placeholder or a suggestion is an empty input, not typed text', () => {
  assert.equal(readInputBox({ rows: codex('Ask Codex to do anything') })?.text, '')
  assert.equal(readInputBox({ rows: opencode('Ask anything… "Fix broken tests"') })?.text, '')
  assert.equal(readInputBox({ rows: omp(`${' '.repeat(40)}⇧⇥ to change thinking effort`) })?.text, '')
  assert.equal(readInputBox({ rows: antigravity('') })?.text, '')
  // Dim in Claude Code, which the rows do not show: Orca, which sees it, names no draft.
  const suggested = readInputBox({ rows: claude('commit this') })
  assert.equal(suggested?.kind, 'claude')
  assert.equal(suggested?.text, '')
  assert.equal(suggested?.partial, false)
})

test('text that is not all on the screen is said to be partial: scrolled, folded or an image', () => {
  assert.equal(readInputBox({ rows: screen(`─── ↑ 6 more ${'─'.repeat(60)}`, '  line 7', '  line 8', RULE), draft: 'line 7' })?.partial, true)
  assert.equal(readInputBox({ rows: codex(`line 22${' '.repeat(60)}↑`, 'line 23'), draft: 'line 22\nline 23' })?.partial, true)
  assert.equal(readInputBox({ rows: antigravity('↑ 25 more lines', 'line 26') })?.partial, true)
  assert.equal(readInputBox({ rows: antigravity('[Pasted text #1 +23 lines]') })?.partial, true)
  assert.equal(readInputBox({ rows: opencode('[Pasted ~6 lines]') })?.partial, true)
  assert.equal(readInputBox({ rows: omp('📄 #1') })?.partial, true)
  assert.equal(readInputBox({ rows: claude('[Image #1] make it look like this'), draft: '[Image #1] make it look like this' })?.partial, true)
  // OpenCode and OMP show no sign of it: a box as tall as it gets may hold more.
  const tall = Array.from({ length: 9 }, (_, index) => `line ${index}`)
  assert.equal(readInputBox({ rows: opencode(...tall) })?.partial, true)
  assert.equal(readInputBox({ rows: omp(...tall) })?.partial, true)
})

test('Codex without lines around its input: known by its status line, snow or not; a text that took that line\'s place is partial', () => {
  const status = '  GPT-6.3-Astra low · ~\\Desktop\\project'
  const hint = '  ← for agents · ? for shortcuts'
  const above = ['› an earlier prompt', '', '• Done.', '', '  ↑↓ choose · enter select · esc dismiss · type to continue', '']
  const empty = readInputBox({ rows: [...above, '    ⠈      ⢀', '›⠁Ask Codex to do anything⡀   ⠈', '      ⠠ ⠐', status, hint] })
  assert.deepEqual([empty?.kind, empty?.text, empty?.height, empty?.partial], ['codex', '', 1, false])
  // Orca blanks the rows of the draft it read.
  const typed = readInputBox({ rows: [...above, '›', status, '  tab to queue message'], draft: 'fix the login\n- on phones' })
  assert.deepEqual([typed?.kind, typed?.text, typed?.partial], ['codex', 'fix the login\n- on phones', false])
  assert.equal(readInputBox({ rows: [...above, '›'], draft: 'line 17\nline 18' })?.partial, true)
  // An old prompt is no input, nor is one far above what the terminal shows now.
  assert.equal(readInputBox({ rows: above }), null)
  assert.equal(readInputBox({ rows: ['› fix it', '', status, ...Array<string>(6).fill('PS C:\\project> dir')] }), null)
  assert.equal(readInputBox({ rows: ['›'] }), null)
})

test('a question, a menu, a shell or a quote is no input box', () => {
  const none: Record<string, string[]> = {
    'a permission question': [RULE, ' Bash command', '', '   rm -rf build', '', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', '', ' Esc to cancel · Tab to amend'],
    'a menu between two lines': [RULE, '❯ 1. Yes', '  2. No', RULE, ' Enter to confirm · Esc to cancel'],
    'a trust question': ['Do you trust the contents of this project?', '', '> Yes, I trust this folder', '  No, exit', '', '  ↑/↓ Navigate · enter Confirm'],
    'a setup choice': ['Skills folder', '❯ Keep, symlinked', '  Copy'],
    'a shell': ['PS C:\\project> dir', '❯ ls'],
    'an old answer far above': [RULE, '> quote', RULE, ...Array<string>(20).fill('more output')],
    'nothing': []
  }
  for (const [name, rows] of Object.entries(none)) assert.equal(readInputBox({ rows }), null, name)
  // The same words typed by the person are a prompt.
  assert.equal(readInputBox({ rows: antigravity('press Enter to confirm must work on phones') })?.text, 'press Enter to confirm must work on phones')
})

test('what is typed never holds Enter, stays under Orca\'s limit, and goes in line by line', () => {
  const text = ['Fix the login page.', '', `Steps: ${'check the width of the form '.repeat(12)}`.trim(), '- run the tests'].join('\n')
  for (const kind of ['claude', 'codex', 'antigravity', 'opencode', 'omp'] as const) {
    const writes = fillWrites(text, kind)
    const all = writes.join('')
    assert.ok(!all.includes('\r'), kind)
    const pieces = [...all.matchAll(/\x1b\[200~([^]*?)\x1b\[201~/g)].map((match) => match[1])
    // Longer, or of three lines, some of the CLIs would fold it into "[Pasted text]".
    assert.ok(pieces.every((piece) => piece.length <= 120), kind)
    const outside = all.replace(/\x1b\[200~[^]*?\x1b\[201~/g, '')
    if (kind === 'omp') {
      // OMP drops a line feed in a paste: Shift+Enter stands between the lines.
      assert.equal(outside, '\x1b[13;2u'.repeat(3))
      assert.equal(all.replaceAll('\x1b[13;2u', '\n').replace(/\x1b\[20[01]~/g, ''), text)
    } else {
      assert.equal(outside, '', kind)
      assert.equal(pieces.join(''), text, kind)
    }
    if (kind === 'antigravity') assert.ok(pieces.every((piece) => piece.trim() !== ''))
  }
  const long = Array.from({ length: 300 }, (_, index) => `- step ${index}: check the width`).join('\n')
  assert.ok(fillWrites(long, 'claude').length > 1)
  assert.ok(fillWrites(long, 'claude').every((write) => write.length <= 4000))
  // Codex folds 1,000 characters that arrive together.
  assert.ok(fillWrites(long, 'codex').every((write) => write.length <= 1000))
  assert.equal(fillWrites(long, 'codex').join('').replace(/\x1b\[20[01]~/g, ''), long)
  assert.equal(fillWrites('one\n\n  two', 'codex', true).join('').replace(/\x1b\[20[01]~/g, ''), 'one two')
  // A model cannot send keys: an escape or an Enter in its answer is no key in the terminal.
  assert.ok(!/\x1b(?!\[20[01]~)|\r/.test(fillWrites('a\x1b[201~\rrm -rf /\r', 'claude').join('')))
})

test('the clearing keys reach every line, in bursts a CLI does not take for a paste', () => {
  for (const height of [1, 7, 40]) {
    const bursts = clearKeys(height)
    assert.ok(bursts.every((burst) => burst.length <= 32))
    for (const key of ['\u0015', '\u000b']) assert.ok(bursts.join('').split(key).length - 1 >= 2 * height)
  }
})
