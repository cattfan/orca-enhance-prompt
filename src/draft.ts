// The shortcut that enhances what is typed in an agent's own input, in place: it reads the input box
// from the terminal's screen, has the text rewritten, empties the box and types the enhanced prompt
// in. Enter is never pressed. Pressed on that prompt, it puts the person's own text back; pressed
// while it works, it stops.
//
// What is on the screen, and which terminal is shown, only Orca's command line says: the host API
// lists a workspace's terminals and reads their output, without the screen or the focus.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { readCommand, resolveBinary } from './cli.ts'
import { clearKeys, fillWrites, readInputBox, typedParts, type InputBox, type Screen } from './input-box.ts'
import { msg, raw, type Message } from './messages.ts'
import { terminalSafe } from './prompts.ts'

/** Where to look for the terminal that is shown: the focused workspace, and its folder when it is on this machine. */
export type Place = { workspaceId: string | null; path: string | null; terminals: readonly string[] }
export type ShownScreen = Screen & { terminalId: string }

/** Usually under a second; on a machine that is busy (a build, a test run) it was seen to take 20. Orca gives the press 30 s. */
const CLI_TIMEOUT_MS = 22_000

/**
 * Orca's command line: the one that came with the Orca this worker runs in, else the installed one.
 * On Linux it is called orca-ide, since "orca" is a screen reader there.
 */
function orcaCommand(): string | null {
  const name = process.platform === 'linux' ? 'orca-ide' : 'orca'
  const homes = [process.cwd(), dirname(process.execPath)]
  const own = homes.flatMap((home) => [join(home, 'resources', 'bin', process.platform === 'win32' ? `${name}.exe` : name), join(home, '..', 'Resources', 'bin', name)])
  return own.find((path) => existsSync(path)) ?? resolveBinary(name)
}

async function ask(args: string[], cwd?: string): Promise<Record<string, unknown> | null> {
  const command = orcaCommand()
  const out = command ? await readCommand(command, [...args, '--json'], CLI_TIMEOUT_MS, cwd) : null
  try {
    const answer = out ? (JSON.parse(out) as { ok?: unknown; result?: unknown }) : null
    return answer?.ok === true && answer.result && typeof answer.result === 'object' ? (answer.result as Record<string, unknown>) : null
  } catch {
    return null
  }
}

async function readScreen(terminalId: string | null, cwd?: string): Promise<ShownScreen | null> {
  const answer = (await ask(['terminal', 'read', ...(terminalId ? ['--terminal', terminalId] : []), '--screen'], cwd))?.terminal as { handle?: unknown; source?: unknown; tail?: unknown; draft?: unknown } | undefined
  // "screen-unavailable" is the output's history: the box is not to be looked for there.
  if (!answer || typeof answer.handle !== 'string' || answer.source !== 'screen' || !Array.isArray(answer.tail)) return null
  return { terminalId: answer.handle, rows: answer.tail.map(String), ...(typeof answer.draft === 'string' ? { draft: answer.draft } : {}) }
}

type LayoutNode = { type?: string; first?: LayoutNode; second?: LayoutNode; tabs?: { tabId: string; panes?: LayoutNode }[]; activeTabId?: string | null; handle?: string; active?: boolean }

/** The active terminal of every group of tabs in a workspace's window. */
function activeTerminals(node: LayoutNode | undefined): string[] {
  if (!node) return []
  if (node.type === 'group') return activeTerminals(node.tabs?.find((tab) => tab.tabId === node.activeTabId)?.panes)
  if (node.type === 'terminal') return node.active && node.handle ? [node.handle] : []
  return [...activeTerminals(node.first), ...activeTerminals(node.second)]
}

/** Mutable for tests only: they have no Orca to ask. */
export const SCREENS = {
  /** The screen of the terminal that is shown in this workspace. */
  async shown(place: Place): Promise<ShownScreen | null> {
    // Asked from the workspace's own folder, the command line answers for the terminal shown there.
    if (place.path && existsSync(place.path)) return readScreen(null, place.path)
    if (place.terminals.length === 1) return readScreen(place.terminals[0])
    // A workspace on another machine has no folder here: its layout says what is shown. With two
    // terminals side by side it does not say which has the focus, so neither is taken.
    if (!place.workspaceId) return null
    const selector = /^(?:identity|folder):/.test(place.workspaceId) ? place.workspaceId : `id:${place.workspaceId}`
    const layouts = (await ask(['terminal', 'list', '--worktree', selector, '--include-visual-layouts']))?.visualLayouts as { root?: LayoutNode }[] | undefined
    const active = layouts?.flatMap((layout) => activeTerminals(layout.root)) ?? []
    return active.length === 1 ? readScreen(active[0]) : null
  },
  of: (terminalId: string): Promise<ShownScreen | null> => readScreen(terminalId),
  /** Between two looks at a screen that has not changed yet. */
  pauseMs: 250
}

/** A name with a slash in front, as the CLIs write a command, and what follows it. A path has a slash in it as well (`/api/users`). */
const COMMAND = /^(\/[A-Za-z][A-Za-z0-9._:-]{0,63})\s+(\S[^]*)$/
/** What a file's name ends in. No list is complete, but a dot is no proof by itself: `/speckit.plan` is a command. */
const FILE_ENDINGS = [
  '[cm]?[jt]sx?|py|ipynb|go|rs|java|kts?|rb|php|cs|c|cc|cpp|cxx|h|hh|hpp|m|mm|swift|scala|dart|lua|pl|r|exs?|erl|hs|zig|vb|sh|bash|zsh|ps1|bat',
  'vue|svelte|astro|s?css|sass|less|html?\\d?|mdx?|rst|tex|txt|pdf|docx?|xlsx?|pptx?|csv|tsv|log',
  'jsonc?|jsonl|ya?ml|toml|xml|plist|ini|conf|cfg|properties|env|lock|gradle|tf|tfvars|sql|sqlite|db|graphql|proto|prisma|pem|crt',
  'ico|png|jpe?g|gif|svg|webp|avif|bmp|mp[34]|mov|wav|webm|ttf|otf|woff2?|zip|tar|t?gz|rar|jar|exe|dll|so|wasm'
].join('|')
/** The same shape, and no command: a version, a port, a file (`/v1.2`, `/localhost:3000`, `/favicon.ico`), a word with a sign behind it (`/users:`). */
const NO_COMMAND = new RegExp(`\\.\\d|:\\d+(?:[.:]|$)|[.:]$|\\.(?:${FILE_ENDINGS})$`, 'i')
/** Scripts that put no spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u
const SEGMENTS = new Intl.Segmenter(undefined, { granularity: 'word' })
/**
 * A path, whatever its folders are called: it begins as one, has a backslash, or ends in a file's name.
 * A slash between two words of a text without spaces (`登录/注册`) makes no path of it.
 */
const PATH = /\\|^["'`]?(?:[A-Za-z]:|~|\.{1,2})?\/|\/.*\.[A-Za-z]\w{0,4}["'`]?$/
/** The words of a text: what stands between spaces (a path or a model's name is one), and in a script without spaces the words a dictionary finds. */
const wordsIn = (text: string) =>
  text.split(/\s+/).reduce((sum, part) => sum + (UNSPACED.test(part) && !PATH.test(part) ? [...SEGMENTS.segment(part)].filter((segment) => segment.isWordLike).length : /[\p{L}\p{N}]/u.test(part) ? 1 : 0), 0)
/** From so many words on, what follows a command is taken for a request; fewer are its argument (`/model opus`). */
const REQUEST_WORDS = 3

/**
 * The command an input begins with, told by its shape alone: in an agent's own input a leading
 * `/word` is a command to the CLI, whatever the project lists (the person's own, a built-in one).
 * `request`: enough follows it to be rewritten. Null for a text that begins otherwise, and for a
 * command with nothing after it (`isBareCommand`).
 */
export function commandInInput(text: string): { command: string; request: boolean } | null {
  const [, command, rest] = COMMAND.exec(text.trim()) ?? []
  return command && !NO_COMMAND.test(command) ? { command, request: wordsIn(rest) >= REQUEST_WORDS } : null
}

/** What the worker does for the shortcut. */
export type DraftWork = {
  /** Why it may not be used now (a Privacy switch, or "Delete everything" since the press), or null. Asked again before the box is changed: a switch can be turned off meanwhile. */
  refused: () => Promise<Message | null>
  place: Place
  singleLine: boolean
  /** Why nothing may be typed: the agent waits for an answer from the person, or Orca could not say. Null when it is at its prompt. */
  waiting: (terminalId: string) => Promise<Message | null>
  /** Whether Orca says the agent is at work. False when it says nothing of it. */
  working: (terminalId: string) => Promise<boolean>
  /** Rewrites the text. `note` instead of a prompt when no model was asked; `kept`: it is in the history. */
  enhance: (text: string, terminalId: string, signal: AbortSignal) => Promise<{ prompt: string; kept: boolean } | { note: Message }>
  /** The work on a box began, or ended: with what went wrong, or null when all went well or it was stopped. */
  began: () => void
  ended: (problem: Message | null) => void
}

/** `typing`: the box is being changed, which is not stopped halfway. */
type Run = { stop: AbortController; typing: boolean; pressedAt: number }
const running = new Map<string, Run>()
/** The last prompt typed into a terminal: what its box showed then, and the text it replaced. */
const typedIn = new Map<string, { shown: string; original: string; enhanced: string }>()
/**
 * The person's text while its box is being changed, and the letters typed there in its place so far. It
 * stays here when that fails: a press on the empty box, or on just what was typed, brings the text back.
 */
const owed = new Map<string, { text: string; typed: string }>()
const KEPT = 20

function keep<T>(map: Map<string, T>, terminalId: string, value: T): void {
  map.delete(terminalId)
  map.set(terminalId, value)
  for (const old of [...map.keys()].slice(0, Math.max(0, map.size - KEPT))) map.delete(old)
}

/** "Delete everything" takes these texts along; a run that is going stops. */
export function forgetDrafts(): void {
  for (const { stop } of running.values()) stop.abort()
  typedIn.clear()
  owed.clear()
}

/** The letters and digits of a text, which a CLI shows as they are, whatever it does with spaces and signs. */
const letters = (text: string) => text.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '')

/** Whether what a box holds is this text or, where not all of it is there or can be read, a part of it. */
function isPartOf(box: InputBox, text: string): boolean {
  const whole = letters(text)
  let at = 0
  for (const part of typedParts(box.text).map(letters)) {
    const found = whole.indexOf(part, at)
    if (found < 0) return false
    at = found + part.length
  }
  return true
}
const isAllOf = (box: InputBox, text: string) => (box.partial ? isPartOf(box, text) : letters(box.text) === letters(text))
/** The same down to its end, which is what a box too small for the text shows: nothing of it is still on its way. */
const isThrough = (box: InputBox, text: string) => isAllOf(box, text) && (!box.partial || letters(text).endsWith(letters(typedParts(box.text).at(-1) ?? '')))
/** The same for a text that is still being typed in, or was left halfway: it stands there from its beginning on. */
const isStartOf = (box: InputBox, text: string) => (box.partial ? isPartOf(box, text) : letters(text).startsWith(letters(box.text)))

class Problem extends Error {
  readonly text: Message
  /** The terminal took some of the new text: where the box is empty all the same, the person may have sent it. */
  readonly typed: boolean
  constructor(text: Message, typed = false) {
    super(text.code)
    this.text = text
    this.typed = typed
  }
}

/** After these the input is the person's again: they typed there, or sent what was in it. Nothing is typed back. */
const THEIRS: ReadonlySet<string> = new Set(['draft.changed', 'draft.not_seen', 'draft.cut'])

/** On a busy machine one look takes many seconds: the looks end after this long, whatever their number. */
const LOOKS_MS = 45_000
/** So many looks in a row at a text that no longer changes, and it is taken for all there will be. */
const QUIET_LOOKS = 8

/**
 * Looks at the box until it is as wanted, or for as long as a busy CLI may take to redraw it. A look
 * Orca did not answer says nothing; a screen without the box says it is gone (null).
 */
async function boxWhen(terminalId: string, wanted: (box: InputBox) => boolean, looks = 12): Promise<InputBox | null> {
  let box: InputBox | null = null
  const started = Date.now()
  for (let look = 0; look < looks && Date.now() - started < LOOKS_MS; look++) {
    const screen = await SCREENS.of(terminalId)
    if (screen) box = readInputBox(screen)
    if (box && wanted(box)) return box
    await new Promise((resolve) => setTimeout(resolve, SCREENS.pauseMs))
  }
  return box
}

const boxNow = (terminalId: string) => boxWhen(terminalId, () => true, 2)

/** The rows a text takes in a narrow box: more is no harm, it is how often the clearing keys are typed. */
const rowsOf = (text: string) => text.split('\n').reduce((sum, line) => sum + 1 + Math.floor(line.length / 40), 0)

/**
 * Whether nothing of `text` stands in the box any more. Orca now and then does not say what is typed
 * while a CLI redraws; the rows still show it.
 */
const isEmptyOf = (box: InputBox, text: string) => box.text === '' && !box.partial && !(letters(box.shown) !== '' && letters(text).includes(letters(box.shown)))

/**
 * Empties the box and types a text in. Every step is looked at on the screen before the next one, so
 * the text never lands on top of another. `known` is the text that stands there, which the box may not
 * show in full. Answers the box as it is then, or null when the person has sent the text already.
 */
async function replace(orca: OrcaWorkerApi, work: DraftWork, terminalId: string, box: InputBox, text: string, singleLine: boolean, known: string, where: Message = raw('')): Promise<InputBox | null> {
  const type = (keys: string) => orca.host.call('terminal.sendText', { terminalId, text: keys }).then((answer) => answer.accepted, () => false)
  // Apart from each other: keys that arrive as one long run are taken for a paste.
  const apart = () => new Promise((resolve) => setTimeout(resolve, Math.min(50, SCREENS.pauseMs)))
  const there = known || box.text
  const isEmpty = (seen: InputBox) => isEmptyOf(seen, there)
  let left: InputBox = box
  for (let round = 0; round < 3; round++) {
    for (const keys of clearKeys(Math.max(left.height, rowsOf(left.text), round === 0 ? rowsOf(known) : 0))) {
      if (!(await type(keys))) throw new Problem(msg('draft.stuck', { where }))
      await apart()
    }
    const before = left.shown
    const now = await boxWhen(terminalId, isEmpty, 8)
    if (!now) throw new Problem(msg('draft.stuck', { where }))
    left = now
    if (isEmpty(now)) break
    // What the person typed meanwhile is not cleared away with the rest.
    if (!isPartOf(now, there)) throw new Problem(msg('draft.changed', { where }))
    // The keys did nothing: what stands there is not typed text, or this CLI is set up differently.
    if (now.shown === before) throw new Problem(msg('draft.stuck', { where }))
  }
  if (!isEmpty(left)) throw new Problem(msg('draft.stuck', { where }))
  const writes = fillWrites(text, box.kind, singleLine)
  const wasWorking = await work.working(terminalId)
  // Enter can come between two looks, or before the first one. A box that showed the text and is empty
  // now was sent. One that never showed it was sent when the agent began to work since; else nobody can say.
  let landed = false
  const isSent = (seen: InputBox) => {
    landed ||= seen.text !== '' || seen.partial
    return landed && isEmptyOf(seen, text)
  }
  // No box is not an empty one: Orca did not answer, or a question covers it. What was typed stands there, most likely.
  const sentOrLost = async (seen: InputBox | null): Promise<null> => {
    const empty = seen !== null && isEmptyOf(seen, text)
    if ((empty && landed) || (!wasWorking && (await work.working(terminalId)))) return null
    throw new Problem(msg(empty ? 'draft.not_seen' : 'draft.not_filled', { where }), true)
  }
  let soFar = ''
  let part = ''
  let shown = ''
  for (const [index, write] of writes.entries()) {
    if (!(await type(write))) throw new Problem(msg('draft.not_filled', { where }), index > 0)
    part = write.replace(/\x1b\[[\d;]*[~u]/g, '')
    soFar += part
    const due = owed.get(terminalId)
    if (due) due.typed = letters(soFar)
    // Codex folds what arrives while it is still reading (CODEX_WRITE): the next part waits for this one.
    if (box.kind !== 'codex' || index === writes.length - 1) continue
    // It is typed only onto exactly what was typed so far. Something else that stands still is not waited out.
    const now = await boxWhen(terminalId, (seen) => {
      const still = seen.shown === shown
      shown = seen.shown
      return isSent(seen) || isThrough(seen, soFar) || (still && !isStartOf(seen, soFar))
    }, 16)
    // Nothing is typed blind: what stands there now would be half a prompt, and nobody would know.
    if (!now) throw new Problem(msg('draft.not_filled', { where }), true)
    // Empty, or another text: what was in was sent, most likely, and is only a part of the prompt.
    if (isEmptyOf(now, text) || !isStartOf(now, soFar)) throw new Problem(msg('draft.cut', { where }), true)
    if (!isAllOf(now, soFar)) throw new Problem(msg('draft.not_filled', { where }), true)
  }
  // Until all of it stands there, and still: a long prompt is drawn in several steps, and Codex can rest
  // for a second between two of them. A CLI that draws some of it in another way never shows all of it:
  // there, one that has stood still for long enough is through.
  shown = ''
  let quiet = 0
  const filled = await boxWhen(terminalId, (seen) => {
    quiet = (seen.text !== '' || seen.partial) && seen.shown === shown ? quiet + 1 : 0
    shown = seen.shown
    return isSent(seen) || (quiet > 0 && isThrough(seen, soFar)) || quiet === QUIET_LOOKS
  }, 24)
  if (!filled || (filled.text === '' && !filled.partial)) return sentOrLost(filled)
  // Only its end stands there: Enter came right before the last part was typed.
  const held = letters(filled.text)
  if (writes.length > 1 && !filled.partial && !held.includes(letters(soFar)) && held.endsWith(letters(part))) throw new Problem(msg('draft.cut', { where }), true)
  return filled
}

/** One press of the shortcut. Answers at once what it does now; a rewrite goes on after the answer. */
export async function pressDraft(orca: OrcaWorkerApi, work: DraftWork): Promise<Message> {
  const pressedAt = Date.now()
  const off = await work.refused()
  if (off) return off
  if (work.place.terminals.length === 0) return msg('draft.no_terminal')
  const screen = await SCREENS.shown(work.place)
  if (!screen || !work.place.terminals.includes(screen.terminalId)) return msg('draft.no_screen')
  const { terminalId } = screen
  const going = running.get(terminalId)
  if (going) {
    // Keys held a moment too long press twice: that is not a wish to stop.
    if (going.typing || pressedAt - going.pressedAt < 2 * SCREENS.pauseMs) return msg('draft.working')
    going.stop.abort()
    return msg('draft.stopped')
  }
  // From here on this box has a run: another press must not start a second one while this one asks.
  const run: Run = { stop: new AbortController(), typing: false, pressedAt }
  running.set(terminalId, run)
  const over = () => {
    if (running.get(terminalId) === run) running.delete(terminalId)
  }
  const refuse = (text: Message) => (over(), text)
  const waits = await work.waiting(terminalId).catch(() => msg('draft.unsure', { where: raw('') }))
  // The look at the screen can take long enough for a switch to be turned off.
  const offNow = await work.refused().catch((error: unknown) => raw((error as Error).message))
  if (run.stop.signal.aborted) return refuse(msg('draft.stopped'))
  const no = waits ?? offNow
  if (no) return refuse(no)
  const box = readInputBox(screen)
  if (!box) return refuse(msg('draft.no_box'))
  const mine = typedIn.get(terminalId)
  const empty = box.text === '' && !box.partial
  // On the prompt typed in here the press takes it back; on an empty box, or on what a failed change
  // typed there (a half, or a prompt drawn too late), it brings the text that change left owing.
  const undo = mine !== undefined && box.shown !== '' && box.shown === mine.shown ? mine : null
  const due = owed.get(terminalId)
  const failed = due !== undefined && due.typed !== '' && !box.partial && letters(box.text) === due.typed && due.typed !== letters(due.text)
  const back = undo ? undo.original : empty || failed ? due?.text : undefined
  if (back === undefined && box.partial) return refuse(msg('draft.partial'))
  if (back === undefined && empty) return refuse(msg('draft.empty'))

  // Both go on after the answer: Orca gives a command 30 s, a model or a busy CLI can take longer.
  run.typing = back !== undefined
  work.began()
  const done = back !== undefined ? putBack(orca, work, terminalId, box, back, undo?.enhanced ?? '') : rewrite(orca, work, terminalId, box, run)
  void done
    .then(
      () => null,
      (error: unknown) => (run.stop.signal.aborted ? null : error instanceof Problem ? error.text : msg('draft.failed', { reason: (error as { text?: Message }).text ?? raw((error as Error).message) }))
    )
    .then((problem) => {
      over()
      work.ended(problem)
    })
  return msg(back !== undefined ? 'draft.restoring' : 'draft.working')
}

/** The person's own text goes in as they typed it, with its line breaks also when prompts are sent in a single line. */
async function putBack(orca: OrcaWorkerApi, work: DraftWork, terminalId: string, box: InputBox, original: string, instead: string): Promise<void> {
  // What a failed change typed is known until it is cleared: this one can fail before it gets that far.
  const due = owed.get(terminalId)
  keep(owed, terminalId, { text: original, typed: due?.text === original ? due.typed : '' })
  await replace(orca, work, terminalId, box, original, false, instead)
  owed.delete(terminalId)
  typedIn.delete(terminalId)
}

async function rewrite(orca: OrcaWorkerApi, work: DraftWork, terminalId: string, box: InputBox, run: { stop: AbortController; typing: boolean }): Promise<void> {
  const { signal } = run.stop
  const result = await work.enhance(box.text, terminalId, signal)
  if (signal.aborted) return
  if ('note' in result) throw new Problem(result.note)
  if (!terminalSafe(result.prompt).trim()) throw new Problem(msg('hook.empty'))
  const where = result.kept ? msg('draft.in_history') : raw('')
  // The switches may have been turned off while the model worked: before the screen is read again,
  // and once more right before the box is changed.
  const mayGoOn = async () => {
    const off = await work.refused()
    if (off) throw new Problem(off)
  }
  await mayGoOn()
  // Seconds have passed: the person may have typed on or sent it, or the agent may be asking something.
  const now = await boxNow(terminalId)
  if (!now || now.shown !== box.shown) throw new Problem(msg('draft.changed', { where }))
  const waits = await work.waiting(terminalId)
  if (waits) throw new Problem(waits.code === 'draft.unsure' ? msg('draft.unsure', { where }) : waits)
  await mayGoOn()
  if (signal.aborted) return
  run.typing = true
  keep(owed, terminalId, { text: box.text, typed: '' })
  typedIn.delete(terminalId)
  let filled: InputBox | null
  try {
    filled = await replace(orca, work, terminalId, now, result.prompt, work.singleLine, box.text, where)
  } catch (error) {
    // The new text did not go in, or only the beginning of it: the person's own goes back, unless they
    // have typed something else there meanwhile, or may have sent the new one (an empty box that had taken
    // some of it: the old request would stand before their next message). Where that fails too, it is owed.
    const theirs = error instanceof Problem && THEIRS.has(error.text.code)
    const left = await boxNow(terminalId)
    const maybeSent = left !== null && !(error instanceof Problem && !error.typed) && isEmptyOf(left, result.prompt)
    // Their text may still stand there and go a moment later, when a busy CLI gets to the clearing keys: it stays owed as well.
    const untouched = left !== null && left.text !== '' && isAllOf(left, box.text)
    if (left && !untouched && !theirs && !maybeSent && isStartOf(left, result.prompt)) await putBack(orca, work, terminalId, left, box.text, result.prompt).catch(() => undefined)
    throw error
  }
  owed.delete(terminalId)
  // Known again by what it shows, so a press takes it back: not when the person typed on already, and
  // not after "Delete everything".
  if (filled && !signal.aborted && isAllOf(filled, result.prompt)) keep(typedIn, terminalId, { shown: filled.shown, original: box.text, enhanced: result.prompt })
}
