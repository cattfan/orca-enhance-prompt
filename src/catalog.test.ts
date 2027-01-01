import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import { claudeCatalog, parseCatalog, parseClaudeModels, parseClaudeModelTable } from './catalog.ts'
import * as main from './worker.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

/** Claude Code's answer to `initialize`, cut to what is read, with the account it also names. */
const initialized = (models: unknown) =>
  JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: 'models', response: { commands: [], models, account: { email: 'someone@example.com' } } } }) + '\n'
const ROWS = [
  { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', description: 'Opus 5.6 · For complex work' },
  { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6', description: 'For complex work' },
  { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5', description: 'Fastest' },
  { value: 'sonnet[1m]', resolvedModel: 'claude-sonnet-5-6[1m]', displayName: 'Sonnet 5.6 (1M context)', description: 'Long sessions' },
  { value: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'For complex work', overflow: true }
]

test('Claude Code names its own models: each by the version it runs, never by "newest"', () => {
  assert.deepEqual(parseClaudeModels('not json\n' + initialized(ROWS)), [
    { id: 'claude-opus-5-6', label: 'Opus 5.6', description: 'For complex work', alias: 'opus' },
    { id: 'claude-haiku-5-5', label: 'Haiku 5.5', description: 'Fastest', alias: 'haiku' },
    // "sonnet[1m]" is left out: a run cannot be given that name.
    { id: 'claude-opus-5-5', label: 'Opus 5.5', description: 'For complex work' }
  ])
  // A default that is no other row's model is listed by its own name.
  assert.deepEqual(parseClaudeModels(initialized([ROWS[0], ROWS[2]]))?.[0], { id: 'claude-opus-5-6', label: 'Opus 5.6', description: 'For complex work' })
  // An older Claude Code answers without the ids, or not at all.
  assert.equal(parseClaudeModels(initialized([{ value: 'opus', displayName: 'Opus', description: 'Opus 4.6 · Most capable' }])), null)
  assert.equal(parseClaudeModels(initialized('none')), null)
  assert.equal(parseClaudeModels(''), null)
})

/** A stand-in for Claude Code: it answers `initialize` with `answer` ('' = it fails) and notes each run. `inside`: what its program file names. */
async function standInClaude(answer: string, inside = '') {
  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = mkdtempSync(join(tmpdir(), 'claude-list-'))
  const runs = join(dir, 'runs.txt').replace(/\\/g, '/')
  const script = join(dir, 'claude.mjs').replace(/\\/g, '/')
  const program = join(dir, process.platform === 'win32' ? 'claude.cmd' : 'claude')
  const answers = (text: string) =>
    writeFileSync(
      script,
      `import { appendFileSync, readFileSync } from 'node:fs'
appendFileSync(${JSON.stringify(runs)}, 'x')
const asked = JSON.parse(readFileSync(0, 'utf8'))
if (asked.request.subtype !== 'initialize' || !${JSON.stringify(text)}) process.exit(1)
process.stdout.write(${JSON.stringify(text)})
`
    )
  writeFileSync(runs, '')
  answers(answer)
  const windows = process.platform === 'win32'
  writeFileSync(program, (windows ? `@"${process.execPath}" "${script}" %*\r\n` : `#!/bin/sh\n"${process.execPath}" "${script}" "$@"\n`) + (inside ? `${windows ? '@rem' : '#'} ${inside}\n` : ''), { mode: 0o755 })
  return { dir, program, answers, runs: () => readFileSync(runs, 'utf8').length, remove: () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) }
}

/** Runs `body` with a home folder that holds this ~/.claude/settings.json. */
async function withClaudeSettings(dir: string, settings: unknown, body: () => Promise<void>) {
  const { mkdirSync, writeFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const names = ['USERPROFILE', 'HOME']
  const before = names.map((name) => process.env[name])
  mkdirSync(join(dir, '.claude'), { recursive: true })
  writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify(settings))
  for (const name of names) process.env[name] = dir
  try {
    await body()
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name]
      else process.env[name] = before[index]
    })
  }
}

test('Claude Code list: the person\'s own model is marked, and "availableModels" limits it by family, version or id', async () => {
  const claude = await standInClaude(initialized(ROWS))
  const ids = async () => (await claudeCatalog(claude.program)).models.map((model) => `${model.id}${model.isDefault ? ' *' : ''}`)
  try {
    await withClaudeSettings(claude.dir, { model: 'haiku' }, async () => assert.deepEqual(await ids(), ['claude-opus-5-6', 'claude-haiku-5-5 *', 'claude-opus-5-5']))
    await withClaudeSettings(claude.dir, { availableModels: ['haiku', 'claude-opus-5-5'] }, async () => assert.deepEqual(await ids(), ['claude-haiku-5-5', 'claude-opus-5-5']))
    // A gateway's own model is no row of the list: it is added.
    await withClaudeSettings(claude.dir, { model: 'my-gateway/opus', env: { ANTHROPIC_MODEL: 'my-gateway/opus' } }, async () => assert.deepEqual((await ids()).slice(3), ['my-gateway/opus *']))
  } finally {
    claude.remove()
  }
})

test('Claude Code that does not answer: what its program file names stands in, is not kept, and it is asked again', async () => {
  const claude = await standInClaude('', 'anthropic.claude-haiku-5-5 anthropic.claude-opus-5-6')
  try {
    const host = mockHost()
    const worker = await mountWorker(main, { host })
    const names = async () => (await worker.request('models.catalog', { preset: 'claude-code', command: claude.program })).models.filter((model) => model.label !== model.id).map((model) => model.label)
    await withClaudeSettings(claude.dir, {}, async () => {
      assert.deepEqual(await names(), ['Opus 5.6', 'Haiku 5.5'])
      claude.answers(initialized(ROWS))
      assert.deepEqual(await names(), ['Opus 5.6', 'Haiku 5.5', 'Opus 5.5'])
      await names()
      assert.equal(claude.runs(), 2, 'the list it gave was not kept')
    })
    await worker.deactivate()
  } finally {
    claude.remove()
  }
})

test('Claude Code list: a program file that names no model (npm\'s claude.cmd) leaves the short names, and they are not kept', async () => {
  const claude = await standInClaude('')
  const names = ['opus', 'sonnet', 'haiku', 'fable']
  try {
    await withClaudeSettings(claude.dir, {}, async () => {
      // Not asked: online model lists are off. That is the person's choice, not an error.
      const off = await claudeCatalog(claude.program, false)
      assert.deepEqual([off.models, off.error, claude.runs()], [names.map((id) => ({ id, label: id })), undefined, 0])
      // Asked, and no answer: the names again, and that it gave no list.
      const silent = await claudeCatalog(claude.program)
      assert.deepEqual([silent.models.map((model) => model.id), silent.error, silent.errorText?.code], [names, 'Claude Code did not give its model list', 'error.list_unreadable'])

      // With the switch on again, its own list is there at once: the names were not kept for the day.
      claude.answers(initialized(ROWS))
      const storage: Record<string, unknown> = {}
      for (const [allowOnlineModelLists, count] of [[false, 4], [true, 3]] as const) {
        const host = mockHost({ settings: { allowOnlineModelLists }, storage: { ...storage } as never })
        const worker = await mountWorker(main, { host })
        assert.equal((await worker.request('models.catalog', { preset: 'claude-code', command: claude.program })).models.length, count)
        Object.assign(storage, host.data().storage)
        await worker.deactivate()
      }
    })
    // The person's own model is marked, and "availableModels" holds for the names as well.
    await withClaudeSettings(claude.dir, { model: 'haiku', availableModels: ['haiku', 'sonnet'] }, async () =>
      assert.deepEqual((await claudeCatalog(claude.program, false)).models, [{ id: 'sonnet', label: 'sonnet' }, { id: 'haiku', label: 'haiku', isDefault: true }])
    )
    assert.equal((await claudeCatalog('C:/nope/claude.exe')).errorText?.code, 'error.list_cli_missing')
  } finally {
    claude.remove()
  }
})

test('parseCatalog keeps only well-formed entries', () => {
  assert.equal(parseCatalog(null), null)
  const parsed = parseCatalog({ fetchedAt: 1, source: 's', models: [{ id: 'a', label: 'A', isDefault: true }, { nope: 1 }, 'x'] })
  assert.deepEqual(parsed, { models: [{ id: 'a', label: 'A', isDefault: true }], source: 's', fetchedAt: 1 })
})

test('API catalogs come from GET /models, newest first, and are cached', async () => {
  let calls = 0
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls++
    assert.equal(String(url), 'https://api.groq.com/openai/v1/models')
    assert.equal((init?.headers as Record<string, string>).authorization, 'Bearer g')
    return new Response(JSON.stringify({ data: [{ id: 'old', created: 1 }, { id: 'new', created: 9 }] }), { status: 200 })
  }) as typeof fetch
  const host = mockHost({
    storage: {
      models: {
        profiles: [{ id: 'groq', name: 'Groq', preset: 'groq', provider: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'old', maxTokens: 2000, enabled: true, command: '', args: '' }]
      }
    },
    secrets: { 'apiKey.groq': 'g' }
  })
  const worker = await mountWorker(main, { host })
  const first = await worker.request('models.catalog', { preset: 'groq', profileId: 'groq' })
  assert.deepEqual(first.models.map((m) => m.id), ['new', 'old'])
  await worker.request('models.catalog', { preset: 'groq', profileId: 'groq' })
  assert.equal(calls, 1, 'served from cache')
  await worker.request('models.catalog', { preset: 'groq', profileId: 'groq', refresh: true })
  assert.equal(calls, 2)
  await worker.deactivate()
})

test('a failed API catalog reports the error and caches nothing', async () => {
  globalThis.fetch = (async () => new Response('{}', { status: 401, statusText: 'Unauthorized' })) as typeof fetch
  const host = mockHost()
  const worker = await mountWorker(main, { host })
  const catalog = await worker.request('models.catalog', { preset: 'openai', apiKey: 'bad' })
  assert.equal(catalog.models.length, 0)
  assert.match(catalog.error ?? '', /401/)
  assert.equal(Object.keys(host.data().storage).filter((key) => key.startsWith('catalog:')).length, 0)
  await worker.deactivate()
})

test('reads the model table built into Claude Code', () => {
  const bundle =
    'x,{id:"claude-opus-4-8",name:"Opus 4.8",short_name:"Opus",section:"overflow",capabilities:{}},' +
    '{id:"claude-fable-5-1",name:"Fable 5.1",short_name:"Fable",description:"For your toughest challenges",section:"main",capabilities:{}},' +
    '{id:"claude-opus-4-8",name:"Opus 4.8",short_name:"Opus",section:"overflow"}'
  assert.deepEqual(parseClaudeModelTable(bundle), [
    { id: 'claude-fable-5-1', name: 'Fable 5.1', description: 'For your toughest challenges', main: true },
    { id: 'claude-opus-4-8', name: 'Opus 4.8', main: false }
  ])
})

test('opening the panel asks for the same list at once: one fetch serves them all', async () => {
  let calls = 0
  globalThis.fetch = (async () => {
    calls++
    await new Promise((resolve) => setTimeout(resolve, 20))
    return new Response(JSON.stringify({ data: [{ id: 'm1' }] }), { status: 200 })
  }) as typeof fetch
  const host = mockHost({
    storage: {
      models: {
        profiles: [
          { id: 'a', name: 'A', preset: 'groq', provider: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'm1', maxTokens: 2000, enabled: true, command: '', args: '' },
          { id: 'b', name: 'B', preset: 'groq', provider: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'm1', maxTokens: 2000, enabled: true, command: '', args: '' }
        ]
      }
    },
    secrets: { 'apiKey.a': 'k', 'apiKey.b': 'k' }
  })
  const worker = await mountWorker(main, { host })
  const lists = await Promise.all([
    worker.request('models.catalog', { preset: 'groq', profileId: 'a' }),
    worker.request('models.catalog', { preset: 'groq', profileId: 'b' })
  ])
  assert.equal(calls, 1)
  assert.deepEqual(lists[0], lists[1])
  await worker.deactivate()
})

test('model lists: an environment key is not used while that Privacy switch is off', async () => {
  const previous = process.env.GROQ_API_KEY
  process.env.GROQ_API_KEY = 'from-env'
  const seen: (string | undefined)[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    seen.push((init?.headers as Record<string, string>).authorization)
    return new Response(JSON.stringify({ data: [{ id: 'm1' }] }), { status: 200 })
  }) as typeof fetch
  try {
    const worker = await mountWorker(main, { host: mockHost({ settings: { allowEnvKeys: false } }) })
    await worker.request('models.catalog', { preset: 'groq' })
    assert.deepEqual(seen, [undefined])
    await worker.deactivate()
    // With the switch on it goes where a run sends it: not to a server at home, which needs no key.
    const on = await mountWorker(main, { host: mockHost() })
    await on.request('models.catalog', { preset: 'groq', baseUrl: 'https://llm.example.net/v1' })
    await on.request('models.catalog', { preset: 'groq', baseUrl: 'http://192.168.1.50:11434/v1' })
    assert.deepEqual(seen.slice(1), ['Bearer from-env', undefined])
    await on.deactivate()
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY
    else process.env.GROQ_API_KEY = previous
  }
})

test('Claude Code list: cached per program version, fetched again after Claude Code is updated', async () => {
  const { appendFileSync } = await import('node:fs')
  const claude = await standInClaude(initialized(ROWS))
  try {
    // Lists an earlier version of the plugin kept: its aliases, under the key it used for this program.
    const { claudeProgramSignature } = await import('./catalog.ts')
    const old = { models: [{ id: 'sonnet', label: 'sonnet: Sonnet, newest' }], source: 'old', fetchedAt: Date.now() }
    const host = mockHost({ storage: { 'catalog:v3:claude-code': old, [`catalog:v3:claude-code:${await claudeProgramSignature(claude.program)}`]: old } })
    const worker = await mountWorker(main, { host })
    const ask = () => worker.request('models.catalog', { preset: 'claude-code', command: claude.program })
    const first = await ask()
    assert.ok(!first.models.some((model) => model.label.includes('newest')), 'a list kept by an earlier version was used')
    assert.equal(claude.runs(), 1)
    assert.equal((await ask()).models.find((model) => model.id === 'claude-haiku-5-5')?.alias, 'haiku', 'the short name was lost in the kept list')
    assert.equal(claude.runs(), 1, 'the same version was asked again')
    // "Update" Claude Code: the program file changes size.
    appendFileSync(claude.program, process.platform === 'win32' ? '@rem updated\r\n' : '# updated\n')
    await ask()
    assert.equal(claude.runs(), 2, 'the new version was not asked')
    const keys = Object.keys(host.data().storage).filter((key) => key.startsWith('catalog:v3:claude-code'))
    assert.equal(keys.length, 1, keys.join(', '))
    await worker.deactivate()
  } finally {
    claude.remove()
  }
})

test('a saved key goes only to the address it was saved for when a model list is asked for', async () => {
  const seen: { url: string; key: string }[] = []
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>
    seen.push({ url: String(url), key: headers.authorization ?? headers['x-api-key'] ?? '' })
    return new Response(JSON.stringify({ data: [{ id: 'm1', created: 1 }] }), { status: 200 })
  }) as typeof fetch
  const host = mockHost({
    settings: { allowEnvKeys: false },
    storage: { models: { profiles: [{ id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: '', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }] } },
    secrets: { 'apiKey.oa': 'crafted-saved-key' }
  })
  const worker = await mountWorker(main, { host })
  // The edit form of the saved model: another provider is picked, then another address is typed and
  // "Refresh model list" is pressed. Nothing was saved in either case.
  await worker.request('models.catalog', { preset: 'deepseek', profileId: 'oa', baseUrl: 'https://api.deepseek.com/v1', provider: 'openai' })
  await worker.request('models.catalog', { preset: 'custom', profileId: 'oa', baseUrl: 'https://llm.example.net/v1', provider: 'openai', refresh: true })
  // A key typed in the form is the form's own, for the address the form holds.
  await worker.request('models.catalog', { preset: 'custom', profileId: 'oa', baseUrl: 'https://llm.example.net/v1', apiKey: 'crafted-typed-key', refresh: true })
  // The model's own address, written another way, still gets its key.
  await worker.request('models.catalog', { preset: 'openai', profileId: 'oa', baseUrl: 'https://API.openai.com/v1/', refresh: true })
  await worker.deactivate()
  assert.deepEqual(seen, [
    { url: 'https://api.deepseek.com/v1/models', key: '' },
    { url: 'https://llm.example.net/v1/models', key: '' },
    { url: 'https://llm.example.net/v1/models', key: 'Bearer crafted-typed-key' },
    { url: 'https://api.openai.com/v1/models', key: 'Bearer crafted-saved-key' }
  ])
})

test('an environment key of a saved model goes to no other address; a newly picked provider gets its own', async () => {
  const previous = { openai: process.env.OPENAI_API_KEY, deepseek: process.env.DEEPSEEK_API_KEY }
  process.env.OPENAI_API_KEY = 'crafted-env-openai'
  process.env.DEEPSEEK_API_KEY = 'crafted-env-deepseek'
  const seen: { url: string; key: string }[] = []
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(url), key: ((init?.headers ?? {}) as Record<string, string>).authorization ?? '' })
    return new Response(JSON.stringify({ data: [{ id: 'm1', created: 1 }] }), { status: 200 })
  }) as typeof fetch
  try {
    const host = mockHost({
      storage: { models: { profiles: [{ id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: '', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }] } }
    })
    const worker = await mountWorker(main, { host })
    await worker.request('models.catalog', { preset: 'deepseek', profileId: 'oa', baseUrl: 'https://api.deepseek.com/v1' })
    // The form still says OpenAI, with an address typed over it: the variable is the saved model's.
    await worker.request('models.catalog', { preset: 'openai', profileId: 'oa', baseUrl: 'https://llm.example.net/v1', refresh: true })
    await worker.request('models.catalog', { preset: 'openai', profileId: 'oa' })
    await worker.deactivate()
    assert.deepEqual(seen, [
      { url: 'https://api.deepseek.com/v1/models', key: 'Bearer crafted-env-deepseek' },
      { url: 'https://llm.example.net/v1/models', key: '' },
      { url: 'https://api.openai.com/v1/models', key: 'Bearer crafted-env-openai' }
    ])
  } finally {
    for (const [name, value] of [['OPENAI_API_KEY', previous.openai], ['DEEPSEEK_API_KEY', previous.deepseek]] as const) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})

// Claude Code knows a new model (provider id table) before its /model menu table lists it.
test('a model newer than the menu table (Fable 5.2) is listed first; older or restricted ids are not', async () => {
  const { newerThanMenu, parseProviderIds } = await import('./catalog.ts')
  const text = 'x.us.anthropic.claude-fable-5-2..anthropic.claude-fable-5-2..anthropic.claude-fable-5-1..anthropic.claude-mythos-5..anthropic.claude-opus-4-5-20251101-v1..anthropic.claude-sonnet-4-5-v1..anthropic.claude-opus-5-5'
  const ids = parseProviderIds(text).map((entry) => entry.id)
  assert.deepEqual(ids.sort(), ['claude-fable-5-1', 'claude-fable-5-2', 'claude-opus-5-5'])
  const menu = [
    { id: 'claude-opus-5-5', name: 'Opus 5.5', main: true },
    { id: 'claude-fable-5-1', name: 'Fable 5.1', main: true }
  ]
  assert.deepEqual(newerThanMenu(menu, parseProviderIds(text)), [{ id: 'claude-fable-5-2', name: 'Fable 5.2', main: true }])
  // A compiled program has no menu table, and its texts stand one after the other: every model it names is listed.
  const compiled = 'us.anthropic.claude-haiku-5-5us.anthropic.claude-opus-5-6May 2026us.anthropic.claude-opus-4-1-20250805-v1:0'
  assert.deepEqual(newerThanMenu([], parseProviderIds(compiled)).map((model) => model.name), ['Opus 5.6', 'Haiku 5.5'])
})
