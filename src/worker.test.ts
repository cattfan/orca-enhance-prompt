// Runs src/worker.ts's activate(orca) over a mock host, with fetch stubbed (no network).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { after } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PluginPanelEvents } from 'orca'
import { afterEach, assert, hostError, mockHost, mountWorker, test, type TestWorker } from 'orca/testing'
import { findFocusedWorkspace, projectNameOf } from './context/index.ts'
import { forgetTerminals, terminalsSaved } from './context/terminals.ts'
import { PANEL_REQUEST_LIMIT_MS } from './protocol.ts'
import * as main from './worker.ts'

// The run limits as they ship, read before any test below puts its own short ones in.
const SHIPPED_LIMITS = { ...main.RUN_LIMITS }

// Every temporary folder a test makes is removed when the file's tests are done.
const tempDirs: string[] = []
after(() => {
  for (const folder of tempDirs) {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {
      // still in use (Windows): the OS temp cleaner gets it
    }
  }
})
function tempDir(prefix: string): string {
  const folder = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(folder)
  return folder
}

type Captured = { url: string; body: Record<string, unknown>; headers: Record<string, string> }
const realFetch = globalThis.fetch

/** `answer` may return a Response (for errors) or a JSON body. */
function stubFetch(answer: (call: Captured, index: number) => unknown): Captured[] {
  const calls: Captured[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = {
      url: String(input),
      body: JSON.parse(String(init?.body ?? '{}')),
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>))
    }
    calls.push(call)
    const out = answer(call, calls.length - 1)
    return out instanceof Response ? out : new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return calls
}
const httpError = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers: { 'content-type': 'application/json' } })
const openaiAnswer = (text: string) => ({ choices: [{ message: { content: text } }] })

afterEach(async () => {
  globalThis.fetch = realFetch
  // What one test's worker learnt about terminals is not the next test's (one process runs them all).
  await forgetTerminals()
})

function profile(id: string, preset: string, extra: Record<string, unknown> = {}) {
  const urls: Record<string, string> = {
    openai: 'https://api.openai.com/v1',
    anthropic: 'https://api.anthropic.com',
    groq: 'https://api.groq.com/openai/v1'
  }
  return {
    id,
    name: id,
    preset,
    provider: preset === 'anthropic' ? 'anthropic' : 'openai',
    baseUrl: urls[preset] ?? '',
    model: '',
    maxTokens: 2000,
    enabled: true,
    ...extra
  }
}

function project(): string {
  const root = tempDir('enhance-prompt-')
  writeFileSync(join(root, 'AGENTS.md'), '# Rules\nUse pnpm. Run pnpm test before finishing.')
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'demo', scripts: { test: 'vitest run' }, dependencies: { react: '1' } }))
  writeFileSync(join(root, '.env'), 'SECRET=hunter2')
  mkdirSync(join(root, 'src', 'auth'), { recursive: true })
  writeFileSync(join(root, 'src', 'auth', 'session.ts'), 'export function validateSession(token: string) {\n  return token.length > 0\n}\n')
  writeFileSync(join(root, 'src', 'index.ts'), 'export {}\n')
  return root
}

function hostFor(root: string | null, extra: Record<string, unknown> = {}) {
  return {
    'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
    'workspace.list': { workspaces: root ? [{ id: 'w1', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: null }] : [], truncated: false },
    'agents.list': { agents: [{ terminalId: 't1', title: 'Claude', agent: 'claude', state: 'done', stateStartedAt: 0 }] },
    'terminal.read': { lines: ['$ pnpm test', 'FAIL src/auth/session.test.ts'], truncated: false },
    ...extra
  }
}

test('standard level: rules, stack and tree, never .env; adapts to Claude', async () => {
  const root = project()
  const calls = stubFetch(() => openaiAnswer('```\nFix validateSession in src/auth/session.ts.\n```'))
  const host = mockHost({
    storage: { models: { profiles: [profile('main', 'openai')] } },
    secrets: { 'apiKey.main': 'sk-test' },
    results: hostFor(root)
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: 'login broken', terminalId: 't1', level: 'standard' })
  assert.equal(answer.enhanced, 'Fix validateSession in src/auth/session.ts.')
  assert.equal(answer.model, 'gpt-4.1-mini')
  assert.equal(calls[0].headers.authorization, 'Bearer sk-test')
  const ids = answer.context.map((item) => item.id)
  assert.ok(ids.includes('workspace') && ids.includes('agent') && ids.includes('rules:AGENTS.md') && ids.includes('stack') && ids.includes('tree'), ids.join(','))
  const messages = calls[0].body.messages as { role: string; content: string }[]
  assert.match(messages[0].content, /Claude Code/)
  assert.match(messages[1].content, /Use pnpm/)
  assert.match(messages[1].content, /test: vitest run/)
  assert.ok(!/hunter2|\.env/.test(messages[1].content))
  assert.equal((host.data().storage.history as unknown[]).length, 1)
  await worker.deactivate()
})

test('deep level finds relevant code; exclusions are honoured', async () => {
  const root = project()
  const calls = stubFetch(() => openaiAnswer('ok'))
  const host = mockHost({
    storage: { models: { profiles: [profile('main', 'openai')] } },
    secrets: { 'apiKey.main': 'k' },
    results: hostFor(root)
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: 'validateSession rejects empty tokens in session.ts', level: 'deep', exclude: ['tree'] })
  const ids = answer.context.map((item) => item.id)
  assert.ok(ids.includes('file:src/auth/session.ts'), ids.join(','))
  assert.ok(!ids.includes('tree'))
  assert.match((calls[0].body.messages as { content: string }[])[1].content, /1: export function validateSession/)
  await worker.deactivate()
})

test('max level adds terminal output and AI-picked files', async () => {
  const root = project()
  const calls = stubFetch((call) => {
    const system = (call.body.messages as { content: string }[])[0].content
    return openaiAnswer(system.startsWith('You pick source files') ? '["src/index.ts"]' : 'done')
  })
  const host = mockHost({ storage: { models: { profiles: [profile('main', 'openai')] } }, secrets: { 'apiKey.main': 'k' }, results: hostFor(root) })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: 'make the tests pass', level: 'max', terminalId: 't1' })
  const ids = answer.context.map((item) => item.id)
  assert.ok(ids.includes('terminal') && ids.includes('file:src/index.ts'), ids.join(','))
  assert.equal(calls.length, 2)
  await worker.deactivate()
})

test('max level: the file picker asks the model picked for the run, or the "File picker model" when one is set', async () => {
  const root = project()
  const calls = stubFetch((call) => {
    const system = (call.body.messages as { content: string }[])[0].content
    return openaiAnswer(system.startsWith('You pick source files') ? '["src/index.ts"]' : 'done')
  })
  const profiles = [profile('cloud', 'openai'), profile('local', 'ollama', { baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5-coder' }), profile('picker', 'groq')]
  const secrets = { 'apiKey.cloud': 'k', 'apiKey.picker': 'g' }
  const run = async (selectorProfileId: string | null) => {
    calls.length = 0
    const host = mockHost({ storage: { models: { profiles, selectorProfileId } }, secrets, settings: { fallbackEnabled: false }, results: hostFor(root) })
    const worker = await mountWorker(main, { host })
    await worker.request('prompt.enhance', { prompt: 'make the tests pass', level: 'max', profileId: 'local', model: 'crafted-model' })
    await worker.deactivate()
    return calls.map((call) => `${new URL(call.url).host} ${String(call.body.model)}`)
  }
  // One model picked in the composer, fallback off: the prompt and the file list go to that model only.
  assert.deepEqual(await run(null), ['localhost:11434 crafted-model', 'localhost:11434 crafted-model'])
  // A "File picker model" in the Models tab is the person's own choice of another model for that step.
  assert.deepEqual(await run('picker'), ['api.groq.com llama-3.3-70b-versatile', 'localhost:11434 crafted-model'])
})

test('max level: the step of the file picker names the model that is asked for the files, while it waits and when it is done', async () => {
  const root = project()
  let pickerFails = false
  stubFetch((call) => {
    const system = (call.body.messages as { content: string }[])[0].content
    if (!system.startsWith('You pick source files')) return openaiAnswer('done')
    return pickerFails ? httpError(500, 'down') : openaiAnswer('["src/index.ts"]')
  })
  const profiles = [profile('local', 'ollama', { baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5-coder' }), profile('picker', 'groq')]
  /** The lines the picker's step went through in a run, each once: its status and what stands after its label. */
  const pickLines = async (selectorProfileId: string | null) => {
    const host = mockHost({ storage: { models: { profiles, selectorProfileId } }, secrets: { 'apiKey.picker': 'g' }, settings: { fallbackEnabled: false }, results: hostFor(root) })
    const worker = await mountWorker(main, { host })
    const answer = await worker.request('prompt.enhance', { prompt: 'make the tests pass', level: 'max', profileId: 'local', runId: 'r-pick' })
    await worker.deactivate()
    const steps = worker.posts.filter((post) => post.event === 'enhance.progress').map((post) => (post.payload as PluginPanelEvents['enhance.progress']).steps.find((step) => step.key === 'pick'))
    return { lines: [...new Set(steps.map((step) => `${step?.status} ${step?.detail ?? ''}`.trim()))], notes: answer.notes.map((note) => note.code) }
  }
  // The "File picker model" of the Models tab gets the prompt and the file list: its step says so,
  // from the moment it is asked.
  const named = 'picker · llama-3.3-70b-versatile'
  assert.deepEqual((await pickLines('picker')).lines, ['pending', 'running', `running ${named}`, `done ${named}`])
  // None set: the model of the run is asked, and named.
  assert.deepEqual((await pickLines(null)).lines, ['pending', 'running', 'running local · qwen2.5-coder', 'done local · qwen2.5-coder'])
  // A picker that fails was asked all the same: the skipped step keeps its name.
  pickerFails = true
  const failed = await pickLines('picker')
  assert.deepEqual(failed.lines, ['pending', 'running', `running ${named}`, `skipped ${named}`])
  assert.ok(failed.notes.includes('note.picker_skipped'), failed.notes.join(','))
})

test('falls back to the next model and reports attempts', async () => {
  const calls = stubFetch((call) => (call.url.includes('openai.com') ? httpError(429, 'Rate limit') : { content: [{ type: 'text', text: 'From Claude.' }] }))
  const host = mockHost({
    storage: { models: { profiles: [profile('first', 'openai'), profile('second', 'anthropic')] } },
    secrets: { 'apiKey.first': 'a', 'apiKey.second': 'b' },
    results: hostFor(null)
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: 'do the thing', level: 'off' })
  assert.equal(answer.enhanced, 'From Claude.')
  assert.equal(answer.profileName, 'second')
  assert.deepEqual(answer.attempts.map((a) => a.ok), [false, true])
  assert.match(answer.attempts[0].error ?? '', /429/)
  assert.equal(calls.length, 2)
  await worker.deactivate()
})

test('fallback off, or transient-only on a 401, stops at the first model', async () => {
  stubFetch(() => httpError(401, 'Invalid API key'))
  const storage = { models: { profiles: [profile('first', 'openai'), profile('second', 'groq')] } }
  const secrets = { 'apiKey.first': 'a', 'apiKey.second': 'b' }
  const variants: Record<string, boolean | string>[] = [{ fallbackEnabled: false }, { fallbackOn: 'transient' }]
  for (const settings of variants) {
    const worker = await mountWorker(main, { host: mockHost({ storage, secrets, settings, results: hostFor(null) }) })
    await assert.rejects(worker.request('prompt.enhance', { prompt: 'x y z', level: 'off' }), /401: Invalid API key/)
    await worker.deactivate()
  }
})

test('skips a model without a key and uses a chosen profile first', async () => {
  const calls = stubFetch(() => openaiAnswer('fine'))
  const previous = process.env.OPENAI_API_KEY
  delete process.env.OPENAI_API_KEY
  try {
    const host = mockHost({
      storage: { models: { profiles: [profile('nokey', 'openai'), profile('groq', 'groq'), profile('other', 'openai')] } },
      secrets: { 'apiKey.groq': 'g', 'apiKey.other': 'o' },
      results: hostFor(null)
    })
    const worker = await mountWorker(main, { host })
    const auto = await worker.request('prompt.enhance', { prompt: 'abc def', level: 'off' })
    assert.equal(auto.profileName, 'groq')
    assert.equal(auto.attempts[0].error, 'no API key')
    const chosen = await worker.request('prompt.enhance', { prompt: 'abc def', level: 'off', profileId: 'other' })
    assert.equal(chosen.profileName, 'other')
    assert.ok(calls.at(-1)!.url.startsWith('https://api.openai.com'))
    await worker.deactivate()
  } finally {
    if (previous !== undefined) process.env.OPENAI_API_KEY = previous
  }
})

test('a model switched off in the Models tab is not called, also when the composer still holds it as the picked one', async () => {
  const calls = stubFetch(() => openaiAnswer('fine'))
  const off = { enabled: false }
  const host = mockHost({
    storage: { models: { profiles: [profile('paid', 'openai', off), profile('free', 'groq'), profile('picker', 'anthropic', off)], selectorProfileId: 'picker' } },
    secrets: { 'apiKey.paid': 'p', 'apiKey.free': 'f', 'apiKey.picker': 'a' },
    results: hostFor(project())
  })
  const worker = await mountWorker(main, { host })
  // The composer still names the switched-off model (its picker shows "Auto" for it).
  const answer = await worker.request('prompt.enhance', { prompt: 'abc def', level: 'off', profileId: 'paid', model: 'crafted-model' })
  assert.equal(answer.profileName, 'free')
  // Nor does a switched-off "File picker model" pick files at Max.
  await worker.request('prompt.enhance', { prompt: 'make the tests pass', level: 'max', profileId: 'paid' })
  assert.deepEqual([...new Set(calls.map((call) => `${new URL(call.url).host} ${String(call.body.model)}`))], ['api.groq.com llama-3.3-70b-versatile'])
  // "Test" in the Models tab still asks the model it is pressed on, switched off or not.
  assert.equal((await worker.request('models.test', { id: 'paid' })).ok, true)
  assert.ok(calls.at(-1)!.url.startsWith('https://api.openai.com'))
  await worker.deactivate()
})

test('model profiles: add with key, reorder, roles, delete', async () => {
  const host = mockHost({ results: hostFor(null) })
  const worker = await mountWorker(main, { host })
  let view = await worker.request('models.save', { name: 'GPT', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1', maxTokens: 4000, enabled: true, apiKey: ' sk-1 ' })
  const gpt = view.profiles[0]
  assert.equal(gpt.keySource, 'secret')
  assert.equal(host.data().secrets[`apiKey.${gpt.id}`], 'sk-1')
  view = await worker.request('models.save', { name: 'Local', preset: 'ollama', provider: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'qwen', maxTokens: 2000, enabled: true })
  const local = view.profiles[1]
  assert.equal(local.keySource, 'not-needed')
  view = await worker.request('models.move', { id: local.id, direction: 'up' })
  assert.deepEqual(view.profiles.map((p) => p.name), ['Local', 'GPT'])
  view = await worker.request('models.move', { id: local.id, to: 1 })
  assert.deepEqual(view.profiles.map((p) => p.name), ['GPT', 'Local'])
  view = await worker.request('models.move', { id: local.id, to: 0 })
  assert.deepEqual(view.profiles.map((p) => p.name), ['Local', 'GPT'])
  view = await worker.request('models.roles', { hookProfileId: local.id, selectorProfileId: 'nope' })
  assert.equal(view.hookProfileId, local.id)
  assert.equal(view.selectorProfileId, null)
  view = await worker.request('models.delete', { id: gpt.id })
  assert.equal(view.profiles.length, 1)
  assert.equal(host.data().secrets[`apiKey.${gpt.id}`], undefined)
  await worker.deactivate()
})

test('changes of the models made at the same moment all stay, also after one that was refused', async () => {
  const host = mockHost({
    storage: { models: { profiles: [profile('a', 'openai'), profile('b', 'groq'), profile('c', 'groq')] } },
    results: hostFor(null, {
      'secrets.set': () => {
        throw new Error('secret store unavailable')
      }
    })
  })
  const worker = await mountWorker(main, { host })
  const added = { name: 'Local', preset: 'ollama', provider: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'qwen', maxTokens: 2000, enabled: true } as const
  const refused = worker.request('models.save', { ...added, name: 'Keyed', apiKey: 'crafted-key' })
  await Promise.all([
    assert.rejects(refused, /could not store the API key/),
    worker.request('models.save', added),
    worker.request('models.save', profile('a', 'openai', { enabled: false }) as never),
    worker.request('models.delete', { id: 'b' }),
    worker.request('models.roles', { hookProfileId: 'c', selectorProfileId: 'a' }),
    worker.request('models.move', { id: 'c', to: 0 })
  ])
  const view = await worker.request('models.get')
  assert.deepEqual(view.profiles.map((entry) => `${entry.name}${entry.enabled ? '' : ' (off)'}`), ['c', 'a (off)', 'Local'])
  assert.deepEqual([view.hookProfileId, view.selectorProfileId], ['c', 'a'])
  await worker.deactivate()
})

test('"Delete everything" deletes a model that was being saved as it was pressed', async () => {
  const host = mockHost({
    storage: { models: { profiles: [profile('a', 'openai')] } },
    results: hostFor(null, { 'secrets.set': () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 60)) })
  })
  const worker = await mountWorker(main, { host })
  const added = { name: 'Keyed', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1', maxTokens: 2000, enabled: true, apiKey: 'crafted-key' } as const
  await Promise.all([worker.request('models.save', added), worker.request('data.clear', { what: 'all' })])
  assert.deepEqual((await worker.request('models.get')).profiles, [])
  await worker.deactivate()
})

test('"Delete everything" waits only so long for a model that is being saved; that one and its key are not written back', async () => {
  const waitMs = main.WIPE_LIMITS.modelsMs
  main.WIPE_LIMITS.modelsMs = 60
  // The system's key store does not answer until the test lets it. The test's worker answers no request
  // while a call to Orca is open, so what has been done is read from the storage.
  let stored = () => {}
  const host = mockHost({
    storage: { models: { profiles: [profile('a', 'openai')] }, rules: { rules: [], structures: [] } },
    results: hostFor(null, { 'secrets.set': () => new Promise((resolve) => (stored = () => resolve({ ok: true }))) })
  })
  const worker = await mountWorker(main, { host })
  const names = () => (host.data().storage.models as { profiles: { name: string }[] } | undefined)?.profiles.map((entry) => entry.name)
  const outcome = (request: Promise<unknown>) => request.then(() => 'done', (error: Error) => error.message)
  try {
    const added = { name: 'Keyed', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1', maxTokens: 2000, enabled: true } as const
    const hung = outcome(worker.request('models.save', { ...added, apiKey: 'crafted-key' }))
    const behind = outcome(worker.request('models.move', { id: 'a', to: 0 }))
    await pause(20)
    const cleared = outcome(worker.request('data.clear', { what: 'all' }))
    await pause(300)
    assert.deepEqual([names(), host.data().storage.rules], [undefined, undefined])
    // A model added from here on waits for nothing and stays.
    const later = outcome(worker.request('models.save', { ...added, name: 'Later' }))
    await pause(50)
    assert.deepEqual(names(), ['Later'])
    stored()
    assert.deepEqual([await cleared, await later], ['done', 'done'])
    assert.match(await hung, /Cancelled/)
    await behind
    assert.deepEqual(names(), ['Later'])
    assert.ok((host.callsOf('secrets.delete') as { key: string }[]).some(({ key }) => key.startsWith('apiKey.keyed-')), 'its key was left in the key store')
  } finally {
    stored()
    main.WIPE_LIMITS.modelsMs = waitMs
    await worker.deactivate()
  }
})

test('a model list on its way is not written back after "Delete everything"', async () => {
  let answer = () => {}
  globalThis.fetch = (() => new Promise((resolve) => (answer = () => resolve(new Response(JSON.stringify({ data: [{ id: 'm1' }] }), { status: 200 }))))) as typeof fetch
  const host = mockHost({ results: hostFor(null) })
  const worker = await mountWorker(main, { host })
  const lists = () => Object.keys(host.data().storage).filter((key) => key.startsWith('catalog:'))
  const ask = { preset: 'groq', refresh: true }
  const list = worker.request('models.catalog', ask)
  await pause(20)
  await worker.request('data.clear', { what: 'all' })
  answer()
  // The panel that asked still gets its list.
  assert.deepEqual((await list).models.map((model) => model.id), ['m1'])
  assert.deepEqual(lists(), [])
  // The next one is kept as before.
  const next = worker.request('models.catalog', ask)
  await pause(20)
  answer()
  await next
  assert.equal(lists().length, 1)
  await worker.deactivate()
})

test('a saved key goes to no other address: a model given another provider or address without a key loses the saved one first', async () => {
  const calls = stubFetch(() => openaiAnswer('fine'))
  const saved = profile('gpt', 'openai')
  const start = (results: Record<string, unknown> = {}) =>
    mockHost({ settings: { allowEnvKeys: false }, storage: { models: { profiles: [saved] } }, secrets: { 'apiKey.gpt': 'crafted-openai-key' }, results: hostFor(null, results) })
  const sentTo = () => calls.splice(0).map((call) => `${new URL(call.url).host} ${call.headers.authorization ?? 'no key'}`)
  const run = (worker: TestWorker) => worker.request('prompt.enhance', { prompt: 'abc def', level: 'off' })

  // Another provider picked, another address typed, a subscription CLI picked and then an API again.
  const groq = { ...saved, preset: 'groq', baseUrl: '' }
  for (const steps of [[groq], [{ ...saved, baseUrl: 'https://llm.example.net/v1' }], [{ ...saved, preset: 'codex', provider: 'cli' as const, baseUrl: '' }, groq]]) {
    const host = start()
    const worker = await mountWorker(main, { host })
    let view = await worker.request('models.get')
    for (const step of steps) view = await worker.request('models.save', step as never)
    await assert.rejects(run(worker), /no API key/i)
    assert.deepEqual(sentTo(), [], 'a request went out')
    assert.equal(view.profiles[0].keySource, 'none')
    assert.deepEqual(host.data().secrets, {})
    await worker.deactivate()
  }

  // A key typed for the new address is the one that goes there.
  const typed = await mountWorker(main, { host: start() })
  await typed.request('models.save', { ...groq, apiKey: 'crafted-groq-key' } as never)
  await run(typed)
  assert.deepEqual(sentTo(), ['api.groq.com Bearer crafted-groq-key'])
  await typed.deactivate()

  // Another name or model, or the same address written another way, keeps the key.
  for (const change of [{ name: 'Mine', model: 'gpt-4.1' }, { baseUrl: '' }, { baseUrl: 'https://API.openai.com/v1/' }, { preset: 'custom' }]) {
    const worker = await mountWorker(main, { host: start() })
    await worker.request('models.save', { ...saved, ...change } as never)
    await run(worker)
    assert.deepEqual(sentTo(), ['api.openai.com Bearer crafted-openai-key'], JSON.stringify(change))
    await worker.deactivate()
  }
})

test('a saved key that cannot be removed keeps its model at its old address; with no key saved there is nothing to remove', async () => {
  const refuses = {
    'secrets.delete': () => {
      throw new Error('secret store unavailable')
    }
  }
  const saved = profile('gpt', 'openai')
  const moved = { ...saved, preset: 'groq', baseUrl: 'https://api.groq.com/openai/v1' } as never
  const host = mockHost({ storage: { models: { profiles: [saved] } }, secrets: { 'apiKey.gpt': 'crafted-openai-key' }, results: hostFor(null, refuses) })
  const worker = await mountWorker(main, { host })
  await assert.rejects(worker.request('models.save', moved), /could not remove the API key saved for the old address/)
  const [kept] = (await worker.request('models.get')).profiles
  assert.deepEqual([kept.preset, kept.effectiveBaseUrl, kept.keySource], ['openai', 'https://api.openai.com/v1', 'secret'])
  await worker.deactivate()

  const keyless = await mountWorker(main, { host: mockHost({ storage: { models: { profiles: [saved] } }, results: hostFor(null, refuses) }) })
  assert.equal((await keyless.request('models.save', moved)).profiles[0].preset, 'groq')
  await keyless.deactivate()
})

test('refuses a non-https remote base URL', async () => {
  stubFetch(() => ({}))
  const worker = await mountWorker(main, {
    host: mockHost({ storage: { models: { profiles: [profile('bad', 'custom', { baseUrl: 'http://example.com/v1' })] } }, secrets: { 'apiKey.bad': 'k' }, results: hostFor(null) })
  })
  await assert.rejects(worker.request('prompt.enhance', { prompt: 'something', level: 'off' }), /must use https/)
  await worker.deactivate()
})

test('sends to a terminal with bracketed paste and lists targets', async () => {
  const host = mockHost({ results: { ...hostFor(null), 'terminal.sendText': { accepted: true } } })
  const worker = await mountWorker(main, { host })
  const { targets } = await worker.request('targets.list')
  assert.deepEqual(targets.map((target) => target.terminalId), ['t1'])
  await worker.request('prompt.send', { terminalId: 't1', text: 'line one\nline two', enter: true })
  const sent = host.callsOf('terminal.sendText') as { text: string }[]
  assert.equal(sent[0].text, '\x1b[200~line one\nline two\x1b[201~')
  assert.equal(sent[1].text, '\r')
  await worker.deactivate()
})

test('to OMP, which drops the line breaks inside a paste, the lines are sent one by one with Shift+Enter between them', async () => {
  const agents = [{ terminalId: 't1', agent: 'omp', title: 'OMP', state: 'done', stateStartedAt: 0 }]
  const host = mockHost({ results: { ...hostFor(null), 'agents.list': { agents }, 'terminal.sendText': { accepted: true } } })
  const worker = await mountWorker(main, { host })
  await worker.request('prompt.send', { terminalId: 't1', text: 'line one\nline two', enter: true })
  const sent = (host.callsOf('terminal.sendText') as { text: string }[]).map((call) => call.text)
  assert.deepEqual(sent, ['\x1b[200~line one\x1b[201~\x1b[13;2u\x1b[200~line two\x1b[201~', '\r'])
  await worker.deactivate()
})

test('auto-enhance hook: off passes, rules appends, AI rewrites with the hook model', async () => {
  const event = { agent: 'claude', terminalId: 't1', prompt: 'add a login page', inputKind: 'launch' as const }
  const off = await mountWorker(main, { host: mockHost() })
  assert.deepEqual(await off.hooks.fire('agent.prompt.before', event), { kind: 'continue', event })
  await off.deactivate()

  const rules = await mountWorker(main, { host: mockHost({ settings: { autoEnhanceMode: 'rules', autoEnhanceAppend: 'Run the tests.' } }) })
  const appended = await rules.hooks.fire('agent.prompt.before', event)
  assert.equal(appended.kind === 'continue' && appended.event.prompt, 'add a login page\n\nRun the tests.')
  await rules.deactivate()

  const calls = stubFetch(() => openaiAnswer('Build a login page with email + password.'))
  const ai = await mountWorker(main, {
    host: mockHost({
      settings: { autoEnhanceMode: 'ai' },
      storage: { models: { profiles: [profile('slow', 'anthropic'), profile('fast', 'groq')], hookProfileId: 'fast' } },
      secrets: { 'apiKey.slow': 'a', 'apiKey.fast': 'g' },
      results: hostFor(null)
    })
  })
  const rewritten = await ai.hooks.fire('agent.prompt.before', event)
  assert.equal(rewritten.kind === 'continue' && rewritten.event.prompt, 'Build a login page with email + password.')
  assert.ok(calls[0].url.startsWith('https://api.groq.com'))
  await ai.deactivate()
})

test('a prompt that is only a command goes out as it came: no model is asked, in a run or by auto-enhance', async () => {
  const calls = stubFetch(() => openaiAnswer('Implement every open task, then run the whole suite.'))
  const host = mockHost({
    settings: { autoEnhanceMode: 'ai' },
    storage: { models: { profiles: [profile('main', 'openai')] } },
    secrets: { 'apiKey.main': 'k' },
    results: hostFor(null)
  })
  const worker = await mountWorker(main, { host })
  // A command the plugin knows, one it does not, and a skill.
  for (const prompt of ['/speckit.implement', '/compact', '$deploy-preview']) {
    const run = await worker.request('prompt.enhance', { prompt: ` ${prompt} `, level: 'off' })
    assert.deepEqual([run.enhanced, run.attempts, run.notes], [prompt, [], [{ code: 'note.command_only' }]])
    const event = { agent: 'claude', terminalId: 't1', prompt, inputKind: 'launch' as const }
    assert.deepEqual(await worker.hooks.fire('agent.prompt.before', event), { kind: 'continue', event })
  }
  assert.equal(calls.length, 0, 'a model was asked to write the arguments of a command that had none')
  // Nothing was enhanced, so nothing is kept.
  assert.equal(host.data().storage.history, undefined)
  // A command with a request after it is rewritten as before, the command kept in front.
  const withRequest = await worker.request('prompt.enhance', { prompt: '/speckit.implement the login tasks only', level: 'off' })
  assert.equal(withRequest.enhanced, '/speckit.implement Implement every open task, then run the whole suite.')
  assert.equal(calls.length, 1)
  await worker.deactivate()
})

test('Rules mode adds nothing to a prompt that is only a command: the text would go to the agent as its arguments', async () => {
  const worker = await mountWorker(main, { host: mockHost({ settings: { autoEnhanceMode: 'rules', autoEnhanceAppend: 'Run the tests.' } }) })
  const fire = async (prompt: string) => {
    const decision = await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 't1', prompt, inputKind: 'launch' as const })
    return decision.kind === 'continue' ? decision.event.prompt : decision.kind
  }
  for (const prompt of ['/compact', '/speckit.implement', '$deploy-preview']) assert.equal(await fire(prompt), prompt)
  assert.equal(await worker.request('hook.last'), null)
  // With a request after the command there is something to add it to.
  assert.equal(await fire('/tdd fix the login page'), '/tdd fix the login page\n\nRun the tests.')
  await worker.deactivate()
})

test('the status bar says Enhance: On or Off under the plugin\'s lightbulb; which kind of auto-enhance is on is in the tooltip', async () => {
  type Shown = { id: string; text: string; icon: string; tone: string; tooltip: string; visible: boolean }
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30))
  const models = { models: { profiles: [profile('main', 'openai')] } }
  const host = mockHost({ settings: { uiLanguage: 'vi' }, storage: models, results: { 'statusBar.update': { ok: true } } })
  const shown = () => host.callsOf('statusBar.update').at(-1) as Shown
  const worker = await mountWorker(main, { host })
  await settled()
  // Auto-enhance is off: the same words in every language, like the brand; the lightbulb, dimmed (neutral).
  assert.deepEqual([shown().id, shown().text, shown().icon, shown().tone, shown().visible], ['auto-enhance', 'Enhance: Off', 'lightbulb', 'neutral', true])
  assert.match(shown().tooltip, /Tự cải thiện đang tắt\. Đổi ở biểu tượng bánh răng của panel/)
  // On, with rules or with AI: "On" either way, still the lightbulb (no lightning), now bright (accent).
  await worker.command('auto-enhance.rules')
  assert.deepEqual([shown().text, shown().icon, shown().tone], ['Enhance: On', 'lightbulb', 'accent'])
  assert.match(shown().tooltip, /Tự cải thiện đang bật \(quy tắc\)\./)
  await worker.command('auto-enhance.ai')
  assert.deepEqual([shown().text, shown().icon, shown().tone], ['Enhance: On', 'lightbulb', 'accent'])
  assert.match(shown().tooltip, /Tự cải thiện đang bật \(AI\)\./)
  await worker.command('auto-enhance.off')
  assert.deepEqual([shown().text, shown().icon, shown().tone], ['Enhance: Off', 'lightbulb', 'neutral'])
  // Hidden with the command, and back.
  await worker.command('status-bar.toggle')
  assert.equal(shown().visible, false)
  await worker.command('status-bar.toggle')
  assert.equal(shown().visible, true)
  await worker.deactivate()

  // Icon only: no text. An English panel: the same words, an English tooltip.
  const iconOnly = mockHost({ settings: { statusBarItem: 'icon', autoEnhanceMode: 'ai' }, storage: models, results: { 'statusBar.update': { ok: true } } })
  const second = await mountWorker(main, { host: iconOnly })
  await settled()
  const last = iconOnly.callsOf('statusBar.update').at(-1) as Shown
  assert.deepEqual([last.text, last.icon, last.tone], ['', 'lightbulb', 'accent'])
  assert.match(last.tooltip, /Auto-enhance is on \(AI\)\. Change it under the panel's gear icon or in the command palette\./)
  assert.equal(main.statusBarText('off'), 'Enhance: Off')
  assert.equal(main.statusBarText('rules'), 'Enhance: On')
  assert.equal(main.statusBarText('ai'), 'Enhance: On')
  await second.deactivate()
})

test('cycle command switches auto-enhance mode', async () => {
  const host = mockHost({ results: { 'statusBar.update': { ok: true } } })
  const worker = await mountWorker(main, { host })
  assert.equal(await worker.command('auto-enhance.cycle'), 'Auto-enhance is on (rules).')
  assert.equal(host.data().settings.autoEnhanceMode, 'rules')
  assert.equal(await worker.command('auto-enhance.off'), 'Auto-enhance is off.')
  await worker.deactivate()
  // Orca shows a command's answer: it is in the panel's language, like the status bar's tooltip.
  const vietnamese = await mountWorker(main, { host: mockHost({ settings: { uiLanguage: 'vi' }, storage: { models: { profiles: [profile('main', 'openai')] } }, results: { 'statusBar.update': { ok: true } } }) })
  assert.equal(await vietnamese.command('auto-enhance.ai'), 'Tự cải thiện đang bật (AI).')
  assert.equal(await vietnamese.command('status-bar.toggle'), 'Đã ẩn mục trên thanh trạng thái.')
  assert.equal(await vietnamese.command('status-bar.toggle'), 'Đã hiện mục trên thanh trạng thái.')
  await vietnamese.deactivate()
})

test('"Auto-enhance with AI" with no model it can ask says so: the command\'s answer, the tooltip and the tone of the status bar item', async () => {
  type Shown = { text: string; tone: string; tooltip: string }
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30))
  // A first set-up: the subscription CLI the plugin found by itself, which is too slow for the hook's 2 s.
  const host = mockHost({
    settings: { allowEnvKeys: false },
    storage: { models: { profiles: [profile('claude', 'claude-code', { provider: 'cli' })] } },
    results: { 'statusBar.update': { ok: true } }
  })
  const shown = () => host.callsOf('statusBar.update').at(-1) as Shown
  const worker = await mountWorker(main, { host })
  const sentence = 'Auto-enhance (AI) is on, but has no API model to use: add one in the Models tab, or use Rules.'
  assert.equal(await worker.command('auto-enhance.ai'), sentence)
  assert.deepEqual([shown().text, shown().tone], ['Enhance: On', 'warning'])
  assert.ok(shown().tooltip.includes(`\n${sentence} Change it under the panel's gear icon or in the command palette.`), shown().tooltip)
  // Rules need no model.
  assert.equal(await worker.command('auto-enhance.rules'), 'Auto-enhance is on (rules).')
  assert.equal(shown().tone, 'accent')
  assert.equal(await worker.command('auto-enhance.cycle'), sentence)
  // An API model is added in the Models tab: the item follows without another command.
  await worker.request('models.save', { name: 'Groq', preset: 'groq', provider: 'openai', baseUrl: '', model: '', maxTokens: 2000, enabled: true, apiKey: 'crafted' })
  await settled()
  assert.equal(shown().tone, 'accent')
  assert.match(shown().tooltip, /\nAuto-enhance is on \(AI\)\. Change it under/)
  await worker.deactivate()

  // In the panel's language, like the other answers.
  const vietnamese = await mountWorker(main, { host: mockHost({ settings: { uiLanguage: 'vi', allowEnvKeys: false }, results: { 'statusBar.update': { ok: true } } }) })
  assert.equal(await vietnamese.command('auto-enhance.ai'), 'Tự cải thiện (AI) đang bật nhưng không có model API nào để dùng: thêm một model trong tab Model, hoặc dùng Luật.')
  await vietnamese.deactivate()
})

test('the status bar says what auto-enhance did with the last prompt: one it left unchanged turns the item to the warning tone and its tooltip says why, until the next prompt it enhances', async () => {
  type Shown = { text: string; tone: string; tooltip: string }
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30))
  let failing = true
  stubFetch(() => (failing ? httpError(503, 'The model is overloaded.') : openaiAnswer('Add a health check endpoint at /healthz that answers 200.')))
  const host = mockHost({
    settings: { uiLanguage: 'vi', autoEnhanceMode: 'ai' },
    storage: { models: { profiles: [profile('fast', 'groq')] } },
    secrets: { 'apiKey.fast': 'g' },
    results: hostFor(null, { 'statusBar.update': { ok: true } })
  })
  const shown = () => host.callsOf('statusBar.update').at(-1) as Shown
  const worker = await mountWorker(main, { host })
  await settled()
  // No prompt went through it yet: On and bright, and the tooltip names none.
  assert.deepEqual([shown().text, shown().tone], ['Enhance: On', 'accent'])
  assert.ok(!shown().tooltip.includes('Prompt gần nhất'), shown().tooltip)
  // The model fails: the prompt goes out as typed, and the item says so with the panel closed.
  const event = { agent: 'claude', terminalId: 't1', prompt: 'add a health check endpoint', inputKind: 'orchestration' as const }
  assert.deepEqual(await worker.hooks.fire('agent.prompt.before', event), { kind: 'continue', event })
  await settled()
  assert.deepEqual([shown().text, shown().tone], ['Enhance: On', 'warning'])
  // First, in the panel's language, with the words the Settings section uses, and why; then the plugin's own lines, as far as they fit.
  assert.match(shown().tooltip, /^Prompt gần nhất \(\d\d:\d\d\): để nguyên cho claude\. \S[^\n]*\n/)
  assert.match(shown().tooltip, /Tự cải thiện đang bật \(AI\)\. Đổi ở biểu tượng bánh răng của panel/)
  // It stays a warning until the next prompt it enhances; then bright again, and the tooltip says so.
  failing = false
  const next = await worker.hooks.fire('agent.prompt.before', event)
  assert.equal(next.kind === 'continue' && next.event.prompt, 'Add a health check endpoint at /healthz that answers 200.')
  await settled()
  assert.equal(shown().tone, 'accent')
  assert.match(shown().tooltip, /^Prompt gần nhất \(\d\d:\d\d\): đã viết lại cho claude bằng \S+\.\n/)
  // Off: dimmed, and nothing about the last prompt (auto-enhance is not at work).
  failing = true
  await worker.hooks.fire('agent.prompt.before', event)
  await settled()
  assert.equal(shown().tone, 'warning')
  await worker.command('auto-enhance.off')
  assert.equal(shown().tone, 'neutral')
  assert.ok(!shown().tooltip.includes('Prompt gần nhất'), shown().tooltip)
  // A prompt left as typed because it may begin with a command is no failure: the tooltip says so,
  // and the item stays bright.
  await worker.command('auto-enhance.ai')
  const command = { ...event, prompt: '/review the login page' }
  assert.deepEqual(await worker.hooks.fire('agent.prompt.before', command), { kind: 'continue', event: command })
  await settled()
  assert.match(shown().tooltip, /^Prompt gần nhất \(\d\d:\d\d\): để nguyên cho claude\. Prompt bắt đầu bằng một từ có thể là lệnh/)
  assert.equal(shown().tone, 'accent')
  // A warning left by AI mode is not carried into Rules mode, which skips nothing.
  await worker.hooks.fire('agent.prompt.before', event)
  await settled()
  assert.equal(shown().tone, 'warning')
  await worker.command('auto-enhance.rules')
  await settled()
  assert.equal(shown().tone, 'accent')
  // Delete everything forgets it, on the item too.
  await worker.command('auto-enhance.ai')
  assert.ok(shown().tooltip.includes('Prompt gần nhất'), shown().tooltip)
  await worker.request('data.clear', { what: 'all' })
  await settled()
  assert.ok(!shown().tooltip.includes('Prompt gần nhất'), shown().tooltip)
  await worker.deactivate()
})

test('the status bar tooltip stays within the 256 characters Orca takes (it refuses the whole update of a longer one), in every language and mode, whatever a provider answered', async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: 'overloaded '.repeat(60) } }), { status: 503 })) as typeof fetch
  try {
    for (const uiLanguage of ['en', 'es', 'vi', 'zh']) {
      for (const profiles of [[], [{ id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }]]) {
        const host = mockHost({ settings: { uiLanguage }, storage: { models: { profiles } }, secrets: { 'apiKey.oa': 'k' }, results: { 'statusBar.update': { ok: true } } })
        const worker = await mountWorker(main, { host })
        for (const mode of ['off', 'rules', 'ai']) {
          await worker.command(`auto-enhance.${mode}`)
          await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 't1', prompt: 'add a health check endpoint', inputKind: 'orchestration' })
        }
        await new Promise((resolve) => setTimeout(resolve, 30))
        const shown = host.callsOf('statusBar.update') as { tooltip: string }[]
        assert.ok(shown.length >= 5)
        for (const { tooltip } of shown) assert.ok(tooltip.length <= 256, `${uiLanguage}: ${tooltip.length} ${tooltip}`)
        await worker.deactivate()
      }
    }
  } finally {
    globalThis.fetch = realFetch
  }
  // What is new comes first and is cut only when it alone is too long; then the state, then the rest.
  assert.equal(main.fitTooltip('', 'click\nstate\nsettings'), 'click\nstate\nsettings')
  assert.equal(main.fitTooltip('news', 'click\nstate\nsettings'), 'news\nstate\nclick\nsettings')
  assert.equal(main.fitTooltip('n'.repeat(250), 'click\nstate\nsettings'), 'n'.repeat(250) + '\nstate')
  assert.match(main.fitTooltip('n'.repeat(400), 'click\nstate'), /^n{255}…$/)
})
test("the worker's own words take the plugin's name from BRAND: it is typed by hand nowhere in the worker", async () => {
  const { readFileSync } = await import('node:fs')
  const { BRAND } = await import('./brand.ts')
  const typed = readFileSync(new URL('./worker.ts', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.includes(BRAND))
  assert.deepEqual(typed, [])
  // The tooltip of the status bar item names it twice in every language: the tab to open, and where the settings are.
  for (const uiLanguage of ['en', 'es', 'vi', 'zh']) {
    const host = mockHost({ settings: { uiLanguage }, results: { 'statusBar.update': { ok: true } } })
    const worker = await mountWorker(main, { host })
    await new Promise((resolve) => setTimeout(resolve, 30))
    const { tooltip } = host.callsOf('statusBar.update').at(-1) as { tooltip: string }
    assert.equal(tooltip.split(BRAND).length - 1, 2, `${uiLanguage}: ${tooltip}`)
    await worker.deactivate()
  }
})

test('with the panel\'s language on Auto, the worker speaks Orca\'s language once a panel has told it which', async () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 30))
  const host = mockHost({ results: { 'statusBar.update': { ok: true } } })
  const tooltip = () => (host.callsOf('statusBar.update').at(-1) as { tooltip: string }).tooltip
  const worker = await mountWorker(main, { host })
  await settled()
  // A worker cannot see Orca's language: English until a panel has opened.
  assert.match(tooltip(), /Auto-enhance is off\./)
  assert.equal(await worker.command('auto-enhance.rules'), 'Auto-enhance is on (rules).')
  // The panel reports it (src/panel/setup.ts): the status bar follows at once, and so do the answers.
  assert.deepEqual(await worker.request('ui.locale', { locale: 'vi-VN' }), { ok: true })
  assert.match(tooltip(), /Tự cải thiện đang bật \(quy tắc\)\./)
  assert.equal(await worker.command('auto-enhance.off'), 'Tự cải thiện đang tắt.')
  assert.equal(host.data().storage[main.LOCALE_KEY], 'vi-VN')
  // The same language again is no news: the status bar is not written a second time.
  const writes = host.callsOf('statusBar.update').length
  await worker.request('ui.locale', { locale: 'vi-VN' })
  assert.equal(host.callsOf('statusBar.update').length, writes)
  await worker.deactivate()

  // Kept across restarts: the next worker is in that language before any panel opens.
  const again = mockHost({ storage: { [main.LOCALE_KEY]: 'zh-CN' }, results: { 'statusBar.update': { ok: true } } })
  const second = await mountWorker(main, { host: again })
  await settled()
  assert.match((again.callsOf('statusBar.update').at(-1) as { tooltip: string }).tooltip, /自动优化：关/)
  await second.deactivate()
  // A picked language wins over what Orca runs in.
  const picked = mockHost({ settings: { uiLanguage: 'en' }, storage: { [main.LOCALE_KEY]: 'vi-VN' }, results: { 'statusBar.update': { ok: true } } })
  const third = await mountWorker(main, { host: picked })
  assert.equal(await third.command('auto-enhance.rules'), 'Auto-enhance is on (rules).')
  // Delete everything forgets it with the rest.
  await third.request('data.clear', { what: 'all' })
  assert.equal(picked.data().storage[main.LOCALE_KEY], undefined)
  await third.deactivate()
})

test('a long send closes its bracketed paste when a later piece is refused or fails', async () => {
  for (const failure of ['refuse', 'throw'] as const) {
    let calls = 0
    const host = mockHost({
      results: {
        'terminal.sendText': () => {
          calls++
          if (calls === 2) {
            if (failure === 'throw') throw Object.assign(new Error('terminal gone'), { code: 'action_failed' })
            return { accepted: false }
          }
          return { accepted: true }
        }
      }
    })
    const worker = await mountWorker(main, { host })
    const run = worker.request('prompt.send', { terminalId: 't1', text: 'line\n'.repeat(2000) })
    if (failure === 'throw') await assert.rejects(run, /terminal gone/)
    else assert.deepEqual(await run, { accepted: false })
    const texts = (host.callsOf('terminal.sendText') as { text: string }[]).map((call) => call.text)
    assert.ok(texts[0].startsWith('\x1b[200~'))
    assert.equal(texts.at(-1), '\x1b[201~', `${failure}: the paste is closed`)
    await worker.deactivate()
  }
})

test('a long send that succeeds writes every piece once and no extra paste end', async () => {
  const host = mockHost({ results: { 'terminal.sendText': { accepted: true } } })
  const worker = await mountWorker(main, { host })
  const text = 'line\n'.repeat(2000)
  assert.deepEqual(await worker.request('prompt.send', { terminalId: 't1', text }), { accepted: true })
  const texts = (host.callsOf('terminal.sendText') as { text: string }[]).map((call) => call.text)
  assert.ok(texts.length >= 3)
  assert.equal(texts.join(''), '\x1b[200~' + text.trim() + '\x1b[201~')
  await worker.deactivate()
})

test('editing a profile from its card keeps "follow the preset" (no preset value written in)', async () => {
  const stored = profile('gpt', 'openai', { baseUrl: '', model: '' })
  const host = mockHost({ storage: { models: { profiles: [stored] } }, secrets: { 'apiKey.gpt': 'sk-test' } })
  const worker = await mountWorker(main, { host })
  const view = await worker.request('models.get')
  const card = view.profiles[0]
  assert.equal(card.baseUrl, '')
  assert.equal(card.model, '')
  assert.equal(card.effectiveBaseUrl, 'https://api.openai.com/v1')
  assert.equal(card.effectiveModel, 'gpt-4.1-mini')
  // What the panel's Disable button sends: the card as it is, with enabled flipped.
  await worker.request('models.save', { ...card, enabled: false })
  const saved = (host.data().storage.models as { profiles: Record<string, unknown>[] }).profiles[0]
  assert.equal(saved.baseUrl, '')
  assert.equal(saved.model, '')
  assert.equal(saved.enabled, false)
  // A model the person picks is stored as is, even when it equals the preset's.
  await worker.request('models.save', { ...card, model: 'gpt-4.1-mini' })
  assert.equal((host.data().storage.models as { profiles: Record<string, unknown>[] }).profiles[0].model, 'gpt-4.1-mini')
  await worker.deactivate()
})

test('the progress event is declared with everything the worker sends in it', () => {
  // Checked when the types are (npx tsc -p .): a step's counted share and the time it started are
  // part of the event as src/protocol.ts declares it. The worker sends both and the panel reads both.
  const event: PluginPanelEvents['enhance.progress'] = { runId: 'r1', startedAt: 1, steps: [{ key: 'model', status: 'running', fraction: 0.5, startedAt: 1 }] }
  assert.deepEqual(Object.keys(event.steps[0]), ['key', 'status', 'fraction', 'startedAt'])
})

test('the run limits that ship fit inside the time a panel request may wait', () => {
  // Orca ends a panel's request at this limit, and an answer that comes after it is lost. So a run
  // that must answer in one request, and one wait for a run the panel keeps asking about, both end
  // before it: with a longer one, every long run would end in a time-out instead of going on.
  assert.ok(SHIPPED_LIMITS.budgetMs < PANEL_REQUEST_LIMIT_MS, `budgetMs ${SHIPPED_LIMITS.budgetMs} against ${PANEL_REQUEST_LIMIT_MS}`)
  assert.ok(SHIPPED_LIMITS.sliceMs < PANEL_REQUEST_LIMIT_MS, `sliceMs ${SHIPPED_LIMITS.sliceMs} against ${PANEL_REQUEST_LIMIT_MS}`)
  // A run the panel keeps asking about may take longer than one wait, or asking again would be for nothing.
  assert.ok(SHIPPED_LIMITS.totalMs > SHIPPED_LIMITS.sliceMs)
  // The tests that shorten the limits put them back.
  assert.deepEqual({ ...main.RUN_LIMITS }, SHIPPED_LIMITS)
})

test('a panel run answers within its budget even when every model of the chain hangs', async () => {
  const saved = main.RUN_LIMITS.budgetMs
  main.RUN_LIMITS.budgetMs = 400
  globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })) as typeof fetch
  const host = mockHost({
    storage: { models: { profiles: [profile('one', 'openai'), profile('two', 'groq')] } },
    secrets: { 'apiKey.one': 'k1', 'apiKey.two': 'k2' },
    settings: { timeoutSeconds: 60, fallbackEnabled: true }
  })
  const worker = await mountWorker(main, { host })
  const started = Date.now()
  try {
    await assert.rejects(worker.request('prompt.enhance', { prompt: 'fix it', level: 'off' }))
    assert.ok(Date.now() - started < 3000, `took ${Date.now() - started} ms`)
    assert.equal(host.data().storage.history, undefined)
  } finally {
    main.RUN_LIMITS.budgetMs = saved
    await worker.deactivate()
  }
})

test('the last model that can run may use the rest of the run, also when a profile without a key comes after it', async () => {
  const saved = main.RUN_LIMITS.budgetMs
  main.RUN_LIMITS.budgetMs = 3000
  let stopped = 0
  // The model needs 0.5 s, one model gets 0.2 s, and the run has 3 s.
  globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(new Response(JSON.stringify(openaiAnswer('a slow answer')), { status: 200 })), 500)
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        stopped += 1
        reject(new DOMException('aborted', 'AbortError'))
      })
    })) as typeof fetch
  const host = mockHost({
    // "nokey" is enabled and can never run: it is no model to keep time for.
    storage: { models: { profiles: [profile('slow', 'openai'), profile('nokey', 'groq')] } },
    secrets: { 'apiKey.slow': 'k1' },
    // No key from the environment of the machine the test runs on.
    settings: { timeoutSeconds: 0.2, fallbackEnabled: true, allowEnvKeys: false }
  })
  const worker = await mountWorker(main, { host })
  try {
    const answer = await worker.request('prompt.enhance', { prompt: 'fix it', level: 'off' })
    assert.deepEqual([answer.enhanced, stopped], ['a slow answer', 0])
  } finally {
    main.RUN_LIMITS.budgetMs = saved
    await worker.deactivate()
  }
})

test('when the panel stops waiting, a late answer is dropped and not saved to history', async () => {
  globalThis.fetch = (async () => {
    await new Promise((resolve) => setTimeout(resolve, 60))
    return new Response(JSON.stringify(openaiAnswer('late answer')), { status: 200 })
  }) as typeof fetch
  const host = mockHost({ storage: { models: { profiles: [profile('one', 'openai')] } }, secrets: { 'apiKey.one': 'k1' } })
  let orca: Parameters<typeof main.default>[0] | null = null
  const worker = await mountWorker({ default: (api: Parameters<typeof main.default>[0]) => { orca = api; main.default(api) } }, { host })
  const controller = new AbortController()
  setTimeout(() => controller.abort(), 10)
  await assert.rejects(main.enhanceRequest(orca!, { prompt: 'fix it', level: 'off' }, controller.signal, 'enhance'), /Cancelled/)
  assert.equal(host.data().storage.history, undefined)
  await worker.deactivate()
})

// A run is not tied to one request: Orca ends a panel's request after 120 s, and a slow model on a
// large context can take longer. The limits are shortened here; the model answers after `delay`.
async function longRuns(delay: number, body: (ctx: { ask: (input: Record<string, unknown>, signal?: AbortSignal) => Promise<Awaited<ReturnType<typeof main.enhanceRequest>>>; calls: () => number; stopped: () => number; host: ReturnType<typeof mockHost>; clear: () => Promise<void> }) => Promise<void>) {
  const saved = { ...main.RUN_LIMITS }
  Object.assign(main.RUN_LIMITS, { sliceMs: 150, totalMs: 1200, orphanMs: 200 })
  let calls = 0
  let stopped = 0
  globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) =>
    new Promise((resolve, reject) => {
      calls += 1
      const timer = setTimeout(() => resolve(new Response(JSON.stringify(openaiAnswer('the enhanced prompt')), { status: 200 })), delay)
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        stopped += 1
        reject(new DOMException('aborted', 'AbortError'))
      })
    })) as typeof fetch
  const host = mockHost({ storage: { models: { profiles: [profile('one', 'openai')] } }, secrets: { 'apiKey.one': 'k1' }, results: { 'workspace.readContext': null } })
  let orca: Parameters<typeof main.default>[0] | null = null
  const worker = await mountWorker({ default: (api: Parameters<typeof main.default>[0]) => { orca = api; main.default(api) } }, { host })
  /** "Delete everything", then the model is set up again. */
  const clear = async () => {
    await worker.request('data.clear', { what: 'all' })
    await orca!.storage.set('models', { profiles: [profile('one', 'openai')] })
    await orca!.secrets.set('apiKey.one', 'k1')
  }
  try {
    await body({ ask: (input, signal) => main.enhanceRequest(orca!, input as never, signal ?? new AbortController().signal, 'enhance'), calls: () => calls, stopped: () => stopped, host, clear })
  } finally {
    Object.assign(main.RUN_LIMITS, saved)
    await worker.deactivate()
  }
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('a run slower than one request is answered "pending", goes on, and gives its prompt when the panel asks again', () =>
  longRuns(400, async ({ ask, calls, stopped, host }) => {
    const first = await ask({ prompt: 'fix it', level: 'off', runId: 'r1', resumable: true })
    // 150 ms in: the model needs 400. Still going, and nothing is saved yet.
    assert.deepEqual([first.pending, first.enhanced], [true, ''])
    assert.equal(host.data().storage.history, undefined)
    const second = await ask({ prompt: 'fix it', runId: 'r1', resume: true })
    assert.equal(second.pending, true)
    const third = await ask({ prompt: 'fix it', runId: 'r1', resume: true })
    assert.deepEqual([third.pending, third.enhanced], [undefined, 'the enhanced prompt'])
    // One run, one model call, the time of the whole run, one history entry.
    assert.equal(calls(), 1)
    assert.equal(stopped(), 0)
    assert.ok(third.ms >= 380, `ms ${third.ms}`)
    assert.equal((host.data().storage.history as unknown[]).length, 1)
    // The run was fetched: asking for it again finds nothing (the same after a restart of the worker).
    await assert.rejects(ask({ prompt: 'fix it', runId: 'r1', resume: true }), /no longer going/)
    await assert.rejects(ask({ prompt: 'fix it', runId: 'never-started', resume: true }), /no longer going/)
  }))

test('a caller that does not say it keeps waiting gets its answer in one request, as before', () =>
  longRuns(400, async ({ ask, calls }) => {
    // No `resumable` (an older panel, the command line): the request waits for the run itself.
    const answer = await ask({ prompt: 'fix it', level: 'off', runId: 'old-panel' })
    assert.deepEqual([answer.pending, answer.enhanced], [undefined, 'the enhanced prompt'])
    // Without a run id there is nothing to ask again for, so it is not resumable either.
    const unnamed = await ask({ prompt: 'fix it', level: 'off', resumable: true })
    assert.equal(unnamed.enhanced, 'the enhanced prompt')
    assert.equal(calls(), 2)
  }))

test('a long run has its own limit, and says which model was too slow', () =>
  longRuns(60_000, async ({ ask, stopped }) => {
    const started = Date.now()
    let answer = await ask({ prompt: 'fix it', level: 'off', runId: 'r2', resumable: true })
    let failure: Error | null = null
    while (answer.pending && !failure) {
      answer = await ask({ prompt: 'fix it', runId: 'r2', resume: true }).catch((error: Error) => {
        failure = error
        return answer
      })
    }
    // The model never answers: the run ends at its limit (1.2 s here, 5 minutes for real), not at
    // the end of one request, and the model is stopped.
    assert.ok(failure && Date.now() - started >= 1100 && Date.now() - started < 4000, `took ${Date.now() - started} ms`)
    assert.match((failure as Error).message, /did not answer within 1 s\. A lower context level or a faster model answers sooner\./)
    assert.equal(stopped(), 1)
  }))

test('a run lives only while the panel waits for it: cancelled, or nobody asking again, it stops and nothing is saved', () =>
  longRuns(60_000, async ({ ask, stopped, host }) => {
    // Cancelled while the panel waits (the first request, or a later one): stopped at once.
    const cancel = new AbortController()
    setTimeout(() => cancel.abort(), 40)
    await assert.rejects(ask({ prompt: 'fix it', level: 'off', runId: 'c1', resumable: true }, cancel.signal), /Cancelled/)
    assert.equal(stopped(), 1)
    const later = new AbortController()
    assert.equal((await ask({ prompt: 'fix it', level: 'off', runId: 'c2', resumable: true })).pending, true)
    setTimeout(() => later.abort(), 40)
    await assert.rejects(ask({ prompt: 'fix it', runId: 'c2', resume: true }, later.signal), /Cancelled/)
    assert.equal(stopped(), 2)
    await assert.rejects(ask({ prompt: 'fix it', runId: 'c2', resume: true }), /no longer going/)
    // The panel is gone (closed between two requests): the run is not left running for nobody.
    assert.equal((await ask({ prompt: 'fix it', level: 'off', runId: 'c3', resumable: true })).pending, true)
    assert.equal(stopped(), 2)
    await pause(320)
    assert.equal(stopped(), 3)
    await assert.rejects(ask({ prompt: 'fix it', runId: 'c3', resume: true }), /no longer going/)
    // A panel that asks again in time keeps it going.
    assert.equal((await ask({ prompt: 'fix it', level: 'off', runId: 'c4', resumable: true })).pending, true)
    await pause(100)
    assert.equal((await ask({ prompt: 'fix it', runId: 'c4', resume: true })).pending, true)
    assert.equal(stopped(), 3)
    assert.equal(host.data().storage.history, undefined)
  }))

test('"Delete everything" while a run is going stops it, and nothing of it is saved afterwards: not when the panel waits for it, nor when it asks again later', () =>
  longRuns(400, async ({ ask, calls, stopped, host, clear }) => {
    const going = assert.rejects(ask({ prompt: 'the secret plan', level: 'off', runId: 'd1', resumable: true }), /Cancelled/)
    await pause(60)
    await clear()
    await going
    assert.deepEqual([calls(), stopped(), host.data().storage.history], [1, 1, undefined])
    // Between two requests of the panel: still at the model, and with its answer there already.
    main.RUN_LIMITS.orphanMs = 5000
    for (const [runId, wait] of [['d2', 0], ['d3', 350]] as const) {
      assert.equal((await ask({ prompt: 'the secret plan', level: 'off', runId, resumable: true })).pending, true)
      await pause(wait)
      await clear()
      if (runId === 'd2') assert.equal(stopped(), 2)
      await assert.rejects(ask({ prompt: 'the secret plan', runId, resume: true }), /Cancelled|no longer going/)
      assert.equal(host.data().storage.history, undefined, runId)
    }
    // A run after it is kept as ever.
    assert.equal((await ask({ prompt: 'fix it', level: 'off', runId: 'd4' })).enhanced, 'the enhanced prompt')
    assert.equal((host.data().storage.history as unknown[]).length, 1)
  }))

test('"Delete everything" while the model answers: neither a run of the panel nor auto-enhance writes its request into the history that was just emptied', async () => {
  for (const by of ['panel', 'hook']) {
    let answer = () => {}
    globalThis.fetch = (() => new Promise((resolve) => (answer = () => resolve(new Response(JSON.stringify(openaiAnswer('the enhanced prompt')), { status: 200 }))))) as typeof fetch
    const host = mockHost({
      settings: { autoEnhanceMode: 'ai' },
      storage: { models: { profiles: [profile('one', 'openai')] }, history: [] },
      secrets: { 'apiKey.one': 'k1' },
      results: {
        ...hostFor(null),
        // The history is gone by now, the rest is being deleted: here the model answers.
        'secrets.delete': async () => {
          answer()
          await pause(80)
          return { ok: true }
        }
      }
    })
    const worker = await mountWorker(main, { host })
    const run = by === 'panel' ? worker.request('prompt.enhance', { prompt: 'the secret plan', level: 'off' }).then(() => 'answered', (error: Error) => error.message) : worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 't1', prompt: 'the secret plan', inputKind: 'launch' as const })
    await pause(40)
    await worker.request('data.clear', { what: 'all' })
    const outcome = await run
    await pause(40)
    assert.equal(host.data().storage.history, undefined, by)
    assert.ok(host.callsOf('secrets.delete').length > 0, 'the model answered outside of the deletion')
    if (by === 'panel') assert.match(String(outcome), /Cancelled/)
    // The prompt Orca is sending goes out all the same: it is not the plugin's to stop.
    else assert.equal(typeof outcome === 'object' && outcome.kind === 'continue' && outcome.event.prompt, 'the enhanced prompt')
    await worker.deactivate()
  }
})

test("a workspace on this machine is read even when Orca names its host 'local' (Orca 1.4.25x)", async () => {
  const root = project()
  stubFetch(() => openaiAnswer('ok'))
  const host = mockHost({
    storage: { models: { profiles: [profile('one', 'openai')] } },
    secrets: { 'apiKey.one': 'k' },
    results: {
      'workspace.readContext': { branch: 'feat/publish-unify-ui', displayName: 'feat/publish-unify-ui', terminals: [] },
      'workspace.list': {
        workspaces: [
          { id: 'w-local', kind: 'worktree', name: 'feat/publish-unify-ui', path: root, branch: 'feat/publish-unify-ui', hostId: 'local' },
          { id: 'w-ssh', kind: 'worktree', name: 'remote', path: '/srv/app', branch: 'main', hostId: 'ssh-1' }
        ],
        truncated: false
      },
      'agents.list': { agents: [] }
    }
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: 'fix validateSession', level: 'deep' })
  const ids = answer.context.map((item) => item.id)
  assert.ok(ids.includes('rules:AGENTS.md'), ids.join(','))
  assert.ok(ids.some((id) => id.startsWith('file:')), ids.join(','))
  assert.ok(!answer.notes.some((note) => note.code === 'note.remote'))
  await worker.deactivate()

  // A workspace on another host (SSH/WSL) is still skipped.
  host.respond('workspace.readContext', { branch: 'main', displayName: 'remote', terminals: [] })
  const remote = await mountWorker(main, { host })
  const far = await remote.request('prompt.enhance', { prompt: 'fix it', level: 'standard' })
  assert.ok(far.notes.some((note) => note.code === 'note.remote'))
  await remote.deactivate()
})

test('several workspaces named "main" on branch main: the panel\'s hint or the person\'s pick says which folder', async () => {
  const one = project()
  const two = project()
  writeFileSync(join(two, 'AGENTS.md'), '# Rules\nThis is the second checkout.')
  stubFetch(() => openaiAnswer('ok'))
  const host = mockHost({
    storage: { models: { profiles: [profile('one', 'openai')] } },
    secrets: { 'apiKey.one': 'k' },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'main', terminals: [{ id: 'term-2', title: 'Claude' }] },
      'workspace.list': {
        workspaces: [
          { id: 'ws-1', kind: 'worktree', name: 'main', path: one, branch: 'main', hostId: 'local' },
          { id: 'ws-2', kind: 'worktree', name: 'main', path: two, branch: 'main', hostId: 'local' }
        ],
        truncated: false
      },
      'agents.list': { agents: [] }
    }
  })
  const worker = await mountWorker(main, { host })
  // Nothing known: Orca cannot tell, so the panel gets the folders to pick from.
  const unknown = await worker.request('targets.list', {})
  assert.equal(unknown.workspaceId, null)
  assert.deepEqual(unknown.choices?.map((choice) => choice.id), ['ws-1', 'ws-2'])
  // The panel knows term-2 is in ws-2 (from Orca's agent events, or the pick).
  const known = await worker.request('targets.list', { known: { 'term-2': 'ws-2' } })
  assert.equal(known.workspaceId, 'ws-2')
  assert.equal(known.choices, undefined)
  // A run in that workspace reads that folder.
  const bodies: string[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(String(init?.body))
    return new Response(JSON.stringify(openaiAnswer('ok')), { status: 200 })
  }) as typeof fetch
  const answer = await worker.request('prompt.enhance', { prompt: 'fix it', level: 'standard', workspaceId: 'ws-2' })
  assert.ok(answer.context.some((item) => item.id === 'rules:AGENTS.md'))
  assert.match(bodies[0], /second checkout/)
  // A hint that no longer fits the focused workspace is not trusted.
  const stale = await worker.request('context.preview', { prompt: 'x', level: 'standard', workspaceId: 'ws-gone' })
  assert.ok(stale.notes.some((note) => note.code === 'note.workspace_unknown'))
  await worker.deactivate()
})

// What the real Orca answers (host API 1.5, seen on Windows): workspace.list names a Git worktree
// "identity:…" and writes its path with forward slashes; agent events and tool hooks carry the
// worktree's own id, "<repository id>::<path>", with the platform's slashes. Every project's first
// checkout is named after its branch, so seven projects were "main" on "main".
const listedPath = (path: string) => path.replace(/\\/g, '/')
function twoMains(one: string, two: string, terminals: { id: string; title: string }[]) {
  return mockHost({
    storage: { models: { profiles: [profile('one', 'openai')] } },
    secrets: { 'apiKey.one': 'k' },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'main', terminals },
      'workspace.list': {
        workspaces: [
          { id: 'identity:wt2:local:1111', kind: 'worktree', name: 'main', project: 'Shop', path: listedPath(one), branch: 'main', hostId: 'local' },
          { id: 'identity:wt2:local:2222', kind: 'worktree', name: 'main', project: 'Reup', path: listedPath(two), branch: 'main', hostId: 'local' }
        ],
        truncated: false
      },
      'agents.list': { agents: [] }
    }
  })
}

test('several projects named "main": Orca\'s agent event tells which one is open, with nothing to pick', async () => {
  const one = project()
  const two = project()
  writeFileSync(join(two, 'AGENTS.md'), '# Rules\nThis is the second checkout.')
  const calls = stubFetch(() => openaiAnswer('ok'))
  const host = twoMains(one, two, [
    { id: 'term_agent', title: 'Claude' },
    { id: 'term_shell', title: 'pwsh' }
  ])
  const worker = await mountWorker(main, { host })
  // Orca has said nothing yet: the folders to pick from, each with its project's name.
  const before = await worker.request('targets.list', {})
  assert.equal(before.workspaceId, null)
  // Which project this is cannot be said yet: its rules are kept under its own name, not under "main".
  assert.equal(before.project, null)
  assert.deepEqual(before.choices, [
    { id: 'identity:wt2:local:1111', path: listedPath(one), project: 'Shop' },
    { id: 'identity:wt2:local:2222', path: listedPath(two), project: 'Reup' }
  ])
  // The agent of the second project changes state. Its workspace comes as the worktree's own id.
  await worker.emit('agent.status.changed', { workspaceId: `repo-two::${two}`, paneKey: 'p', terminalId: 'term_agent', state: 'done', receivedAt: Date.now() })
  const after = await worker.request('targets.list', {})
  assert.equal(after.workspaceId, 'identity:wt2:local:2222')
  assert.equal(after.workspacePath, listedPath(two))
  assert.equal(after.project, 'Reup')
  assert.equal(after.choices, undefined)
  // A run reads that project, and the rewriter is told its name: "main" alone names nothing.
  const answer = await worker.request('prompt.enhance', { prompt: 'fix it', level: 'standard' })
  assert.match(JSON.stringify(calls.at(-1)?.body), /second checkout/)
  assert.match(JSON.stringify(calls.at(-1)?.body), /Reup: main \(branch main\)/)
  assert.ok(!answer.notes.some((note) => note.code === 'note.workspace_unknown'))
  // The folder the person once picked by mistake does not win over what Orca said.
  const mistaken = await worker.request('targets.list', { known: { term_agent: 'identity:wt2:local:1111', term_shell: 'identity:wt2:local:1111' } })
  assert.equal(mistaken.workspaceId, 'identity:wt2:local:2222')
  // The pairing is kept (two ids per terminal, nothing else), the plain shell of that project too.
  await terminalsSaved()
  assert.deepEqual(host.data().storage.terminalWorkspaces, { term_agent: `repo-two::${two}`, term_shell: `repo-two::${two}` })
  await worker.deactivate()

  // A new worker (Orca restarted, or the plugin was updated) with only the shell left open: known.
  await forgetTerminals()
  host.respond('workspace.readContext', { branch: 'main', displayName: 'main', terminals: [{ id: 'term_shell', title: 'pwsh' }] })
  const restarted = await mountWorker(main, { host })
  assert.equal((await restarted.request('targets.list', {})).workspaceId, 'identity:wt2:local:2222')
  // "Delete everything" forgets it, here and in storage.
  await restarted.request('data.clear', { what: 'all' })
  assert.equal(host.data().storage.terminalWorkspaces, undefined)
  assert.equal((await restarted.request('targets.list', {})).workspaceId, null)
  await restarted.deactivate()
})

test('several projects named "main": a newer Orca names the focused workspace itself, in either shape of id', async () => {
  const one = project()
  const two = project()
  // The test host answers as the installed Orca does and refuses a field that Orca does not know,
  // so the Orca of tomorrow is a stand-in here: the two calls the lookup makes, and a storage.
  const kept = new Map<string, unknown>()
  const orca = {
    host: {
      has: () => true,
      call: async (name: string) =>
        name === 'workspace.list'
          ? {
              workspaces: [
                { id: 'identity:wt2:local:1111', kind: 'worktree', name: 'main', project: 'Shop', path: listedPath(one), branch: 'main', hostId: 'local' },
                { id: 'identity:wt2:local:2222', kind: 'worktree', name: 'main', project: 'Reup', path: listedPath(two), branch: 'main', hostId: 'local' }
              ],
              truncated: false
            }
          : null
    },
    storage: { get: async (key: string) => kept.get(key) ?? null, set: async (key: string, value: unknown) => void kept.set(key, value), delete: async (key: string) => void kept.delete(key) },
    log: () => undefined
  } as never
  const focus = (workspaceId?: string) => ({ branch: 'main', displayName: 'main', terminals: [{ id: 'term_shell' }], ...(workspaceId ? { workspaceId } : {}) })
  await forgetTerminals(orca)
  // The Orca of today: no id with the focus, and nothing else says which of the two it is.
  assert.equal(await findFocusedWorkspace(orca, focus()), null)
  // As workspace.list names it.
  assert.equal((await findFocusedWorkspace(orca, focus('identity:wt2:local:2222')))?.project, 'Reup')
  // Its terminals are known from then on: the next lookup needs no id.
  assert.equal((await findFocusedWorkspace(orca, focus()))?.project, 'Reup')
  await terminalsSaved()
  await forgetTerminals(orca)
  // As events name it: the worktree's own id, with the platform's slashes.
  assert.equal((await findFocusedWorkspace(orca, focus(`repo-one::${one}`)))?.project, 'Shop')
  await terminalsSaved()
  await forgetTerminals(orca)
  // An id that names no listed workspace decides nothing.
  assert.equal(await findFocusedWorkspace(orca, focus('identity:wt2:local:9999')), null)
  await terminalsSaved()
  await forgetTerminals(orca)
})

test('a workspace list that Orca cut short, or that lacks the workspace Orca names as the focus, is not searched by name: the one listed "main" is not taken for the focused one', async () => {
  const shop = project()
  writeFileSync(join(shop, 'AGENTS.md'), '# Rules\nSHOP-ONLY: deploy by hand.')
  const calls = stubFetch(() => openaiAnswer('ok'))
  // The focused "main" is another project. `named`: the id a newer Orca gives the focus.
  const look = async (list: { truncated: boolean }, named: string | null, known: Record<string, string> = {}, event?: string) => {
    const host = mockHost({
      storage: { models: { profiles: [profile('one', 'openai')] } },
      secrets: { 'apiKey.one': 'k' },
      results: {
        'workspace.readContext': { ...(named ? { workspaceId: named } : {}), branch: 'main', displayName: 'main', terminals: [{ id: 'term_other', title: 'Claude' }] },
        'workspace.list': { workspaces: [{ id: 'identity:wt2:local:1111', kind: 'worktree', name: 'main', project: 'Shop', path: listedPath(shop), branch: 'main', hostId: 'local' }], ...list },
        'agents.list': { agents: [] }
      }
    })
    const worker = await mountWorker(main, { host })
    if (event) await worker.emit('agent.status.changed', { workspaceId: event, paneKey: 'p', terminalId: 'term_other', state: 'waiting', receivedAt: Date.now() })
    const answer = await worker.request('targets.list', { known })
    // A run names the workspace as the panel knows it by then, as the panel does.
    const run = await worker.request('prompt.enhance', { prompt: 'fix it', level: 'standard', ...(answer.workspaceId ? { workspaceId: answer.workspaceId } : {}) })
    await worker.deactivate()
    await terminalsSaved()
    await forgetTerminals()
    return {
      workspaceId: answer.workspaceId ?? null,
      project: answer.project ?? null,
      readShop: /SHOP-ONLY/.test(JSON.stringify(calls.at(-1)?.body)),
      unknown: run.notes.some((note: { code: string }) => note.code === 'note.workspace_unknown')
    }
  }
  const nothing = { workspaceId: null, project: null, readShop: false, unknown: true }
  const theShop = { workspaceId: 'identity:wt2:local:1111', project: 'Shop', readShop: true, unknown: false }
  // A whole list with one "main" on "main" and nothing else to go by: that one it is, as before.
  assert.deepEqual(await look({ truncated: false }, null), theShop)
  // A list cut short need not hold the focused workspace: its only "main" proves nothing.
  assert.deepEqual(await look({ truncated: true }, null), nothing)
  // Orca names the focus by an id no listed workspace has: it is none of them, in a whole list too.
  assert.deepEqual(await look({ truncated: true }, 'identity:wt2:local:9999'), nothing)
  assert.deepEqual(await look({ truncated: false }, 'identity:wt2:local:9999'), nothing)
  assert.deepEqual(await look({ truncated: false }, 'repo-other::C:/work/another'), nothing)
  // What says which workspace it is still does in a list cut short: Orca's id for the focus, its
  // word on the terminal (an agent event), and the folder the person picked.
  assert.deepEqual(await look({ truncated: true }, 'identity:wt2:local:1111'), theShop)
  assert.deepEqual(await look({ truncated: true }, null, {}, `repo-shop::${shop}`), theShop)
  assert.deepEqual(await look({ truncated: true }, null, { term_other: 'identity:wt2:local:1111' }), theShop)
})

test('auto-enhance takes the rules and the name of the project its prompt goes to, not of the one in focus', async () => {
  const one = project()
  const two = project()
  const calls = stubFetch(() => openaiAnswer('Rewritten.'))
  const host = mockHost({
    settings: { autoEnhanceMode: 'ai' },
    storage: {
      models: { profiles: [profile('fast', 'groq')] },
      rules: {
        rules: [
          { id: 'r1', text: 'Shop: use pnpm.', enabled: true, scope: 'project:Shop' },
          { id: 'r2', text: 'Reup: use bun.', enabled: true, scope: 'project:Reup' }
        ],
        structures: []
      }
    },
    secrets: { 'apiKey.fast': 'g' },
    results: {
      // The person is looking at Shop.
      'workspace.readContext': { branch: 'main', displayName: 'main', terminals: [{ id: 'term_shop', title: 'Claude' }, { id: 'term_shop_new', title: 'Codex' }] },
      'workspace.list': {
        workspaces: [
          { id: 'identity:wt2:local:1111', kind: 'worktree', name: 'main', project: 'Shop', path: listedPath(one), branch: 'main', hostId: 'local' },
          { id: 'identity:wt2:local:2222', kind: 'worktree', name: 'main', project: 'Reup', path: listedPath(two), branch: 'main', hostId: 'local' }
        ],
        truncated: false
      },
      'agents.list': { agents: [] }
    }
  })
  const worker = await mountWorker(main, { host })
  await worker.emit('agent.status.changed', { workspaceId: `repo-one::${one}`, paneKey: 'p1', terminalId: 'term_shop', state: 'waiting', receivedAt: Date.now() })
  await worker.emit('agent.status.changed', { workspaceId: `repo-two::${two}`, paneKey: 'p2', terminalId: 'term_reup', state: 'working', receivedAt: Date.now() })
  const body = () => JSON.stringify(calls.at(-1)?.body)
  // Orca sends a task to the agent of Reup, which is not in focus.
  const other = await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 'term_reup', prompt: 'add a health check endpoint', inputKind: 'orchestration' as const })
  assert.equal(other.kind === 'continue' && other.event.prompt, 'Rewritten.')
  assert.match(body(), /Reup: use bun\./)
  assert.ok(!body().includes('Shop: use pnpm.'), 'a rule of the focused project went to another project')
  assert.match(body(), /Reup: main \(branch main\)/)
  // The focused project's own agent: its rule and name, as before.
  await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 'term_shop', prompt: 'add a health check endpoint', inputKind: 'driving' as const })
  assert.match(body(), /Shop: use pnpm\./)
  assert.ok(!body().includes('Reup: use bun.'))
  // A new agent Orca has said nothing about yet, in a terminal of the focused workspace: that project.
  await worker.hooks.fire('agent.prompt.before', { agent: 'codex', terminalId: 'term_shop_new', prompt: 'add a health check endpoint', inputKind: 'launch' as const })
  assert.match(body(), /Shop: use pnpm\./)
  assert.match(body(), /Shop: main \(branch main\)/)
  // A terminal that is neither known nor one of the focused workspace's: its project is not known,
  // so it gets no project's rule and no project's name. The prompt is still rewritten.
  const stranger = await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 'term_elsewhere', prompt: 'add a health check endpoint', inputKind: 'launch' as const })
  assert.equal(stranger.kind === 'continue' && stranger.event.prompt, 'Rewritten.')
  assert.ok(!body().includes('Shop: use pnpm.') && !body().includes('Reup: use bun.'), 'a rule of some project went to a terminal whose project is not known')
  assert.ok(!/(Shop|Reup): main \(branch main\)/.test(body()))
  await worker.deactivate()
  await forgetTerminals()
})

test("a project Orca lists without a project name is called by its workspace's name only while no other listed workspace has that name; when one has, or the list cannot be read, the project is unknown: no project's rule is followed and no history entry is kept under that name", async () => {
  const one = project()
  const two = project()
  const calls = stubFetch(() => openaiAnswer('Rewritten.'))
  const body = () => JSON.stringify(calls.at(-1)?.body)
  let focus: 'one' | 'two' = 'one'
  // "project" is optional in Orca's answer: left out, or null.
  const row = (id: string, path: string, extra: Record<string, unknown> = {}) => ({ id: `identity:wt2:local:${id}`, kind: 'worktree', name: 'main', path: listedPath(path), branch: 'main', hostId: 'local', ...extra })
  let list: () => unknown = () => ({ workspaces: [row('1111', one), row('2222', two, { project: null })], truncated: false })
  const host = mockHost({
    settings: { autoEnhanceMode: 'ai' },
    storage: {
      models: { profiles: [profile('fast', 'groq')] },
      rules: {
        rules: [
          // What "Only this project" saved while the project was called by its workspace's name.
          { id: 'r1', text: 'MAIN-ONLY: use pnpm.', enabled: true, scope: 'project:main' },
          { id: 'r2', text: 'EVERYWHERE: be brief.', enabled: true, scope: '' }
        ],
        structures: []
      }
    },
    secrets: { 'apiKey.fast': 'g' },
    results: {
      'workspace.readContext': () => ({ branch: 'main', displayName: 'main', terminals: [{ id: `term_${focus}`, title: 'Claude' }] }),
      'workspace.list': () => list(),
      'agents.list': { agents: [] }
    }
  })
  const worker = await mountWorker(main, { host })
  const projects = () => ((host.data().storage.history as { project?: string }[] | undefined) ?? []).map((entry) => entry.project ?? null)
  // Orca says which terminal is in which of the two, so the folders are told apart.
  await worker.emit('agent.status.changed', { workspaceId: `repo-one::${one}`, paneKey: 'p1', terminalId: 'term_one', state: 'waiting', receivedAt: Date.now() })
  await worker.emit('agent.status.changed', { workspaceId: `repo-two::${two}`, paneKey: 'p2', terminalId: 'term_two', state: 'waiting', receivedAt: Date.now() })
  for (const [which, id] of [['one', '1111'], ['two', '2222']] as const) {
    focus = which
    // The folder is known, the project's name is not: "main" is what both are called.
    const answer = await worker.request('targets.list', {})
    assert.deepEqual([answer.workspaceId, answer.project], [`identity:wt2:local:${id}`, null])
    // A run follows the rule for every project and no project's own.
    await worker.request('prompt.enhance', { prompt: 'fix it', level: 'basic' })
    assert.match(body(), /EVERYWHERE: be brief\./)
    assert.ok(!body().includes('MAIN-ONLY'), `a rule kept under the workspace's name was followed in project ${which}`)
    // Auto-enhance, for a prompt Orca sends to that project's agent: the same.
    const sent = await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: `term_${which}`, prompt: 'add a health check endpoint', inputKind: 'orchestration' as const })
    assert.equal(sent.kind === 'continue' && sent.event.prompt, 'Rewritten.')
    assert.match(body(), /EVERYWHERE: be brief\./)
    assert.ok(!body().includes('MAIN-ONLY'), `auto-enhance followed a rule kept under the workspace's name in project ${which}`)
  }
  // Nothing was kept under "main": no entry of the history names a project.
  assert.deepEqual(projects(), [null, null, null, null])
  // A list Orca cut short does not show whether another workspace has the name.
  focus = 'one'
  list = () => ({ workspaces: [row('1111', one)], truncated: true })
  assert.equal((await worker.request('targets.list', {})).project, null)
  // The only "main" of a whole list: its name says which project it is, as before.
  list = () => ({ workspaces: [row('1111', one)], truncated: false })
  assert.equal((await worker.request('targets.list', {})).project, 'main')
  await worker.request('prompt.enhance', { prompt: 'fix it', level: 'basic' })
  assert.match(body(), /MAIN-ONLY: use pnpm\./)
  // A row Orca gives a project name is called by it, whatever the other rows are called.
  list = () => ({ workspaces: [row('1111', one, { project: 'Shop' }), row('2222', two)], truncated: false })
  assert.equal((await worker.request('targets.list', {})).project, 'Shop')
  // The list cannot be read: which project is open is not known.
  list = () => {
    throw hostError('unavailable', 'the list could not be read')
  }
  const unread = await worker.request('targets.list', {})
  assert.deepEqual([unread.workspaceId, unread.project], [null, null])
  await worker.request('prompt.enhance', { prompt: 'fix it', level: 'basic' })
  assert.match(body(), /EVERYWHERE: be brief\./)
  assert.ok(!body().includes('MAIN-ONLY'), 'a project rule was followed while the list could not be read')
  await worker.deactivate()
  await forgetTerminals()
  // An Orca that has no list of workspaces at all (an older one): the workspace's name is all there is.
  const older = { host: { has: (name: string) => name !== 'workspace.list', call: async () => Promise.reject(new Error('not asked')) } } as never
  assert.equal(await projectNameOf(older, { branch: 'main', displayName: 'main', terminals: [] }, null), 'main')
})

test('a kept pairing of a terminal is dropped when Orca now lists that terminal in a workspace it does not fit', async () => {
  const shop = project()
  const docs = project()
  const calls = stubFetch(() => openaiAnswer('Rewritten.'))
  const host = mockHost({
    settings: { autoEnhanceMode: 'ai' },
    storage: {
      models: { profiles: [profile('fast', 'groq')] },
      rules: {
        rules: [
          { id: 'r1', text: 'Shop: use pnpm.', enabled: true, scope: 'project:Shop' },
          { id: 'r2', text: 'Docs: use vale.', enabled: true, scope: 'project:Docs' }
        ],
        structures: []
      },
      // Kept by an earlier run of the worker: this id was a terminal of Docs then.
      terminalWorkspaces: { term_1: `repo-docs::${docs}`, term_docs: `repo-docs::${docs}` }
    },
    secrets: { 'apiKey.fast': 'g' },
    results: {
      // Now Orca lists a terminal of that id in the focused workspace, which is Shop.
      'workspace.readContext': { branch: 'main', displayName: 'shop', terminals: [{ id: 'term_1', title: 'Claude' }] },
      'workspace.list': {
        workspaces: [
          { id: 'identity:wt2:local:1111', kind: 'worktree', name: 'shop', project: 'Shop', path: listedPath(shop), branch: 'main', hostId: 'local' },
          // On the same branch as the focus: the name alone tells them apart.
          { id: 'identity:wt2:local:2222', kind: 'worktree', name: 'docs', project: 'Docs', path: listedPath(docs), branch: 'main', hostId: 'local' }
        ],
        truncated: false
      },
      'agents.list': { agents: [] }
    }
  })
  const worker = await mountWorker(main, { host })
  const body = () => JSON.stringify(calls.at(-1)?.body)
  // A list that fails, or is cut short and lacks the workspace, proves nothing: the pairing stays.
  host.respond('workspace.list', { workspaces: [], truncated: true })
  await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 'term_1', prompt: 'add a health check endpoint', inputKind: 'launch' as const })
  await terminalsSaved()
  assert.equal((host.data().storage.terminalWorkspaces as Record<string, string>).term_1, `repo-docs::${docs}`)
  host.respond('workspace.list', {
    workspaces: [
      { id: 'identity:wt2:local:1111', kind: 'worktree', name: 'shop', project: 'Shop', path: listedPath(shop), branch: 'main', hostId: 'local' },
      { id: 'identity:wt2:local:2222', kind: 'worktree', name: 'docs', project: 'Docs', path: listedPath(docs), branch: 'main', hostId: 'local' }
    ],
    truncated: false
  })
  await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 'term_1', prompt: 'add a health check endpoint', inputKind: 'launch' as const })
  assert.match(body(), /Shop: use pnpm\./)
  assert.ok(!body().includes('Docs: use vale.'), 'a rule of the project the id used to belong to was followed')
  // The old pairing is gone from storage too; one that nothing contradicts stays.
  await terminalsSaved()
  const kept = host.data().storage.terminalWorkspaces as Record<string, string>
  assert.notEqual(kept.term_1, `repo-docs::${docs}`)
  assert.equal(kept.term_docs, `repo-docs::${docs}`)
  // A terminal that is not in the focused workspace cannot be checked: what was kept is used.
  await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 'term_docs', prompt: 'add a health check endpoint', inputKind: 'orchestration' as const })
  assert.match(body(), /Docs: use vale\./)
  await worker.deactivate()
  await forgetTerminals()
})

test('several projects named "main": a tool hook says it too, and the panel\'s own note of an event is understood', async () => {
  const one = project()
  const two = project()
  stubFetch(() => openaiAnswer('ok'))
  const host = twoMains(one, two, [{ id: 'term_agent', title: 'Claude' }])
  const worker = await mountWorker(main, { host })
  // The panel heard the event itself and kept the id as it came (not the list's id): understood.
  const fromPanel = await worker.request('targets.list', { known: { term_agent: `repo-one::${one}` } })
  assert.equal(fromPanel.workspaceId, 'identity:wt2:local:1111')
  // An agent runs a tool in this terminal: the hook names the workspace. The switch for what agents
  // do is off, so nothing of the call is kept: only which workspace the terminal is in.
  await worker.hooks.fire('agent.tool.after', { agent: 'claude', workspaceId: `repo-two::${two}`, terminalId: 'term_agent', tool: 'Bash', input: { command: 'pnpm test' }, output: 'SECRET OUTPUT' })
  assert.equal((await worker.request('targets.list', {})).workspaceId, 'identity:wt2:local:2222')
  await terminalsSaved()
  assert.deepEqual(host.data().storage.terminalWorkspaces, { term_agent: `repo-two::${two}` })
  assert.ok(!JSON.stringify(host.data().storage).includes('pnpm test') && !JSON.stringify(host.data().storage).includes('SECRET OUTPUT'))
  const deep = await worker.request('context.preview', { prompt: 'fix it', level: 'deep' })
  assert.ok(!deep.context.some((item) => item.id === 'activity'))
  // An event for a folder that is not listed (or without a terminal) changes nothing.
  await worker.emit('agent.status.changed', { workspaceId: 'repo-x::/nowhere/else', paneKey: 'p', terminalId: 'term_other', state: 'working', receivedAt: Date.now() })
  await worker.emit('agent.status.changed', { workspaceId: null, paneKey: 'p', state: 'working', receivedAt: Date.now() })
  assert.equal((await worker.request('targets.list', {})).workspaceId, 'identity:wt2:local:2222')
  await worker.deactivate()
})
