// The box an agent's CLI draws for the prompt being typed: found on the terminal's screen and read,
// and the keys that empty it and fill it again. Rows of text in, text and keys out: no Orca and no
// process here (src/draft.ts does that part).
//
// Each shape below was looked at in the CLI itself. A screen that has none of them, or a menu in the
// same frame, is no input box: then nothing is typed.
import { PASTE_END, PASTE_START, SEND_CHUNK, terminalSafe } from './prompts.ts'

export type BoxKind = 'claude' | 'codex' | 'antigravity' | 'opencode' | 'omp'

/**
 * A terminal's screen as `orca terminal read --screen` answers it. `draft` is what Orca itself read
 * as typed, in a box it knows: it sees the colours, so it tells a dim suggestion from text, which the
 * rows cannot. The rows it read it from are blank then.
 */
export type Screen = { rows: string[]; draft?: string }

export type InputBox = {
  kind: BoxKind
  /** What the person typed, '' for an empty box (a placeholder or a suggestion is not typed text). Of a `partial` one, what can be read. */
  text: string
  /** The row of the screen its text begins on, and how many rows it takes. */
  top: number
  height: number
  /** Not all of it can be read: it is taller than the box, or holds a folded paste or an image. */
  partial: boolean
  /** What the box shows, all of it, to know the same box again (`squash`). */
  shown: string
}

/** The last row of that kind, or -1. */
function lastRow(rows: string[], wanted: (row: string) => boolean): number {
  let index = rows.length - 1
  while (index >= 0 && !wanted(rows[index])) index--
  return index
}

/** A line across the box. */
const isRule = (row: string) => /^\s*[─━]{3}/.test(row) && (row.match(/[─━]/g)?.length ?? 0) >= 20
/** The upper one, in which Claude Code writes: "─── ↑ 6 more ───", the session's name ("─ Fix the login (Branch) ─"). */
const isUpperRule = (row: string) => isRule(row) || (/^\s*[─━].*[─━]\s*$/.test(row) && row.trim().length >= 20)
/** What stands in a box for something that is not on the screen: clearing the box would lose it. */
const FOLDED = /\[(?:Pasted|Image|File|Audio|Video)\b[^\]\n]{0,80}\]|📄 ?#\d/iu
/** The parts of a box's text that stand there as they were typed, without what the CLI folded. */
export const typedParts = (text: string) => text.split(new RegExp(FOLDED, 'giu'))
/** The foot of a question or a menu: Enter there chooses, it does not send a prompt. */
const MENU = /\benter\b.{0,3}\s(?:to )?(?:confirm|select|continue|submit)|\besc\b.{0,3}\s(?:to )?cancel/i
/** What an empty box shows, where Orca's own reading does not say so. */
const PLACEHOLDER: Record<BoxKind, RegExp> = {
  claude: /^$/,
  codex: /^(?:Ask Codex to do anything|Ask a follow-up question)$/,
  antigravity: /\(shift\+tab to cycle\)$/,
  opencode: /^Ask anything(?:…|\.{3})/,
  omp: /^\s{5,}/
}
/** Rows a box may have around it below: a status line, hints, the agents' list. */
const ROWS_BELOW = 12

const isWide = (char: string) => /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}/u.test(char)
/** How many columns a text takes. */
const cells = (text: string) => [...text].reduce((sum, char) => sum + (isWide(char) ? 2 : /\p{M}/u.test(char) ? 0 : 1), 0)

/**
 * The lines as they were typed: a CLI breaks a long line to fit its box, and that break is no line
 * break. A row was broken where the next word had no room left in it.
 */
function unwrap(rows: string[], room: number): string {
  const lines: string[] = []
  let before = ''
  for (const row of rows) {
    const word = /^\S+/.exec(row)?.[0]
    if (word && before) {
      const wide = isWide([...word][0])
      const last = /\S+$/.exec(before)?.[0] ?? ''
      if (cells(before) + (wide ? 2 : 1 + cells(word)) > room) {
        // Text without spaces (Chinese, Japanese), or one long word cut in two, goes on as it was.
        const glued = (wide && isWide([...last].at(-1) ?? '')) || cells(last) + cells(word) > room
        lines[lines.length - 1] += (glued ? '' : ' ') + row
        before = row
        continue
      }
    }
    lines.push(row)
    before = row
  }
  return lines.join('\n').trim()
}

/** The same text whatever breaks and spaces it is shown with. */
export const squash = (text: string) => text.replace(/\s+/g, '')

function box(kind: BoxKind, top: number, rows: string[], room: number, cut = false): InputBox {
  const text = unwrap(rows.map((row) => row.trimEnd()), room)
  const empty = PLACEHOLDER[kind].test(rows.join('\n').trimEnd())
  return { kind, text: empty ? '' : text, top, height: rows.length, partial: !empty && (cut || FOLDED.test(text)), shown: squash(rows.join('')) }
}

/** Claude Code, Codex (while it starts) and Antigravity: between two lines, after a sign of their own. */
function framed(screen: Screen): InputBox | null {
  const { rows } = screen
  const bottom = lastRow(rows, isRule)
  const top = lastRow(rows.slice(0, Math.max(0, bottom)), isUpperRule)
  if (top < 0 || bottom - top < 2 || rows.slice(bottom + 1).filter((row) => row.trim()).length > ROWS_BELOW) return null
  const inside = rows.slice(top + 1, bottom)
  // Scrolled out at the top: the first row has no sign, and the line above says how much is hidden.
  if (/↑ \d+ more/.test(rows[top])) return { kind: 'claude', text: (screen.draft ?? inside.join('\n')).trim(), top: top + 1, height: inside.length, partial: true, shown: squash(rows[top] + inside.join('') + (screen.draft ?? '')) }
  const sign = /^\s?([❯›>])(?:\s|$)/.exec(inside[0])
  if (!sign) return null
  const kind: BoxKind = sign[1] === '❯' ? 'claude' : sign[1] === '›' ? 'codex' : 'antigravity'
  const indent = sign[0].trimEnd().length + 1
  const content = inside.map((row, index) => (index === 0 ? row.slice(indent) : row.replace(new RegExp(`^ {0,${indent}}`), '')))
  const cut = /^↑ \d+ more/.test(content[0]) || /\s{3,}↑\s*$/.test(content[0])
  if (cut) content[0] = content[0].replace(/^↑ \d+ more(?: lines)?\s*/, '').replace(/\s+↑\s*$/, '')
  const read = box(kind, top + 1, content, cells(rows[bottom].trimEnd()) - 4, cut)
  const typed = screen.draft?.trim() ?? ''
  if (typed) return { ...read, text: typed, partial: cut || FOLDED.test(typed), shown: squash(typed) }
  // Claude Code offers a next prompt in the empty box, and Codex an example, in words like any other:
  // only Orca, which sees that they are dim, can tell them from typed text, and it named none.
  return kind === 'antigravity' ? read : { ...read, text: '', partial: false }
}

/** The dots Codex lets drift around its box (snow, in December). */
const SNOW = /[\u2800-\u28ff]/g
/** Codex's status line, the model first: "gpt-5.4 high · ~/project". */
const CODEX_STATUS = /^\s*(?:gpt-|codex-|o\d)\S*(?:\s+[\w-]+){0,2}\s+[·•]\s+\S/i

/** Codex with no lines around its box: its sign, the text, an empty row, its status line. */
function open(screen: Screen): InputBox | null {
  const rows = screen.rows.map((row) => row.replace(SNOW, ' ').trimEnd())
  const at = lastRow(rows, (row) => /^›(?:\s|$)/.test(row))
  if (at < 0) return null
  const typed = screen.draft?.trim() ?? ''
  const below = rows.slice(at + 1)
  const status = below.findIndex((row) => CODEX_STATUS.test(row))
  // A text taller than the screen has room for takes the status line's place, and Orca reads its end only.
  const scrolled = status < 0 && typed !== '' && rows[at] === '›' && below.every((row) => !row)
  if (status < 0 && !scrolled) return null
  if (below.slice(status + 1).filter(Boolean).length > 3) return null
  const content = [rows[at].slice(2), ...below.slice(0, Math.max(0, status))]
  if (content.slice(1).some((row) => /^\S/.test(row))) return null
  while (content.length > 1 && !content[content.length - 1]) content.pop()
  return { kind: 'codex', text: typed, top: at, height: content.length, partial: scrolled || FOLDED.test(typed), shown: squash(typed || content.join('')) }
}

/** The tallest an unmarked box gets before it scrolls without saying so: a third of the screen. */
const fullHeight = (screen: Screen) => Math.max(6, Math.floor(screen.rows.length / 3))

/** The first `width` columns of a row. */
function upTo(row: string, width: number): string {
  let at = 0
  let out = ''
  for (const char of row) {
    at += cells(char)
    if (at > width) break
    out += char
  }
  return out
}

/** OpenCode: a bar on the left, closed by a corner, with the mode and the model on its last row. */
function barred(screen: Screen): InputBox | null {
  const { rows } = screen
  const corner = lastRow(rows, (row) => /^\s*╹▀{10,}/.test(row))
  if (corner < 0) return null
  // The box ends where its lower edge does: a wide terminal can have a column of its own beside it.
  const edge = /^\s*╹▀+/.exec(rows[corner])?.[0] ?? ''
  let top = corner
  while (top > 0 && /^\s*┃/.test(rows[top - 1])) top--
  const inside = rows.slice(top, corner).map((row) => upTo(row, cells(edge)).replace(/^\s*┃ {0,2}/, '').trimEnd())
  // An empty row, the text, an empty row, the row with the model.
  if (inside.length < 4 || inside[0] || inside.at(-2) || !inside.at(-1)) return null
  const content = inside.slice(1, -2)
  return box('opencode', top + 1, content, cells(edge.trim()) - 5, content.length >= fullHeight(screen))
}

/** OMP: a status line, and the text below it after a corner. */
function cornered(screen: Screen): InputBox | null {
  const { rows } = screen
  const at = lastRow(rows, (row) => /^\s?╰─(?: |$)/.test(row))
  if (at < 1 || !/[─━]{3,}\s*$/.test(rows[at - 1])) return null
  const end = lastRow(rows, (row) => row.trim() !== '')
  const content = rows.slice(at, end + 1).map((row, index) => (index === 0 ? row.replace(/^\s?╰─ ?/, '') : row.replace(/^ {0,3}/, '')))
  return box('omp', at, content, cells(rows[at - 1].trimEnd()) - 4, content.length >= fullHeight(screen))
}

/** The input box on this screen, or null when there is none to be sure of. */
export function readInputBox(screen: Screen): InputBox | null {
  const found = open(screen) ?? framed(screen) ?? barred(screen) ?? cornered(screen)
  if (!found) return null
  // A menu can stand in the same frame, its first choice marked as a prompt is. Its foot tells, in
  // the frame or below it; the same words in what the person typed do not.
  const typed = squash(found.text)
  const foot = (row: string) => MENU.test(row) && !typed.includes(squash(row.replace(/^[\s❯›>┃╰─]+/, '')))
  return screen.rows.slice(found.top).some(foot) ? null : found
}

/**
 * The keys that empty a box of that height: "delete to the start of the line" and "to its end",
 * often enough for every line and the break before it. In short bursts: Claude Code takes 64 bytes
 * at once for a paste.
 */
export function clearKeys(height: number): string[] {
  const times = 2 * height + 3
  const bursts = (key: string) => Array.from({ length: Math.ceil(times / 32) }, (_, index) => key.repeat(Math.min(32, times - index * 32)))
  return [...bursts('\u0015'), ...bursts('\u000b')]
}

/** A paste longer than this, or of three lines, is folded into "[Pasted text]" by some of the CLIs. */
const PIECE = 120
/**
 * On Windows no paste reaches Codex as one: it takes all that arrives without a pause for a paste of
 * its own, and folds it from 1,000 characters on. So its writes stay below, and each waits until the
 * one before is on the screen (src/draft.ts); a pause alone did not do, it was still busy reading.
 */
const CODEX_WRITE = 1000
/** Shift+Enter, as terminals with the newer keyboard protocol send it: a line break to OMP. */
const SHIFT_ENTER = '\u001b[13;2u'

/**
 * The text as pastes for that box, in writes Orca (SEND_CHUNK) and the CLI take. It goes in line by
 * line, so the person sees all of it and not "[Pasted text #1 +12 lines]".
 *
 * There is never a carriage return in it: that is Enter, and Codex sent a prompt off by one inside
 * a paste. A line feed inside a paste is a line break to every CLI here but OMP, which drops it (and
 * takes one outside a paste for Enter), so OMP gets Shift+Enter between the lines.
 */
export function fillWrites(text: string, kind: BoxKind, singleLine = false): string[] {
  const safe = terminalSafe(text).trim()
  const lines = singleLine ? [safe.split('\n').map((line) => line.trim()).filter(Boolean).join(' ')] : safe.split('\n')
  const most = kind === 'codex' ? CODEX_WRITE : SEND_CHUNK
  const writes: string[] = []
  let write = ''
  const put = (keys: string) => {
    if (write && write.length + keys.length > most) {
      writes.push(write)
      write = ''
    }
    write += keys
  }
  const add = (piece: string) => put(PASTE_START + piece + PASTE_END)
  let breaks = ''
  lines.forEach((line, index) => {
    if (index > 0 && kind === 'omp') put(SHIFT_ENTER)
    else if (index > 0) breaks += '\n'
    // Antigravity drops a paste that is only a line break: an empty line goes in with the next one.
    if (!line && kind === 'antigravity') return
    let piece = breaks
    breaks = ''
    for (const char of line) {
      if (piece.length + char.length > PIECE) {
        add(piece)
        piece = ''
      }
      piece += char
    }
    if (piece) add(piece)
  })
  if (write) writes.push(write)
  return writes
}
