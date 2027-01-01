// File listing (git or a bounded walk), path filters, tree summaries and snippets.
import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { ignoresEntry, parseIgnore, type IgnoreFile } from './gitignore.ts'
import { across, character, ends, folders, globOf, inName, sameForm, type Glob, type Piece } from './glob.ts'

const WALK_SKIP = new Set([
  '.git', 'node_modules', '.orca', 'dist', 'build', 'out', 'target', '.next', '.nuxt', '.venv', 'venv',
  '__pycache__', '.cache', 'coverage', 'vendor', '.idea', '.vscode', '.turbo', '.svelte-kit', 'Pods'
])

/** Hidden directories that hold agent rules, skills, commands, specs and CI workflows. */
export const AGENT_DOTDIRS = new Set(['.claude', '.agents', '.codex', '.gemini', '.cursor', '.specify', '.openspec', '.github'])

/**
 * Root-level local files that are often gitignored and therefore missed by `git ls-files`: asked
 * for by name. `.mcp.json` gives the names of its servers; `CLAUDE.local.md` is only noticed (the
 * project uses Claude Code), never read: see `isPersonalNotes`.
 */
export const LOCAL_AGENT_FILES = ['CLAUDE.local.md', '.mcp.json']

/**
 * `CLAUDE.local.md`, at the root, in `.claude/` or in a folder of the project: a person's own
 * notes for Claude Code, kept out of git by convention. Claude Code reads the file itself; the
 * rewriter does not. It is no rule file, it is in no file list, `readText` refuses it also when
 * it is named under "Always include files", and its changes are in neither the status nor the diff.
 */
const PERSONAL_NOTES = /(^|\/)CLAUDE\.local\.md$/i

export function isPersonalNotes(path: string): boolean {
  return PERSONAL_NOTES.test(path)
}

/**
 * Names of files that hold credentials by convention, as globs (`*` is any run of characters of
 * the name, `[._-]` one of those three), whatever the letters' case. `isSensitive` goes by this
 * list, and git is told the same names (`SAFE_PATHSPECS` in git.ts), so the two cannot disagree.
 */
export const SENSITIVE_NAMES = [
  // Environment files in every spelling: .env, .env.local, .envrc, .env-production, prod.env.
  '.env*',
  '*.env',
  // Private keys, certificates that carry one, key stores.
  ...['pem', 'key', 'p12', 'pfx', 'p8', 'ppk', 'keystore', 'jks'].map((ending) => `*.${ending}`),
  'keystore.properties',
  // SSH keys.
  ...['rsa', 'dsa', 'ecdsa', 'ed25519'].map((kind) => `id_${kind}*`),
  // Where package managers, databases, servers and cloud tools keep a sign-in.
  ...['.npmrc', '.netrc', '.pgpass', '.pypirc', '.htpasswd', 'kubeconfig'],
  ...['*.tfvars', '*.tfvars.json', '*.tfstate', '*.tfstate.*', '*service*account*.json', 'password*.txt', 'password*.csv'],
  // A name with the word "secret" or "credentials" in it: secrets.json, aws-credentials.yml.
  ...['secret', 'secrets', 'credential', 'credentials'].flatMap((word) => [word, `${word}[._-]*`, `*[._-]${word}`, `*[._-]${word}[._-]*`])
]
/** Folders whose every file counts as one, wherever they are in the path. */
export const SENSITIVE_FOLDERS = ['secrets', '.ssh']

const SENSITIVE_NAME = new RegExp(`^(?:${SENSITIVE_NAMES.map((glob) => glob.replace(/[.+^$(){}|\\]/g, '\\$&').replace(/\*/g, '.*')).join('|')})$`, 'i')
const SENSITIVE_FOLDER = new RegExp(`(?:^|/)(?:${SENSITIVE_FOLDERS.map((name) => name.replace(/\./g, '\\.')).join('|')})/`, 'i')

/** Paths that may hold secrets: never read, never listed for the model. */
export function isSensitive(path: string): boolean {
  const name = path.split('/').pop() ?? path
  return SENSITIVE_NAME.test(name) || SENSITIVE_FOLDER.test(path)
}

/**
 * MCP configuration and the agent tools' own settings (`.mcp.json`, `.cursor/mcp.json`,
 * `.claude/settings.local.json`, `.gemini/settings.json`, `.codex/config.toml`): they hold tokens by
 * design (headers, env, allowed commands), and git often ignores them. Never part of the file list
 * the model sees and never quoted: `readText` refuses them, and `readAgentConfig` reads one for
 * the names of its MCP servers alone.
 */
const AGENT_CONFIG = /(^|\/)(?:\.?mcp(?:[._-][\w.-]*)?\.json|settings\.local\.json|\.(?:claude|gemini|codex|cursor)\/(?:settings\.json|config\.toml))$/i

export function isAgentConfig(path: string): boolean {
  return AGENT_CONFIG.test(path)
}

const BINARY = /\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|tgz|7z|rar|jar|exe|dll|so|dylib|wasm|woff2?|ttf|otf|mp[34]|mov|avi|bin|dat|db|sqlite)$/i

export function isBinaryPath(path: string): boolean {
  return BINARY.test(path)
}

/**
 * The folders the default "Exclude patterns" name (orca-plugin.json): build output. In an agent
 * folder a folder of such a name is a skill, a group of commands or a set of rules
 * (`.claude/skills/build/`), so the bare name does not reach in there: every project with the
 * default patterns would lose them. A pattern that names the path (`.claude/skills/build/`) does.
 */
const OUTPUT_FOLDERS = new Set(['dist', 'build', 'out', 'coverage'])
const AGENT_FOLDER = new RegExp(`^(?:${[...AGENT_DOTDIRS].map((name) => name.replace(/\./g, '\\.')).join('|')})/`, 'i')

/** A pattern, read: `folder` when it names folders only, `outsideAgents` when it does not reach into the agent folders. */
export type Pattern = Glob & { folder: boolean; outsideAgents: boolean }

/**
 * The person's "Exclude patterns": a path one of them matches is held back from every read of the
 * project (`staticParts` and `dynamicParts` in index.ts), not from the code search alone.
 */
export function compileExcludes(lines: string): Pattern[] {
  return compilePatterns(lines, true)
}

/** The first `{a,b}` of a pattern and what it offers; null without one. `{id}` offers no choice: it is part of a name. */
function braceChoice(pattern: string): { start: number; end: number; options: string[] } | null {
  for (let start = pattern.indexOf('{'); start >= 0; start = pattern.indexOf('{', start + 1)) {
    const options: string[] = []
    let depth = 0
    let from = start + 1
    for (let at = start; at < pattern.length; at++) {
      const char = pattern[at]
      if (char === '{') depth++
      else if (char === ',' && depth === 1) {
        options.push(pattern.slice(from, at))
        from = at + 1
      } else if (char === '}' && --depth === 0) {
        if (options.length > 0) return { start, end: at + 1, options: [...options, pattern.slice(from, at)] }
        break
      }
    }
  }
  return null
}

/** Longer patterns, and those with more alternatives, are taken as they are written: a project's rule file is not ours to trust. */
const MAX_BRACE_PATTERN = 1000
const MAX_ALTERNATIVES = 500

/** `src/*.{ts,tsx}` as `src/*.ts` and `src/*.tsx`. The pattern itself stays too, for a file that is called that. */
function expandBraces(pattern: string): string[] {
  if (pattern.length > MAX_BRACE_PATTERN) return [pattern]
  const open = [pattern]
  const done = [pattern]
  while (open.length > 0) {
    const next = open.pop()!
    const choice = braceChoice(next)
    if (choice) open.push(...choice.options.map((option) => next.slice(0, choice.start) + option.trim() + next.slice(choice.end)))
    else if (next !== pattern) done.push(next)
    if (open.length + done.length > MAX_ALTERNATIVES) return [pattern]
  }
  return done
}

/**
 * `*` matches within a segment, `**` across segments; a pattern without `/` matches any segment or
 * the name, and one that begins with `/` starts at the project's root, as in a .gitignore. `./` at
 * the start says nothing, and a `\` (a path as Windows writes it) is a `/`.
 */
export function compilePatterns(lines: string, asExcludes = false): Pattern[] {
  return lines
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .flatMap(expandBraces)
    .flatMap((written) => {
      const pattern = written.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
      const folder = pattern.endsWith('/')
      const body = pattern.replace(/^\/+|\/+$/g, '')
      // Nothing but slashes: no path is called that.
      if (!body) return []
      const pieces = sameForm(body).split(/(\*\*\/|\*\*(?!\*\/)|[*?])/).filter(Boolean).map((part) => WILDCARDS[part] ?? part)
      const anywhere = !pattern.startsWith('/') && !body.includes('/')
      return { ...globOf(anywhere ? [folders, ...pieces] : pieces), folder, outsideAgents: asExcludes && folder && anywhere && OUTPUT_FOLDERS.has(body.toLowerCase()) }
    })
}

const WILDCARDS: Record<string, Piece> = { '*': inName, '**': across, '**/': folders, '?': character(/[^/]/) }

export function isExcluded(path: string, patterns: readonly Pattern[]): boolean {
  const name = sameForm(path)
  return patterns.some((pattern) => {
    if (pattern.outsideAgents && AGENT_FOLDER.test(path)) return false
    // The path itself, or a folder it is in.
    for (const at of ends(name, pattern)) if (name[at] === '/' || (at === name.length && !pattern.folder)) return true
    return false
  })
}

/**
 * Where an agent tool keeps the worktrees it makes (`.claude/worktrees/<name>/`), directly in its
 * folder: whole copies of the project on other branches, not files of this project.
 */
const AGENT_WORKTREES = 'worktrees'

/**
 * The project's files when git does not list them ("Run git" off, or no repository). What the
 * project's .gitignore files name is left out, as git would leave it out: each folder's own file is
 * read (gitignore.ts) and holds for that folder and those below it, so turning git off does not
 * widen what is listed.
 *
 * Level by level, so that in a project with more than `maxFiles` what is near the root is listed
 * first; on the level that no longer fits the folders take turns, so a big one hides no other.
 */
export async function walkFiles(root: string, maxFiles = 8000, maxDepth = 6, signal?: AbortSignal): Promise<string[]> {
  const out: string[] = []
  /** `prefix`: the folder from the root, `''` or `'src/'`; `above`: the .gitignore files that hold for it. */
  type Folder = { prefix: string; agentDir: boolean; above: readonly IgnoreFile[] }
  let level: Folder[] = [{ prefix: '', agentDir: false, above: [] }]
  for (let depth = 0; depth <= maxDepth && level.length > 0 && out.length < maxFiles; depth++) {
    const below: Folder[] = []
    /** The files of each folder of this level. */
    const found: string[][] = []
    for (const { prefix, agentDir, above } of level) {
      // One file of each of these folders fills the list: the others need not be read.
      if (signal?.aborted || found.length >= maxFiles - out.length) break
      let entries
      try {
        entries = await readdir(join(root, prefix), { withFileTypes: true })
      } catch {
        continue
      }
      // Read like any file of the project: a link that leads out of it is not followed.
      const own = entries.some((entry) => entry.isFile() && entry.name === '.gitignore') ? await readText(root, `${prefix}.gitignore`) : null
      const ignore = own ? [...above, parseIgnore(own, prefix)] : above
      const files: string[] = []
      for (const entry of entries) {
        const path = prefix + entry.name
        if (entry.isDirectory()) {
          if (agentDir && entry.name === AGENT_WORKTREES) continue
          if (!WALK_SKIP.has(entry.name) && (!entry.name.startsWith('.') || (depth === 0 && AGENT_DOTDIRS.has(entry.name))) && !ignoresEntry(ignore, path, true)) {
            below.push({ prefix: `${path}/`, agentDir: depth === 0 && AGENT_DOTDIRS.has(entry.name), above: ignore })
          }
        } else if (entry.isFile() && !ignoresEntry(ignore, path, false)) {
          files.push(path)
        }
      }
      if (files.length > 0) found.push(files)
    }
    if (found.reduce((count, files) => count + files.length, out.length) <= maxFiles) {
      for (const files of found) out.push(...files)
    } else {
      for (let turn = 0; out.length < maxFiles; turn++) out.push(...found.flatMap((files) => files.slice(turn, turn + 1)).slice(0, maxFiles - out.length))
    }
    level = below
  }
  return out
}

const SKIP_IN_SKILLS = new Set(['references', 'scripts', 'assets', 'templates', 'examples', 'fixtures', 'data'])

/**
 * Bounded parallel scan of `AGENT_DOTDIRS` and `LOCAL_AGENT_FILES`, so gitignored agent setups
 * (local `.claude/rules`, `.claude/skills`, `.agents/skills`, `.specify`, `CLAUDE.local.md`, `.mcp.json`)
 * are still discovered alongside `git ls-files`. Each dotdir gets its own bounded quota so a large
 * skills folder cannot starve `.specify/` or `.claude/rules/`. Sensitive files are excluded.
 * `CLAUDE.local.md` is found for its presence alone (`isPersonalNotes`).
 */
export async function walkAgentDirs(root: string, signal?: AbortSignal, perDirMax = 150, maxDepth = 4): Promise<string[]> {
  async function scanDir(startDir: string): Promise<string[]> {
    const out: string[] = []
    async function visit(dir: string, depth: number, inSkills: boolean): Promise<void> {
      if (out.length >= perDirMax || depth > maxDepth || signal?.aborted) return
      let entries
      try {
        entries = await readdir(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const entry of entries) {
        if (out.length >= perDirMax || signal?.aborted) return
        if (entry.isDirectory()) {
          if (WALK_SKIP.has(entry.name) || entry.name.startsWith('.')) continue
          // Depth 1 is the agent folder itself.
          if (depth === 1 && entry.name === AGENT_WORKTREES) continue
          if (inSkills && SKIP_IN_SKILLS.has(entry.name.toLowerCase())) continue
          await visit(join(dir, entry.name), depth + 1, inSkills || entry.name === 'skills')
        } else if (entry.isFile()) {
          const rel = relative(root, join(dir, entry.name)).split(sep).join('/')
          if (!isSensitive(rel)) out.push(rel)
        }
      }
    }
    await visit(startDir, 1, false)
    return out
  }

  const [dirLists, localFiles] = await Promise.all([
    Promise.all([...AGENT_DOTDIRS].map((name) => scanDir(join(root, name)))),
    Promise.all(
      LOCAL_AGENT_FILES.map(async (name): Promise<string | null> => {
        if (signal?.aborted || isSensitive(name)) return null
        try {
          return (await stat(join(root, name))).isFile() ? name : null
        } catch {
          return null
        }
      })
    )
  ])
  return [...dirLists.flat(), ...localFiles.filter((name): name is string => name !== null)]
}

/** Directories (depth <= 2) with file counts, plus top-level files: a compact map of the repo. */
export function treeSummary(files: string[], maxLines = 70): string {
  const dirs = new Map<string, number>()
  const topFiles: string[] = []
  for (const file of files) {
    const parts = file.split('/')
    if (parts.length === 1) {
      topFiles.push(file)
      continue
    }
    dirs.set(`${parts[0]}/`, (dirs.get(`${parts[0]}/`) ?? 0) + 1)
    if (parts.length > 2) {
      const sub = `${parts[0]}/${parts[1]}/`
      dirs.set(sub, (dirs.get(sub) ?? 0) + 1)
    }
  }
  const lines = [...dirs.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dir, count]) => `${dir.split('/').length > 2 ? '  ' : ''}${dir} (${count})`)
  const all = [...lines, ...topFiles.sort((a, b) => a.localeCompare(b))]
  return all.length > maxLines ? `${all.slice(0, maxLines).join('\n')}\n…(${all.length - maxLines} more)` : all.join('\n')
}

/** A project file's text; null for a secret file, an agent tool's configuration, a person's own notes (`CLAUDE.local.md`), a binary file or a path that leaves the workspace. */
export function readText(root: string, path: string, maxBytes = 200_000): Promise<string | null> {
  return readConfined(root, path, maxBytes, (name) => isSensitive(name) || isAgentConfig(name) || isPersonalNotes(name))
}

/** An agent tool's configuration, for `discoverMcpServers` alone: it takes the names of the servers and nothing else of the text. */
export function readAgentConfig(root: string, path: string): Promise<string | null> {
  return isAgentConfig(path) ? readConfined(root, path, 200_000, isSensitive) : Promise.resolve(null)
}

async function readConfined(root: string, path: string, maxBytes: number, refused: (path: string) => boolean): Promise<string | null> {
  if (refused(path) || isBinaryPath(path) || path.includes('..')) {
    return null
  }
  try {
    const full = join(root, path)
    const info = await stat(full)
    if (!info.isFile() || info.size > maxBytes) {
      return null
    }
    // A link is read as the file it leads to: one that leaves the workspace, or leads to a file
    // whose own name says it holds secrets (README.md -> .env), is not read.
    const actual = relative(await realpath(root), await realpath(full)).split(sep).join('/')
    if (actual.startsWith('..') || isAbsolute(actual) || refused(actual)) {
      return null
    }
    const text = await readFile(full, 'utf8')
    return text.includes('\u0000') ? null : text
  } catch {
    return null
  }
}
