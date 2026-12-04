// What the listing asks of the manifest and `orca plugin validate` does not check: no `publisher`
// (it is the repository's owner) and no id that starts with `orca-` (AGENTS.md, "Manifest").
// src/manifest.test.ts freezes what Orca compares for an update; this file reads the rest: those
// two rules, a name that stands twice in one list, and the three fields that say which Orca runs it.
import { readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { agentHint, buildSystemPrompt, restoreLeadCommand, sddPhaseHint } from './prompts.ts'

type Manifest = Record<string, unknown>

const readManifest = () => JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')) as Manifest
const copyOf = (manifest: Manifest, change: (copy: any) => void): Manifest => {
  const copy = JSON.parse(JSON.stringify(manifest))
  change(copy)
  return copy
}

/** What the listing rules refuse in a manifest, each with where it stands; empty when it keeps them. */
function listingProblems(manifest: Manifest): string[] {
  const problems: string[] = []
  for (const key of Object.keys(manifest)) if (key.toLowerCase() === 'publisher') problems.push(`${key} is set`)
  // Every id, wherever it stands: the plugin's own and each contributed entry's.
  const walk = (value: unknown, where: string) => {
    if (Array.isArray(value)) value.forEach((item, index) => walk(item, `${where}[${index}]`))
    else if (value !== null && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        if (key === 'id' && typeof inner === 'string' && inner.toLowerCase().startsWith('orca-')) problems.push(`${where ? `${where}.` : ''}id starts with orca-: ${inner}`)
        else walk(inner, where ? `${where}.${key}` : key)
      }
    }
  }
  walk(manifest, '')
  return problems
}

test('the manifest has no publisher and no id that starts with orca-', () => {
  assert.deepEqual(listingProblems(readManifest()), [])
})

test('a publisher or an orca- id is found wherever it is typed: on the plugin, a panel, a command or the status bar item', () => {
  const manifest = readManifest()
  assert.deepEqual(listingProblems(copyOf(manifest, (copy) => (copy.publisher = 'someone'))), ['publisher is set'])
  assert.deepEqual(listingProblems(copyOf(manifest, (copy) => (copy.Publisher = ''))), ['Publisher is set'])
  assert.deepEqual(listingProblems(copyOf(manifest, (copy) => (copy.id = 'orca-enhance-prompt'))), ['id starts with orca-: orca-enhance-prompt'])
  assert.deepEqual(listingProblems(copyOf(manifest, (copy) => (copy.contributes.panels[0].id = 'orca-enhance'))), ['contributes.panels[0].id starts with orca-: orca-enhance'])
  assert.deepEqual(listingProblems(copyOf(manifest, (copy) => (copy.contributes.commands[1].id = 'orca-auto.cycle'))), ['contributes.commands[1].id starts with orca-: orca-auto.cycle'])
  assert.deepEqual(listingProblems(copyOf(manifest, (copy) => (copy.contributes.statusBarItems[0].id = 'Orca-auto-enhance'))), ['contributes.statusBarItems[0].id starts with orca-: Orca-auto-enhance'])
  // "orca" inside or at the end of an id is no prefix, and a title or a description is no id.
  assert.deepEqual(listingProblems({ id: 'for-orca-users', name: 'orca-something', contributes: { commands: [{ id: 'my.orca-', title: 'orca-open' }] } }), [])
})

/** The name src/manifest.test.ts knows an entry by (its `nameOf`). */
const nameOf = (entry: Record<string, unknown>) => String(entry.id ?? entry.key ?? entry.event ?? entry.on ?? entry.kind)

/**
 * The names that stand more than once in one list of the manifest. The approval test keeps one
 * fingerprint for each name, the last entry's: a second entry under an approved name, placed
 * before the approved one, is behind it and is not seen.
 */
function repeatedNames(manifest: Manifest): string[] {
  const lists: Record<string, unknown> = { capabilities: manifest.capabilities, ...(manifest.contributes as Record<string, unknown>) }
  const repeated: string[] = []
  for (const [point, entries] of Object.entries(lists)) {
    if (!Array.isArray(entries)) continue
    const seen = new Set<string>()
    for (const entry of entries) {
      const name = nameOf(entry)
      if (seen.has(name)) repeated.push(`${point}.${name}`)
      seen.add(name)
    }
  }
  return repeated
}

test('no name stands twice in a list of the manifest, so no entry hides behind an approved one', () => {
  const manifest = readManifest()
  assert.deepEqual(repeatedNames(manifest), [])
  // A second entry under an approved name, placed first: what the approval test alone does not see.
  const first = (point: string, change: (entry: any) => void) =>
    repeatedNames(
      copyOf(manifest, (copy) => {
        const list = point === 'capabilities' ? copy.capabilities : copy.contributes[point]
        const twin = JSON.parse(JSON.stringify(list[0]))
        change(twin)
        list.unshift(twin)
      })
    )
  assert.deepEqual(first('hooks', (entry) => (entry.onError = 'block')), ['hooks.agent.prompt.before'])
  assert.deepEqual(first('settings', (entry) => (entry.default = 'es')), ['settings.uiLanguage'])
  assert.deepEqual(first('statusBarItems', (entry) => (entry.text = 'Another text')), ['statusBarItems.auto-enhance'])
  assert.deepEqual(first('capabilities', (entry) => (entry.reason = 'another reason')), ['capabilities.storage:own'])
  assert.deepEqual(first('events', (entry) => (entry.filter = 'all')), ['events.workspace.changed'])
  assert.deepEqual(first('commands', (entry) => (entry.action = 'another.action')), ['commands.panel.open'])
})

test('the manifest asks for the Orca version, the plugin API and the entry file of the released versions (a raised minimum leaves people on an older Orca without updates)', () => {
  const manifest = readManifest()
  // As released in 2.8.1. Raising any of them is a decision, like a change of an entry in src/manifest.test.ts.
  assert.deepEqual(manifest.engines, { orca: '>=1.4.248' })
  assert.equal(manifest.pluginApi, 1)
  assert.equal(manifest.main, 'src/worker.ts')
})

// The rewriter's helpers (src/prompts.ts): shapes src/prompts.test.ts does not try.

test('each target agent gets the hint written for it, and a target that is unknown or switched off gets none', () => {
  assert.match(agentHint('claude') ?? '', /^Target is Claude Code:/)
  assert.match(agentHint('codex') ?? '', /^Target is OpenAI Codex CLI:/)
  assert.match(agentHint('gemini') ?? '', /^Target is Gemini CLI:/)
  assert.match(agentHint('aider') ?? '', /^Target is Aider:/)
  for (const agent of ['opencode', 'amp', 'cursor', 'droid', 'pi', 'qwen', 'kimi', 'goose', 'cline']) assert.match(agentHint(agent) ?? '', /^Target is a terminal coding agent:/, agent)
  // A name that carries more than the bare word.
  assert.match(agentHint('Claude Code') ?? '', /^Target is Claude Code:/)
  assert.match(agentHint('codex-cli') ?? '', /^Target is OpenAI Codex CLI:/)
  for (const none of [null, undefined, '', 'vim', 'bash', 'copilot']) assert.equal(agentHint(none), null, String(none))
  // "Adapt to the target agent" off: the worker passes no agent, and the instructions name no target.
  assert.ok(!buildSystemPrompt({ style: 'balanced', language: 'auto', agent: null }).includes('Target is'))
  assert.ok(!buildSystemPrompt({ style: 'balanced', language: 'auto' }).includes('Target is'))
  // With a target: its hint, whole, and no other agent's.
  const forCodex = buildSystemPrompt({ style: 'bugfix', language: 'auto', agent: 'codex' })
  assert.ok(forCodex.includes(agentHint('codex') ?? 'no hint'))
  assert.equal(forCodex.match(/Target is /g)?.length, 1)
})

test('the other steps of a spec-driven workflow have their hint too: clarify, tasks, converge and the OpenSpec commands; a command of no such workflow has none', () => {
  assert.match(sddPhaseHint('/speckit.clarify', null) ?? '', /clarification phase/)
  assert.match(sddPhaseHint('/speckit:clarify', null) ?? '', /clarification phase/)
  for (const command of ['/speckit.tasks', '/speckit.converge', '/openspec.apply']) assert.match(sddPhaseHint(command, null) ?? '', /task breakdown or implementation/, command)
  for (const command of ['/openspec.proposal', '/openspec.new']) assert.match(sddPhaseHint(command, null) ?? '', /specification phase/, command)
  for (const command of ['/tdd', '/compact', '/code-review', '$brainstorming']) assert.equal(sddPhaseHint(command, null), null, command)
  assert.equal(sddPhaseHint(null, 'brief'), null)
  assert.equal(sddPhaseHint(null, null), null)
})

test('a command the answer already begins with is not written twice, in capitals either; a longer word that begins like it is no repeat', () => {
  assert.equal(restoreLeadCommand('/tdd', '/TDD fix it'), '/tdd fix it')
  assert.equal(restoreLeadCommand('/tdd', '  fix it  '), '/tdd fix it')
  assert.equal(restoreLeadCommand('/tdd', '/tddx fix it'), '/tdd /tddx fix it')
})
