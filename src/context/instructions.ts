// Agent rule files, modular rules (.claude/rules, .cursor/rules, .github/instructions),
// Spec Kit / OpenSpec project governance, and a README digest.
import { parseFrontmatter, rulePatterns, type ScopedRule } from './ecosystem.ts'
import { readText } from './files.ts'
import { redactCode } from './secrets.ts'

/** Rule files agents themselves read, most specific first. */
const RULE_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  'CLAUDE.local.md',
  '.claude/CLAUDE.md',
  '.claude/CLAUDE.local.md',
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

function cap(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n…(truncated)` : text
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

/**
 * Reads primary rule files, SDD governance files (constitution / OpenSpec config), modular rules
 * (unconditional ones in `items`, path-scoped ones in `scoped` for Deep/Max matching), and README.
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

  const out: RuleItem[] = []
  let used = 0

  for (const { name, text } of primaryTexts) {
    if (used >= budget) break
    if (!text?.trim()) continue
    const masked = redactCode(text.trim())
    const content = cap(masked, Math.min(4000, budget - used))
    used += content.length
    out.push({ name, content, kind: specSet.has(name) ? 'spec' : 'rules' })
  }

  const scoped: ScopedRule[] = []
  let modularIncluded = 0
  for (const { name, text } of modularTexts) {
    if (!text?.trim()) continue
    const fm = parseFrontmatter(text)
    const patterns = rulePatterns(fm)
    const masked = redactCode((fm.body.trim() || text.trim()))
    if (patterns.length > 0) {
      scoped.push({ path: name, patterns, content: cap(masked, 1500) })
      continue
    }
    if (modularIncluded < MAX_UNCONDITIONAL_MODULAR && used < budget) {
      const content = cap(masked, Math.min(1500, budget - used))
      used += content.length
      modularIncluded++
      out.push({ name, content, kind: 'rules' })
    }
  }

  const readme = fileList.find((f) => /^readme(\.md|\.rst|\.txt)?$/i.test(f))
  if (readme && used < budget) {
    const text = await readText(root, readme)
    if (text?.trim()) {
      out.push({ name: readme, content: readmeDigest(redactCode(text), Math.min(3500, budget - used)), kind: 'rules' })
    }
  }
  return { items: out, scoped }
}

export async function readRuleFiles(
  root: string,
  fileList: string[],
  extra: string[],
  budget: number
): Promise<TextItem[]> {
  const { items } = await readProjectRules(root, fileList, extra, budget)
  return items.map(({ name, content }) => ({ name, content }))
}
