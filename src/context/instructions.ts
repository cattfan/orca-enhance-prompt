// Agent rule files, modular rules (.claude/rules, .cursor/rules, .github/instructions),
// Spec Kit / OpenSpec project governance, and a README digest.
import { parseFrontmatter, ruleAlwaysApplies, rulePatterns, type ScopedRule } from './ecosystem.ts'
import { readText } from './files.ts'
import { redactCode, redactFile } from './secrets.ts'

/**
 * Rule files agents themselves read, most specific first. Not `CLAUDE.local.md`: a person's own
 * notes, which the project keeps out of git (`isPersonalNotes` in files.ts).
 */
const RULE_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  '.claude/CLAUDE.md',
  'GEMINI.md',
  '.github/copilot-instructions.md',
  '.cursorrules',
  '.windsurfrules',
  '.clinerules',
  'CONTRIBUTING.md'
]

/** Project-level Spec-Driven Development governance files (Spec Kit, OpenSpec). */
const SPEC_RULE_FILES = [
  '.specify/memory/constitution.md',
  'openspec/config.yaml',
  'openspec/project.md',
  '.openspec/config.yaml',
  '.openspec/project.md'
]

const README_SECTIONS = /install|setup|getting started|usage|develop|test|build|run|contribut|architecture|structure|overview|stack|scripts|commands/i

export type TextItem = { name: string; content: string }
export type RuleItem = TextItem & { kind: 'rules' | 'spec' }

const CUT = '\n…(truncated)'

function cap(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}${CUT}` : text
}

/** `text` in at most `room` characters, the mark of the cut counted; null when nothing of it fits. */
function within(text: string, room: number): string | null {
  if (text.length <= room) return text
  return room > CUT.length ? `${text.slice(0, room - CUT.length)}${CUT}` : null
}

/** Intro paragraph plus sections whose heading looks like setup/dev/test/architecture. */
export function readmeDigest(text: string, max: number): string {
  const lines = text.split(/\r?\n/)
  const sections: { heading: string; body: string[] }[] = [{ heading: '', body: [] }]
  let inFence = false
  for (const line of lines) {
    if (/^```/.test(line.trim())) inFence = !inFence
    const heading = !inFence && /^#{1,4}\s+/.test(line)
    if (heading) {
      sections.push({ heading: line, body: [] })
    } else {
      sections[sections.length - 1].body.push(line)
    }
  }
  // The intro is the text before the first heading, or under a leading H1 title.
  const introLines = [...sections[0].body]
  if (sections[1] && /^#\s/.test(sections[1].heading)) {
    introLines.push(...sections.splice(1, 1)[0].body)
  }
  const intro = introLines.join('\n').replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim()
  const picked = sections.slice(1).filter((section) => README_SECTIONS.test(section.heading))
  const parts = [cap(intro, Math.floor(max / 4))]
  for (const section of picked) {
    parts.push(`${section.heading}\n${section.body.join('\n').trim()}`)
  }
  return cap(parts.filter(Boolean).join('\n\n'), max)
}

const isModularRule = (file: string) =>
  (file.startsWith('.claude/rules/') && /\.md$/i.test(file)) ||
  (file.startsWith('.cursor/rules/') && /\.mdc?$/i.test(file)) ||
  (file.startsWith('.github/instructions/') && /\.instructions\.md$/i.test(file))

const MAX_MODULAR_READS = 24
const MAX_UNCONDITIONAL_MODULAR = 6
/** The most a rule file or a governance file takes of the budget, and the most a modular rule takes. */
const MAX_RULE_CHARS = 4000
const MAX_MODULAR_CHARS = 1500

/**
 * Reads primary rule files, SDD governance files (constitution / OpenSpec config), modular rules
 * (unconditional ones in `items`: no pattern, `alwaysApply: true` or a pattern for every file;
 * those with a narrower pattern in `scoped` for Deep/Max matching), and README.
 */
export async function readProjectRules(
  root: string,
  fileList: string[],
  extra: string[],
  budget: number
): Promise<{ items: RuleItem[]; scoped: ScopedRule[] }> {
  const present = new Set(fileList)
  const specSet = new Set(SPEC_RULE_FILES)
  const primaryNames = [...new Set([...extra, ...RULE_FILES, ...SPEC_RULE_FILES])].filter((name) => present.has(name) || extra.includes(name))
  const modularNames = fileList
    .filter((file) => isModularRule(file) && !primaryNames.includes(file))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, MAX_MODULAR_READS)

  // Read primary rules and modular rules in parallel (all through readText).
  const [primaryTexts, modularTexts] = await Promise.all([
    Promise.all(primaryNames.map(async (name) => ({ name, text: await readText(root, name) }))),
    Promise.all(modularNames.map(async (name) => ({ name, text: await readText(root, name) })))
  ])

  // Every text is masked before anything is cut from it. A file the person listed, or a governance
  // file, can be a configuration (`openspec/config.yaml`, a compose file): masked as one then.
  const primary = primaryTexts.flatMap(({ name, text }) => (text?.trim() ? [{ name, text: redactFile(name, text.trim()), spec: specSet.has(name) }] : []))
  const scoped: ScopedRule[] = []
  const unconditional: TextItem[] = []
  for (const { name, text } of modularTexts) {
    if (!text?.trim()) continue
    const fm = parseFrontmatter(text)
    // A rule marked for every prompt, or with a pattern every file matches, waits for no file.
    const patterns = ruleAlwaysApplies(fm) ? [] : rulePatterns(fm)
    const masked = redactCode((fm.body.trim() || text.trim()))
    if (patterns.length > 0) scoped.push({ path: name, patterns, content: cap(masked, MAX_MODULAR_CHARS) })
    else if (unconditional.length < MAX_UNCONDITIONAL_MODULAR) unconditional.push({ name, content: masked })
  }

  // The governance files and the unconditional modular rules come after the rule files, and two
  // long rule files fill the budget alone. So a third of it is kept for those two kinds, as much as
  // they would take: half for each, and what one does not use of its half is the other's.
  // The files the person listed themselves come first and are cut for nothing.
  const wanted = (texts: string[], most: number) => texts.reduce((sum, text) => sum + Math.min(text.length, most), 0)
  const listed = (entry: { name: string }) => extra.includes(entry.name)
  const specWants = wanted(primary.filter((entry) => entry.spec && !listed(entry)).map((entry) => entry.text), MAX_RULE_CHARS)
  const modularWants = wanted(unconditional.map((entry) => entry.content), MAX_MODULAR_CHARS)
  const half = Math.floor(budget / 6)
  const specKept = Math.min(specWants, half + Math.max(0, half - modularWants))
  const modularKept = Math.min(modularWants, half + Math.max(0, half - specWants))

  const out: RuleItem[] = []
  let used = 0
  /** Adds a text, cut to its own limit and to what is left up to `limit`. */
  const add = (name: string, text: string, kind: RuleItem['kind'], most: number, limit: number) => {
    const content = within(text, Math.min(most, limit - used))
    if (content === null) return
    used += content.length
    out.push({ name, content, kind })
  }
  for (const entry of primary) {
    const limit = listed(entry) ? budget : entry.spec ? budget - modularKept : budget - modularKept - specKept
    add(entry.name, entry.text, entry.spec ? 'spec' : 'rules', MAX_RULE_CHARS, limit)
  }
  for (const entry of unconditional) add(entry.name, entry.content, 'rules', MAX_MODULAR_CHARS, budget)

  const readme = fileList.find((f) => /^readme(\.md|\.rst|\.txt)?$/i.test(f))
  if (readme && used < budget) {
    const text = await readText(root, readme)
    if (text?.trim()) {
      out.push({ name: readme, content: readmeDigest(redactCode(text), Math.min(3500, budget - used)), kind: 'rules' })
    }
  }
  return { items: out, scoped }
}
