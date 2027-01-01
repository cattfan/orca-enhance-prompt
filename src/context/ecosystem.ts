// Discovers project-local (and opt-in personal) agent ecosystem files: Agent Skills (SKILL.md),
// Claude Code / ECC modular rules, slash commands and subagents, Spec Kit / OpenSpec specs, and
// MCP server names. Every file read goes through `readText` (refuses secrets and symlink escapes).
import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'
import type { CapabilityKind, ProjectCapability } from '../protocol.ts'
import { compilePatterns, isBinaryPath, isExcluded, isSensitive, readAgentConfig, readText, type Pattern } from './files.ts'
import { redactCode } from './secrets.ts'

export type Frontmatter = {
  fields: Record<string, string>
  lists: Record<string, string[]>
  body: string
}

const stripQuotes = (value: string): string => {
  const trimmed = value.trim()
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

/** The entries of a list written in one line: cut at the commas outside braces, so `a/*.{ts,tsx}, b/**` is two. */
function splitList(text: string): string[] {
  const entries = ['']
  let depth = 0
  for (const char of text) {
    if (char === ',' && depth === 0) {
      entries.push('')
      continue
    }
    if (char === '{') depth++
    else if (char === '}' && depth > 0) depth--
    entries[entries.length - 1] += char
  }
  // A brace that never closes is no group.
  return depth > 0 ? text.split(',') : entries
}

/**
 * Lightweight YAML frontmatter parser for SKILL.md, `.claude/rules/*.md`, `.cursor/rules/*.mdc`
 * and `.claude/agents/*.md`. Handles single-line strings, folded/literal blocks and string lists.
 */
export function parseFrontmatter(rawText: string): Frontmatter {
  const text = rawText.replace(/^\uFEFF/, '')
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!match) return { fields: {}, lists: {}, body: text }

  const fields: Record<string, string> = {}
  const lists: Record<string, string[]> = {}
  const lines = match[1].split(/\r?\n/)

  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const keyMatch = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line)
    if (!keyMatch) {
      i++
      continue
    }
    const key = keyMatch[1].toLowerCase()
    const rest = keyMatch[2].trim()

    // Block scalar: `description: >` or `description: |`
    if (/^[>|][+-]?$/.test(rest)) {
      const chunk: string[] = []
      i++
      while (i < lines.length && (/^[ \t]+/.test(lines[i]) || lines[i].trim() === '')) {
        chunk.push(lines[i].trim())
        i++
      }
      fields[key] = chunk.filter(Boolean).join(' ').trim()
      continue
    }

    // Inline list: `paths: ["src/**/*.ts", "web/**"]`
    if (rest.startsWith('[') && rest.endsWith(']')) {
      const items = splitList(rest.slice(1, -1)).map(stripQuotes).filter(Boolean)
      lists[key] = items
      if (items.length > 0) fields[key] = items.join(', ')
      i++
      continue
    }

    // Empty value followed by block list (`- item`, indented or not) or indented continuation
    if (!rest) {
      const items: string[] = []
      i++
      while (i < lines.length && (/^(?:[ \t]+|- )/.test(lines[i]) || lines[i].trim() === '')) {
        const trimmed = lines[i].trim()
        if (trimmed.startsWith('- ')) items.push(stripQuotes(trimmed.slice(2)))
        i++
      }
      if (items.length > 0) {
        lists[key] = items
        fields[key] = items.join(', ')
      }
      continue
    }

    fields[key] = stripQuotes(rest)
    i++
  }

  return { fields, lists, body: text.slice(match[0].length) }
}

/** One-line description from frontmatter or the first prose line of a Markdown document. */
export function shortDescription(body: string, frontmatterDesc?: string, maxChars = 140): string {
  const clean = (text: string) =>
    // Mask before stripping markdown markers or truncating, so a credential is never mangled or split.
    redactCode(text)
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[`*]|(?<!\w)_+|_+(?!\w)/g, '')
      .replace(/\s+/g, ' ')
      .trim()

  if (frontmatterDesc?.trim()) {
    const out = clean(frontmatterDesc)
    return out.length > maxChars ? `${out.slice(0, maxChars - 1)}…` : out
  }

  let inFence = false
  let heading = ''
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (/^```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence || !line || /^[-*_]{3,}$/.test(line) || line.startsWith('<!--')) continue
    if (/^#{1,6}\s+/.test(line)) {
      if (!heading) heading = line.replace(/^#{1,6}\s+/, '')
      continue
    }
    const out = clean(line)
    if (out) return out.length > maxChars ? `${out.slice(0, maxChars - 1)}…` : out
  }
  const fallback = clean(heading)
  return fallback.length > maxChars ? `${fallback.slice(0, maxChars - 1)}…` : fallback
}

/** Extracts `description = "..."` from a Gemini CLI `.toml` command file. */
function parseTomlDescription(text: string): string {
  const match = /^\s*description\s*=\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)')/m.exec(text)
  return (match?.[1] ?? match?.[2] ?? '').trim()
}

/** The globs of a modular rule's frontmatter (`paths`, `globs`, `applyTo`), as written. */
function ruleGlobs(fm: Frontmatter): string[] {
  const raw: string[] = []
  for (const key of ['paths', 'globs', 'applyto']) {
    if (fm.lists[key]?.length) {
      raw.push(...fm.lists[key])
    } else if (fm.fields[key]) {
      raw.push(...splitList(fm.fields[key]).map((entry) => entry.trim()).filter(Boolean))
    }
  }
  return raw
}

/** Path globs from a modular rule's frontmatter (`paths`, `globs`, `applyTo`). */
export function rulePatterns(fm: Frontmatter): Pattern[] {
  const raw = ruleGlobs(fm)
  if (raw.length === 0) return []
  return compilePatterns(raw.join('\n'))
}

/** A glob that every file matches. */
const EVERY_FILE = new Set(['**', '**/*', '*'])

/**
 * Whether a modular rule is for every prompt, whatever globs it carries: its author marked it
 * `alwaysApply: true` (Cursor), or gave it a glob every file matches (`applyTo: "**"` in a Copilot
 * instruction). Such a rule is sent like one without a glob; it does not wait for a matching file.
 */
export function ruleAlwaysApplies(fm: Frontmatter): boolean {
  return /^true$/i.test(fm.fields.alwaysapply ?? '') || ruleGlobs(fm).some((glob) => EVERY_FILE.has(glob))
}

/** A path-scoped modular rule (`.claude/rules/`, `.cursor/rules/`, `.github/instructions/`). */
export type ScopedRule = { path: string; patterns: Pattern[]; content: string }

/** Returns scoped rules whose frontmatter globs match at least one active file path. */
export function matchScopedRules(scoped: readonly ScopedRule[], activeFiles: readonly string[], max = 4): ScopedRule[] {
  if (scoped.length === 0 || activeFiles.length === 0) return []
  const matched: ScopedRule[] = []
  for (const rule of scoped) {
    if (activeFiles.some((file) => isExcluded(file, rule.patterns))) {
      matched.push(rule)
      if (matched.length >= max) break
    }
  }
  return matched
}

type Candidate = {
  kind: CapabilityKind
  source: string
  priority: number
  path: string
  fallbackName: string
  triggerOf: (name: string) => string
  toml?: boolean
}

const SKILL_ROOTS: { prefix: string; source: string; priority: number }[] = [
  { prefix: '.claude/skills/', source: 'claude', priority: 0 },
  { prefix: '.agents/skills/', source: 'agents', priority: 1 },
  { prefix: '.codex/skills/', source: 'codex', priority: 2 },
  { prefix: '.gemini/skills/', source: 'gemini', priority: 3 }
]

/** How many files of each kind (skills, commands, subagents) are read in a project. */
const MAX_CAPABILITY_READS = 60

function collectCandidates(fileList: readonly string[], perKind = MAX_CAPABILITY_READS): Candidate[] {
  const out: Candidate[] = []
  for (const path of fileList) {
    const lower = path.toLowerCase()
    const base = lower.split('/').pop() ?? ''

    // 1. Agent Skills: `<root>/<dir>/SKILL.md`
    if (base === 'skill.md') {
      const matched = SKILL_ROOTS.find((entry) => path.startsWith(entry.prefix))
      if (matched) {
        const rel = path.slice(matched.prefix.length)
        const parts = rel.split('/')
        const folder = parts.length >= 2 ? parts[parts.length - 2] : ''
        if (folder) {
          out.push({
            kind: 'skill',
            source: matched.source,
            priority: matched.priority,
            path,
            fallbackName: folder,
            triggerOf: (name) => `/${name}`
          })
        }
      }
      continue
    }

    // Skip documentation READMEs inside commands/agents folders.
    if (base === 'readme.md') continue

    // 2. Slash commands: `.claude/commands/**/*.md`, `.codex/prompts/**/*.md`, `.gemini/commands/**/*.{toml,md}`
    if (path.startsWith('.claude/commands/') && lower.endsWith('.md')) {
      const rel = path.slice('.claude/commands/'.length, -3)
      const name = rel.split('/').join(':')
      if (name) {
        out.push({ kind: 'command', source: 'claude', priority: 0, path, fallbackName: name, triggerOf: (n) => `/${n}` })
      }
      continue
    }
    if (path.startsWith('.codex/prompts/') && lower.endsWith('.md')) {
      const rel = path.slice('.codex/prompts/'.length, -3)
      const name = rel.split('/').join(':')
      if (name) {
        out.push({
          kind: 'command',
          source: 'codex',
          priority: 2,
          path,
          fallbackName: name,
          triggerOf: (n) => (n.startsWith('prompts:') ? `/${n}` : `/prompts:${n}`)
        })
      }
      continue
    }
    if (path.startsWith('.gemini/commands/') && (lower.endsWith('.toml') || lower.endsWith('.md'))) {
      const extLen = lower.endsWith('.toml') ? 5 : 3
      const rel = path.slice('.gemini/commands/'.length, -extLen)
      const name = rel.split('/').join(':')
      if (name) {
        out.push({
          kind: 'command',
          source: 'gemini',
          priority: 3,
          path,
          fallbackName: name,
          triggerOf: (n) => `/${n}`,
          toml: lower.endsWith('.toml')
        })
      }
      continue
    }

    // 3. Subagents: `.claude/agents/**/*.md`
    if (path.startsWith('.claude/agents/') && lower.endsWith('.md')) {
      const rel = path.slice('.claude/agents/'.length, -3)
      const name = rel.split('/').pop() ?? ''
      if (name) {
        out.push({ kind: 'agent', source: 'claude', priority: 0, path, fallbackName: name, triggerOf: (n) => `@${n}` })
      }
    }
  }
  // Each kind is cut by itself. As one list, sorted by path and then cut, `.claude/agents` stood
  // before `.claude/commands` and that before `.claude/skills`: past the limit whole kinds dropped
  // out, skills first.
  const taken: Record<CapabilityKind, number> = { command: 0, skill: 0, agent: 0 }
  return out.sort((a, b) => a.priority - b.priority || a.path.localeCompare(b.path)).filter((candidate) => taken[candidate.kind]++ < perKind)
}

const KIND_ORDER: Record<CapabilityKind, number> = { command: 0, skill: 1, agent: 2 }

/**
 * Discovers project-local skills, slash commands and subagents by reading only their metadata
 * (progressive disclosure). Reads go in parallel through `readText` and mask credentials.
 */
export async function discoverCapabilities(root: string, fileList: readonly string[]): Promise<ProjectCapability[]> {
  const candidates = collectCandidates(fileList)
  if (candidates.length === 0) return []

  const parsed = await Promise.all(
    candidates.map(async (candidate): Promise<ProjectCapability | null> => {
      const text = await readText(root, candidate.path)
      if (!text?.trim()) return null
      if (candidate.toml) {
        const desc = redactCode(parseTomlDescription(text))
        const name = candidate.fallbackName
        return {
          id: `${candidate.kind}:${name}`,
          kind: candidate.kind,
          name,
          trigger: candidate.triggerOf(name),
          description: desc,
          path: candidate.path,
          source: candidate.source,
          scope: 'project'
        }
      }
      const fm = parseFrontmatter(text)
      // Commands keep their file-derived slash name so `/speckit.plan` stays exact; skills/agents may declare `name:`.
      const declared = candidate.kind === 'command' ? '' : (fm.fields.name ?? '').trim()
      const name = /^[A-Za-z0-9._:-]{1,64}$/.test(declared) ? declared : candidate.fallbackName
      const description = shortDescription(fm.body, fm.fields.description)
      return {
        id: `${candidate.kind}:${name}`,
        kind: candidate.kind,
        name,
        trigger: candidate.triggerOf(name),
        description,
        path: candidate.path,
        source: candidate.source,
        scope: 'project'
      }
    })
  )

  const seen = new Set<string>()
  const unique: ProjectCapability[] = []
  for (const entry of parsed) {
    if (!entry) continue
    const key = `${entry.kind}:${entry.name.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(entry)
  }
  return unique.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name))
}

/** Compact catalog text for the rewriter (names + one-line descriptions, within `maxChars`). */
export function formatCapabilitiesCatalog(items: readonly ProjectCapability[], maxChars = 2400): string {
  if (items.length === 0) return ''
  const groups: { kind: CapabilityKind; heading: string }[] = [
    { kind: 'command', heading: 'Slash commands:' },
    { kind: 'skill', heading: 'Installed skills:' },
    { kind: 'agent', heading: 'Project subagents:' }
  ]
  const lines: string[] = []
  let used = 0
  let omitted = 0

  for (const group of groups) {
    const entries = items.filter((entry) => entry.kind === group.kind)
    if (entries.length === 0) continue
    const header = group.heading
    if (used + header.length + 2 > maxChars) {
      omitted += entries.length
      continue
    }
    if (lines.length > 0) {
      lines.push('')
      used += 1
    }
    lines.push(header)
    used += header.length + 1
    for (const entry of entries) {
      const line = entry.description ? `- ${entry.trigger}: ${entry.description}` : `- ${entry.trigger}`
      if (used + line.length + 1 > maxChars - 24) {
        omitted++
        continue
      }
      lines.push(line)
      used += line.length + 1
    }
  }
  if (omitted > 0) lines.push(`…(+${omitted} more)`)
  return lines.join('\n')
}

const normalizeTrigger = (value: string) => value.replace(/^[/\$@]/, '').toLowerCase().replace(/[-_:]/g, '.')

/**
 * Matches a leading `/command`, `$skill` or `@agent` in `prompt` against the project's discovered
 * capabilities so its full instructions can be loaded on demand.
 */
export function findInvokedCapability(prompt: string, capabilities: readonly ProjectCapability[]): ProjectCapability | null {
  if (capabilities.length === 0) return null
  const match = /^([/$@][A-Za-z][A-Za-z0-9._:-]{0,63})(?:\s|$)/.exec(prompt.trim())
  if (!match) return null
  const token = match[1]
  const lower = token.toLowerCase()
  const exact = capabilities.find((entry) => entry.trigger.toLowerCase() === lower)
  if (exact) return exact
  const prefix = token[0]
  const norm = normalizeTrigger(token)
  // `$skill` matches `/skill`; `/speckit-plan` matches `/speckit.plan`.
  return (
    capabilities.find((entry) => {
      if (prefix === '@' && entry.kind !== 'agent') return false
      if (prefix === '$' && entry.kind === 'agent') return false
      return normalizeTrigger(entry.name) === norm || normalizeTrigger(entry.trigger) === norm
    }) ?? null
  )
}

const ALLOWED_HOME_TOOLS: { dir: string; subdirs: string[] }[] = [
  { dir: '.claude', subdirs: ['skills', 'commands', 'agents'] },
  { dir: '.agents', subdirs: ['skills'] },
  { dir: '.codex', subdirs: ['skills', 'prompts'] },
  { dir: '.gemini', subdirs: ['skills', 'commands'] }
]
const ALLOWED_HOME_TOOL_SET = new Set(ALLOWED_HOME_TOOLS.map((entry) => entry.dir))
const MAX_PERSONAL_READS = 400
const PERSONAL_TTL_MS = 90_000
const personalCache = new Map<string, { at: number; items: ProjectCapability[] }>()
const homeRootsCache = new Map<string, string[]>()

/** Clears the in-memory cache of personal skills (for tests and Delete everything). */
export function clearPersonalCache(): void {
  personalCache.clear()
  homeRootsCache.clear()
}

/** Resolves the real paths of existing allowed home tool roots (`~/.claude`, `~/.agents`, `~/.codex`, `~/.gemini`). */
async function resolveAllowedHomeRoots(homeDir: string): Promise<string[]> {
  const hit = homeRootsCache.get(homeDir)
  if (hit) return hit
  const resolved = await Promise.all(
    ALLOWED_HOME_TOOLS.map(async ({ dir }) => {
      try {
        return await realpath(join(homeDir, dir))
      } catch {
        return null
      }
    })
  )
  const roots = resolved.filter((value): value is string => value !== null)
  homeRootsCache.set(homeDir, roots)
  return roots
}

const isInsideRoot = (root: string, target: string): string | null => {
  const rel = relative(root, target).split(sep).join('/')
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null
  return rel
}

/**
 * Reads a personal skill/command/agent file safely: refuses secrets, binary files and any symlink
 * whose real target escapes the four allowed home tool directories (`~/.claude`, `~/.agents`,
 * `~/.codex`, `~/.gemini`). Allows cross-agent symlinks between those four folders (as `npx skills` uses).
 */
async function readPersonalText(homeDir: string, tool: string, rel: string, maxBytes = 200_000): Promise<string | null> {
  if (!ALLOWED_HOME_TOOL_SET.has(tool) || isSensitive(rel) || isBinaryPath(rel) || rel.includes('..')) return null
  try {
    const full = join(homeDir, tool, rel)
    const info = await stat(full)
    if (!info.isFile() || info.size > maxBytes) return null
    const actual = await realpath(full)
    const allowedRoots = await resolveAllowedHomeRoots(homeDir)
    const matchedRel = allowedRoots.map((root) => isInsideRoot(root, actual)).find((value): value is string => value !== null)
    if (!matchedRel || isSensitive(matchedRel)) return null
    const text = await readFile(full, 'utf8')
    return text.includes('\u0000') ? null : text
  } catch {
    return null
  }
}

/**
 * Fast parallel scan of a `skills/` directory: probes ONLY `SKILL.md` at depth 1 (and depth 2 for
 * grouped folders) instead of walking `scripts/`, `references/` or `assets/`. Follows directory
 * symlinks cleanly (symlink containment is enforced when reading via `readPersonalText`).
 */
async function walkSkillsSubdir(toolRoot: string, subdir: string, signal?: AbortSignal, maxSkills = MAX_PERSONAL_READS): Promise<string[]> {
  if (signal?.aborted) return []
  const base = join(toolRoot, subdir)
  let entries
  try {
    entries = await readdir(base, { withFileTypes: true })
  } catch {
    return []
  }
  const found: string[] = []
  await Promise.all(
    entries.map(async (entry) => {
      if (signal?.aborted || found.length >= maxSkills) return
      if (entry.name.startsWith('.') || entry.name === 'node_modules') return
      if (!entry.isDirectory() && !entry.isSymbolicLink()) return
      const child = join(base, entry.name)
      try {
        if ((await stat(join(child, 'SKILL.md'))).isFile()) {
          found.push(`${subdir}/${entry.name}/SKILL.md`)
          return
        }
      } catch {
        // Not a direct skill folder; check one level deeper for grouped skill folders.
      }
      if (signal?.aborted || found.length >= maxSkills) return
      try {
        const nested = await readdir(child, { withFileTypes: true })
        await Promise.all(
          nested.map(async (sub) => {
            if (signal?.aborted || found.length >= maxSkills) return
            if (sub.name.startsWith('.') || sub.name === 'node_modules') return
            if (!sub.isDirectory() && !sub.isSymbolicLink()) return
            try {
              if ((await stat(join(child, sub.name, 'SKILL.md'))).isFile()) {
                found.push(`${subdir}/${entry.name}/${sub.name}/SKILL.md`)
              }
            } catch {
              // No SKILL.md here
            }
          })
        )
      } catch {
        // Broken symlink or unreadable directory
      }
    })
  )
  return found.slice(0, maxSkills)
}

/** Bounded walk for `commands/`, `agents/` and `prompts/` (only `.md` and `.toml`, with symlink cycle guard). */
async function walkCommandSubdir(toolRoot: string, subdir: string, signal?: AbortSignal, maxFiles = 200, maxDepth = 3): Promise<string[]> {
  const out: string[] = []
  const visited = new Set<string>()
  async function visit(dir: string, depth: number): Promise<void> {
    if (out.length >= maxFiles || depth > maxDepth || signal?.aborted) return
    let realDir: string
    try {
      realDir = await realpath(dir)
    } catch {
      return
    }
    if (visited.has(realDir)) return
    visited.add(realDir)
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (out.length >= maxFiles || signal?.aborted) return
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        await visit(full, depth + 1)
      } else if (entry.isSymbolicLink()) {
        try {
          const info = await stat(full)
          if (info.isDirectory()) await visit(full, depth + 1)
          else if (info.isFile() && /\.(?:md|toml)$/i.test(entry.name) && entry.name.toLowerCase() !== 'readme.md') {
            const rel = relative(toolRoot, full).split(sep).join('/')
            if (!isSensitive(rel)) out.push(rel)
          }
        } catch {
          // broken symlink
        }
      } else if (entry.isFile() && /\.(?:md|toml)$/i.test(entry.name) && entry.name.toLowerCase() !== 'readme.md') {
        const rel = relative(toolRoot, full).split(sep).join('/')
        if (!isSensitive(rel)) out.push(rel)
      }
    }
  }
  await visit(join(toolRoot, subdir), 1)
  return out
}

/**
 * Discovers opt-in user-level skills, commands and subagents from `~/.claude/`, `~/.agents/`,
 * `~/.codex/` and `~/.gemini/`. Every file is validated via `readPersonalText` so symlinks stay
 * strictly inside those four allowed tool directories (never reading `.ssh`, `.aws`, `.env`, etc.).
 */
export async function discoverPersonalCapabilities(
  homeDir = homedir(),
  signal?: AbortSignal,
  fresh = false
): Promise<ProjectCapability[]> {
  if (!homeDir) return []
  const cached = personalCache.get(homeDir)
  if (cached && !fresh && Date.now() - cached.at < PERSONAL_TTL_MS) return cached.items

  const discoveredFiles = await Promise.all(
    ALLOWED_HOME_TOOLS.map(async ({ dir, subdirs }) => {
      const toolRoot = join(homeDir, dir)
      const nested = await Promise.all(
        subdirs.map((sub) => (sub === 'skills' ? walkSkillsSubdir(toolRoot, sub, signal) : walkCommandSubdir(toolRoot, sub, signal)))
      )
      return nested.flat().map((rel) => ({ tool: dir, rel, virtualPath: `${dir}/${rel}` }))
    })
  )
  if (signal?.aborted) return []

  const flat = discoveredFiles.flat()
  const byVirtual = new Map(flat.map((entry) => [entry.virtualPath, entry]))
  // The person's own folders keep one limit for all kinds together, as before.
  const candidates = collectCandidates(flat.map((entry) => entry.virtualPath), MAX_PERSONAL_READS).slice(0, MAX_PERSONAL_READS)

  const parsed = await Promise.all(
    candidates.map(async (candidate): Promise<ProjectCapability | null> => {
      const target = byVirtual.get(candidate.path)
      if (!target) return null
      const text = await readPersonalText(homeDir, target.tool, target.rel)
      if (!text?.trim()) return null
      const displayPath = `~/${candidate.path}`
      if (candidate.toml) {
        const name = candidate.fallbackName
        return {
          id: `${candidate.kind}:${name}`,
          kind: candidate.kind,
          name,
          trigger: candidate.triggerOf(name),
          description: redactCode(parseTomlDescription(text)),
          path: displayPath,
          source: candidate.source,
          scope: 'personal'
        }
      }
      const fm = parseFrontmatter(text)
      const declared = candidate.kind === 'command' ? '' : (fm.fields.name ?? '').trim()
      const name = /^[A-Za-z0-9._:-]{1,64}$/.test(declared) ? declared : candidate.fallbackName
      return {
        id: `${candidate.kind}:${name}`,
        kind: candidate.kind,
        name,
        trigger: candidate.triggerOf(name),
        description: shortDescription(fm.body, fm.fields.description),
        path: displayPath,
        source: candidate.source,
        scope: 'personal'
      }
    })
  )

  const seen = new Set<string>()
  const unique: ProjectCapability[] = []
  for (const entry of parsed) {
    if (!entry) continue
    const key = `${entry.kind}:${entry.name.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(entry)
  }
  const items = unique.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name))
  if (!signal?.aborted) personalCache.set(homeDir, { at: Date.now(), items })
  return items
}

/** Merges project-local and personal capabilities; project-local always overrides personal of the same kind & name. */
export function mergeCapabilities(project: readonly ProjectCapability[], personal: readonly ProjectCapability[]): ProjectCapability[] {
  const seen = new Set<string>()
  const out: ProjectCapability[] = []
  for (const entry of [...project, ...personal]) {
    const key = `${entry.kind}:${entry.name.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(entry)
  }
  return out.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.scope === 'project' ? 0 : 1) - (b.scope === 'project' ? 0 : 1) || a.name.localeCompare(b.name))
}

/** Reads the body of one actively invoked skill/command/agent (project or personal), masked and capped. */
export async function readCapabilityBody(
  root: string | null,
  capability: ProjectCapability,
  maxChars = 2500,
  homeDir = homedir()
): Promise<string | null> {
  let text: string | null = null
  if (capability.scope === 'personal') {
    if (!homeDir || !capability.path.startsWith('~/')) return null
    const rest = capability.path.slice(2)
    const slash = rest.indexOf('/')
    if (slash < 0) return null
    const tool = rest.slice(0, slash)
    const rel = rest.slice(slash + 1)
    text = await readPersonalText(homeDir, tool, rel)
  } else if (root) {
    text = await readText(root, capability.path)
  }
  if (!text?.trim()) return null
  const masked = redactCode(text.trim())
  return masked.length > maxChars ? `${masked.slice(0, maxChars)}\n…(truncated)` : masked
}

const MCP_CONFIG_FILES = ['.mcp.json', '.claude/settings.json', '.claude/settings.local.json']
const SAFE_SERVER_NAME = /^[A-Za-z0-9._-]{1,60}$/

/**
 * Reads ONLY configured MCP server names (`Object.keys(mcpServers)`) from project config files.
 * Never reads `env`, `headers`, `args`, `url` or `command`, so no credentials can be extracted.
 */
export async function discoverMcpServers(root: string, fileList: readonly string[]): Promise<string[]> {
  const present = new Set(fileList)
  const names = new Set<string>()
  await Promise.all(
    MCP_CONFIG_FILES.filter((file) => present.has(file)).map(async (file) => {
      const text = await readAgentConfig(root, file)
      if (!text) return
      try {
        const parsed = JSON.parse(text) as { mcpServers?: unknown }
        if (!parsed || typeof parsed !== 'object' || !parsed.mcpServers || typeof parsed.mcpServers !== 'object' || Array.isArray(parsed.mcpServers)) return
        for (const key of Object.keys(parsed.mcpServers as Record<string, unknown>)) {
          if (SAFE_SERVER_NAME.test(key)) names.add(key)
        }
      } catch {
        // invalid JSON
      }
    })
  )
  return [...names].sort((a, b) => a.localeCompare(b)).slice(0, 20)
}

/** Ecosystem toolkits detected from workspace file paths (pure, no I/O). */
export function detectToolkits(fileList: readonly string[]): string[] {
  const found: string[] = []
  const has = (pred: (file: string) => boolean) => fileList.some(pred)
  if (has((f) => f.startsWith('.specify/') || f.startsWith('specs/') || /^\.claude\/commands\/speckit/i.test(f))) found.push('spec-kit')
  if (has((f) => f.startsWith('openspec/') || f.startsWith('.openspec/'))) found.push('openspec')
  if (has((f) => f.startsWith('_bmad/') || f.startsWith('_bmad-output/'))) found.push('bmad')
  const hasClaudeRules = has((f) => f.startsWith('.claude/rules/'))
  const hasClaudeExtras = has((f) => f.startsWith('.claude/agents/') || f.startsWith('.claude/commands/') || f.startsWith('.claude/skills/'))
  if (hasClaudeRules && hasClaudeExtras) found.push('ecc')
  if (has((f) => f === 'CLAUDE.md' || f === 'CLAUDE.local.md' || f.startsWith('.claude/'))) found.push('claude')
  if (has((f) => /(?:^|\/)SKILL\.md$/i.test(f) && SKILL_ROOTS.some((entry) => f.startsWith(entry.prefix)))) found.push('skills')
  return found
}

const GENERIC_BRANCHES = new Set(['main', 'master', 'develop', 'dev', 'trunk', 'head', 'staging', 'production', 'prod'])
const SPEC_PRIORITY = ['spec.md', 'proposal.md', 'plan.md', 'design.md', 'tasks.md', 'data-model.md', 'research.md']

/**
 * Finds Spec Kit (`specs/<branch>/...`) or OpenSpec (`openspec/changes/<branch>/...`) files
 * matching the current git branch. Generic branches (`main`, `master`, etc.) match nothing.
 */
export function findBranchSpecs(fileList: readonly string[], branch: string | null | undefined, maxFiles = 4): string[] {
  const trimmed = branch?.trim()
  if (!trimmed) return []
  const candidates = [...new Set([trimmed, trimmed.split('/').pop() ?? ''].map((part) => part.trim().toLowerCase()).filter((part) => part && !GENERIC_BRANCHES.has(part)))]
  if (candidates.length === 0) return []

  const matched: { path: string; rank: number }[] = []
  for (const file of fileList) {
    const lower = file.toLowerCase()
    if (!lower.endsWith('.md')) continue
    let slug = ''
    let rest = ''
    if (lower.startsWith('specs/')) {
      const parts = lower.slice('specs/'.length).split('/')
      if (parts.length === 2) [slug, rest] = parts
    } else if (lower.startsWith('openspec/changes/')) {
      const parts = lower.slice('openspec/changes/'.length).split('/')
      if (parts.length === 2) [slug, rest] = parts
    } else if (lower.startsWith('.openspec/changes/')) {
      const parts = lower.slice('.openspec/changes/'.length).split('/')
      if (parts.length === 2) [slug, rest] = parts
    }
    if (!slug || !candidates.includes(slug)) continue
    const rank = SPEC_PRIORITY.indexOf(rest)
    if (rank >= 0) matched.push({ path: file, rank })
  }
  return matched
    .sort((a, b) => a.rank - b.rank || a.path.localeCompare(b.path))
    .slice(0, maxFiles)
    .map((entry) => entry.path)
}
