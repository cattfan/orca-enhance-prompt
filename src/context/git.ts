// Read-only git helpers. Fixed argument arrays, no shell; every call has a timeout and size cap.
import { execFile, spawn } from 'node:child_process'
import { killTree } from '../cli.ts'
import { isAgentConfig, isSensitive, SENSITIVE_FOLDERS, SENSITIVE_NAMES } from './files.ts'
import { redactFile } from './secrets.ts'

// core.fsmonitor=false: a repository's own config cannot make a read run a program.
const ALWAYS = ['-c', 'core.quotepath=off', '-c', 'color.ui=never', '-c', 'core.fsmonitor=false']
const options = (cwd: string) => ({ cwd, windowsHide: true, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } })

/** How long a read may take when it names no time of its own, and how many bytes a list of files and the lines of a diff may have. Tests set them. */
export const GIT_LIMITS = { ms: 4000, list: 20_000_000, diff: 4_000_000 }

/** What a command printed; its first part when it was stopped by a limit, or null then with `whole`. Null when it failed. */
export function git(
  cwd: string,
  args: string[],
  { timeoutMs = GIT_LIMITS.ms, maxBytes = 2_000_000, whole = false, signal }: { timeoutMs?: number; maxBytes?: number; whole?: boolean; signal?: AbortSignal } = {}
): Promise<string | null> {
  if (signal?.aborted) return Promise.resolve(null)
  return new Promise<string | null>((resolve) => {
    // Cancel: stop git (and anything it started) at once, the same way a CLI model is stopped.
    const onAbort = () => {
      killTree(child)
      resolve(null)
    }
    const child = execFile(
      'git',
      [...ALWAYS, ...args],
      { ...options(cwd), timeout: timeoutMs, maxBuffer: maxBytes, encoding: 'utf8' },
      (error, stdout) => {
        signal?.removeEventListener('abort', onAbort)
        if (signal?.aborted) {
          resolve(null)
          return
        }
        // A too-large output still has a useful prefix.
        if (error && (whole || !stdout)) {
          resolve(null)
          return
        }
        resolve(stdout)
      }
    )
    signal?.addEventListener('abort', onAbort, { once: true })
    // Node throws at once for a command the system refuses (a line too long): that read failed, no more.
  }).catch(() => null)
}

/** The entries of a list, each with `end` behind it. A limit can cut the last one short: half a name is another name, so that one is left out. */
const entriesOf = (out: string, end: '\0' | '\n') => out.slice(0, out.lastIndexOf(end) + 1).split(end).filter(Boolean)

export async function isGitRepo(root: string, signal?: AbortSignal): Promise<boolean> {
  return (await git(root, ['rev-parse', '--is-inside-work-tree'], { timeoutMs: 2000, signal }))?.trim() === 'true'
}

/**
 * Lockfiles by their names (package-lock.json, yarn.lock, pnpm-lock.yaml, Cargo.lock, go.sum and
 * the like): long, written by a tool, of no use in a diff or a search. Named one by one, since
 * "lock" is also in `clock.ts`, `blocklist.ts` and `unlock.ts`.
 */
const LOCKFILES = ['*.lock', '*.lockb', '*.lockfile', '*-lock.json', '*-lock.yaml', '*-lock.yml', '*.lock.json', '*.lock.hcl', 'npm-shrinkwrap.json', 'go.sum']

/** Pathspecs that keep secrets and noise out of diffs and greps: the project's folder, then what is left out. The secret names are `isSensitive`'s own list. */
export const SAFE_PATHSPECS = [
  '.',
  ...SENSITIVE_NAMES.map((name) => `:(exclude,glob,icase)**/${name}`),
  ...SENSITIVE_FOLDERS.map((folder) => `:(exclude,glob,icase)**/${folder}/**`),
  ...LOCKFILES.map((name) => `:(exclude,glob)**/${name}`),
  ':(exclude,glob)**/*.min.*',
  ':(exclude,glob)**/*.map'
]

/**
 * The branch, and a line for each changed file of the workspace (`XY path`, a rename `R  old -> new`).
 * git names the files from the repository's root. The workspace may be a folder of it: then only
 * what is in that folder is asked for, and each path is given from there, as everywhere else.
 */
export async function gitStatus(root: string, signal?: AbortSignal): Promise<{ branchLine: string; changed: string[] } | null> {
  const [out, folder] = await Promise.all([
    git(root, ['status', '--porcelain=v1', '-z', '-b', '--untracked-files=normal', '--', '.'], { maxBytes: GIT_LIMITS.list, signal }),
    git(root, ['rev-parse', '--show-prefix'], { signal })
  ])
  // Without the folder's own path no pattern could be held against the names.
  if (out === null || folder === null) return null
  const prefix = folder.replace(/\r?\n$/, '')
  const own = (path: string) => (path.startsWith(prefix) ? path.slice(prefix.length) : path) || './'
  const fields = entriesOf(out, '\0')
  const branchLine = fields[0]?.startsWith('##') ? fields.shift()!.slice(3) : ''
  const changed: string[] = []
  for (let index = 0; index < fields.length; index++) {
    const [state, path] = [fields[index].slice(0, 3), own(fields[index].slice(3))]
    if (!/[RC]/.test(state)) changed.push(state + path)
    // Of a rename or a copy the old name comes second.
    else if (++index < fields.length) changed.push(`${state}${own(fields[index])} -> ${path}`)
  }
  return { branchLine, changed }
}

/** Both names of a status line ("R  old -> new"), unquoted. */
export function statusLinePaths(line: string): string[] {
  return line
    .slice(3)
    .split(' -> ')
    .map((path) => path.replace(/^"|"$/g, ''))
    .filter(Boolean)
}

export function changedPaths(statusLines: string[]): string[] {
  return statusLines
    .map((line) => (line.slice(3).split(' -> ').pop() ?? '').replace(/^"|"$/g, ''))
    .filter(Boolean)
}

export async function gitLog(root: string, count: number, signal?: AbortSignal): Promise<string | null> {
  return git(root, ['log', `-n${count}`, '--no-merges', '--pretty=format:%h %s (%cr)'], { signal })
}

/**
 * How every diff is asked for. The person's own git settings must not change what is read below: the
 * name in `diff --git a/… b/…` decides how a file is masked (`redactDiff`), so its prefixes are
 * given here, and no colour stands in front of it; no program of theirs writes the lines
 * (`textconv` may show what a file keeps encrypted); a submodule is one line, not its files; and
 * renames are looked for up to git's usual limit, or the new name of a secret file is a new file.
 * Paths are relative to the workspace, which may be a folder of the repository, as everywhere else.
 */
const DIFF = ['diff', 'HEAD', '-M', '-l1000', '--relative', '--no-color', '--no-ext-diff', '--no-textconv', '--submodule=short', '--src-prefix=a/', '--dst-prefix=b/']

/** Room for the paths of a diff on git's command line: Windows takes 32,767 characters in all. */
const MAX_DIFF_PATHS = 20_000

/**
 * Paths of every changed file (both sides of a rename or copy), from `git diff HEAD --name-status -z`.
 * Exported for tests.
 */
export function parseNameStatus(out: string): string[][] {
  const fields = out.split('\0').filter(Boolean)
  const entries: string[][] = []
  for (let index = 0; index < fields.length; ) {
    const status = fields[index++]
    const sides = /^[RC]/.test(status) ? 2 : 1
    entries.push(fields.slice(index, index + sides))
    index += sides
  }
  return entries
}

/**
 * Uncommitted changes, without any file that may hold secrets (`isSensitive`) or that `allow` refuses
 * (the person's exclude patterns). A rename or copy is left out whole when either side is refused,
 * so renaming `secrets.json` to `data.json` does not show its content. git is given the files it may
 * show, never those it may not: a list that does not fit shows less, not more. In the files that are
 * shown, a value that is certainly a credential is masked, and in a file that is not program code a
 * value under a name that says it holds a secret as well (`redactDiff`); the code around it stays.
 */
export async function gitDiff(
  root: string,
  maxChars: number,
  allow: (path: string) => boolean = () => true,
  signal?: AbortSignal
): Promise<{ stat: string; diff: string } | null> {
  // Every changed path is asked for, the secret ones too: were those left out here by pathspec,
  // git would report the new name of a renamed secret file as a new file, and its content would
  // be shown. `isSensitive` decides below, on both sides of a rename. All of the list or no diff: a
  // path git did not get to name may be one to refuse, in a folder that has the name of a shown file.
  const names = await git(root, [...DIFF, '--name-status', '-z', '--', '.'], { maxBytes: GIT_LIMITS.list, whole: true, signal })
  if (names === null) return null
  const changes = parseNameStatus(names)
  // What is refused, and the folders above it: git takes a name for all that is below it too, so a
  // file that gave its name to a folder would bring the folder's files along.
  const refused = new Set<string>()
  for (const paths of changes) {
    // An MCP configuration or an agent tool's settings file holds tokens by design: its changed
    // lines are not shown either, also when git tracks the file.
    if (!paths.some((path) => isSensitive(path) || isAgentConfig(path) || !allow(path))) continue
    for (const path of paths) for (let end = path.length; end > 0; end = path.lastIndexOf('/', end - 1)) refused.add(path.slice(0, end))
  }
  const open = changes.filter((paths) => !paths.some((path) => refused.has(path)))
  const pathspecs: string[] = []
  let shown = 0
  for (let room = MAX_DIFF_PATHS; shown < open.length; shown++) {
    const added = open[shown].map((path) => `:(literal)${path}`)
    // (Each with its blank and, for a name with a blank in it, its quotes.)
    room -= added.reduce((sum, spec) => sum + spec.length + 3, 0)
    if (room < 0) break
    pathspecs.push(...added)
  }
  // With no path named, git would show every file.
  if (shown === 0) return null
  pathspecs.push(...SAFE_PATHSPECS.slice(1))
  const stat = await git(root, [...DIFF, '--stat=100', '--', ...pathspecs], { signal })
  if (stat === null || !stat.trim()) {
    return null
  }
  const lines = (await git(root, [...DIFF, '-U2', '--', ...pathspecs], { maxBytes: GIT_LIMITS.diff, signal })) ?? ''
  // (Whole lines: of a key that a limit cut in two the first half would not be known as one.)
  const diff = lines.slice(0, lines.lastIndexOf('\n') + 1)
  const more = shown < open.length ? `\n…(${open.length - shown} more changed files)` : ''
  // A key pasted into a source file is in the diff too: masked where it is certainly one.
  return { stat: stat.trim() + more, diff: diff.length > maxChars ? `${maskedStart(diff, maxChars)}\n…(diff truncated)` : redactDiff(diff) }
}

/**
 * A diff, masked file by file, each part as the file's own lines are (`redactFile`): the changed
 * lines of a configuration file or a shell script lose a value without quotes, those of program
 * code keep reading as code. A text that is no diff is masked as code.
 */
export function redactDiff(diff: string): string {
  return diff
    .split(/^(?=diff --git )/m)
    .map((part) => redactFile((/^diff --git .* "?b\/(.*)$/m.exec(part)?.[1] ?? '').replace(/"$/, ''), part))
    .join('')
}

/**
 * The first `maxChars` characters of a long text, masked. Only whole lines are masked: a key that
 * the cut would split is not recognised, and its first part must not be shown. So the text is cut
 * with some to spare, its unfinished last line is dropped, it is masked, and then cut to length;
 * what the second cut splits is text the masking has already been over. Exported for tests.
 */
export function maskedStart(text: string, maxChars: number): string {
  const spare = text.slice(0, maxChars + 2000)
  if (spare.length === text.length) return redactDiff(text).slice(0, maxChars)
  // The last line of `spare` is unfinished. With a line break after `maxChars` it is simply left
  // out; in one very long line (minified code), the unfinished last word is.
  let end = spare.lastIndexOf('\n')
  if (end < maxChars) {
    end = spare.length
    while (end > 0 && !/\s/.test(spare[end - 1])) end--
  }
  return redactDiff(spare.slice(0, end)).slice(0, maxChars)
}

export async function gitFiles(root: string, signal?: AbortSignal): Promise<string[] | null> {
  const out = await git(root, ['ls-files', '-co', '--exclude-standard'], { maxBytes: GIT_LIMITS.list, timeoutMs: 6000, signal })
  // (In a merge conflict git lists a file once for each side.)
  return out === null ? null : [...new Set(entriesOf(out, '\n'))].slice(0, 50_000)
}

/** The words that begin a declaration, in the languages people mostly write. */
const DECLARES = '(function|class|interface|type|enum|const|let|def|fn|func|fun|struct|trait|impl|module|namespace|object|record|protocol)'
/** What a line declares: the name after the last of such words (`enum class LoginState`, `let mut login_count`; in Go a method has its receiver in between). */
const DECLARED = new RegExp(`(?:^|\\W)${DECLARES}\\s+(?:(?:${DECLARES.slice(1, -1)}|mut)\\s+)*(?:\\([^)]*\\)\\s*)?([\\w$]+)`, 'gi')

/**
 * A search by content whatever the person's git settings say of its output: the path, a NUL, the
 * line. Without colour, line numbers, columns or paths from the repository's root, and not in the
 * submodules, which git refuses to search together with the files it does not track.
 */
const GREP = ['-c', 'submodule.recurse=false', '-c', 'grep.lineNumber=false', '-c', 'grep.column=false', '-c', 'grep.fullName=false', 'grep', '-z', '-I', '-i', '--no-color', '--untracked', '--exclude-standard']

/** How long a search may take, and after how many characters of lines a word that is everywhere is searched no further. Tests set them. */
export const SEARCH_LIMITS = { ms: 8000, chars: 4_000_000 }

export type Search = {
  /** Per word, how many lines of each file hold it (whatever the letters' case). */
  counts: Map<string, number>[]
  /** Per word, how many lines of each file declare a name that holds it (`export function loginForm` for "login"). */
  declared: Map<string, number>[]
  /** The time was over before git had read every file: files are missing. */
  cut: boolean
}

/**
 * Searches the project for all words at once. One `git grep` for each word, side by side, took so
 * long in a repository of 30,000 files that every one was stopped halfway.
 *
 * git prints every line that holds a word, which is a lot for a word that is in every file. Once
 * that much has come (`SEARCH_LIMITS.chars`), a word found in more than `commonAbove` files is not
 * asked for again: the ranking takes no account of it (`contentScores`). The search then starts
 * anew, for that word only with the lines that declare a name with it; and when those are too
 * many as well, without it.
 */
export async function gitSearch(root: string, words: readonly string[], commonAbove: number, signal?: AbortSignal): Promise<Search> {
  const counts = words.map(() => new Map<string, number>())
  const declared = words.map(() => new Map<string, number>())
  /** What is still asked for, per word: every line with it, the lines that declare a name with it, nothing. */
  const asked = words.map((): 'lines' | 'names' | 'nothing' => 'lines')
  // A text in backticks may have several lines: each line of it is looked for. (A pasted blob that
  // reads as one endless word is in no file, and would not fit on git's command line.)
  const pieces = words.map((word) => word.split('\n').map((piece) => piece.trim()).filter((piece) => piece && piece.length <= 500))
  const deadline = Date.now() + SEARCH_LIMITS.ms
  const add = (to: Map<string, number>, path: string) => to.set(path, (to.get(path) ?? 0) + 1)
  for (;;) {
    words.forEach((_, index) => {
      if (asked[index] === 'lines') counts[index] = new Map()
      if (asked[index] !== 'nothing') declared[index] = new Map()
    })
    const lines = pieces.filter((_, index) => asked[index] === 'lines').flat()
    const names = words.filter((word, index) => asked[index] === 'names' && /^\w+$/.test(word))
    const patterns =
      names.length === 0
        ? ['-F', ...lines.flatMap((piece) => ['-e', piece])]
        : ['-E', ...[...lines.map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `(^|[^[:alnum:]_])${DECLARES}[[:space:]]+(mut[[:space:]]+)?(\\([^)]*\\)[[:space:]]*)?[[:alnum:]_$]*(${names.join('|')})`].flatMap((pattern) => ['-e', pattern])]
    if (patterns.length === 1) return { counts, declared, cut: false }
    let chars = 0
    let check = SEARCH_LIMITS.chars
    const end = await gitLines(root, [...GREP, ...patterns, '--', ...SAFE_PATHSPECS], deadline - Date.now(), signal, (line) => {
      const at = line.indexOf('\0')
      if (at < 0) return true
      const path = line.slice(0, at)
      const text = line.slice(at + 1)
      const lower = text.toLowerCase()
      let found: string[] | null = null
      words.forEach((word, index) => {
        if (asked[index] === 'nothing' || !pieces[index].some((piece) => lower.includes(piece))) return
        if (asked[index] === 'lines') add(counts[index], path)
        found ??= [...text.slice(0, 400).matchAll(DECLARED)].map((entry) => entry[2].toLowerCase())
        if (found.some((name) => name.includes(word))) add(declared[index], path)
      })
      chars += line.length
      if (chars < check) return true
      // (Now and then, not at each line: words that are everywhere then go together, in one new start.)
      check += SEARCH_LIMITS.chars
      let fewer = false
      words.forEach((_, index) => {
        if (asked[index] === 'nothing' || (asked[index] === 'lines' ? counts : declared)[index].size <= commonAbove) return
        asked[index] = declared[index].size > commonAbove ? 'nothing' : 'names'
        fewer = true
      })
      return !fewer
    })
    if (end !== 'stopped') return { counts, declared, cut: end === 'cut' }
  }
}

/**
 * Hands over what git prints line by line, so that a long output is never held as a whole. It ends
 * when git does (`done`), when `onLine` answers false (`stopped`), or when the time is over or the
 * run is cancelled (`cut`); git is stopped then.
 */
function gitLines(cwd: string, args: string[], timeoutMs: number, signal: AbortSignal | undefined, onLine: (line: string) => boolean): Promise<'done' | 'stopped' | 'cut'> {
  if (signal?.aborted || timeoutMs <= 0) return Promise.resolve('cut')
  return new Promise((resolve) => {
    const child = spawn('git', [...ALWAYS, ...args], { ...options(cwd), stdio: ['ignore', 'pipe', 'ignore'] })
    let rest = ''
    let over = false
    const finish = (end: 'done' | 'stopped' | 'cut') => {
      if (over) return
      over = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (end !== 'done') {
        child.stdout.destroy()
        killTree(child)
      }
      resolve(end)
    }
    const onAbort = () => finish('cut')
    const timer = setTimeout(onAbort, timeoutMs)
    signal?.addEventListener('abort', onAbort, { once: true })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (over) return
      // (A very long line comes in many pieces: they are put together once, at its end.)
      if (!chunk.includes('\n')) {
        rest += chunk
        return
      }
      const lines = (rest + chunk).split('\n')
      rest = lines.pop() ?? ''
      for (const line of lines) {
        if (!onLine(line)) {
          finish('stopped')
          return
        }
      }
    })
    // No git, or one that refuses: nothing was found, as with a repository it cannot read.
    child.on('error', () => finish('done'))
    child.on('close', () => finish('done'))
  })
}
