// The Privacy switches are enforced by the worker, not just hidden in the panel.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import { agentActivity, forgetActivity, savedFiles } from './context/activity.ts'
import { clearPersonalCache } from './context/ecosystem.ts'
import { readText } from './context/files.ts'
import { cachedStatic, staticParts } from './context/index.ts'
import { attachmentItemId } from './image-limits.ts'
import { forgetTerminals } from './context/terminals.ts'
import * as main from './worker.ts'

// A test that stubs fetch never leaks it into the next one; nor what its worker kept about agents,
// saved files and terminals.
const realFetch = globalThis.fetch
afterEach(async () => {
  globalThis.fetch = realFetch
  forgetActivity()
  await forgetTerminals()
})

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

const profile = { id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }

function stubFetch(): void {
  globalThis.fetch = (async () => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })) as typeof fetch
}

function hostWith(settings: Record<string, boolean | string>, root: string | null = null) {
  return mockHost({
    settings,
    storage: { models: { profiles: [profile] } },
    secrets: { 'apiKey.oa': 'k' },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] },
      'workspace.list': { workspaces: root ? [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: null }] : [], truncated: false },
      'agents.list': { agents: [] },
      'terminal.sendText': { accepted: true }
    }
  })
}

type Settings = Record<string, boolean | string>
type WorkerApi = Parameters<typeof main.default>[0]
const settle = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms))
const hookPrompt = (prompt: string) => ({ agent: 'claude', terminalId: 't1', prompt, inputKind: 'launch' as const })

/** Stubs the model: every request body is kept, and the answer is "reply". */
function capture(reply = 'ok'): string[] {
  const bodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    bodies.push(String(init?.body ?? ''))
    return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), { status: 200 })
  }) as typeof fetch
  return bodies
}


/** A host whose focused workspace holds the terminal `t1`, with a line to read in it: what auto-enhance needs to find the project. */
function hostOfProject(settings: Settings, root: string | null = null, storage: Record<string, unknown> = {}) {
  return mockHost({
    settings,
    storage: { models: { profiles: [profile] }, ...storage } as never,
    secrets: { 'apiKey.oa': 'k' },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
      'workspace.list': { workspaces: root ? [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: null }] : [], truncated: false },
      'agents.list': { agents: [] },
      'terminal.read': { lines: ['MARK-TERMINAL-LINE'], truncated: false },
      'terminal.sendText': { accepted: true }
    }
  })
}

/** A real git repository: one commit, and one change in the work tree that takes a line out. */
function gitRepo(prefix: string): string {
  const root = tempDir(prefix)
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: 'ignore' })
  writeFileSync(join(root, 'AGENTS.md'), 'Use pnpm.\n')
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'src', 'login.ts'), 'export function login() {}\n// MARK-OLD-LINE\n')
  git('init', '-q')
  git('add', '-A')
  git('commit', '-q', '-m', 'MARK-COMMIT-SUBJECT first')
  writeFileSync(join(root, 'src', 'login.ts'), 'export function login() {}\n')
  return root
}

test('project files off: Standard falls back to workspace and agent only', async () => {
  stubFetch()
  const root = tempDir('privacy-')
  writeFileSync(join(root, 'AGENTS.md'), 'secret rules')
  const worker = await mountWorker(main, { host: hostWith({ allowProjectFiles: false }, root) })
  const answer = await worker.request('prompt.enhance', { prompt: 'do it', level: 'standard' })
  assert.deepEqual(answer.context.map((item) => item.id), ['workspace'])
  assert.ok(answer.notes.some((note) => note.code === 'note.project_files_off'))
  await worker.deactivate()
})

test('project files off: skills, ECC rules, Spec Kit specs, MCP names and project.capabilities read nothing', async () => {
  const { mkdirSync } = await import('node:fs')
  stubFetch()
  const root = tempDir('privacy-ecosystem-')
  mkdirSync(join(root, '.claude', 'skills', 'tdd'), { recursive: true })
  mkdirSync(join(root, '.claude', 'rules', 'common'), { recursive: true })
  mkdirSync(join(root, '.specify', 'memory'), { recursive: true })
  writeFileSync(join(root, '.claude', 'skills', 'tdd', 'SKILL.md'), '---\nname: tdd\ndescription: secret skill\n---\nbody')
  writeFileSync(join(root, '.claude', 'rules', 'common', 'style.md'), 'secret ecc rule')
  writeFileSync(join(root, '.specify', 'memory', 'constitution.md'), 'secret constitution')
  writeFileSync(join(root, '.mcp.json'), JSON.stringify({ mcpServers: { internal_db: {} } }))

  const worker = await mountWorker(main, { host: hostWith({ allowProjectFiles: false, allowGit: false }, root) })
  const caps = await worker.request('project.capabilities', {})
  // `known: false`: the project's list was not read, so the panel cannot say what it lacks.
  assert.deepEqual(caps, { items: [], toolkits: [], personalEnabled: false, known: false })
  const preview = await worker.request('context.preview', { prompt: '/tdd fix auth', level: 'deep' })
  assert.deepEqual(preview.context.map((item) => item.id), ['workspace'])
  // With no list to ask, a command under a namespace is still kept in front...
  const enhanced = await worker.request('prompt.enhance', { prompt: '/speckit.plan fix auth', level: 'deep' })
  assert.deepEqual(enhanced.context.map((item) => item.id), ['workspace'])
  assert.equal(enhanced.enhanced, '/speckit.plan ok')
  // ...and a common word is a word of the request: the skill file that would say otherwise is not read.
  const word = await worker.request('prompt.enhance', { prompt: '/tdd fix auth', level: 'deep' })
  assert.deepEqual(word.context.map((item) => item.id), ['workspace'])
  assert.equal(word.enhanced, 'ok')
  await worker.deactivate()
})

test('personal skills stay off by default, load on demand only when turned on, and clear on Delete everything', async () => {
  const { mkdirSync } = await import('node:fs')
  const { clearPersonalCache } = await import('./context/ecosystem.ts')
  const fakeHome = tempDir('privacy-home-')
  const root = tempDir('privacy-repo-')
  mkdirSync(join(fakeHome, '.agents', 'skills', 'rust-opt'), { recursive: true })
  writeFileSync(join(fakeHome, '.agents', 'skills', 'rust-opt', 'SKILL.md'), '---\nname: rust-opt\ndescription: Tune Rust allocations\n---\nSECRET_HOME_BODY')
  writeFileSync(join(root, 'README.md'), '# Demo')

  const prevHome = main.PERSONAL_HOME.dir
  main.PERSONAL_HOME.dir = fakeHome
  clearPersonalCache()
  const bodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    bodies.push(String(init?.body ?? ''))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }) as typeof fetch

  try {
    const worker = await mountWorker(main, { host: hostWith({ allowGit: false }, root) })
    // Off by default: home skills are never read in project.capabilities, preview or enhance.
    const offCaps = await worker.request('project.capabilities', {})
    assert.equal(offCaps.personalEnabled, false)
    assert.deepEqual(offCaps.items, [])
    await worker.request('prompt.enhance', { prompt: '/rust-opt speed up parser', level: 'standard' })
    assert.ok(!bodies.at(-1)?.includes('SECRET_HOME_BODY'))

    // Turn on via explicit user confirmation: now listed in picker, never dumped unless invoked!
    const enabled = await worker.request('personalSkills.set', { enabled: true })
    assert.equal(enabled.enabled, true)
    const onCaps = await worker.request('project.capabilities', {})
    assert.equal(onCaps.personalEnabled, true)
    assert.deepEqual(onCaps.items.map((c) => `${c.trigger}:${c.scope}`), ['/rust-opt:personal'])

    // Ordinary prompt does NOT load personal skill body or bloat context with 100+ personal skills.
    await worker.request('prompt.enhance', { prompt: 'add a readme section', level: 'standard' })
    assert.ok(!bodies.at(-1)?.includes('SECRET_HOME_BODY'))
    assert.ok(!bodies.at(-1)?.includes('rust-opt'))

    // Invoking `/rust-opt` loads ONLY that skill's body on demand, and preserves `/rust-opt`.
    const invoked = await worker.request('prompt.enhance', { prompt: '/rust-opt speed up parser', level: 'standard' })
    assert.equal(invoked.enhanced, '/rust-opt ok')
    assert.match(bodies.at(-1) ?? '', /SECRET_HOME_BODY/)
    assert.ok(invoked.context.some((item) => item.id === 'skill:~/.agents/skills/rust-opt/SKILL.md'))

    // Unticking the invoked personal skill skips reading it.
    const unticked = await worker.request('context.preview', {
      prompt: '/rust-opt speed up parser',
      level: 'standard',
      exclude: ['skill:~/.agents/skills/rust-opt/SKILL.md']
    })
    assert.ok(!unticked.context.some((item) => item.id === 'skill:~/.agents/skills/rust-opt/SKILL.md'))

    // Delete everything turns personal skills back off.
    await worker.request('data.clear', { what: 'all' })
    const afterClear = await worker.request('project.capabilities', {})
    assert.equal(afterClear.personalEnabled, false)
    assert.deepEqual(afterClear.items, [])
    await worker.deactivate()
  } finally {
    main.PERSONAL_HOME.dir = prevHome
    clearPersonalCache()
  }
})

test('sending off: the worker refuses to type into terminals', async () => {
  const host = hostWith({ allowTerminalSend: false })
  const worker = await mountWorker(main, { host })
  await assert.rejects(worker.request('prompt.send', { terminalId: 't1', text: 'hi' }), /off in Settings/)
  assert.equal(host.callsOf('terminal.sendText').length, 0)
  await worker.deactivate()
})

test('history off: nothing is saved', async () => {
  stubFetch()
  const host = hostWith({ saveHistory: false })
  const worker = await mountWorker(main, { host })
  await worker.request('prompt.enhance', { prompt: 'do it', level: 'off' })
  assert.equal(host.data().storage.history, undefined)
  await worker.deactivate()
})

test('environment keys off: a model without a saved key is not used', async () => {
  const previous = process.env.GROQ_API_KEY
  process.env.GROQ_API_KEY = 'from-env'
  try {
    const host = mockHost({ settings: { allowEnvKeys: false }, results: { 'workspace.readContext': null } })
    const worker = await mountWorker(main, { host })
    const view = await worker.request('models.get')
    assert.equal(view.fromEnv, false)
    assert.equal(view.profiles.length, 0)
    await worker.deactivate()
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY
    else process.env.GROQ_API_KEY = previous
  }
})

test('online lists off: no request to the provider', async () => {
  let calls = 0
  globalThis.fetch = (async () => {
    calls++
    return new Response('{}', { status: 200 })
  }) as typeof fetch
  const worker = await mountWorker(main, { host: hostWith({ allowOnlineModelLists: false }) })
  const catalog = await worker.request('models.catalog', { preset: 'openai', profileId: 'oa' })
  assert.equal(calls, 0)
  assert.match(catalog.error ?? '', /off in Settings/)
  await worker.deactivate()
})

test('data summary and delete everything', async () => {
  stubFetch()
  const host = hostWith({})
  const worker = await mountWorker(main, { host })
  await worker.request('prompt.enhance', { prompt: 'do it', level: 'off' })
  assert.deepEqual(await worker.request('data.summary'), { history: 1, profiles: 1, keys: 1, catalogs: 0 })
  await worker.request('data.clear', { what: 'all' })
  assert.deepEqual(await worker.request('data.summary'), { history: 0, profiles: 0, keys: 0, catalogs: 0 })
  assert.equal(host.data().secrets['apiKey.oa'], undefined)
  await worker.deactivate()
})

test("a confirmation goes with its switch: turned off in Orca's Settings, or found off when the worker starts, the switch asks again", async () => {
  type Orca = Parameters<typeof main.default>[0]
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30))
  // Found off at the start, with a confirmation left from when it was on.
  const stale = mockHost({ settings: { allowOtherAgents: false, allowAgentActivity: true }, storage: { consents: { allowOtherAgents: true, allowAgentActivity: true } } })
  const first = await mountWorker(main, { host: stale })
  await settle()
  assert.deepEqual((await first.request('consents.get')).granted, ['allowAgentActivity'])
  assert.deepEqual(stale.data().storage.consents, { allowAgentActivity: true })
  await first.deactivate()

  // Turned off in Orca's Settings while no panel is open: the worker hears it.
  const host = mockHost({ settings: { allowTerminalRead: true, allowOtherAgents: true }, storage: { consents: { allowOtherAgents: true } } })
  let orca: Orca | null = null
  const worker = await mountWorker({ default: (api: Orca) => { orca = api; main.default(api) } }, { host })
  await settle()
  assert.deepEqual((await worker.request('consents.get')).granted, ['allowOtherAgents'])
  await orca!.settings.set('allowOtherAgents', false)
  await settle()
  assert.deepEqual(host.data().storage.consents, {})
  // On again there: not confirmed, so it stays off until the panel's dialog is answered.
  await orca!.settings.set('allowOtherAgents', true)
  await settle()
  assert.deepEqual((await worker.request('consents.get')).granted, [])
  // The panel's own order still holds: the confirmation first, the switch after it.
  assert.deepEqual((await worker.request('consent.set', { key: 'allowAgentLaunch', granted: true })).granted, ['allowAgentLaunch'])
  await orca!.settings.set('allowAgentLaunch', true)
  await settle()
  assert.deepEqual(host.data().storage.consents, { allowAgentLaunch: true })
  await worker.deactivate()
})

test('Preview context obeys the same Privacy switches as a run', async () => {
  const root = tempDir('privacy-preview-')
  writeFileSync(join(root, 'AGENTS.md'), 'secret rules')
  const filesOff = await mountWorker(main, { host: hostWith({ allowProjectFiles: false }, root) })
  const preview = await filesOff.request('context.preview', { prompt: 'do it', level: 'standard' })
  assert.deepEqual(preview.context.map((item) => item.id), ['workspace'])
  assert.ok(preview.notes.some((note) => note.code === 'note.project_files_off'))
  await filesOff.deactivate()

  const terminalOff = await mountWorker(main, {
    host: mockHost({
      settings: { allowTerminalRead: false, allowGit: false },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
        'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: null }], truncated: false },
        'agents.list': { agents: [] },
        'terminal.read': { lines: ['secret output'], truncated: false }
      }
    })
  })
  const max = await terminalOff.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1' })
  const ids = max.context.map((item) => item.id)
  assert.ok(!ids.includes('terminal'), ids.join(','))
  assert.ok(!ids.some((id) => id.startsWith('git:')), ids.join(','))
  await terminalOff.deactivate()
})

test('the picked terminal\'s output is masked for keys and passwords, in a preview and in a run alike', async () => {
  const root = tempDir('privacy-terminal-mask-')
  const bodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    bodies.push(String(init?.body ?? ''))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }) as typeof fetch
  const worker = await mountWorker(main, {
    host: mockHost({
      settings: { allowGit: false },
      storage: { models: { profiles: [profile] } },
      secrets: { 'apiKey.oa': 'k' },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
        'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: null }], truncated: false },
        'agents.list': { agents: [] },
        'terminal.read': { lines: ['$ export OPENAI_API_KEY=sk-live-0123456789abcdefghij', 'Error: login failed for token ghp_abcdefghijklmnopqrstuvwxyz0123', 'at src/login.ts:14'], truncated: false }
      }
    })
  })
  // What the list shows is what would be sent: the count is of the masked text.
  const preview = await worker.request('context.preview', { prompt: 'fix the login error', level: 'max', terminalId: 't1' })
  const shown = preview.context.find((item) => item.id === 'terminal')
  assert.equal(shown?.chars, ['$ export OPENAI_API_KEY=[redacted]', 'Error: login failed for token [redacted]', 'at src/login.ts:14'].join('\n').length)
  await worker.request('prompt.enhance', { prompt: 'fix the login error', level: 'max', terminalId: 't1' })
  const sent = bodies.at(-1) ?? ''
  // The line that helps stays; the key and the token do not leave the machine.
  assert.match(sent, /at src\/login\.ts:14/)
  assert.match(sent, /OPENAI_API_KEY=\[redacted\]/)
  assert.ok(!sent.includes('sk-live-0123456789abcdefghij') && !sent.includes('ghp_abcdefghijklmnopqrstuvwxyz0123'), 'a secret from the terminal reached the model')
  await worker.deactivate()
})

test('a key that sits in a source file is masked in the lines a run sends; the code around it stays', async () => {
  const root = tempDir('privacy-code-mask-')
  // Fake values, put together here so that none of them sits in the source as one string.
  const stripe = ['sk', 'live', 'abcdefghijklmnop1234'].join('_')
  const secret = ['hunter2', 'very', 'secret', '99'].join('-')
  writeFileSync(
    join(root, 'payment-client.ts'),
    [
      'export function paymentClient(token: string) {',
      // Far to the right: a line is cut at 240 characters for the model, and the key lies across
      // that cut with its first 14 characters before it.
      `  const client = connect(${'defaults, '.repeat(20)}"${stripe}")`,
      `  const webhookSecret = '${secret}'`,
      '  return client.with(token)',
      '}'
    ].join('\n')
  )
  const bodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    bodies.push(String(init?.body ?? ''))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }) as typeof fetch
  const worker = await mountWorker(main, { host: hostWith({ allowGit: false }, root) })
  await worker.request('prompt.enhance', { prompt: 'fix the payment client', level: 'deep' })
  const sent = bodies.at(-1) ?? ''
  // The file was read and its code is there...
  assert.match(sent, /payment-client\.ts/)
  assert.match(sent, /export function paymentClient\(token: string\)/)
  assert.match(sent, /return client\.with\(token\)/)
  // ...without the key (not even the part before the cut) and without the quoted secret.
  assert.ok(!sent.includes(stripe.slice(0, 10)), 'a key in a source file reached the model')
  assert.ok(!sent.includes(secret), 'a quoted secret in a source file reached the model')
  assert.match(sent, /webhookSecret = '\[redacted\]'/)
  await worker.deactivate()
})

/** Everything a request tells the model, as plain text: its messages one after another. */
function textIn(body: string | undefined): string {
  const messages = (JSON.parse(body ?? '{}') as { messages?: { content: unknown }[] }).messages ?? []
  return messages.map((message) => (typeof message.content === 'string' ? message.content : JSON.stringify(message.content))).join('\n')
}

/** A fake key in a format only a credential has, put together here so that it sits nowhere in the source as one string. */
const fakeKey = (tail: string) => ['sk', 'live', `${tail}0123456789abcdefghij`.slice(0, 20)].join('_')

/** What a Deep run tells the model about a project with these files (no git), on this branch. */
async function sentAbout(prefix: string, files: Record<string, string>, prompt: string, branch = 'main', settings: Settings = {}): Promise<string> {
  const root = tempDir(prefix)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  const bodies = capture()
  const worker = await mountWorker(main, {
    host: mockHost({
      settings: { allowGit: false, ...settings },
      storage: { models: { profiles: [profile] } },
      secrets: { 'apiKey.oa': 'k' },
      results: {
        'workspace.readContext': { branch, displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch, hostId: null }], truncated: false },
        'agents.list': { agents: [] }
      }
    })
  })
  await worker.request('prompt.enhance', { prompt, level: 'deep' })
  await worker.deactivate()
  return textIn(bodies.at(-1))
}

test('a key in a rule file is masked in what a run sends; the rules around it stay', async () => {
  const key = fakeKey('rulefile')
  const sent = await sentAbout('privacy-rules-mask-', { 'AGENTS.md': `# Rules\nUse pnpm.\nThe deploy script signs in with ${key} for now.\nRun the tests before a commit.\n` }, 'fix the checkout')
  assert.ok(sent.includes('The deploy script signs in with [redacted] for now.\nRun the tests before a commit.'), 'AGENTS.md is not in the request, or not masked')
  assert.ok(!sent.includes(key.slice(0, 12)), 'a key in a rule file reached the model')
})

/** The project context of the request a run sent the model (the body the stub kept), as the run wrote it. */
function contextSent(body: string | undefined): string {
  const messages = (JSON.parse(body ?? '{}') as { messages?: { role?: string; content: unknown }[] }).messages ?? []
  const user = messages
    .filter((message) => message.role === 'user')
    .map((message) => (typeof message.content === 'string' ? message.content : JSON.stringify(message.content)))
    .join('\n')
  return /<project_context>[\s\S]*<\/project_context>/.exec(user)?.[0] ?? ''
}

test('"Copy what will be sent" is the context a run sends the model, as the run writes it: masked, cut, only the ticked items, the attached texts in, nothing a switch keeps out', async () => {
  const root = tempDir('privacy-copy-sent-')
  const key = fakeKey('copysent')
  writeFileSync(join(root, 'AGENTS.md'), `# Rules\nUse pnpm.\nThe deploy script signs in with ${key} for now.\n${'Keep the checkout page fast on phones. '.repeat(200)}\n`)
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'shop', scripts: { test: 'vitest' } }))
  const bodies = capture()
  const hostOf = (settings: Settings = {}) =>
    mockHost({
      settings: { allowGit: false, ...settings },
      storage: { models: { profiles: [profile] } },
      secrets: { 'apiKey.oa': 'k' },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: null }], truncated: false },
        'agents.list': { agents: [] }
      }
    })
  const worker = await mountWorker(main, { host: hostOf() })
  const logKey = fakeKey('attachedlog')
  const log = await worker.request('attachments.put', { id: 'att-copy-sent', name: 'console.log', index: 0, total: 1, data: Buffer.from(`TypeError in checkout\nexport STRIPE_KEY=${logKey}\n`).toString('base64') })
  assert.ok('path' in log)
  const ask = { prompt: 'fix the checkout page', level: 'standard', exclude: ['tree'], files: [log.path] }
  const run = await worker.request('prompt.enhance', ask)
  const sent = contextSent(bodies.at(-1))
  const copy = await worker.request('context.preview', { ...ask, text: true })
  // Character for character what the run sent, and the list that comes with it is the run's.
  assert.ok(sent.includes('<item kind="rules"'), sent.slice(0, 300))
  assert.equal(copy.text, sent)
  assert.deepEqual(copy.context.map((item) => item.id), run.context.map((item) => item.id))
  // Masked (the project's file and the attached log), cut, and without the unticked tree.
  const text = copy.text ?? ''
  assert.ok(text.includes('signs in with [redacted] for now') && !text.includes(key.slice(0, 12)), 'a key of the project is in the copy')
  assert.ok(text.includes('TypeError in checkout') && !text.includes(logKey.slice(0, 12)), 'the attached log is not in the copy, or not masked')
  assert.ok(text.includes('…(truncated)'), 'the rule file is not cut as a run cuts it')
  assert.ok(!text.includes('kind="tree"'))
  // An unticked attachment's text is left out; the plain Preview carries no text at all.
  const without = await worker.request('context.preview', { ...ask, exclude: ['tree', attachmentItemId(log.path)], text: true })
  assert.ok(!(without.text ?? '').includes('TypeError in checkout'))
  assert.equal((await worker.request('context.preview', ask)).text, undefined)
  await worker.deactivate()
  // With "Read project files" off nothing of the project is in it, as nothing of it is in a run;
  // with nothing at all to send the worker says so, and nothing is copied.
  const off = await mountWorker(main, { host: hostOf({ allowProjectFiles: false }) })
  const offText = (await off.request('context.preview', { prompt: 'fix the checkout page', level: 'standard', text: true })).text ?? ''
  assert.ok(offText.includes('<item kind="workspace"') && !offText.includes('Use pnpm') && !offText.includes('vitest'), offText)
  await assert.rejects(off.request('context.preview', { prompt: 'fix the checkout page', level: 'off', text: true }), /Nothing to send/)
  await off.deactivate()
})

test('a key in a modular rule is masked in what a run sends, in a rule for every file and in one for some paths', async () => {
  const always = fakeKey('everyfile')
  const scoped = fakeKey('somepaths')
  const sent = await sentAbout(
    'privacy-modular-mask-',
    {
      '.claude/rules/common/style.md': `Keep functions small.\nThe linter signs in with ${always} for now.\n`,
      '.claude/rules/ts.md': `---\npaths: ["src/**/*.ts"]\n---\nUse strict TypeScript types.\nThe type server signs in with ${scoped} for now.\n`,
      'src/checkout.ts': 'export function retryCheckout() { return true }\n'
    },
    'fix the checkout'
  )
  assert.ok(sent.includes('Keep functions small.\nThe linter signs in with [redacted] for now.'), 'the rule for every file is not in the request, or not masked')
  assert.ok(sent.includes('Use strict TypeScript types.\nThe type server signs in with [redacted] for now.'), 'the rule for src/**/*.ts is not in the request, or not masked')
  assert.ok(!sent.includes(always.slice(0, 12)) && !sent.includes(scoped.slice(0, 12)), 'a key in a modular rule reached the model')
})

test('a key in the README is masked in what a run sends', async () => {
  const key = fakeKey('readme')
  const sent = await sentAbout('privacy-readme-mask-', { 'README.md': `# Shop\n\nThe checkout service. Staging signs in with ${key} for now.\n\n## Setup\n\nRun npm install.\n` }, 'fix the checkout')
  assert.ok(sent.includes('The checkout service. Staging signs in with [redacted] for now.'), 'the README is not in the request, or not masked')
  assert.ok(!sent.includes(key.slice(0, 12)), 'a key in the README reached the model')
})

test("a key in the spec of the branch is masked in what a run sends", async () => {
  const key = fakeKey('branchspec')
  const sent = await sentAbout(
    'privacy-spec-mask-',
    { 'specs/003-checkout/spec.md': `# Checkout spec\nUsers can retry failed card payments once.\nThe sandbox signs in with ${key} for now.\n` },
    'fix the checkout',
    '003-checkout'
  )
  assert.ok(sent.includes('Users can retry failed card payments once.\nThe sandbox signs in with [redacted] for now.'), 'the spec of the branch is not in the request, or not masked')
  assert.ok(!sent.includes(key.slice(0, 12)), "a key in the branch's spec reached the model")
})

test('a key in the body of the command a prompt begins with is masked in what a run sends', async () => {
  const key = fakeKey('skillbody')
  const sent = await sentAbout(
    'privacy-skill-mask-',
    { '.claude/commands/tdd.md': `---\ndescription: Run red-green-refactor TDD\n---\nWrite a failing test first, then implement.\nThe test database signs in with ${key} for now.\n` },
    '/tdd fix the checkout'
  )
  assert.ok(sent.includes('Write a failing test first, then implement.\nThe test database signs in with [redacted] for now.'), 'the body of /tdd is not in the request, or not masked')
  assert.ok(!sent.includes(key.slice(0, 12)), 'a key in the body of an invoked command reached the model')
})

test('a password without quotes in a configuration file, a shell script or a Dockerfile is masked in the lines a run quotes, also in a file that is always included; program code keeps reading as code', async () => {
  // Crafted values, one for each file, so that a leak names its file.
  const plain = (file: string) => ['plain', file, 'pw', '2026'].join('-')
  const sent = await sentAbout(
    'privacy-config-mask-',
    {
      'deploy/docker-compose.yml': 'services:\n  db:\n    environment:\n      POSTGRES_PASSWORD: ' + plain('compose') + '\n',
      'deploy/application.properties': 'spring.datasource.url=jdbc:postgresql://db/shop\nspring.datasource.password=' + plain('properties') + '\n',
      'deploy/release.sh': '#!/bin/sh\nexport API_TOKEN=' + plain('script') + '\n./publish\n',
      'deploy/Dockerfile': 'FROM node:22\nENV SECRET_KEY=' + plain('dockerfile') + '\n',
      'deploy/config.ini': '[api]\napi_key = ' + plain('ini') + '\n',
      'deploy/client.ts': 'export function deployClient(token: string) {\n  const password = readPassword()\n  return connect(token, password)\n}\n',
      'ops/compose.yaml': 'services:\n  cache:\n    environment:\n      REDIS_PASSWORD: ' + plain('always') + '\n'
    },
    'fix the deploy',
    'main',
    { extraContextFiles: 'ops/compose.yaml' }
  )
  // Each file was quoted: the name that says what the value is stays, the value is gone...
  for (const line of ['POSTGRES_PASSWORD: [redacted]', 'spring.datasource.password=[redacted]', 'export API_TOKEN=[redacted]', 'ENV SECRET_KEY=[redacted]', 'api_key = [redacted]', 'REDIS_PASSWORD: [redacted]']) {
    assert.ok(sent.includes(line), line)
  }
  assert.deepEqual(['compose', 'properties', 'script', 'dockerfile', 'ini', 'always'].filter((file) => sent.includes(plain(file))), [], 'sent as it is')
  // ...and what is no secret stays as it is, in a configuration file and in program code.
  assert.ok(sent.includes('spring.datasource.url=jdbc:postgresql://db/shop') && sent.includes('./publish'), 'a configuration file lost a line that held no secret')
  assert.ok(sent.includes('const password = readPassword()') && sent.includes('return connect(token, password)'), 'program code was masked by its names')
})

test('the diff is masked file by file: a changed line of a configuration file loses a value without quotes, a changed line of program code stays', async () => {
  const plain = ['plain', 'diff', 'pw', '2026'].join('-')
  const root = gitRepo('privacy-diff-config-')
  mkdirSync(join(root, 'deploy'))
  writeFileSync(join(root, 'deploy', 'docker-compose.yml'), 'services:\n  db:\n    environment:\n      POSTGRES_PASSWORD: ' + plain + '\n')
  writeFileSync(join(root, 'src', 'login.ts'), 'export function login() {\n  const password = readPassword()\n}\n')
  // A new file is in the diff once git knows of it.
  execFileSync('git', ['add', 'deploy/docker-compose.yml'], { cwd: root, stdio: 'ignore' })
  const bodies = capture()
  const worker = await mountWorker(main, { host: hostOfProject({}, root) })
  await worker.request('prompt.enhance', { prompt: 'tidy the notes', level: 'deep' })
  await worker.deactivate()
  const sent = textIn(bodies.at(-1))
  const diff = sent.slice(sent.indexOf('diff --git '))
  assert.ok(diff.includes('+      POSTGRES_PASSWORD: [redacted]'), diff.slice(0, 1200))
  assert.ok(!sent.includes(plain), 'a password without quotes in a changed configuration file reached the model')
  assert.ok(diff.includes('+  const password = readPassword()'), 'a changed line of program code was masked by its names')
})

test('a diff longer than its limit is masked before it is cut: a key that lies across the cut does not reach the model, not even its first part', async () => {
  const root = tempDir('privacy-diff-mask-')
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: 'ignore' })
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'src', 'notes.ts'), 'export const notes = 0\n')
  git('init', '-q')
  git('add', '-A')
  git('commit', '-q', '-m', 'first')
  // The change: 120 added lines of 80 characters, about 10,000 characters of diff where a Deep run
  // takes 5,000. `first` is the length of the first added line, `texts` what some lines hold.
  const change = (first: number, texts: Record<number, string> = {}) => {
    const lines = Array.from({ length: 120 }, (_, n) => `// ${String(n).padStart(3, '0')} ${texts[n] ?? ''}`.padEnd(n === 0 ? first : 80, 'x'))
    writeFileSync(join(root, 'src', 'notes.ts'), ['export const notes = 0', ...lines].join('\n') + '\n')
  }
  const bodies = capture()
  const worker = await mountWorker(main, { host: hostOfProject({}, root) })
  const diffSent = async () => {
    await worker.request('prompt.enhance', { prompt: 'tidy the notes', level: 'deep' })
    const sent = textIn(bodies.at(-1))
    return sent.slice(sent.indexOf('diff --git a/src/notes.ts'))
  }
  // Where the cut falls while there is nothing to mask: in which added line, and how far into it.
  // An added line is "+", its 80 characters and a line break.
  change(80)
  const plain = await diffSent()
  const firstAdded = plain.indexOf('\n+// 000 ') + 1
  assert.ok(firstAdded > 0 && plain.includes('…(diff truncated)'), 'the diff is not in the request, or was not cut')
  const row = Math.floor((5000 - firstAdded) / 82)
  const column = (5000 - firstAdded) % 82
  // The first line is made as much longer or shorter as brings the cut to column 50 of that line,
  // and a key of 28 characters begins there at column 36: its first 14 characters lie before the
  // cut, too few to be known as a key by themselves.
  const key = fakeKey('acrossthecut')
  change(80 + column - 50, { [row]: `${'x'.repeat(27)} ${key} ` })
  const masked = await diffSent()
  await worker.deactivate()
  // The key was masked whole, and the cut came after it: 5,000 characters end three after the mask.
  assert.ok(masked.includes('[redacted] xxx\n…(diff truncated)'), masked.slice(4900, 5100))
  assert.ok(!textIn(bodies.at(-1)).includes(key.slice(0, 12)), 'the first part of a key at the cut of a long diff reached the model')
})

test("auto-enhance (AI) sends cached project context only while project files are on, and only for the terminal's own project", async () => {
  const root = tempDir('privacy-hook-')
  mkdirSync(join(root, '.claude', 'commands'), { recursive: true })
  writeFileSync(join(root, 'AGENTS.md'), 'Use pnpm, secret rules.')
  writeFileSync(join(root, '.claude', 'commands', 'shipit.md'), '---\ndescription: secret command description\n---\nSteps.')
  const bodies = capture('rewritten')
  // Warm the cache with project files allowed.
  const warm = await mountWorker(main, { host: hostOfProject({ allowGit: false }, root) })
  await warm.request('prompt.enhance', { prompt: 'warm up', level: 'standard' })
  await warm.deactivate()
  assert.notEqual(cachedStatic(root), null)

  const fire = async (settings: Settings, host: typeof hostWith = hostOfProject, prompt = '/shipit write the release notes') => {
    const sentBefore = bodies.length
    const hook = await mountWorker(main, { host: host({ autoEnhanceMode: 'ai', allowGit: false, ...settings }, root) })
    const decision = await hook.hooks.fire('agent.prompt.before', hookPrompt(prompt))
    await hook.deactivate()
    if (bodies.length === sentBefore) return { asked: false, typed: decision.kind === 'continue' ? decision.event.prompt : decision.kind }
    assert.equal(bodies.length, sentBefore + 1)
    const body = bodies.at(-1) ?? ''
    return { rules: body.includes('secret rules'), commands: body.includes('secret command description'), typed: decision.kind === 'continue' ? decision.event.prompt : decision.kind }
  }
  // The terminal is one of the focused project's: its rules and its list of commands go with the
  // prompt, and the command the prompt begins with is typed back in front of the rewritten text.
  assert.deepEqual(await fire({}), { rules: true, commands: true, typed: '/shipit rewritten' })
  // Project files off, or "add project context" off: nothing of the project is sent, and its list
  // of commands is not asked either, though the cache holds it. `/shipit` is then not known to be
  // a command, and the prompt goes out as it came, with no model asked.
  for (const settings of [{ allowProjectFiles: false }, { autoEnhanceContext: false }] as Settings[]) {
    assert.deepEqual(await fire(settings, hostOfProject, 'write the release notes'), { rules: false, commands: false, typed: 'rewritten' }, JSON.stringify(settings))
    assert.deepEqual(await fire(settings), { asked: false, typed: '/shipit write the release notes' }, JSON.stringify(settings))
  }
  // A terminal that is not one of the focused project's: the hook cannot say whose it is, and uses nothing of it.
  assert.deepEqual(await fire({}, hostWith, 'write the release notes'), { rules: false, commands: false, typed: 'rewritten' })
  assert.deepEqual(await fire({}, hostWith), { asked: false, typed: '/shipit write the release notes' })
})

/** The request a model was asked to rewrite: the text between the request tags of its user message. */
function requestIn(body: string | undefined): string {
  const user = (JSON.parse(body ?? '{}') as { messages?: { role: string; content: unknown }[] }).messages?.find((message) => message.role === 'user')?.content
  return /<request>\n([\s\S]*?)\n<\/request>/.exec(typeof user === 'string' ? user : JSON.stringify(user ?? ''))?.[1] ?? ''
}

/** A project with a rule file and one command of its own, `/shipit`. */
function projectWithCommand(prefix: string): string {
  const root = tempDir(prefix)
  mkdirSync(join(root, '.claude', 'commands'), { recursive: true })
  writeFileSync(join(root, 'AGENTS.md'), 'Use pnpm, secret rules.')
  writeFileSync(join(root, '.claude', 'commands', 'shipit.md'), '---\ndescription: secret command description\n---\nSteps.')
  return root
}

test("a command of the project stays in front of a run's result at every context level, as the panel's list says; with project files off that list is not read", async () => {
  const bodies = capture('rewritten')
  const prompt = '/shipit write the release notes'
  // Off and Basic send nothing of the project, yet the panel lists its commands at every level and
  // shows the one a prompt begins with as kept: the run goes by the same list.
  const root = projectWithCommand('privacy-command-')
  const worker = await mountWorker(main, { host: hostWith({ allowGit: false }, root) })
  for (const level of ['off', 'basic', 'standard']) {
    const answer = await worker.request('prompt.enhance', { prompt, level })
    assert.equal(answer.enhanced, '/shipit rewritten', level)
    assert.equal(requestIn(bodies.at(-1)), 'write the release notes', level)
    assert.equal(/secret rules|secret command description/.test(bodies.at(-1) ?? ''), level === 'standard', level)
  }
  const listed = await worker.request('project.capabilities', {})
  assert.deepEqual(listed.items.map((entry: { trigger: string }) => entry.trigger), ['/shipit'])
  // A first word that is no command of the project is a word like any other, at every level.
  const route = await worker.request('prompt.enhance', { prompt: '/login is broken on phones', level: 'off' })
  assert.equal(route.enhanced, 'rewritten')
  assert.equal(requestIn(bodies.at(-1)), '/login is broken on phones')
  await worker.deactivate()

  // "Read project files" off: the panel lists no command of the project, and a run reads none.
  const unread = projectWithCommand('privacy-command-off-')
  const off = await mountWorker(main, { host: hostWith({ allowGit: false, allowProjectFiles: false }, unread) })
  assert.deepEqual((await off.request('project.capabilities', {})).items, [])
  for (const level of ['off', 'basic', 'standard']) {
    const answer = await off.request('prompt.enhance', { prompt, level })
    assert.equal(answer.enhanced, 'rewritten', level)
    assert.equal(requestIn(bodies.at(-1)), prompt, level)
  }
  assert.equal(cachedStatic(unread), null)
  await off.deactivate()
})

test("a first word the project's list does not have is no command where that list was read; where it was not (project files off, a remote workspace) only a name under a namespace is one; a command picked in the panel is kept either way", async () => {
  const bodies = capture('rewritten')
  type Mounted = Awaited<ReturnType<typeof mountWorker>>
  /** What a run made of a prompt: its answer, the request the model was given, and whether the model was told of a command. */
  const run = async (worker: Mounted, input: { prompt: string; level: string; picked?: string }) => {
    const answer = await worker.request('prompt.enhance', input)
    const body = bodies.at(-1) ?? ''
    return [answer.enhanced, requestIn(body), /invokes the agent command or skill/.test(body)]
  }
  const whole = (prompt: string) => ['rewritten', prompt, false]
  const kept = (prompt: string) => [`${prompt.split(' ')[0]} rewritten`, prompt.slice(prompt.indexOf(' ') + 1), true]
  const route = '/tasks returns 500 when the list is empty'

  // The project lists one command, `/shipit`, and its list is read at every level.
  const worker = await mountWorker(main, { host: hostWith({ allowGit: false }, projectWithCommand('privacy-lead-')) })
  for (const level of ['off', 'standard']) {
    for (const prompt of [route, '/review page crashes on phones', '/tdd fix the login', '/speckit.plan add an export', '$scope is undefined after login']) {
      assert.deepEqual(await run(worker, { prompt, level }), whole(prompt), `${level}: ${prompt}`)
    }
    assert.deepEqual(await run(worker, { prompt: '/shipit write the release notes', level }), kept('/shipit write the release notes'), level)
    // Picked from the "/" menu or the Skills list, which offer starters to a project with none of its own.
    assert.deepEqual(await run(worker, { prompt: '/tdd fix the login', level, picked: '/tdd' }), kept('/tdd fix the login'), level)
    // A pick counts for the word that was picked, not for another first word, and only in the shape of a command.
    assert.deepEqual(await run(worker, { prompt: route, level, picked: '/tdd' }), whole(route), level)
    assert.deepEqual(await run(worker, { prompt: route, level, picked: '/tasks returns' }), whole(route), level)
  }
  await worker.deactivate()

  // No list: "Read project files" is off, or the workspace is on another machine.
  const elsewhere = mockHost({
    settings: { allowGit: false },
    storage: { models: { profiles: [profile] } },
    secrets: { 'apiKey.oa': 'k' },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] },
      'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path: '/srv/demo', branch: 'main', hostId: 'ssh-build' }], truncated: false },
      'agents.list': { agents: [] }
    }
  })
  const unread = { 'project files off': hostWith({ allowGit: false, allowProjectFiles: false }, projectWithCommand('privacy-lead-off-')), 'a remote workspace': elsewhere }
  for (const [where, host] of Object.entries(unread)) {
    const blind = await mountWorker(main, { host })
    assert.equal((await blind.request('project.capabilities', {})).known, false, where)
    for (const level of ['off', 'standard']) {
      for (const prompt of ['/speckit.plan add an export', '/opsx:apply add-login']) assert.deepEqual(await run(blind, { prompt, level }), kept(prompt), `${where}, ${level}: ${prompt}`)
      for (const prompt of [route, '/tdd fix the login', '/shipit write the release notes', '$brainstorming redesign onboarding', '/speckit.md is out of date']) {
        assert.deepEqual(await run(blind, { prompt, level }), whole(prompt), `${where}, ${level}: ${prompt}`)
      }
      assert.deepEqual(await run(blind, { prompt: '/tdd fix the login', level, picked: '/tdd' }), kept('/tdd fix the login'), `${where}, ${level}`)
    }
    await blind.deactivate()
  }
})

test("auto-enhance (AI) goes by the project's list too: a command it has stays in front; a first word that only has a command's shape goes out as it came, because nobody reads the rewrite before the agent gets it", async () => {
  const root = projectWithCommand('privacy-hook-lead-')
  const bodies = capture('rewritten')
  const warm = await mountWorker(main, { host: hostOfProject({ allowGit: false }, root) })
  await warm.request('prompt.enhance', { prompt: 'warm up', level: 'standard' })
  await warm.deactivate()
  assert.notEqual(cachedStatic(root), null)
  const fire = async (prompt: string, settings: Settings = {}) => {
    const sentBefore = bodies.length
    const hook = await mountWorker(main, { host: hostOfProject({ autoEnhanceMode: 'ai', allowGit: false, ...settings }, root) })
    const decision = await hook.hooks.fire('agent.prompt.before', hookPrompt(prompt))
    const last = await hook.request('hook.last')
    await hook.deactivate()
    return { typed: decision.kind === 'continue' ? decision.event.prompt : decision.kind, asked: bodies.length > sentBefore ? requestIn(bodies.at(-1)) : null, reason: last?.reason?.code ?? null }
  }
  // The list was read (it is what the panel's run left): what it has is a command, kept in front.
  assert.deepEqual(await fire('/shipit write the release notes'), { typed: '/shipit rewritten', asked: 'write the release notes', reason: null })
  // A first word the list does not have may still be a command: the person's own (`/graphify`), the
  // agent's built-in one (`/review`), a namespace's. Rewritten as a sentence it would be lost, so
  // the prompt goes out as it came, no model is asked, and the Settings section says why. A route
  // or a variable goes as typed too.
  for (const prompt of ['/tasks returns 500 when the list is empty', '/tdd fix the login', '/review the login page', '/speckit.plan add an export', '$scope is undefined after login']) {
    assert.deepEqual(await fire(prompt), { typed: prompt, asked: null, reason: 'hook.may_be_command' }, prompt)
  }
  // A request that begins otherwise is rewritten.
  assert.deepEqual(await fire('the tasks route returns 500 when the list is empty'), { typed: 'rewritten', asked: 'the tasks route returns 500 when the list is empty', reason: null })
  // No list is asked ("Read project files" off, "add project context" off): a namespace still tells a command.
  for (const settings of [{ allowProjectFiles: false }, { autoEnhanceContext: false }] as Settings[]) {
    assert.deepEqual(await fire('/speckit.plan add an export', settings), { typed: '/speckit.plan rewritten', asked: 'add an export', reason: null }, JSON.stringify(settings))
    for (const prompt of ['/tasks returns 500 when the list is empty', '/tdd fix the login', '$brainstorming redesign onboarding']) {
      assert.deepEqual(await fire(prompt, settings), { typed: prompt, asked: null, reason: 'hook.may_be_command' }, `${JSON.stringify(settings)}: ${prompt}`)
    }
  }
})

test('auto-enhance (AI) keeps a command of a project it has not read yet: the prompt waits for the read, or goes out as it came', async () => {
  const bodies = capture('rewritten')
  const fire = async (prompt: string) => {
    const root = projectWithCommand('privacy-hook-cold-')
    const hook = await mountWorker(main, { host: hostOfProject({ autoEnhanceMode: 'ai', allowGit: false }, root) })
    assert.equal(cachedStatic(root), null)
    const sentBefore = bodies.length
    const decision = await hook.hooks.fire('agent.prompt.before', hookPrompt(prompt))
    await hook.deactivate()
    await forgetTerminals()
    return { typed: decision.kind === 'continue' ? decision.event.prompt : decision.kind, asked: bodies.length > sentBefore ? requestIn(bodies.at(-1)) : null, read: cachedStatic(root) !== null }
  }
  // The project's own command. Read in time (a small project is), the command is known: it stays
  // in front and the rest is rewritten. Not read in time, nothing is rewritten at all.
  const command = await fire('/shipit write the release notes')
  if (command.asked === null) assert.deepEqual(command, { typed: '/shipit write the release notes', asked: null, read: false })
  else assert.deepEqual(command, { typed: '/shipit rewritten', asked: 'write the release notes', read: true })
  // A first word that only looks like a command and that the list does not have: it may be a
  // personal or built-in command, so the prompt goes out as it came, read in time or not.
  const route = await fire('/login is broken on phones')
  assert.deepEqual({ typed: route.typed, asked: route.asked }, { typed: '/login is broken on phones', asked: null })
})

test('a project that comes into focus is read ahead only while project files are on', async () => {
  const focus = { context: { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] } }
  const until = async (done: () => boolean, ms: number) => {
    for (let waited = 0; waited < ms && !done(); waited += 25) await settle(25)
    return done()
  }
  const focusOn = async (settings: Settings) => {
    const root = tempDir('privacy-focus-').replace(/\\/g, '/')
    writeFileSync(join(root, 'AGENTS.md'), 'Use pnpm.')
    const host = hostOfProject({ allowGit: false, autoEnhanceMode: 'ai', ...settings }, root)
    const worker = await mountWorker(main, { host })
    await settle()
    const asked = host.callsOf('workspace.list').length
    await worker.emit('workspace.changed', focus)
    return { root, worker, looked: () => host.callsOf('workspace.list').length > asked }
  }
  // On (the default): the worker waits a moment (1.5 s), then reads the project, so that the next prompt has it.
  const on = await focusOn({})
  assert.ok(await until(() => cachedStatic(on.root) !== null, 15_000), 'the project in focus was not read')
  await on.worker.deactivate()
  // Off: it still asks Orca which project is in focus, and reads nothing of it.
  const off = await focusOn({ allowProjectFiles: false })
  assert.ok(await until(off.looked, 15_000), 'the worker never looked at the new focus')
  assert.equal(await until(() => cachedStatic(off.root) !== null, 1000), false)
  await off.worker.deactivate()
})

test('auto-enhance reads a project that is not in focus only while project files are on, and then for the next prompt', async () => {
  const focusedRoot = tempDir('privacy-hook-focus-')
  const otherRoot = tempDir('privacy-hook-other-')
  writeFileSync(join(otherRoot, 'AGENTS.md'), 'Other project: always use bun.')
  const bodies: string[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(String(init?.body))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'rewritten' } }] }), { status: 200 })
  }) as typeof fetch
  const listed = (path: string) => path.replace(/\\/g, '/')
  const twoProjects = (settings: Record<string, boolean | string>) =>
    mockHost({
      settings: { autoEnhanceMode: 'ai', allowGit: false, ...settings },
      storage: { models: { profiles: [profile] } },
      secrets: { 'apiKey.oa': 'k' },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'here', terminals: [{ id: 't-here', title: 'Claude' }] },
        'workspace.list': {
          workspaces: [
            { id: 'w-here', kind: 'folder', name: 'here', path: listed(focusedRoot), branch: 'main', hostId: 'local' },
            { id: 'w-other', kind: 'folder', name: 'other', path: listed(otherRoot), branch: 'main', hostId: 'local' }
          ],
          truncated: false
        },
        'agents.list': { agents: [] },
        'statusBar.update': { ok: true }
      }
    })
  const event = { agent: 'claude', terminalId: 't-other', prompt: 'add a health check endpoint', inputKind: 'orchestration' as const }
  const settled = () => new Promise((resolve) => setTimeout(resolve, 300))

  // Project files off: the other project is not read, now or for later.
  const off = await mountWorker(main, { host: twoProjects({ allowProjectFiles: false }) })
  await off.emit('agent.status.changed', { workspaceId: 'w-other', paneKey: 'p', terminalId: 't-other', state: 'working', receivedAt: Date.now() })
  await off.hooks.fire('agent.prompt.before', event)
  await settled()
  assert.equal(cachedStatic(listed(otherRoot)), null)
  assert.ok(!bodies.at(-1)?.includes('always use bun'))
  await off.deactivate()
  await forgetTerminals()

  // On: this prompt has 2 s and goes with the project's name alone; the project is read for the next one.
  const on = await mountWorker(main, { host: twoProjects({}) })
  await on.emit('agent.status.changed', { workspaceId: 'w-other', paneKey: 'p', terminalId: 't-other', state: 'working', receivedAt: Date.now() })
  await on.hooks.fire('agent.prompt.before', event)
  assert.ok(!bodies.at(-1)?.includes('always use bun'))
  // The read goes on behind the prompt: wait for it, however long this machine takes.
  for (let i = 0; i < 200 && cachedStatic(listed(otherRoot)) === null; i++) await new Promise((resolve) => setTimeout(resolve, 50))
  assert.notEqual(cachedStatic(listed(otherRoot)), null)
  await on.hooks.fire('agent.prompt.before', event)
  assert.match(bodies.at(-1) ?? '', /Other project: always use bun\./)
  await on.deactivate()
  await forgetTerminals()
})

test('"Run git" off in a real git repository: no status, log or diff in Preview, in a run or by auto-enhance (on: all three)', async () => {
  const bodies = capture('rewritten')
  // On (the default): the three git items are there, so the checks below mean something.
  const onRoot = gitRepo('privacy-git-on-')
  const on = await mountWorker(main, { host: hostOfProject({}, onRoot) })
  const onIds = (await on.request('context.preview', { prompt: 'fix the login', level: 'deep' })).context.map((item) => item.id)
  await on.request('prompt.enhance', { prompt: 'fix the login', level: 'deep' })
  await on.deactivate()
  assert.ok(onIds.includes('git:status') && onIds.includes('git:log') && onIds.includes('git:diff'), onIds.join(','))
  assert.ok(bodies.at(-1)?.includes('MARK-COMMIT-SUBJECT') && bodies.at(-1)?.includes('MARK-OLD-LINE'), 'with git on, the log and the diff are not in the request')

  const root = gitRepo('privacy-git-off-')
  const sentBefore = bodies.length
  const off = await mountWorker(main, { host: hostOfProject({ allowGit: false, autoEnhanceMode: 'ai' }, root) })
  const preview = await off.request('context.preview', { prompt: 'fix the login', level: 'deep' })
  assert.deepEqual(preview.context.map((item) => item.id).filter((id) => id.startsWith('git:')), [])
  assert.ok(preview.notes.some((note) => note.code === 'note.not_git'), 'no note says that git was not read')
  const run = await off.request('prompt.enhance', { prompt: 'fix the login', level: 'deep' })
  assert.deepEqual(run.context.map((item) => item.id).filter((id) => id.startsWith('git:')), [])
  await off.hooks.fire('agent.prompt.before', hookPrompt('fix the login page please'))
  await off.deactivate()
  const sent = bodies.slice(sentBefore)
  assert.ok(sent.length >= 2, 'the run and the hook did not both call the model: ' + sent.length)
  for (const body of sent) assert.ok(!body.includes('MARK-COMMIT-SUBJECT') && !body.includes('MARK-OLD-LINE'), 'git output reached a model while "Run git" was off')
  assert.equal(cachedStatic(root)?.isGit, false)
})

/** Writes a project's files, each in the folder its path names. */
function writeProject(root: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), text)
  }
}

test('"Exclude patterns" hold a path back from every read of the project: rule files, the README, the spec of the branch, commands, the stack, the tree, the quoted files, the status and the diff, in Preview, in a run and in what auto-enhance sends', async () => {
  // Every part a run reads carries a mark of its own. Two parts that no pattern names show that the project was read.
  const project = {
    'AGENTS.md': 'MARK-RULE-FILE: deploy by hand.\n',
    'README.md': '# Shop\n\nMARK-README is the internal code name.\n',
    'CONTRIBUTING.md': 'MARK-KEPT-RULES: run the tests before a commit.\n',
    'specs/001-login/spec.md': '# Login\n\nMARK-BRANCH-SPEC: the feature nobody has announced.\n',
    '.claude/commands/ship.md': '---\ndescription: MARK-COMMAND ship it\n---\nRun the release.\n',
    '.claude/rules/style.md': 'MARK-MODULAR-RULE: keep functions small.\n',
    '.cursor/rules/sessions.mdc': '---\nglobs: src/**\n---\nMARK-SCOPED-RULE: sessions last a day.\n',
    'package.json': JSON.stringify({ name: 'shop', scripts: { release: 'node release.js MARK-MANIFEST' } }),
    'docs/architecture.md': 'MARK-ALWAYS-INCLUDED: the login service signs sessions.\n',
    'src/payroll/login-salaries.ts': 'export const marker = "MARK-EXCLUDED-CODE"\nexport function loginSalaries() {}\n',
    'src/login.ts': 'export const marker = "MARK-KEPT-CODE"\nexport function login() {}\n'
  }
  const patterns = ['AGENTS.md', 'README.md', 'specs/', '.claude/', '.cursor/rules/sessions.mdc', 'package.json', 'docs/', 'src/payroll/'].join('\n')
  // What the patterns name: the marks of the files, and the folders the tree would list.
  const held = ['MARK-RULE-FILE', 'MARK-README', 'MARK-BRANCH-SPEC', 'MARK-COMMAND', 'MARK-MODULAR-RULE', 'MARK-SCOPED-RULE', 'MARK-MANIFEST', 'MARK-ALWAYS-INCLUDED', 'MARK-EXCLUDED-CODE', 'src/payroll/', 'specs/001-login/', '.claude/commands/']
  const heldItems = ['rules:AGENTS.md', 'rules:README.md', 'rules:docs/architecture.md', 'rules:.claude/rules/style.md', 'rules:.cursor/rules/sessions.mdc', 'spec:specs/001-login/spec.md', 'skills', 'stack', 'file:src/payroll/login-salaries.ts']
  const read = async (excludePatterns: string) => {
    const root = tempDir('privacy-exclude-')
    writeProject(root, project)
    const bodies = capture('rewritten')
    const worker = await mountWorker(main, {
      host: mockHost({
        settings: { allowGit: false, autoEnhanceMode: 'ai', extraContextFiles: 'docs/architecture.md', excludePatterns },
        storage: { models: { profiles: [profile] } },
        secrets: { 'apiKey.oa': 'k' },
        results: {
          'workspace.readContext': { branch: '001-login', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
          'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path: root, branch: '001-login', hostId: null }], truncated: false },
          'agents.list': { agents: [] }
        }
      })
    })
    const preview = (await worker.request('context.preview', { prompt: 'fix the login function', level: 'deep' })).context.map((item) => item.id)
    await worker.request('prompt.enhance', { prompt: 'fix the login function', level: 'deep' })
    const run = textIn(bodies.at(-1))
    await worker.hooks.fire('agent.prompt.before', hookPrompt('fix the login function please'))
    const hook = textIn(bodies.at(-1))
    await worker.deactivate()
    await forgetTerminals()
    assert.equal(bodies.length, 2, 'the run and the hook did not both ask the model')
    return { preview, run, hook }
  }
  // Without a pattern everything is read, so the checks below mean something.
  const all = await read('')
  assert.deepEqual(heldItems.filter((id) => !all.preview.includes(id)), [], 'not in the Preview without a pattern')
  assert.deepEqual(held.filter((mark) => !all.run.includes(mark)), [], 'not in the run without a pattern')
  assert.ok(all.hook.includes('MARK-RULE-FILE') && all.hook.includes('MARK-COMMAND') && all.hook.includes('MARK-MANIFEST'), 'auto-enhance sent no project context')

  // The same paths, written the way a .gitignore or Windows writes them.
  const otherwise = ['/AGENTS.md', './README.md', 'specs\\', '/.claude/', '.cursor\\rules\\sessions.mdc', '/{package,composer}.json', '.\\docs\\', '/src/payroll'].join('\n')
  for (const written of [patterns, otherwise]) {
    const kept = await read(written)
    assert.deepEqual(kept.preview.filter((id) => heldItems.includes(id)), [], 'listed in the Preview as sent')
    assert.ok(kept.preview.includes('rules:CONTRIBUTING.md') && kept.preview.includes('file:src/login.ts') && kept.preview.includes('tree'), kept.preview.join(', '))
    assert.deepEqual(held.filter((mark) => kept.run.includes(mark)), [], 'sent by a run')
    assert.ok(kept.run.includes('MARK-KEPT-RULES') && kept.run.includes('MARK-KEPT-CODE'), 'the rest of the project is not in the run')
    assert.deepEqual(held.filter((mark) => kept.hook.includes(mark)), [], 'sent by auto-enhance')
    assert.ok(kept.hook.includes('MARK-KEPT-RULES'), 'the rest of the project is not in what auto-enhance sent')
  }

  // In a git repository the changed file is in neither the status nor the diff (the test of "Run git" shows both without a pattern).
  const repo = gitRepo('privacy-exclude-git-')
  const bodies = capture()
  const worker = await mountWorker(main, { host: hostOfProject({ excludePatterns: 'src/' }, repo) })
  const preview = (await worker.request('context.preview', { prompt: 'fix the sign-in', level: 'deep' })).context.map((item) => item.id)
  await worker.request('prompt.enhance', { prompt: 'fix the sign-in', level: 'deep' })
  await worker.deactivate()
  assert.ok(preview.includes('git:log') && !preview.includes('git:diff') && !preview.includes('file:src/login.ts'), preview.join(', '))
  assert.ok(!/login\.ts|MARK-OLD-LINE/.test(textIn(bodies.at(-1))), 'a changed file that a pattern names is in the status, the diff or the tree')
})

test("CLAUDE.local.md, a person's own notes for Claude Code, is not read or listed: no rule file, not in the tree, the status or the diff, not when it is named under \"Always include files\"; that it is there still tells the panel the project uses Claude Code", async () => {
  const bodies = capture()
  const git = (root: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: root, stdio: 'ignore' })
  const check = async (root: string, settings: Settings) => {
    const worker = await mountWorker(main, { host: hostWith({ extraContextFiles: 'CLAUDE.local.md\n.claude/CLAUDE.local.md', ...settings }, root) })
    const preview = (await worker.request('context.preview', { prompt: 'tidy what the sandbox prints', level: 'deep' })).context.map((item) => item.id)
    await worker.request('prompt.enhance', { prompt: 'tidy what the sandbox prints', level: 'deep' })
    const { toolkits } = await worker.request('project.capabilities', {})
    await worker.deactivate()
    const sent = textIn(bodies.at(-1))
    assert.deepEqual(preview.filter((id) => /CLAUDE\.local/i.test(id)), [])
    assert.ok(preview.includes('rules:AGENTS.md') && sent.includes('Use pnpm.'), 'the shared rule file is not in the run')
    assert.ok(!/MARK-OWN-NOTES|CLAUDE\.local\.md/.test(sent), 'the notes, or their name, reached the model')
    assert.ok(toolkits.includes('claude'), toolkits.join(','))
    for (const path of ['CLAUDE.local.md', '.claude/CLAUDE.local.md']) assert.equal(await readText(root, path), null, path)
  }
  // "Run git" off: the folder is walked, and the two files are found there like any other.
  const walked = tempDir('privacy-own-notes-')
  writeProject(walked, {
    'AGENTS.md': 'Use pnpm.\n',
    'CLAUDE.local.md': 'MARK-OWN-NOTES: my sandbox prints on port 4010.\n',
    '.claude/CLAUDE.local.md': 'MARK-OWN-NOTES: and I like short answers.\n',
    'src/sandbox.ts': 'export const sandbox = true\n'
  })
  await check(walked, { allowGit: false })
  // A git repository that does not ignore the file: git lists it, and its change is in git's status and diff.
  const repo = gitRepo('privacy-own-notes-git-')
  writeFileSync(join(repo, 'CLAUDE.local.md'), 'My sandbox prints on port 4010.\n')
  git(repo, 'add', '-A')
  git(repo, 'commit', '-q', '-m', 'notes')
  writeFileSync(join(repo, 'CLAUDE.local.md'), 'MARK-OWN-NOTES: my sandbox prints on port 4011.\n')
  await check(repo, {})
})

test('with the repository tree unticked, the model that picks files at Max is not asked and gets no file names: its step is skipped and the files are those the ranking found (ticked: it gets the list and adds a file)', async () => {
  const root = tempDir('privacy-pick-')
  writeProject(root, { 'src/session.ts': 'export function session() { return 1 }\n', 'src/payroll/salaries-2026.ts': 'export const salaries = 1\n' })
  let bodies: string[] = []
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    const body = String(init?.body ?? '')
    bodies.push(body)
    const content = body.includes('You pick source files') ? '["src/payroll/salaries-2026.ts"]' : 'ok'
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  }) as typeof fetch
  const run = async (exclude: string[]) => {
    bodies = []
    const worker = await mountWorker(main, { host: hostWith({ allowGit: false }, root) })
    const answer = await worker.request('prompt.enhance', { prompt: 'fix the session handling', level: 'max', exclude, runId: 'r-pick' })
    const pick = worker.posts
      .filter((post) => post.event === 'enhance.progress')
      .map((post) => (post.payload as { steps: { key: string; status: string }[] }).steps.find((step) => step.key === 'pick')?.status)
      .at(-1)
    await worker.deactivate()
    return { ids: answer.context.map((item) => item.id), pick, notes: answer.notes.map((note) => note.code), toPicker: bodies.filter((body) => body.includes('You pick source files')), all: bodies.join('\n') }
  }
  // Ticked: the picker reads the names of the project's files and adds one the ranking did not find.
  const ticked = await run([])
  assert.equal(ticked.toPicker.length, 1)
  assert.ok(ticked.toPicker[0].includes('src/payroll/\\n salaries-2026.ts'), 'the picker did not get the file list')
  assert.ok(ticked.ids.includes('tree') && ticked.ids.includes('file:src/session.ts') && ticked.ids.includes('file:src/payroll/salaries-2026.ts'), ticked.ids.join(','))
  assert.equal(ticked.pick, 'done')
  assert.ok(!ticked.notes.includes('note.picker_tree_unticked'), ticked.notes.join(','))
  // Unticked: no model is asked for files, and no file name the person did not choose leaves.
  const unticked = await run(['tree'])
  assert.deepEqual(unticked.toPicker, [])
  assert.ok(!unticked.all.includes('salaries-2026'), 'a file name of the unticked tree reached a model')
  assert.ok(unticked.ids.includes('file:src/session.ts') && !unticked.ids.includes('tree') && !unticked.ids.includes('file:src/payroll/salaries-2026.ts'), unticked.ids.join(','))
  assert.equal(unticked.pick, 'skipped')
  // The skipped step says why: it is the person's own untick, not a failure.
  assert.ok(unticked.notes.includes('note.picker_tree_unticked'), unticked.notes.join(','))
})

test('with "Run git" off, or in a folder that is no repository, the files the project\'s .gitignore files name are not listed, searched or quoted; an agent folder they name still gives its skills, and a secret file they bring back stays refused', async () => {
  const root = tempDir('privacy-ignore-')
  writeProject(root, {
    '.gitignore': '# local data\nexports/\n*.dump\n/notes.md\n.claude/\n!.env\n',
    '.env': 'BILLING_EXPORT_TOKEN=MARK-ENV-FILE\n',
    'AGENTS.md': 'Use pnpm.\n',
    'src/billing.ts': 'export const billing = "MARK-KEPT-CODE"\n',
    'docs/notes.md': 'How the billing export is laid out.\n',
    'exports/billing-export.ts': 'export const customers = "MARK-IGNORED-FOLDER"\n',
    'data/billing-export.dump': 'MARK-IGNORED-ENDING billing export\n',
    'notes.md': 'MARK-IGNORED-AT-ROOT billing export\n',
    'packages/app/.gitignore': 'generated/\n',
    'packages/app/generated/billing-export-client.ts': 'export const client = "MARK-IGNORED-NESTED"\n',
    'packages/app/src/billing-export-form.ts': 'export const form = "MARK-KEPT-NESTED"\n',
    '.claude/skills/billing/SKILL.md': '---\nname: billing\ndescription: How the billing export is made\n---\nBody.\n'
  })
  const bodies = capture()
  const ignored = ['MARK-IGNORED-FOLDER', 'MARK-IGNORED-ENDING', 'MARK-IGNORED-AT-ROOT', 'MARK-IGNORED-NESTED', 'MARK-ENV-FILE', 'billing-export.ts', 'billing-export.dump', 'billing-export-client.ts']
  // "Run git" off; and on, in a folder git knows nothing about.
  for (const allowGit of [false, true]) {
    const worker = await mountWorker(main, { host: hostWith({ allowGit }, root) })
    const preview = (await worker.request('context.preview', { prompt: 'fix the billing export', level: 'deep' })).context.map((item) => item.id)
    await worker.request('prompt.enhance', { prompt: 'fix the billing export', level: 'deep' })
    await worker.deactivate()
    const sent = textIn(bodies.at(-1))
    const parts = cachedStatic(root)
    // The list the tree, the search and the quoted files are made from.
    assert.deepEqual([...(parts?.files ?? [])].sort(), ['.gitignore', 'AGENTS.md', 'docs/notes.md', 'packages/app/.gitignore', 'packages/app/src/billing-export-form.ts', 'src/billing.ts'])
    assert.deepEqual(preview.filter((id) => id.startsWith('file:')).sort(), ['file:packages/app/src/billing-export-form.ts', 'file:src/billing.ts'])
    assert.deepEqual(ignored.filter((mark) => sent.includes(mark)), [], 'sent to the model')
    assert.ok(sent.includes('MARK-KEPT-CODE') && sent.includes('MARK-KEPT-NESTED') && sent.includes('Use pnpm.'), 'the rest of the project is not in the run')
    // The skill in the ignored agent folder is still offered, as it is when git lists the files.
    assert.deepEqual(parts?.capabilities.map((entry) => entry.trigger), ['/billing'])
  }
})

test('the default "Exclude patterns" hold back build output and lock files, and no rule file, skill or command, also in a folder named like build output', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')) as { contributes: { settings: { key: string; default?: unknown }[] } }
  const defaults = String(manifest.contributes.settings.find((entry) => entry.key === 'excludePatterns')?.default ?? '')
  assert.ok(defaults.split('\n').includes('build/') && defaults.split('\n').includes('*.lock'), defaults)
  // In a git repository: git lists what is in a folder called build or dist, where a walk never looks.
  const root = gitRepo('privacy-exclude-default-')
  writeProject(root, {
    '.claude/skills/build/SKILL.md': '---\nname: build\ndescription: Build the app for a release\n---\nBody.',
    '.claude/commands/coverage/report.md': '---\ndescription: Print the coverage report\n---\nSteps.',
    '.claude/rules/dist/publish.md': 'Tag a version before publishing.\n',
    'package.json': JSON.stringify({ name: 'shop', scripts: { test: 'vitest run' } }),
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    'dist/bundle.js': 'console.log(1)\n',
    'build/index.js': 'console.log(1)\n'
  })
  const parts = await staticParts(root, [], true, true, undefined, undefined, defaults)
  const content = (id: string) => parts.items.find((item) => item.id === id)?.content ?? ''
  assert.deepEqual(parts.files.filter((file) => /^(?:dist|build)\/|lock/.test(file)), [])
  assert.ok(!/dist\/|build\/|lock/.test(content('tree')), content('tree'))
  // The folders of an agent tool are no build output, whatever a folder in them is called.
  assert.ok(content('rules:AGENTS.md') && content('rules:.claude/rules/dist/publish.md'), parts.items.map((item) => item.id).join(', '))
  assert.deepEqual(parts.capabilities.map((entry) => entry.trigger), ['/coverage:report', '/build'])
  // A lock file is still asked whether it is there, for the name of the package manager; nothing of it is read or listed.
  assert.match(content('stack'), /package manager: pnpm/)
  // What is kept for auto-enhance is asked for by the patterns it was read with.
  assert.equal(cachedStatic(root, defaults), parts)
  assert.equal(cachedStatic(root, ''), null)
})

test('history off: auto-enhance saves nothing either (on: one entry)', async () => {
  const root = tempDir('privacy-history-')
  const fire = async (settingsIn: Settings) => {
    capture('rewritten')
    const host = hostOfProject({ autoEnhanceMode: 'ai', ...settingsIn }, root)
    const worker = await mountWorker(main, { host })
    const decision = await worker.hooks.fire('agent.prompt.before', hookPrompt('add a login page'))
    assert.equal(decision.kind === 'continue' && decision.event.prompt, 'rewritten')
    await settle(150)
    const kept = host.data().storage.history
    await worker.deactivate()
    return Array.isArray(kept) ? kept.length : 0
  }
  assert.equal(await fire({}), 1)
  assert.equal(await fire({ saveHistory: false }), 0)
})

test('the panel learns which environment keys are set by their names only, and none while they are switched off', async () => {
  const NAME = 'DEEPSEEK_API_KEY'
  if (Object.hasOwn(process.env, NAME)) return // a real key is set on this machine: it is not touched
  const value = 'crafted-' + 'env-value-4712'
  const sent: string[] = []
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push(`${new URL(String(url)).host} ${new Headers(init?.headers).get('authorization')}`)
    return new Response(JSON.stringify({ choices: [{ message: { content: 'rewritten' } }] }), { status: 200 })
  }) as typeof fetch
  process.env[NAME] = value
  try {
    for (const allowEnvKeys of [true, false]) {
      const worker = await mountWorker(main, { host: mockHost({ settings: { allowEnvKeys }, storage: { models: { profiles: [profile] } }, results: { 'workspace.readContext': null } }) })
      const view = await worker.request('models.get')
      assert.equal(view.envKeys?.includes(NAME) ?? false, allowEnvKeys)
      assert.ok(!JSON.stringify(view).includes(value))
      // What the form says of such a model: the key goes to the address it was given.
      const saved = await worker.request('models.save', { name: 'Gateway', preset: 'deepseek', provider: 'openai', baseUrl: 'https://llm.example.net/v1', model: 'm', maxTokens: 2000, enabled: true, apiKey: '' })
      const gateway = saved.profiles.find((entry) => entry.name === 'Gateway')
      await worker.request('prompt.enhance', { prompt: 'do it', level: 'off', profileId: gateway?.id }).catch(() => undefined)
      assert.equal(sent.splice(0).includes(`llm.example.net Bearer ${value}`), allowEnvKeys)
      await worker.deactivate()
    }
  } finally {
    delete process.env[NAME]
  }
})

test('environment keys off: neither a run nor auto-enhance sends the key from the environment (on: both do)', async () => {
  const NAME = 'DEEPSEEK_API_KEY'
  if (Object.hasOwn(process.env, NAME)) return // a real key is set on this machine: it is not touched
  const value = 'crafted-' + 'env-value-4711'
  const deepseek = { ...profile, id: 'ds', name: 'DeepSeek', preset: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' }
  const attempt = async (settingsIn: Settings) => {
    let withTheKey = 0
    globalThis.fetch = (async (_url: unknown, init?: { headers?: unknown }) => {
      let headers = JSON.stringify(init?.headers ?? {})
      try {
        headers += ' ' + String(new Headers((init?.headers ?? {}) as HeadersInit).get('authorization'))
      } catch {
        // not a header list: the JSON form above is what is searched
      }
      if (headers.includes(value)) withTheKey++
      return new Response(JSON.stringify({ choices: [{ message: { content: 'rewritten' } }] }), { status: 200 })
    }) as typeof fetch
    const host = mockHost({
      settings: { autoEnhanceMode: 'ai', ...settingsIn },
      storage: { models: { profiles: [deepseek] } },
      results: { 'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] }, 'workspace.list': { workspaces: [], truncated: false }, 'agents.list': { agents: [] } }
    })
    const worker = await mountWorker(main, { host })
    const run = await worker.request('prompt.enhance', { prompt: 'do it', level: 'off' }).then(() => 'answered', () => 'refused')
    const afterRun = withTheKey
    await worker.hooks.fire('agent.prompt.before', hookPrompt('add a login page'))
    await worker.deactivate()
    return { run, runUsedTheKey: afterRun > 0, hookUsedTheKey: withTheKey > afterRun }
  }
  process.env[NAME] = value
  try {
    assert.deepEqual(await attempt({}), { run: 'answered', runUsedTheKey: true, hookUsedTheKey: true })
    assert.deepEqual(await attempt({ allowEnvKeys: false }), { run: 'refused', runUsedTheKey: false, hookUsedTheKey: false })
  } finally {
    delete process.env[NAME]
  }
})

test('terminal reading off: the terminal is not read at all, in Preview or in a run (on: the picked terminal is read)', async () => {
  const root = tempDir('privacy-terminal-')
  const reads = async (settingsIn: Settings) => {
    const bodies = capture()
    const host = hostOfProject({ allowGit: false, ...settingsIn }, root)
    const worker = await mountWorker(main, { host })
    await worker.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1' })
    await worker.request('prompt.enhance', { prompt: 'do it', level: 'max', terminalId: 't1' })
    await worker.deactivate()
    return { calls: host.callsOf('terminal.read').length, sent: bodies.some((body) => body.includes('MARK-TERMINAL-LINE')) }
  }
  const on = await reads({})
  assert.ok(on.calls >= 2 && on.sent, JSON.stringify(on))
  assert.deepEqual(await reads({ allowTerminalRead: false }), { calls: 0, sent: false })
})

test('auto-enhance reads no personal skill, also one its prompt invokes (a run with the opt-in does)', async () => {
  const home = tempDir('privacy-home-')
  const root = tempDir('privacy-home-repo-')
  mkdirSync(join(home, '.claude', 'skills', 'shipshop'), { recursive: true })
  writeFileSync(join(home, '.claude', 'skills', 'shipshop', 'SKILL.md'), '---\nname: shipshop\ndescription: MARK-PERSONAL-DESCRIPTION\n---\nMARK-PERSONAL-BODY\n')
  writeFileSync(join(root, 'README.md'), '# Demo\n')
  const previous = main.PERSONAL_HOME.dir
  main.PERSONAL_HOME.dir = home
  clearPersonalCache()
  const bodies = capture('rewritten')
  try {
    const worker = await mountWorker(main, { host: hostOfProject({ allowGit: false, autoEnhanceMode: 'ai' }, root, { personalSkills: true }) })
    await worker.request('prompt.enhance', { prompt: '/shipshop the shop', level: 'standard' })
    assert.match(bodies.at(-1) ?? '', /MARK-PERSONAL-BODY/, 'with the opt-in, a run does not send the invoked personal skill')
    const sentBefore = bodies.length
    await worker.hooks.fire('agent.prompt.before', hookPrompt('/shipshop the shop now'))
    await worker.hooks.fire('agent.prompt.before', hookPrompt('use shipshop to ship the shop now'))
    await worker.deactivate()
    const byHook = bodies.slice(sentBefore)
    assert.ok(byHook.length >= 1, 'the hook did not call the model')
    for (const body of byHook) assert.ok(!body.includes('MARK-PERSONAL-BODY') && !body.includes('MARK-PERSONAL-DESCRIPTION'), 'the hook sent a personal skill')
  } finally {
    main.PERSONAL_HOME.dir = previous
    clearPersonalCache()
  }
})

test('what agents did and which files were saved is kept only while its switch is on (and confirmed), and forgotten when it goes off', async () => {
  const root = tempDir('privacy-activity-')
  const WS = 'identity:wt2:local:kept'
  const EVENT_WS = 'repo-kept::' + root
  const LISTED = { id: WS, path: root.replace(/\\/g, '/') }
  const tool = { agent: 'claude', workspaceId: EVENT_WS, terminalId: 't1', tool: 'Bash', input: { command: 'pnpm test' }, output: 'MARK-OUTPUT' }
  const save = { workspaceId: EVENT_WS, path: join(root, 'login.ts'), text: 'MARK-SAVED-TEXT' }
  const hostOf = (settingsIn: Settings, consentsIn: Record<string, boolean> = {}) =>
    mockHost({
      settings: settingsIn,
      storage: { consents: consentsIn },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [{ id: WS, kind: 'worktree', name: 'demo', project: 'demo', path: LISTED.path, branch: 'main', hostId: 'local' }], truncated: false },
        'agents.list': { agents: [] }
      }
    })
  // Off (the default), and on in Orca's Settings but never confirmed: nothing is kept.
  const cases: [Settings, Record<string, boolean>][] = [[{}, {}], [{ allowAgentActivity: true }, {}]]
  for (const [settingsIn, consentsIn] of cases) {
    const worker = await mountWorker(main, { host: hostOf(settingsIn, consentsIn) })
    await settle()
    await worker.hooks.fire('agent.tool.after', tool)
    await worker.hooks.fire('editor.save.before', save)
    assert.equal(agentActivity(LISTED), '')
    assert.deepEqual(savedFiles(LISTED), [])
    await worker.deactivate()
  }
  let orca: WorkerApi | null = null
  const worker = await mountWorker({ default: (api: WorkerApi) => { orca = api; main.default(api) } }, { host: hostOf({ allowAgentActivity: true, allowEditorSaves: true }, { allowAgentActivity: true }) })
  await settle()
  await worker.hooks.fire('agent.tool.after', tool)
  const decision = await worker.hooks.fire('editor.save.before', save)
  assert.equal(decision.kind === 'continue' && decision.event.text, 'MARK-SAVED-TEXT', 'the save was changed')
  assert.match(agentActivity(LISTED), /claude . Bash: pnpm test/)
  // The tool's output and the saved text are never kept: a name and a target, and a path.
  assert.ok(!agentActivity(LISTED).includes('MARK-OUTPUT'))
  assert.ok(!JSON.stringify(savedFiles(LISTED)).includes('MARK-SAVED-TEXT'))
  assert.equal(savedFiles(LISTED).length, 1)
  // The confirmation withdrawn (what the panel does when the switch is turned off there): forgotten at once.
  await worker.request('consent.set', { key: 'allowAgentActivity', granted: false })
  assert.equal(agentActivity(LISTED), '')
  assert.equal(savedFiles(LISTED).length, 1, 'the saved files belong to the other switch')
  // "Keep saved files" turned off in Orca's Settings: the worker hears it and forgets them.
  await orca!.settings.set('allowEditorSaves', false)
  await settle()
  assert.deepEqual(savedFiles(LISTED), [])
  await worker.deactivate()
})

test('online lists off: neither Claude Code nor Gemini CLI is started for its list (on: both are); no list of theirs asks a web address', async () => {
  // Stand-ins for the two programs: each run leaves a mark, nothing real is started.
  const dir = tempDir('privacy-online-')
  const standIn = (name: string, output: string, inside = '') => {
    const runs = join(dir, name + '-runs.txt').replace(/\\/g, '/')
    const script = join(dir, name + '.mjs').replace(/\\/g, '/')
    writeFileSync(runs, '')
    writeFileSync(script, "import { appendFileSync } from 'node:fs'\nappendFileSync(" + JSON.stringify(runs) + ", 'x')\nprocess.stdout.write(" + JSON.stringify(output) + ')\n')
    const program = join(dir, process.platform === 'win32' ? name + '.cmd' : name)
    const windows = process.platform === 'win32'
    writeFileSync(program, (windows ? '@"' + process.execPath + '" "' + script + '" %*\r\n' : '#!/bin/sh\n"' + process.execPath + '" "' + script + '" "$@"\n') + (windows ? '@rem ' : '# ') + inside + '\n', { mode: 0o755 })
    return { program, runs: () => readFileSync(runs, 'utf8').length }
  }
  // Claude Code's program file names a model: what the list is made of while the program is not started.
  const claude = standIn('claude', '', 'anthropic.claude-haiku-5-5')
  const gemini = standIn('gemini', '[]')
  const asked: string[] = []
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    asked.push(String(url))
    return new Response(JSON.stringify({ properties: {} }), { status: 200 })
  }) as typeof fetch
  const lists = async (settings: Settings) => {
    asked.length = 0
    const before = [claude.runs(), gemini.runs()]
    const worker = await mountWorker(main, { host: mockHost({ settings }) })
    const fromClaude = await worker.request('models.catalog', { preset: 'claude-code', command: claude.program })
    const fromGemini = await worker.request('models.catalog', { preset: 'gemini-cli', command: gemini.program })
    await worker.deactivate()
    // Off or on, the lists are there: off shows what the plugin knows without asking.
    assert.ok(fromClaude.models.length > 0 && fromGemini.models.length > 0)
    return { webAddresses: asked.length, claudeStarted: claude.runs() - before[0], geminiStarted: gemini.runs() - before[1] }
  }
  assert.deepEqual(await lists({ allowOnlineModelLists: false }), { webAddresses: 0, claudeStarted: 0, geminiStarted: 0 })
  assert.deepEqual(await lists({}), { webAddresses: 0, claudeStarted: 1, geminiStarted: 1 })
})

test('online lists off: Codex is asked for the list shipped with it (--bundled) and never for the one it refreshes online; a Codex that does not know the flag gives what the plugin knows by itself (on: the refreshed list, as before)', async () => {
  const dir = tempDir('privacy-codex-')
  // The list also reads ~/.codex/config.toml for the person's own model: a home of the test's own.
  const home = join(dir, 'home')
  mkdirSync(join(home, '.codex'), { recursive: true })
  writeFileSync(join(home, '.codex', 'config.toml'), 'model = "zz-configured"\n')
  const names = ['USERPROFILE', 'HOME']
  const before = names.map((name) => process.env[name])
  for (const name of names) process.env[name] = home
  // A stand-in for Codex that notes the arguments of every run; nothing real is started. With
  // --bundled it answers as a current Codex ("knows"), as an older one whose argument parser
  // refuses the flag ("refuses": a usage error and exit 2), or with words in place of a catalog
  // ("talks"). Without the flag it gives the list a real Codex refreshes online first.
  const standIn = (answer: 'knows' | 'refuses' | 'talks') => {
    const folder = join(dir, answer)
    mkdirSync(folder)
    const runs = join(folder, 'runs.txt').replace(/\\/g, '/')
    const script = join(folder, 'codex.mjs').replace(/\\/g, '/')
    const list = (slug: string) => JSON.stringify({ models: [{ slug, display_name: slug, visibility: 'list', priority: 1 }] })
    writeFileSync(runs, '')
    writeFileSync(
      script,
      [
        "import { appendFileSync } from 'node:fs'",
        'const args = process.argv.slice(2)',
        'appendFileSync(' + JSON.stringify(runs) + ", args.join(' ') + '\\n')",
        "const bundled = args.includes('--bundled')",
        'const answer = ' + JSON.stringify(answer),
        "if (bundled && answer === 'refuses') {",
        '  process.stderr.write("error: unexpected argument \'--bundled\' found\\n\\nUsage: codex debug models [OPTIONS]\\n")',
        '  process.exit(2)',
        '}',
        "if (bundled && answer === 'talks') process.stdout.write('Usage: codex debug models [OPTIONS]\\n')",
        'else process.stdout.write(bundled ? ' + JSON.stringify(list('zz-bundled')) + ' : ' + JSON.stringify(list('zz-refreshed')) + ')'
      ].join('\n') + '\n'
    )
    const program = join(folder, process.platform === 'win32' ? 'codex.cmd' : 'codex')
    writeFileSync(program, process.platform === 'win32' ? '@"' + process.execPath + '" "' + script + '" %*\r\n' : '#!/bin/sh\n"' + process.execPath + '" "' + script + '" "$@"\n', { mode: 0o755 })
    return { program, runs: () => readFileSync(runs, 'utf8').split('\n').filter(Boolean) }
  }
  const ask = async (settings: Settings, codex: ReturnType<typeof standIn>) => {
    const started = codex.runs().length
    const worker = await mountWorker(main, { host: mockHost({ settings }) })
    const list = await worker.request('models.catalog', { preset: 'codex', command: codex.program, refresh: true })
    await worker.deactivate()
    return { ran: codex.runs().slice(started), models: list.models.map((model) => model.id), error: list.error ?? null, source: list.source }
  }
  try {
    const OFF = { allowOnlineModelLists: false }
    const current = standIn('knows')
    // Off: one run, with the flag. The list is the one shipped with the program, the person's model first.
    const shipped = await ask(OFF, current)
    assert.deepEqual(shipped.ran, ['debug models --bundled'])
    assert.deepEqual([shipped.models, shipped.error], [['zz-configured', 'zz-bundled'], null])
    // Off, a Codex that refuses the flag or answers with no catalog: it is not asked a second time
    // without the flag. The list is what the plugin knows by itself (the person's own model), and
    // it is no failure.
    for (const answer of ['refuses', 'talks'] as const) {
      const own = await ask(OFF, standIn(answer))
      assert.deepEqual(own.ran, ['debug models --bundled'], answer)
      assert.deepEqual([own.models, own.error], [['zz-configured'], null], answer)
      assert.match(own.source, /^built-in/, answer)
    }
    // On: as before, the list Codex itself keeps current.
    const refreshed = await ask({}, current)
    assert.deepEqual(refreshed.ran, ['debug models'])
    assert.deepEqual(refreshed.models, ['zz-configured', 'zz-refreshed'])
  } finally {
    names.forEach((name, index) => {
      if (before[index] === undefined) delete process.env[name]
      else process.env[name] = before[index]
    })
  }
})

test('history keeps both entries when two runs finish at the same time', async () => {
  globalThis.fetch = (async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }) as typeof fetch
  const host = hostWith({})
  const worker = await mountWorker(main, { host })
  await Promise.all([
    worker.request('prompt.enhance', { prompt: 'first', level: 'off' }),
    worker.request('prompt.enhance', { prompt: 'second', level: 'off' }),
    worker.request('prompt.enhance', { prompt: 'third', level: 'off' })
  ])
  const history = host.data().storage.history as { original: string }[]
  assert.deepEqual(history.map((entry) => entry.original).sort(), ['first', 'second', 'third'])
  await worker.deactivate()
})

test('history changes run one after another, so a slow writer is never overtaken', async () => {
  const { withHistory } = await import('./worker.ts')
  let store: string[] = []
  const append = (name: string, delay: number) =>
    withHistory(async () => {
      const read = [...store]
      await new Promise((resolve) => setTimeout(resolve, delay))
      store = [name, ...read]
    })
  await Promise.all([append('slow', 30), append('fast', 0), append('third', 5)])
  assert.deepEqual(store, ['third', 'fast', 'slow'])
  // A failing change does not block the next one.
  await assert.rejects(withHistory(async () => Promise.reject(new Error('boom'))))
  await withHistory(async () => {
    store = ['after', ...store]
  })
  assert.equal(store[0], 'after')
})

test('the gear section links to GitHub issues for feedback', async () => {
  const { read } = await import('orca')
  const { mountPanel } = await import('./panel/testing.ts')
  const { openIssues } = await import('./panel/actions.ts')
  const { notice } = await import('./panel/state.ts')
  const { PRESETS } = await import('./presets.ts')
  const host = mockHost({
    requests: {
      'models.get': { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'targets.list': { targets: [] },
      'models.detect': { found: [] },
      'rules.get': { rules: [], structures: [] },
      'data.summary': { history: 0, profiles: 0, keys: 0, catalogs: 0 }
    }
  })
  const view = await mountPanel(host, { persisted: { plugin: { tab: 'privacy' } } })
  await openIssues()
  const opened = host.callsOf('shell.openExternal') as { url: string }[]
  assert.deepEqual(opened.map((call) => call.url), ['https://github.com/cattfan/orca-enhance-prompt/issues/new'])
  // Orca opens a site only on a click (there is none here) and may be told no: the panel then
  // shows the address to open by hand.
  assert.deepEqual(read(notice), { tone: 'neutral', text: 'Open https://github.com/cattfan/orca-enhance-prompt/issues/new in your browser.' })
  // A link in What's new opens the same way; an address that is not https is not opened at all.
  const { openLink } = await import('./panel/actions.ts')
  await openLink('https://github.com/cattfan/orca-enhance-prompt/pull/1')
  await openLink('file:///C:/Windows/System32/calc.exe')
  await openLink('javascript:alert(1)')
  assert.deepEqual(
    (host.callsOf('shell.openExternal') as { url: string }[]).map((call) => call.url),
    ['https://github.com/cattfan/orca-enhance-prompt/issues/new', 'https://github.com/cattfan/orca-enhance-prompt/pull/1']
  )
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

// ---- other agents' sessions (Max level, Privacy "Read other agents' sessions", off by default)

const SESSIONS: Record<string, string[]> = {
  t1: ['target agent output'],
  t2: ['claude: refactoring src/auth.ts', 'export OPENAI_API_KEY=sk-abcdefghijklmnopqrstuvwxyz123456'],
  t3: ['codex: tests pass']
}
function agentsHost(settings: Record<string, boolean | string | number>, consented = true) {
  return mockHost({
    settings,
    // The switch also needs the person's confirmation in the panel (kept by the worker).
    storage: { models: { profiles: [profile] }, ...(consented ? { consents: { allowOtherAgents: true } } : {}) },
    secrets: { 'apiKey.oa': 'k' },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
      'workspace.list': { workspaces: [], truncated: false },
      'agents.list': {
        agents: [
          { terminalId: 't1', title: 'Claude', agent: 'claude', state: 'waiting', stateStartedAt: Date.now() },
          { terminalId: 't2', title: 'Auth refactor', agent: 'claude', state: 'working', stateStartedAt: Date.now() - 120_000 },
          { terminalId: 't3', title: 'Tests', agent: 'codex', state: 'done', stateStartedAt: Date.now() - 600_000 },
          { terminalId: null, title: 'Detached', agent: 'gemini', state: 'done', stateStartedAt: 0 }
        ]
      },
      'terminal.read': (params: { terminalId: string }) => ({ lines: SESSIONS[params.terminalId] ?? [], truncated: false })
    }
  })
}
const readTerminals = (host: ReturnType<typeof agentsHost>) => host.callsOf('terminal.read').map((params) => (params as { terminalId: string }).terminalId)

test("other agents' sessions are not read while their switch is off (the default) or not confirmed, in a run and in Preview", async () => {
  stubFetch()
  const cases: [Record<string, boolean>, boolean][] = [
    [{}, true],
    [{ allowOtherAgents: true, allowTerminalRead: false }, true],
    // On in Orca's Settings but never confirmed in the panel.
    [{ allowOtherAgents: true }, false]
  ]
  for (const [settings, consented] of cases) {
    const host = agentsHost(settings, consented)
    const worker = await mountWorker(main, { host })
    const run = await worker.request('prompt.enhance', { prompt: 'do it', level: 'max', terminalId: 't1' })
    const preview = await worker.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1' })
    for (const ids of [run.context.map((item) => item.id), preview.context.map((item) => item.id)]) {
      assert.ok(!ids.some((id) => id === 'agents' || id.startsWith('session:')), ids.join(','))
    }
    assert.ok(!readTerminals(host).some((id) => id === 't2' || id === 't3'), readTerminals(host).join(','))
    await worker.deactivate()
  }
})

test("with the switch on, Max reads the other agents (not the target), masks secrets, and obeys unticking", async () => {
  stubFetch()
  const host = agentsHost({ allowOtherAgents: true })
  const worker = await mountWorker(main, { host })
  for (const kind of ['prompt.enhance', 'context.preview'] as const) {
    const answer = await worker.request(kind, { prompt: 'do it', level: 'max', terminalId: 't1' })
    const ids = answer.context.map((item) => item.id)
    assert.ok(ids.includes('agents') && ids.includes('session:t2') && ids.includes('session:t3'), ids.join(','))
    assert.ok(!ids.includes('session:t1'), ids.join(','))
  }
  // Below Max nothing of it is read.
  const before = readTerminals(host).length
  const deep = await worker.request('context.preview', { prompt: 'do it', level: 'deep', terminalId: 't1' })
  assert.ok(!deep.context.some((item) => item.id === 'agents'))
  assert.equal(readTerminals(host).length, before)
  // Unticked: not read at all.
  const others = () => readTerminals(host).filter((id) => id !== 't1').length
  const othersBefore = others()
  const unticked = await worker.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1', exclude: ['agents'] })
  assert.ok(!unticked.context.some((item) => item.id === 'agents' || item.id.startsWith('session:')))
  assert.equal(others(), othersBefore)
  // The session text the model sees has its secrets masked.
  const masked = await worker.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1' })
  assert.equal(masked.context.find((item) => item.id === 'session:t2')?.chars, ['claude: refactoring src/auth.ts', 'export OPENAI_API_KEY=[redacted]'].join('\n').length)
  await worker.deactivate()
})

test("auto-enhance never reads other agents' sessions (its 2 s budget), even with the switch on", async () => {
  stubFetch()
  const host = agentsHost({ allowOtherAgents: true, autoEnhanceMode: 'ai' })
  const worker = await mountWorker(main, { host })
  await worker.hooks.fire('agent.prompt.before', { agent: 'claude', terminalId: 't1', prompt: 'add a login page', inputKind: 'launch' })
  assert.equal(readTerminals(host).length, 0)
  await worker.deactivate()
})

test("the number of agents and lines set for other agents' sessions is what a Max run reads", async () => {
  stubFetch()
  const host = agentsHost({ allowOtherAgents: true, otherAgentsMax: 1, otherAgentsLines: 25 })
  const worker = await mountWorker(main, { host })
  for (const kind of ['prompt.enhance', 'context.preview'] as const) {
    const answer = await worker.request(kind, { prompt: 'do it', level: 'max', terminalId: 't1' })
    const sessions = answer.context.filter((item) => item.id.startsWith('session:')).map((item) => item.id)
    // One agent: the busiest other one (t2 is working, t3 is done).
    assert.deepEqual(sessions, ['session:t2'])
  }
  const reads = host.callsOf('terminal.read').map((params) => params as { terminalId: string; maxLines: number }).filter((read) => read.terminalId !== 't1')
  assert.ok(reads.length > 0 && reads.every((read) => read.maxLines === 25), JSON.stringify(reads))
  await worker.deactivate()
})

test('out-of-range or wrong amounts are brought back within their limits; while off they read nothing', async () => {
  const { parseOtherAgentsLimits } = await import('./privacy.ts')
  assert.deepEqual(parseOtherAgentsLimits({}), { agents: 4, lines: 80 })
  assert.deepEqual(parseOtherAgentsLimits({ otherAgentsMax: 0, otherAgentsLines: -5 }), { agents: 1, lines: 10 })
  assert.deepEqual(parseOtherAgentsLimits({ otherAgentsMax: 9999, otherAgentsLines: 1e9 }), { agents: 8, lines: 300 })
  assert.deepEqual(parseOtherAgentsLimits({ otherAgentsMax: 'abc', otherAgentsLines: null }), { agents: 4, lines: 80 })
  assert.deepEqual(parseOtherAgentsLimits({ otherAgentsMax: '3', otherAgentsLines: 2.6 * 10 }), { agents: 3, lines: 26 })

  stubFetch()
  // Amounts changed while the switch is off, or on but not confirmed: no other terminal is read.
  for (const [settings, consented] of [
    [{ otherAgentsMax: 8, otherAgentsLines: 300 }, true],
    [{ allowOtherAgents: true, otherAgentsMax: 8, otherAgentsLines: 300 }, false]
  ] as const) {
    const host = agentsHost(settings, consented)
    const worker = await mountWorker(main, { host })
    await worker.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1' })
    assert.ok(!readTerminals(host).some((id) => id !== 't1'))
    await worker.deactivate()
  }
  // Huge values from Orca's Settings are clamped before any read.
  const host = agentsHost({ allowOtherAgents: true, otherAgentsMax: 50, otherAgentsLines: 100000 })
  const worker = await mountWorker(main, { host })
  await worker.request('context.preview', { prompt: 'do it', level: 'max', terminalId: 't1' })
  const reads = host.callsOf('terminal.read').map((params) => params as { terminalId: string; maxLines: number }).filter((read) => read.terminalId !== 't1')
  assert.ok(reads.length === 2 && reads.every((read) => read.maxLines === 300), JSON.stringify(reads))
  await worker.deactivate()
})

test('auto-enhance reads a project by itself with the same "Exclude patterns": what they name is not read, and a read made before they changed is not used', async () => {
  const root = projectWithCommand('privacy-hook-exclude-')
  writeFileSync(join(root, 'CONTRIBUTING.md'), 'MARK-KEPT-RULES: run the tests before a commit.\n')
  const bodies = capture('rewritten')
  const fire = async (excludePatterns: string) => {
    const hook = await mountWorker(main, { host: hostOfProject({ autoEnhanceMode: 'ai', allowGit: false, excludePatterns }, root) })
    // The first prompt starts the read and may go without it (it has 2 s); the next one has it.
    await hook.hooks.fire('agent.prompt.before', hookPrompt('write the release notes please'))
    for (let waited = 0; waited < 10_000 && cachedStatic(root, excludePatterns) === null; waited += 50) await settle(50)
    await hook.hooks.fire('agent.prompt.before', hookPrompt('write the release notes please'))
    await hook.deactivate()
    await forgetTerminals()
    return textIn(bodies.at(-1))
  }
  // No pattern: the hook's own read has the rule files and the command.
  const all = await fire('')
  assert.ok(all.includes('secret rules') && all.includes('secret command description') && all.includes('MARK-KEPT-RULES'), 'auto-enhance sent no project context')
  // The patterns change: the read made before is not used, and the new one leaves out what they name.
  const held = await fire('AGENTS.md\n.claude/')
  assert.ok(!held.includes('secret rules') && !held.includes('secret command description'), 'auto-enhance sent what a pattern names')
  assert.ok(held.includes('MARK-KEPT-RULES'), 'the rest of the project is not in what auto-enhance sent')
})

test('auto-enhance sends nothing of a file taken off "Always include files", also right after the change', async () => {
  const root = projectWithCommand('privacy-hook-list-')
  writeFileSync(join(root, 'NOTES.md'), 'MARK-LISTED-FILE\n')
  const bodies = capture('rewritten')
  for (const [extraContextFiles, sent] of [['NOTES.md', true], ['', false]] as const) {
    const worker = await mountWorker(main, { host: hostOfProject({ autoEnhanceMode: 'ai', allowGit: false, extraContextFiles }, root) })
    // The panel's run reads the project with the list as it is; the prompt after the change comes before the next run.
    if (sent) await worker.request('prompt.enhance', { prompt: 'write the release notes', level: 'standard' })
    await worker.hooks.fire('agent.prompt.before', hookPrompt('write the release notes please'))
    assert.equal(textIn(bodies.at(-1)).includes('MARK-LISTED-FILE'), sent, `the list is "${extraContextFiles}"`)
    await worker.deactivate()
    await forgetTerminals()
  }
  assert.equal(bodies.length, 3)
})
