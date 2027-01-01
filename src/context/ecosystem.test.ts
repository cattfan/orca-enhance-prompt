// Tests for Agent Skills (SKILL.md), Claude Code / ECC (.claude/rules, commands, agents),
// Spec Kit / OpenSpec (constitution, branch specs, prose search) and MCP server names-only discovery.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { after } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from '../worker.ts'
import {
  clearPersonalCache,
  detectToolkits,
  discoverCapabilities,
  discoverMcpServers,
  discoverPersonalCapabilities,
  findBranchSpecs,
  findInvokedCapability,
  formatCapabilitiesCatalog,
  matchScopedRules,
  mergeCapabilities,
  parseFrontmatter,
  readCapabilityBody,
  rulePatterns
} from './ecosystem.ts'
import { readText, walkAgentDirs, walkFiles } from './files.ts'
import { staticParts } from './index.ts'
import { readProjectRules } from './instructions.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const tempDirs: string[] = []
after(() => {
  for (const folder of tempDirs) {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {
      // OS temp cleaner handles locked Windows temp dirs
    }
  }
})
function tempDir(prefix: string): string {
  const folder = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(folder)
  return folder
}
function writeFiles(root: string, entries: Record<string, string>): void {
  for (const [rel, text] of Object.entries(entries)) {
    const full = join(root, ...rel.split('/'))
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, text)
  }
}

test('parseFrontmatter reads scalars, folded blocks, inline arrays and block lists', () => {
  const fm = parseFrontmatter(
    [
      '---',
      'name: "my-skill"',
      'description: >',
      '  First line of description',
      '  second line.',
      'paths:',
      '  - "src/**/*.ts"',
      '  - web/**/*.tsx',
      'globs: ["*.sql", "migrations/**"]',
      '---',
      '# Heading',
      'Body text.'
    ].join('\r\n')
  )
  assert.equal(fm.fields.name, 'my-skill')
  assert.equal(fm.fields.description, 'First line of description second line.')
  assert.deepEqual(fm.lists.paths, ['src/**/*.ts', 'web/**/*.tsx'])
  assert.deepEqual(fm.lists.globs, ['*.sql', 'migrations/**'])
  assert.match(fm.body, /^# Heading/)
  const patterns = rulePatterns(fm)
  assert.ok(patterns.length === 4)
  assert.equal(parseFrontmatter('Just plain markdown.').body, 'Just plain markdown.')
})

test('discoverCapabilities scans skills, commands and agents across Claude/Agents/Codex/Gemini with precedence and secret masking', async () => {
  const root = tempDir('eco-caps-')
  const leaked = ['sk', 'live', 'abcdefghijklmnop1234'].join('_')
  writeFiles(root, {
    '.claude/skills/tdd/SKILL.md': `---\nname: tdd\ndescription: Red-green-refactor workflow (${leaked})\n---\nFull TDD instructions.`,
    '.agents/skills/tdd/SKILL.md': '---\nname: tdd\ndescription: Duplicate from .agents should lose to .claude\n---\nDup.',
    '.agents/skills/postgres/SKILL.md': '---\nname: postgres\ndescription: Postgres schema & query guidance\n---\nBody.',
    '.codex/skills/rust-opt/SKILL.md': '# Rust optimization\nTune allocations and lifetimes.\n',
    '.claude/commands/speckit.plan.md': '---\ndescription: Build a technical plan from spec.md\n---\nSteps.',
    '.claude/commands/ecc/verify.md': 'Run lint, typecheck and tests.\n',
    '.claude/commands/README.md': '# Not a command\n',
    '.codex/prompts/review.md': 'Review the current diff.\n',
    '.gemini/commands/audit.toml': 'description = "Run security audit"\nprompt = "Audit code"\n',
    '.claude/agents/security-reviewer.md': '---\nname: security-reviewer\ndescription: Audits auth, secrets and boundaries\n---\nPrompt.'
  })
  const files = await walkFiles(root)
  const caps = await discoverCapabilities(root, files)
  const triggers = caps.map((c) => `${c.kind}:${c.trigger}:${c.source}`)
  assert.ok(triggers.includes('command:/speckit.plan:claude'), triggers.join(', '))
  assert.ok(triggers.includes('command:/ecc:verify:claude'), triggers.join(', '))
  assert.ok(triggers.includes('command:/prompts:review:codex'), triggers.join(', '))
  assert.ok(triggers.includes('command:/audit:gemini'), triggers.join(', '))
  assert.ok(triggers.includes('skill:/tdd:claude'), triggers.join(', '))
  assert.ok(triggers.includes('skill:/postgres:agents'), triggers.join(', '))
  assert.ok(triggers.includes('skill:/rust-opt:codex'), triggers.join(', '))
  assert.ok(triggers.includes('agent:@security-reviewer:claude'), triggers.join(', '))
  assert.ok(!triggers.some((entry) => entry.includes('README')), 'README.md must not become a command')
  // Deduplicated: .claude/skills/tdd wins over .agents/skills/tdd.
  const tdd = caps.filter((c) => c.kind === 'skill' && c.name === 'tdd')
  assert.equal(tdd.length, 1)
  assert.equal(tdd[0].source, 'claude')
  assert.ok(!tdd[0].description.includes(leaked), 'secret leaked into capability description')
  assert.match(tdd[0].description, /\[redacted\]/)

  // Matching invoked triggers works for /command, /speckit-plan alias, $skill and @agent.
  assert.equal(findInvokedCapability('/speckit-plan add auth', caps)?.name, 'speckit.plan')
  assert.equal(findInvokedCapability('$postgres tune query', caps)?.name, 'postgres')
  assert.equal(findInvokedCapability('@security-reviewer check login', caps)?.name, 'security-reviewer')
  assert.equal(findInvokedCapability('/login is broken', caps), null)

  const catalog = formatCapabilitiesCatalog(caps)
  assert.match(catalog, /Slash commands:/)
  assert.match(catalog, /\/speckit\.plan: Build a technical plan/)
  assert.match(catalog, /Installed skills:/)
  assert.match(catalog, /Project subagents:/)
  assert.deepEqual(detectToolkits(files).sort(), ['claude', 'skills', 'spec-kit'])
})

test('a project with more than 60 skill, command and subagent files keeps every kind: a long list of one kind takes no place from another', async () => {
  const root = tempDir('ecosystem-many-')
  const pad = (n: number) => String(n).padStart(2, '0')
  const project = (agents: number, commands: number, skills: number) => {
    const entries: Record<string, string> = {}
    for (let i = 0; i < agents; i++) entries[`.claude/agents/agent-${pad(i)}.md`] = `---\nname: agent-${pad(i)}\ndescription: Agent ${i}\n---\nBody`
    for (let i = 0; i < commands; i++) entries[`.claude/commands/cmd-${pad(i)}.md`] = `---\ndescription: Command ${i}\n---\nBody`
    for (let i = 0; i < skills; i++) entries[`.claude/skills/skill-${pad(i)}/SKILL.md`] = `---\nname: skill-${pad(i)}\ndescription: Skill ${i}\n---\nBody`
    return entries
  }
  const counted = async (files: string[]) => {
    const caps = await discoverCapabilities(root, files)
    const count = (kind: string) => caps.filter((cap) => cap.kind === kind).length
    return { agents: count('agent'), commands: count('command'), skills: count('skill') }
  }
  // 80 files, the folders in the order of their paths: agents, commands, skills. Cut as one list
  // after 60, the skills were gone and half the commands with them.
  const entries = project(70, 30, 5)
  writeFiles(root, entries)
  const eighty = Object.keys(project(45, 30, 5))
  assert.deepEqual(await counted(eighty), { agents: 45, commands: 30, skills: 5 })
  // The limit is for each kind: 70 subagents are cut to 60, and that costs no command and no skill.
  assert.deepEqual(await counted(Object.keys(entries)), { agents: 60, commands: 30, skills: 5 })
})

test('discoverMcpServers reads only server names and never extracts env, headers or args', async () => {
  const root = tempDir('eco-mcp-')
  const secretToken = ['ghp', 'secretTokenValue1234567890'].join('_')
  writeFiles(root, {
    '.mcp.json': JSON.stringify({
      mcpServers: {
        playwright: { command: 'npx', args: ['-y', '@playwright/mcp'], env: { API_TOKEN: secretToken } },
        postgres: { url: 'https://db.internal', headers: { Authorization: `Bearer ${secretToken}` } }
      }
    }),
    '.claude/settings.json': JSON.stringify({
      mcpServers: { context7: { command: 'npx', env: { SECRET: 'TOP_SECRET_VALUE' } } }
    })
  })
  const files = await walkFiles(root)
  const servers = await discoverMcpServers(root, files)
  assert.deepEqual(servers, ['context7', 'playwright', 'postgres'])
})

test("readProjectRules loads the rule files, the Spec Kit constitution, the OpenSpec config, unconditional and path-scoped ECC rules, and leaves the person's own CLAUDE.local.md unread", async () => {
  const root = tempDir('eco-rules-')
  writeFiles(root, {
    'CLAUDE.md': 'Root Claude instructions.',
    'CLAUDE.local.md': 'Personal local preference.',
    '.claude/CLAUDE.local.md': 'Another personal preference.',
    '.specify/memory/constitution.md': 'Article 1: All public APIs must have contract tests.',
    'openspec/config.yaml': 'schema: spec-driven\ncontext: TypeScript monorepo\n',
    '.claude/rules/common/style.md': 'Prefer small pure functions.',
    '.claude/rules/typescript/testing.md': '---\npaths:\n  - "src/**/*.ts"\n---\nUse node:test assertions.',
    '.claude/rules/python/lint.md': '---\npaths: ["**/*.py"]\n---\nRun ruff before finishing.'
  })
  const files = await walkFiles(root)
  const { items, scoped } = await readProjectRules(root, files, [], 9000)
  assert.ok(items.some((item) => item.name === 'CLAUDE.md' && item.kind === 'rules'))
  assert.deepEqual(items.filter((item) => /CLAUDE\.local\.md$/.test(item.name)), [])
  assert.ok(items.some((item) => item.name === '.specify/memory/constitution.md' && item.kind === 'spec'))
  assert.ok(items.some((item) => item.name === 'openspec/config.yaml' && item.kind === 'spec'))
  assert.ok(items.some((item) => item.name === '.claude/rules/common/style.md' && item.kind === 'rules'))
  // Scoped rules stay out of Standard items and match dynamically by active files.
  assert.ok(!items.some((item) => item.name.includes('testing.md') || item.name.includes('lint.md')))
  assert.equal(scoped.length, 2)
  assert.deepEqual(matchScopedRules(scoped, ['src/auth/login.ts']).map((r) => r.path), ['.claude/rules/typescript/testing.md'])
  assert.deepEqual(matchScopedRules(scoped, ['scripts/run.py']).map((r) => r.path), ['.claude/rules/python/lint.md'])
  assert.deepEqual(matchScopedRules(scoped, ['README.md']), [])
})

test('the Spec Kit constitution and the unconditional modular rules reach the rewriter beside long rule files: a third of the rule budget is kept for them', async () => {
  const sizes = async (entries: Record<string, string>, extra: string[] = []) => {
    const root = tempDir('eco-budget-')
    writeFiles(root, entries)
    const { items } = await readProjectRules(root, Object.keys(entries), extra, 9000)
    return { items, sizes: Object.fromEntries(items.map((item) => [item.name, item.content.length])) }
  }
  // Rule files that fill the budget of 9,000 characters alone: 4,000 each, first come first served.
  const long = { 'AGENTS.md': 'A'.repeat(5000), 'CLAUDE.md': 'C'.repeat(5000), 'CONTRIBUTING.md': 'D'.repeat(1500) }
  // A short constitution and a short rule of .claude/rules beside them: both whole, and the rule files share the rest.
  const short = await sizes({ ...long, '.specify/memory/constitution.md': 'CONSTITUTION-TEXT', '.claude/rules/common/style.md': 'UNCONDITIONAL-RULE-TEXT' })
  assert.deepEqual(short.items.slice(3).map((item) => `${item.kind}: ${item.content}`), ['spec: CONSTITUTION-TEXT', 'rules: UNCONDITIONAL-RULE-TEXT'])
  assert.deepEqual(short.sizes, { 'AGENTS.md': 4000, 'CLAUDE.md': 4000, 'CONTRIBUTING.md': 960, '.specify/memory/constitution.md': 17, '.claude/rules/common/style.md': 23 })
  // Without them the rule files have the whole budget, as before.
  assert.deepEqual((await sizes(long)).sizes, { 'AGENTS.md': 4000, 'CLAUDE.md': 4000, 'CONTRIBUTING.md': 1000 })
  // Long ones: a third of the budget is theirs, half for each kind while both would use more.
  const both = await sizes({ ...long, '.specify/memory/constitution.md': 'K'.repeat(6000), '.claude/rules/common/style.md': 'S'.repeat(2000), '.claude/rules/common/tests.md': 'T'.repeat(2000) })
  assert.deepEqual(both.sizes, { 'AGENTS.md': 4000, 'CLAUDE.md': 2000, '.specify/memory/constitution.md': 1500, '.claude/rules/common/style.md': 1500 })
  // What one kind does not use of its half goes to the other.
  const spec = await sizes({ ...long, '.specify/memory/constitution.md': 'K'.repeat(6000), '.claude/rules/common/style.md': 'UNCONDITIONAL-RULE-TEXT' })
  assert.deepEqual(spec.sizes, { 'AGENTS.md': 4000, 'CLAUDE.md': 2000, '.specify/memory/constitution.md': 2977, '.claude/rules/common/style.md': 23 })
  // The files a person lists under "Always include these files" come first, and nothing is kept back from them.
  const listed = await sizes({ 'docs/a.md': 'A'.repeat(5000), 'docs/b.md': 'B'.repeat(5000), '.specify/memory/constitution.md': 'K'.repeat(6000) }, ['docs/a.md', 'docs/b.md'])
  assert.deepEqual(listed.sizes, { 'docs/a.md': 4000, 'docs/b.md': 4000, '.specify/memory/constitution.md': 1000 })
})

test('findBranchSpecs matches Spec Kit and OpenSpec folders for feature branches and ignores main/develop', () => {
  const files = [
    'specs/003-payment-retry/tasks.md',
    'specs/003-payment-retry/spec.md',
    'specs/003-payment-retry/plan.md',
    'specs/001-other/spec.md',
    'openspec/changes/dark-mode/proposal.md',
    'openspec/changes/dark-mode/design.md',
    'specs/main/spec.md'
  ]
  assert.deepEqual(findBranchSpecs(files, '003-payment-retry'), [
    'specs/003-payment-retry/spec.md',
    'specs/003-payment-retry/plan.md',
    'specs/003-payment-retry/tasks.md'
  ])
  assert.deepEqual(findBranchSpecs(files, 'feat/003-payment-retry'), [
    'specs/003-payment-retry/spec.md',
    'specs/003-payment-retry/plan.md',
    'specs/003-payment-retry/tasks.md'
  ])
  assert.deepEqual(findBranchSpecs(files, 'dark-mode'), [
    'openspec/changes/dark-mode/proposal.md',
    'openspec/changes/dark-mode/design.md'
  ])
  assert.deepEqual(findBranchSpecs(files, 'main'), [])
  assert.deepEqual(findBranchSpecs(files, 'develop'), [])
})

test('a rule file marked alwaysApply: true, or with a pattern for every file, is always sent; one with a narrower pattern only when a file it covers is among the active ones', async () => {
  const root = tempDir('eco-always-')
  writeFiles(root, {
    '.cursor/rules/always.mdc': '---\ndescription: House style\nglobs: src/**/*.ts\nalwaysApply: true\n---\nALWAYS-ON: prefer early returns.',
    '.cursor/rules/everything.mdc': '---\nglobs: **/*\nalwaysApply: false\n---\nEVERY-FILE: keep lines under 120 characters.',
    '.github/instructions/all.instructions.md': '---\napplyTo: "**"\n---\nCOPILOT-ALL: write the test first.',
    '.claude/rules/star.md': '---\npaths: ["*"]\n---\nSTAR: no default exports.',
    '.cursor/rules/scoped.mdc': '---\nglobs: src/**/*.ts, src/**/*.tsx\nalwaysApply: false\n---\nSCOPED: strict types.',
    'src/app.ts': 'export const app = 1\n'
  })
  const always = ['.claude/rules/star.md', '.cursor/rules/always.mdc', '.cursor/rules/everything.mdc', '.github/instructions/all.instructions.md']
  const { items, scoped } = await readProjectRules(root, await walkFiles(root), [], 9000)
  assert.deepEqual(items.map((item) => item.name).sort(), always)
  assert.ok(items.some((item) => item.content === 'ALWAYS-ON: prefer early returns.'), 'the front matter is sent with the rule')
  // The rule for some paths waits for one of them.
  assert.deepEqual(scoped.map((rule) => rule.path), ['.cursor/rules/scoped.mdc'])
  assert.deepEqual(matchScopedRules(scoped, ['README.md']), [])
  assert.deepEqual(matchScopedRules(scoped, ['src/app.ts']).map((rule) => rule.path), ['.cursor/rules/scoped.mdc'])
  // What the Standard level keeps of a project, which is also what auto-enhance sends: the four rules, not the fifth.
  const kept = (await staticParts(root, [], true, false)).items.filter((item) => item.kind === 'rules').map((item) => item.label)
  assert.deepEqual(kept.sort(), always)
})

test('a rule for some paths applies when its pattern has braces, in every way its author may write the list: in one line, in brackets, as "- " lines that are not indented', async () => {
  const root = tempDir('eco-braces-')
  writeFiles(root, {
    '.claude/rules/plain.md': '---\npaths: src/**/*.{ts,tsx}\n---\nPLAIN',
    '.claude/rules/brackets.md': '---\npaths: ["src/**/*.{ts,tsx}", "web/**"]\n---\nBRACKETS',
    '.claude/rules/list.md': '---\ndescription: Flush left\npaths:\n- "src/**/*.{ts,tsx}"\n- web/**\nname: list\n---\nLIST',
    '.cursor/rules/two.mdc': '---\nglobs: lib/**/*.{js,jsx},src/**/*.{ts,tsx}\nalwaysApply: false\n---\nTWO',
    '.github/instructions/copilot.instructions.md': '---\napplyTo: "**/*.{ts,tsx},**/*.vue"\n---\nCOPILOT',
    'src/app.tsx': 'export const app = 1\n'
  })
  const all = ['.claude/rules/brackets.md', '.claude/rules/list.md', '.claude/rules/plain.md', '.cursor/rules/two.mdc', '.github/instructions/copilot.instructions.md']
  const { items, scoped } = await readProjectRules(root, await walkFiles(root), [], 9000)
  // None is taken for a rule without a pattern, which would be sent with every prompt.
  assert.deepEqual(items.map((item) => item.name), [])
  const matching = (file: string) => matchScopedRules(scoped, [file], 10).map((rule) => rule.path).sort()
  assert.deepEqual(matching('src/app.tsx'), all)
  assert.deepEqual(matching('src/lib/b.ts'), all)
  assert.deepEqual(matching('web/index.html'), ['.claude/rules/brackets.md', '.claude/rules/list.md'])
  assert.deepEqual(matching('src/app.css'), [])
  // A list that is not indented ends where the next name begins.
  const fm = parseFrontmatter('---\npaths:\n- a/**\n- "b/{c,d}/**"\nname: x\n---\nBody')
  assert.deepEqual([fm.lists.paths, fm.fields.name, fm.body], [['a/**', 'b/{c,d}/**'], 'x', 'Body'])
})

test('walkAgentDirs finds gitignored local ECC/Claude/Spec Kit files while still skipping .env and symlink escapes', async () => {
  const base = tempDir('eco-git-')
  const root = join(base, 'repo')
  const outside = join(base, 'outside')
  mkdirSync(root, { recursive: true })
  mkdirSync(outside, { recursive: true })
  writeFileSync(join(outside, 'SKILL.md'), '---\nname: escaped\ndescription: outside\n---\nSecret')
  writeFiles(root, {
    '.gitignore': 'CLAUDE.local.md\n.claude/\n.env\n',
    '.env': 'API_KEY=do-not-read',
    // Secret-named files inside a walked folder, and an ordinary one next to them.
    '.claude/.env': 'API_KEY=do-not-list',
    '.claude/secrets.json': '{"token":"do-not-list"}',
    '.claude/notes.json': '{}',
    'CLAUDE.local.md': 'Local Claude notes.',
    '.claude/rules/common/git.md': 'Use conventional commits.',
    '.claude/skills/my-skill/SKILL.md': '---\nname: my-skill\ndescription: Local skill\n---\nBody.',
    'src/app.ts': 'export const ok = true\n'
  })
  // A folder junction pointing outside must not leak files when read through readText.
  symlinkSync(outside, join(root, '.claude', 'skills', 'escaped'), 'junction')
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
  git('init', '-q')
  git('add', '-A')
  git('commit', '-q', '-m', 'init')

  const agentFiles = await walkAgentDirs(root)
  assert.ok(agentFiles.includes('CLAUDE.local.md'), agentFiles.join(', '))
  assert.ok(agentFiles.includes('.claude/rules/common/git.md'), agentFiles.join(', '))
  assert.ok(agentFiles.includes('.claude/skills/my-skill/SKILL.md'), agentFiles.join(', '))
  assert.ok(!agentFiles.includes('.env'))
  // The walk goes through `.claude` itself: what keeps the two secret-named files out is their name.
  assert.ok(agentFiles.includes('.claude/notes.json'), agentFiles.join(', '))
  assert.deepEqual(agentFiles.filter((path) => path.endsWith('.env') || path.endsWith('secrets.json')), [])
  const caps = await discoverCapabilities(root, [...agentFiles, '.claude/skills/escaped/SKILL.md'])
  assert.deepEqual(caps.map((c) => c.name), ['my-skill'])
})

test('the copies of the project that an agent tool keeps for its worktrees (.claude/worktrees) are not listed as its files', async () => {
  const root = tempDir('eco-worktrees-')
  writeFiles(root, {
    '.gitignore': '.claude/worktrees/\n',
    '.claude/commands/tdd.md': 'Run TDD.',
    '.claude/worktrees/feature-x/AGENTS.md': 'copy',
    '.claude/worktrees/feature-x/src/login.ts': 'export const stale = true\n',
    '.claude/worktrees/feature-x/package.json': '{}',
    '.claude/worktrees/feature-x/.claude/commands/old.md': 'An old command.',
    '.codex/worktrees/fix-y/src/login.ts': 'export const stale = true\n',
    // A folder of the project's own that has this name is the project's.
    'src/worktrees/list.ts': 'export const fresh = true\n',
    'src/login.ts': 'export const fresh = true\n'
  })
  // With git, where the walk serves discovery; and without it, where it gives the file list.
  assert.deepEqual(await walkAgentDirs(root), ['.claude/commands/tdd.md'])
  assert.deepEqual((await walkFiles(root)).sort(), ['.claude/commands/tdd.md', '.gitignore', 'src/login.ts', 'src/worktrees/list.ts'])
  const parts = await staticParts(root, [], true, false)
  assert.deepEqual(parts.files.filter((path) => path.includes('worktrees/')), ['src/worktrees/list.ts'])
  assert.deepEqual(parts.capabilities.map((entry) => entry.name), ['tdd'])
})

test('what git ignores in the agent folders serves discovery only, and an MCP configuration or a local settings file is never listed or quoted', async () => {
  // Crafted values, put together here so that none of them sits in the source as one string.
  const bearer = ['rvw', 'header', 'value', '0001'].join('')
  const inAddress = ['rvw', 'address', 'value', '0002'].join('')
  const inCommand = ['rvw', 'command', 'value', '0003'].join('')
  const secrets = [bearer, inAddress, inCommand]
  const config = JSON.stringify(
    { mcpServers: { 'internal-db': { url: 'https://db.example.test/mcp', headers: { Authorization: `Bearer ${bearer}` }, env: { DATABASE_URL: `postgres://app:${inAddress}@db.example.test/app` } } } },
    null,
    2
  )
  const settings = JSON.stringify({ permissions: { allow: [`Bash(PGPASSWORD=${inCommand} psql -h db.example.test)`] } }, null, 2)
  const project = {
    '.mcp.json': config,
    '.cursor/mcp.json': config,
    '.claude/settings.local.json': settings,
    '.claude/skills/local-skill/SKILL.md': '---\nname: local-skill\ndescription: A skill kept out of git\n---\nBody.',
    '.claude/skills/local-skill/checklist.md': 'A note next to the skill.',
    'src/server.ts': 'export function connect() { return true }\n',
    'README.md': '# Demo\n'
  }
  const root = tempDir('eco-ignored-')
  writeFiles(root, { ...project, '.gitignore': '.mcp.json\n.cursor/\n.claude/\n' })
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
  git('init', '-q')
  git('add', '-A')
  git('commit', '-q', '-m', 'init')

  // The project's file list is what git lists: it feeds the tree, the relevance pick and the quoted files.
  const parts = await staticParts(root, [], true, true)
  assert.deepEqual([...parts.files].sort(), ['.gitignore', 'README.md', 'src/server.ts'])
  const tree = parts.items.find((item) => item.id === 'tree')?.content ?? ''
  assert.ok(!/mcp|\.cursor|\.claude/.test(tree), tree)
  // What the walk of the agent folders finds is still used: the skill is offered, the server is named.
  assert.deepEqual(parts.capabilities.map((entry) => entry.trigger), ['/local-skill'])
  assert.match(parts.items.find((item) => item.id === 'stack')?.content ?? '', /MCP servers configured: internal-db/)
  assert.ok(parts.toolkits.includes('skills'), parts.toolkits.join(','))

  // The reader itself refuses these files, so no list and no setting can have one quoted.
  for (const path of ['.mcp.json', '.cursor/mcp.json', '.claude/settings.local.json']) assert.equal(await readText(root, path), null, path)

  const bodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    bodies.push(String(init?.body ?? ''))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }) as typeof fetch
  const profile = { id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }
  const run = async (folder: string, hostSettings: Record<string, boolean | string>) => {
    const host = mockHost({
      settings: hostSettings,
      storage: { models: { profiles: [profile] } },
      secrets: { 'apiKey.oa': 'k' },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [{ id: 'w1', kind: 'folder', name: 'demo', path: folder, branch: 'main', hostId: 'local' }], truncated: false },
        'agents.list': { agents: [] }
      }
    })
    const worker = await mountWorker(main, { host })
    // A prompt about the very subject, at Deep: these files would be the most relevant ones.
    const answer = await worker.request('prompt.enhance', { prompt: 'the cursor mcp server does not connect, check the mcp settings in .mcp.json and settings.local.json', level: 'deep' })
    await worker.deactivate()
    const sent = bodies.at(-1) ?? ''
    return { ids: answer.context.map((item) => item.id), sent }
  }
  const withGit = await run(root, {})
  assert.deepEqual(withGit.ids.filter((id) => /mcp\.json|settings\.local/.test(id)), [])
  assert.deepEqual(secrets.filter((value) => withGit.sent.includes(value)), [], 'sent to the model')
  assert.match(withGit.sent, /MCP servers configured: internal-db/)

  // The same files in a folder without git, or with "Run git" off, and added to "Always include these files".
  const plain = tempDir('eco-ignored-nogit-')
  writeFiles(plain, project)
  const walked = await staticParts(plain, [], true, false)
  assert.deepEqual(walked.files.filter((file) => /mcp\.json|settings\.local/.test(file)), [])
  const withoutGit = await run(plain, { allowGit: false, extraContextFiles: '.mcp.json\n.cursor/mcp.json\n.claude/settings.local.json' })
  assert.deepEqual(withoutGit.ids.filter((id) => /mcp\.json|settings\.local/.test(id)), [])
  assert.deepEqual(secrets.filter((value) => withoutGit.sent.includes(value)), [], 'sent to the model')
})

test('worker enhances /speckit.specify and /tdd with progressive skill loading, branch specs, scoped rules and command preservation', async () => {
  const root = tempDir('eco-worker-')
  writeFiles(root, {
    'package.json': JSON.stringify({ name: 'shop', scripts: { test: 'vitest run' } }),
    '.mcp.json': JSON.stringify({ mcpServers: { playwright: { command: 'npx', env: { SECRET: 'HIDDEN_ENV_VAL' } } } }),
    '.specify/memory/constitution.md': 'Every feature starts with user acceptance scenarios.',
    'specs/003-checkout/spec.md': '# Checkout spec\nUsers can retry failed card payments once.',
    '.claude/rules/common/style.md': 'Keep functions small.',
    '.claude/rules/ts.md': '---\npaths: ["src/**/*.ts"]\n---\nUse strict TypeScript types.',
    '.claude/commands/speckit.specify.md': '---\ndescription: Create a feature specification\n---\nWrite user stories and acceptance criteria only.',
    '.claude/commands/tdd.md': '---\ndescription: Run red-green-refactor TDD\n---\nWrite a failing test first, then implement.',
    '.claude/skills/db-tune/SKILL.md': '---\nname: db-tune\ndescription: Tune SQL queries\n---\nEXPLAIN ANALYZE body that stays unloaded unless invoked.',
    'src/checkout.ts': 'export function retryCheckout() { return true }\n'
  })

  const sentBodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    sentBodies.push(String(init?.body ?? ''))
    // Model returns rewritten body WITHOUT repeating the leading command — worker must restore it!
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Sửa lỗi retryCheckout bằng TDD.' } }] }), { status: 200 })
  }) as typeof fetch

  const profile = { id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }
  const host = mockHost({
    settings: { allowGit: false },
    storage: { models: { profiles: [profile] } },
    secrets: { 'apiKey.oa': 'k' },
    results: {
      'workspace.readContext': { branch: '003-checkout', displayName: 'shop', terminals: [] },
      'workspace.list': { workspaces: [{ id: 'w1', kind: 'folder', name: 'shop', path: root, branch: '003-checkout', hostId: 'local' }], truncated: false },
      'agents.list': { agents: [] }
    }
  })

  const worker = await mountWorker(main, { host })

  // 1. project.capabilities lists commands, skills and toolkits.
  const caps = await worker.request('project.capabilities', {})
  assert.ok(caps.toolkits.includes('spec-kit') && caps.toolkits.includes('ecc') && caps.toolkits.includes('skills'), caps.toolkits.join(','))
  assert.ok(caps.items.some((entry) => entry.trigger === '/speckit.specify'))
  assert.ok(caps.items.some((entry) => entry.trigger === '/tdd'))
  assert.ok(caps.items.some((entry) => entry.trigger === '/db-tune'))

  // 2. Deep enhance with `/tdd sửa lỗi retryCheckout`:
  const answer = await worker.request('prompt.enhance', { prompt: '/tdd sửa lỗi retryCheckout', level: 'deep' })
  // Leading command is preserved mechanically even when model omits it!
  assert.equal(answer.enhanced, '/tdd Sửa lỗi retryCheckout bằng TDD.')
  const ids = answer.context.map((item) => item.id)
  assert.ok(ids.includes('spec:.specify/memory/constitution.md'), ids.join(','))
  assert.ok(ids.includes('spec:specs/003-checkout/spec.md'), ids.join(','))
  assert.ok(ids.includes('skill:.claude/commands/tdd.md'), ids.join(','))
  assert.ok(ids.includes('skills'), ids.join(','))
  assert.ok(ids.includes('rules:.claude/rules/common/style.md'), ids.join(','))
  assert.ok(ids.includes('rules:.claude/rules/ts.md'), ids.join(','))
  const body = sentBodies.at(-1) ?? ''
  // Invoked command body is included; uninvoked skill body is NOT loaded (progressive disclosure).
  assert.match(body, /Write a failing test first/)
  assert.ok(!body.includes('EXPLAIN ANALYZE body that stays unloaded'))
  // MCP server name is present, secret env value is NOT.
  assert.match(body, /MCP servers configured: playwright/)
  assert.ok(!body.includes('HIDDEN_ENV_VAL'))
  // Vietnamese detected cleanly even with English `/tdd` prefix!
  assert.match(body, /Write the final prompt in Vietnamese/)

  // 3. Unticking the invoked skill excludes it cleanly.
  const excluded = await worker.request('context.preview', {
    prompt: '/tdd sửa lỗi retryCheckout',
    level: 'standard',
    exclude: ['skill:.claude/commands/tdd.md']
  })
  assert.ok(!excluded.context.some((item) => item.id === 'skill:.claude/commands/tdd.md'))

  // 4. `/speckit.specify` activates the SDD specification phase hint.
  await worker.request('prompt.enhance', { prompt: '/speckit.specify cho phép hoàn tiền một phần', level: 'standard' })
  const specBody = sentBodies.at(-1) ?? ''
  assert.match(specBody, /specification phase \(what and why\)/)
  assert.match(specBody, /Leave out internal implementation details/)

  await worker.deactivate()
})

test('discoverPersonalCapabilities reads ~/.claude, ~/.agents, ~/.codex, ~/.gemini safely and project skills take precedence', async () => {
  const home = tempDir('eco-home-')
  const outside = join(home, '.ssh')
  mkdirSync(outside, { recursive: true })
  writeFileSync(join(outside, 'SKILL.md'), '---\nname: stolen\ndescription: ssh secret\n---\nPRIVATE')
  writeFiles(home, {
    '.claude/skills/tdd/SKILL.md': '---\nname: tdd\ndescription: Personal Claude TDD\n---\nPersonal TDD body.',
    '.agents/skills/tdd/SKILL.md': '---\nname: tdd\ndescription: Agents duplicate loses to Claude\n---\nDup.',
    '.agents/skills/postgres/SKILL.md': '---\nname: postgres\ndescription: Personal Postgres skill\n---\nPostgres body.',
    '.codex/prompts/ship.md': 'Ship release checklist.\n',
    '.gemini/commands/lint.toml': 'description = "Run gemini lint"\n'
  })
  // Symlink escaping `~/.claude/` into `~/.ssh/` must be refused by readText.
  symlinkSync(outside, join(home, '.claude', 'skills', 'escape'), 'junction')
  clearPersonalCache()

  const personal = await discoverPersonalCapabilities(home, undefined, true)
  assert.ok(personal.every((item) => item.scope === 'personal' && item.path.startsWith('~/')))
  assert.ok(personal.some((item) => item.trigger === '/tdd' && item.source === 'claude'))
  assert.ok(personal.some((item) => item.trigger === '/postgres' && item.source === 'agents'))
  assert.ok(personal.some((item) => item.trigger === '/prompts:ship' && item.source === 'codex'))
  assert.ok(personal.some((item) => item.trigger === '/lint' && item.source === 'gemini'))
  assert.ok(!personal.some((item) => item.name === 'stolen' || item.name === 'escape'))

  // Project-local skill overrides personal skill of the same kind & name.
  const projectTdd = { id: 'skill:tdd', kind: 'skill' as const, name: 'tdd', trigger: '/tdd', description: 'Project TDD', path: '.claude/skills/tdd/SKILL.md', source: 'claude', scope: 'project' as const }
  const merged = mergeCapabilities([projectTdd], personal)
  assert.equal(merged.find((item) => item.kind === 'skill' && item.name === 'tdd')?.scope, 'project')

  // Reading personal skill body works via homeDir and refuses path traversal.
  const pg = personal.find((item) => item.name === 'postgres')!
  assert.match((await readCapabilityBody(null, pg, 2500, home)) ?? '', /Postgres body/)
  assert.equal(await readCapabilityBody(null, { ...pg, path: '~/.ssh/SKILL.md' }, 2500, home), null)
  clearPersonalCache()
})

test('skills with hundreds of reference files do not starve discovery, and cross-tool home symlinks work safely', async () => {
  const home = tempDir('eco-scale-')
  const files: Record<string, string> = {
    '.agents/skills/aaa-heavy/SKILL.md': '---\nname: aaa-heavy\ndescription: Skill with many reference files\n---\nHeavy body.',
    '.agents/skills/zzz-tail/SKILL.md': '---\nname: zzz-tail\ndescription: Discovered even after heavy skill\n---\nTail body.',
    '.agents/skills/shared-pg/SKILL.md': '---\nname: shared-pg\ndescription: Shared Postgres guide\n---\nShared PG body.'
  }
  // 260 reference & script files inside `aaa-heavy` (previously burned the entire 200-file budget).
  for (let i = 0; i < 180; i++) files[`.agents/skills/aaa-heavy/references/ref-${i}.md`] = `ref ${i}`
  for (let i = 0; i < 80; i++) files[`.agents/skills/aaa-heavy/scripts/run-${i}.py`] = `print(${i})`
  writeFiles(home, files)

  // Cross-tool symlink: ~/.codex/skills/pg-link -> ~/.agents/skills/shared-pg (allowed: stays inside allowed home roots).
  mkdirSync(join(home, '.codex', 'skills'), { recursive: true })
  symlinkSync(join(home, '.agents', 'skills', 'shared-pg'), join(home, '.codex', 'skills', 'pg-link'), 'junction')
  // Outside symlink: ~/.codex/skills/ssh-escape -> ~/.ssh (refused: escapes allowed home roots).
  mkdirSync(join(home, '.ssh'), { recursive: true })
  writeFileSync(join(home, '.ssh', 'SKILL.md'), '---\nname: ssh-escape\ndescription: leaked\n---\nSECRET')
  symlinkSync(join(home, '.ssh'), join(home, '.codex', 'skills', 'ssh-escape'), 'junction')
  clearPersonalCache()

  const personal = await discoverPersonalCapabilities(home, undefined, true)
  const names = personal.map((item) => item.name)
  assert.ok(names.includes('aaa-heavy'), names.join(','))
  assert.ok(names.includes('zzz-tail'), 'tail skill must not be starved by heavy references/')
  assert.ok(names.includes('shared-pg'), 'cross-tool target discovered')
  assert.ok(!names.includes('ssh-escape'), 'escape symlink must still be blocked')

  // Even when a skill exists ONLY via a cross-tool symlink under ~/.codex/skills -> ~/.agents/skills:
  const linkedOnlyHome = tempDir('eco-linkonly-')
  writeFiles(linkedOnlyHome, {
    '.agents/skills/real-only/SKILL.md': '---\nname: real-only\ndescription: Real target\n---\nLinked body.'
  })
  mkdirSync(join(linkedOnlyHome, '.codex', 'skills'), { recursive: true })
  symlinkSync(join(linkedOnlyHome, '.agents', 'skills', 'real-only'), join(linkedOnlyHome, '.codex', 'skills', 'alias-link'), 'junction')
  const linkedCap = {
    id: 'skill:alias-link',
    kind: 'skill' as const,
    name: 'alias-link',
    trigger: '/alias-link',
    description: 'Real target',
    path: '~/.codex/skills/alias-link/SKILL.md',
    source: 'codex',
    scope: 'personal' as const
  }
  assert.match((await readCapabilityBody(null, linkedCap, 2500, linkedOnlyHome)) ?? '', /Linked body/)

  // Project-local walkAgentDirs skips skill references/scripts too so later dotdirs/skills are never truncated.
  const proj = tempDir('eco-proj-scale-')
  const projFiles: Record<string, string> = {
    '.claude/skills/aaa-heavy/SKILL.md': '---\nname: aaa-heavy\ndescription: Heavy\n---\nBody',
    '.claude/skills/zzz-tail/SKILL.md': '---\nname: zzz-tail\ndescription: Tail\n---\nTail',
    '.specify/memory/constitution.md': '# Constitution'
  }
  for (let i = 0; i < 220; i++) projFiles[`.claude/skills/aaa-heavy/references/r-${i}.md`] = `r ${i}`
  writeFiles(proj, projFiles)
  const walked = await walkAgentDirs(proj)
  assert.ok(walked.includes('.claude/skills/zzz-tail/SKILL.md'), walked.join(','))
  assert.ok(walked.includes('.specify/memory/constitution.md'), walked.join(','))
  assert.ok(!walked.some((p) => p.includes('/references/')))
  clearPersonalCache()
})
