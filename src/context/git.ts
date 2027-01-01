// Read-only git helpers. Fixed argument arrays, no shell; every call has a timeout and size cap.
import { execFile } from 'node:child_process'
import { killTree } from '../cli.ts'
import { isAgentConfig, isSensitive, SENSITIVE_FOLDERS, SENSITIVE_NAMES } from './files.ts'
import { redactFile } from './secrets.ts'

export function git(
  cwd: string,
  args: string[],
  options: { timeoutMs?: number; maxBytes?: number; signal?: AbortSignal } = {}
): Promise<string | null> {
  const { signal } = options
  if (signal?.aborted) return Promise.resolve(null)
  return new Promise<string | null>((resolve) => {
    // Cancel: stop git (and anything it started) at once, the same way a CLI model is stopped.
    const onAbort = () => {
      killTree(child)
      resolve(null)
    }
    const child = execFile(
      'git',
      // core.fsmonitor=false: a repository's own config cannot make a read run a program.
      ['-c', 'core.quotepath=off', '-c', 'color.ui=never', '-c', 'core.fsmonitor=false', ...args],
      {
        cwd,
        timeout: options.timeoutMs ?? 4000,
        maxBuffer: options.maxBytes ?? 2_000_000,
        windowsHide: true,
        encoding: 'utf8',
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }
      },
      (error, stdout) => {
        signal?.removeEventListener('abort', onAbort)
        if (signal?.aborted) {
          resolve(null)
          return
        }
        // git grep exits 1 when nothing matched; a too-large output still has a useful prefix.
        if (error && !stdout) {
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

export async function gitStatus(root: string, signal?: AbortSignal): Promise<{ branchLine: string; changed: string[] } | null> {
  const out = await git(root, ['status', '--porcelain=v1', '-b', '--untracked-files=normal'], { signal })
  if (out === null) {
    return null
  }
  const lines = out.split('\n').filter(Boolean)
  const branchLine = lines[0]?.startsWith('##') ? lines.shift()!.slice(3) : ''
  return { branchLine, changed: lines }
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
  // be shown. `isSensitive` decides below, on both sides of a rename.
  const names = await git(root, [...DIFF, '--name-status', '-z', '--', '.'], { signal })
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
  const diff = (await git(root, [...DIFF, '-U2', '--', ...pathspecs], { maxBytes: 4_000_000, signal })) ?? ''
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
  const out = await git(root, ['ls-files', '-co', '--exclude-standard'], { maxBytes: 16_000_000, timeoutMs: 6000, signal })
  // (In a merge conflict git lists a file once for each side.)
  return out === null ? null : [...new Set(out.split('\n'))].filter(Boolean).slice(0, 50_000)
}

/** Per file, how many lines contain `word` (case-insensitive, fixed string). */
export async function gitGrepCount(root: string, word: string, signal?: AbortSignal): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  const out = await git(root, ['grep', '-c', '-I', '-i', '-F', '--untracked', '--exclude-standard', '-e', word, '--', ...SAFE_PATHSPECS], {
    maxBytes: 4_000_000,
    timeoutMs: 5000,
    signal
  })
  for (const line of (out ?? '').split('\n')) {
    const match = /^(.+):(\d+)$/.exec(line)
    if (match) counts.set(match[1], Number(match[2]))
  }
  return counts
}

/** The words that begin a declaration, in the languages people mostly write. */
const DECLARES = '(function|class|interface|type|enum|const|let|def|fn|func|fun|struct|trait|impl|module|namespace|object|record|protocol)'

/**
 * Per word, how many lines of each file declare a name that holds it (`export function loginForm` for
 * "login"), in one search for all of them. Only words that can be part of a name are looked for.
 */
export async function gitGrepDeclared(root: string, words: readonly string[], signal?: AbortSignal): Promise<Map<string, number>[]> {
  const counts = words.map(() => new Map<string, number>())
  const names = words.filter((word) => /^\w+$/.test(word))
  if (names.length === 0) return counts
  // (A method in Go has its receiver between the word and the name.)
  const pattern = `(^|[^[:alnum:]_])${DECLARES}[[:space:]]+(mut[[:space:]]+)?(\\([^)]*\\)[[:space:]]*)?[[:alnum:]_$]*(${names.join('|')})`
  const out = await git(root, ['grep', '-n', '-I', '-i', '-E', '--untracked', '--exclude-standard', '-e', pattern, '--', ...SAFE_PATHSPECS], {
    maxBytes: 4_000_000,
    timeoutMs: 5000,
    signal
  })
  // (The name is after the last of such words: `enum class LoginState`, `let mut login_count`.)
  const declared = new RegExp(`(?:^|\\W)${DECLARES}\\s+(?:(?:${DECLARES.slice(1, -1)}|mut)\\s+)*(?:\\([^)]*\\)\\s*)?([\\w$]+)`, 'gi')
  // (The lines of a file with Windows line ends come with their carriage return.)
  for (const line of (out ?? '').split(/\r?\n/)) {
    const match = /^(.+?):\d+:(.*)$/.exec(line)
    if (!match) continue
    const found = [...match[2].slice(0, 400).matchAll(declared)].map((entry) => entry[2].toLowerCase())
    words.forEach((word, index) => {
      if (found.some((name) => name.includes(word))) counts[index].set(match[1], (counts[index].get(match[1]) ?? 0) + 1)
    })
  }
  return counts
}
