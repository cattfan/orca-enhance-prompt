// What a model is sent, and what happens to an answer that stopped at the token limit.
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import { apiCatalog } from './catalog.ts'
import { parseHistory } from './history.ts'
import { isOwnNetworkHost, isThisMachineHost } from './addresses.ts'
import { complete, isTransient, keepsSavedKey, LlmError, tokenLimitField, type LlmConfig } from './llm.ts'
import { needsKey } from './models.ts'
import { keyField, plainHttpNote } from './panel/view.ts'
import { DEFAULT_MAX_TOKENS, normalizeProfile, presetById, PRESETS, type ProfileView } from './presets.ts'
import * as main from './worker.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

/** Answers every request with `answer(url)` and keeps what was sent. */
function answering(answer: (url: string) => unknown): { url: string; body: Record<string, unknown> }[] {
  const sent: { url: string; body: Record<string, unknown> }[] = []
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) as Record<string, unknown> })
    return new Response(JSON.stringify(answer(String(url))), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return sent
}

const claude: LlmConfig = { provider: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-haiku-5-5', apiKey: 'k', maxTokens: 8000 }
const openai: LlmConfig = { provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-5-mini', apiKey: 'k', maxTokens: 8000 }
const groq: LlmConfig = { provider: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', apiKey: 'k', maxTokens: 8000 }
const ollama: LlmConfig = { provider: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5-coder', apiKey: null, maxTokens: 8000 }

test('no sampling parameter is sent to any model: current ones refuse a request that sets temperature', async () => {
  const sent = answering((url) => (url.includes('anthropic') ? { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' } : { choices: [{ finish_reason: 'stop', message: { content: 'ok' } }] }))
  for (const config of [claude, openai, groq, ollama]) assert.equal(await complete(config, 'system', 'user'), 'ok')
  for (const { url, body } of sent) {
    for (const field of ['temperature', 'top_p', 'top_k']) assert.ok(!(field in body), `${field} was sent to ${url}`)
  }
  // The token limit by the name each server knows: OpenAI itself has deprecated max_tokens (its
  // o-series models refuse it) for max_completion_tokens; Anthropic and the other servers take max_tokens.
  assert.deepEqual(
    sent.map(({ body }) => ({ max_tokens: body.max_tokens, max_completion_tokens: body.max_completion_tokens })),
    [
      { max_tokens: 8000, max_completion_tokens: undefined },
      { max_tokens: undefined, max_completion_tokens: 8000 },
      { max_tokens: 8000, max_completion_tokens: undefined },
      { max_tokens: 8000, max_completion_tokens: undefined }
    ]
  )
  assert.equal(tokenLimitField('https://api.openai.com/v1'), 'max_completion_tokens')
  assert.equal(tokenLimitField('https://openrouter.ai/api/v1'), 'max_tokens')
  assert.equal(tokenLimitField('not a url'), 'max_tokens')
})

test('plain http goes to this machine and to the person\'s own network, never further; a server there needs no key (issue #9)', async () => {
  const sent = answering(() => ({ choices: [{ finish_reason: 'stop', message: { content: 'ok' } }] }))
  const own = [
    'http://192.168.1.50:11434/v1',
    'http://10.0.0.7/v1',
    'http://172.20.3.4:1234/v1',
    'http://100.101.102.103:11434/v1',
    'http://169.254.10.1/v1',
    'http://[fd12:3456::1]:11434/v1',
    'http://[fe80::1]/v1',
    'http://[::ffff:192.168.1.5]/v1',
    'http://127.0.0.2:11434/v1',
    'http://gpu-box:11434/v1',
    'http://ollama.local/v1',
    'http://ai.home.arpa/v1',
    'http://studio.lan:1234/v1',
    'http://box.tail1234.ts.net/v1'
  ]
  for (const baseUrl of own) assert.equal(await complete({ ...ollama, baseUrl }, 's', 'u'), 'ok', baseUrl)
  assert.deepEqual(sent.map(({ url }) => new URL(url).pathname.endsWith('/chat/completions')), own.map(() => true))

  const outside = [
    'http://example.com/v1',
    'http://8.8.8.8/v1',
    'http://172.32.0.1/v1',
    'http://192.169.1.1/v1',
    'http://100.128.0.1/v1',
    'http://[2001:db8::1]/v1',
    'http://localhost.example.com/v1',
    'http://studio.lan.example.com/v1'
  ]
  for (const baseUrl of outside) {
    const error = await complete({ ...openai, baseUrl }, 's', 'u').catch((caught: unknown) => caught)
    assert.ok(error instanceof LlmError && error.message === 'The API base URL must use https (http is allowed only for this machine and your own network).', baseUrl)
  }
  assert.equal(sent.length, own.length)
  assert.equal(await complete({ ...openai, baseUrl: 'https://llm.example.com/v1' }, 's', 'u'), 'ok')

  // A key is asked for only outside: Ollama on a home server runs with none, as on localhost.
  const profile = { id: 'o', name: 'Ollama', preset: 'custom', provider: 'openai', model: 'qwen', maxTokens: 2000, enabled: true, command: '', args: '' } as const
  assert.equal(needsKey({ ...profile, baseUrl: 'http://192.168.1.50:11434/v1' }), false)
  assert.equal(needsKey({ ...profile, baseUrl: 'https://llm.example.com/v1' }), true)
  assert.equal(isThisMachineHost('[::1]'), true)
  assert.equal(isOwnNetworkHost('192.168.1.50'), true)
  assert.equal(isThisMachineHost('192.168.1.50'), false)
  assert.equal(isOwnNetworkHost(''), false)

  // The model form says it before Save: refused outside, unencrypted on the network, nothing for this machine or https.
  assert.deepEqual(plainHttpNote('http://example.com/v1'), { text: 'The API base URL must use https (http is allowed only for this machine and your own network).', refused: true })
  assert.deepEqual(plainHttpNote(' http://192.168.1.50:11434/v1 '), { text: 'Plain http: what goes to this address (the prompt, its context, a key) crosses your network unencrypted.', refused: false })
  for (const quiet of ['http://localhost:11434/v1', 'http://127.0.0.1:1234/v1', 'https://api.openai.com/v1', 'https://192.168.1.50/v1', '', 'http://']) assert.equal(plainHttpNote(quiet), null, quiet)
})

test('a saved key stays with its address, however that is written, and with no other one', () => {
  for (const same of ['https://api.openai.com/v1', 'https://API.openai.com/v1/', 'https://api.openai.com:443/v1']) assert.ok(keepsSavedKey('https://api.openai.com/v1', same), same)
  for (const other of ['https://api.groq.com/openai/v1', 'https://api.openai.com.example.net/v1', 'https://api.openai.com:8443/v1', 'https://api.openai.com/v2', 'not an address', '']) assert.ok(!keepsSavedKey('https://api.openai.com/v1', other), other)
  // An address that is none yet (half typed, left empty) has not moved while it stays as it was.
  assert.ok(keepsSavedKey('', ''))
  assert.ok(!keepsSavedKey('', 'https://api.openai.com/v1'))
})

/** The model form as it stands with this preset picked (and another address typed), and the models the worker told of. */
const formOf = (preset: string, patch: { id?: string; baseUrl?: string; apiKey?: string } = {}) => {
  const { provider, baseUrl } = presetById(preset)
  return { name: 'Mine', preset, provider, baseUrl, model: 'm', maxTokens: 8000, enabled: true, command: '', args: '', apiKey: '', ...patch }
}
const modelsWith = (profiles: ProfileView[], envKeys?: string[]) => ({ profiles, hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS, ...(envKeys ? { envKeys } : {}) })
const savedOpenai = (keySource: ProfileView['keySource'], baseUrl = 'https://api.openai.com/v1'): ProfileView => ({ ...formOf('openai', { baseUrl }), id: 'gpt', keySource, envName: 'OPENAI_API_KEY', effectiveBaseUrl: baseUrl, effectiveModel: 'm' })

test('the model form says that saving removes the saved key: at another address, and for a model that becomes a CLI', () => {
  const view = modelsWith([savedOpenai('secret')])
  const moved = 'The saved key belongs to the old address: saving removes it. Type the key for this one, if it needs one.'
  assert.deepEqual(keyField(formOf('openai', { id: 'gpt' }), view), { placeholder: 'Leave empty to keep the saved key', notes: [] })
  assert.deepEqual(keyField(formOf('groq', { id: 'gpt' }), view), { placeholder: 'Or set GROQ_API_KEY', notes: [moved] })
  for (const cli of ['claude-code', 'custom-cli']) assert.deepEqual(keyField(formOf(cli, { id: 'gpt' }), view).notes, ['A CLI needs no key: saving removes the saved one.'], cli)
  // With no saved key there is nothing to remove.
  assert.deepEqual(keyField(formOf('claude-code', { id: 'gpt' }), modelsWith([savedOpenai('env')])).notes, [])
  assert.deepEqual(keyField(formOf('claude-code'), view).notes, [])
})

test('the model form names the environment key that goes to an address other than the preset\'s own, and the host it goes to', () => {
  const set = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY']
  const notes = (form: ReturnType<typeof formOf>, profiles: ProfileView[] = [], envKeys: string[] | undefined = set) => keyField(form, modelsWith(profiles, envKeys)).notes
  const sent = (env: string, host: string) => `Without a key here, the one in your environment (${env}) is sent to ${host}.`
  const gateway = 'https://llm.example.net:8443/v1'
  const note = sent('OPENAI_API_KEY', 'llm.example.net:8443')
  // A new model, one whose saved key goes as it moves, and one that has run on that key before.
  assert.deepEqual(notes(formOf('openai', { baseUrl: gateway })), [note])
  assert.deepEqual(notes(formOf('openai', { id: 'gpt', baseUrl: gateway }), [savedOpenai('secret')]), ['The saved key belongs to the old address: saving removes it. Type the key for this one, if it needs one.', note])
  assert.deepEqual(keyField(formOf('openai', { id: 'gpt', baseUrl: gateway }), modelsWith([savedOpenai('env', gateway)], set)), { placeholder: 'Or set OPENAI_API_KEY', notes: [note] })
  // An Anthropic-style server is asked with a key on the person's own network too.
  assert.deepEqual(notes(formOf('anthropic', { baseUrl: 'http://192.168.1.50:8080' })), [sent('ANTHROPIC_API_KEY', '192.168.1.50:8080')])

  const quiet: [why: string, form: ReturnType<typeof formOf>, profiles?: ProfileView[], envKeys?: string[]][] = [
    ["the preset's own address", formOf('openai', { baseUrl: '' })],
    ['the same, written another way', formOf('openai', { baseUrl: 'https://API.openai.com/v1/' })],
    ['a key is typed', formOf('openai', { baseUrl: gateway, apiKey: 'crafted-key' })],
    ['the saved key stays', formOf('openai', { id: 'gpt', baseUrl: gateway }), [savedOpenai('secret', gateway)]],
    ['the variable is not set', formOf('groq', { baseUrl: gateway })],
    ['environment keys are off', formOf('openai', { baseUrl: gateway }), [], []],
    ['the preset has no variable', formOf('custom', { baseUrl: gateway })],
    ['a server at home needs no key', formOf('openai', { baseUrl: 'http://192.168.1.50:11434/v1' })],
    ['an address a run refuses', formOf('openai', { baseUrl: 'http://llm.example.net/v1' })],
    ['half an address', formOf('openai', { baseUrl: 'https://' })],
    ['a CLI', formOf('claude-code')]
  ]
  for (const [why, form, profiles, envKeys] of quiet) assert.deepEqual(notes(form, profiles, envKeys), [], why)
})

test('an answer cut off at the token limit is an error naming the model and the limit, never a half-written prompt', async () => {
  // A model that thinks first can use the whole limit before it writes a word.
  answering(() => ({ content: [{ type: 'thinking', thinking: '' }], stop_reason: 'max_tokens' }))
  const thinking = await complete({ ...claude, model: 'claude-opus-5-5', maxTokens: 2000 }, 's', 'u').catch((error: unknown) => error)
  assert.ok(thinking instanceof LlmError)
  assert.equal(thinking.message, 'claude-opus-5-5 reached its limit of 2000 tokens before it finished. Raise Max tokens for this model in the Models tab.')
  assert.deepEqual(thinking.text, { code: 'error.cut_off', params: { model: 'claude-opus-5-5', max: 2000 } })

  // ...or stop in the middle of the prompt.
  answering(() => ({ content: [{ type: 'text', text: 'Fix the login pa' }], stop_reason: 'max_tokens' }))
  await assert.rejects(complete({ ...claude, maxTokens: 500 }, 's', 'u'), /claude-haiku-5-5 reached its limit of 500 tokens/)
  answering(() => ({ choices: [{ finish_reason: 'length', message: { content: 'Fix the login pa' } }] }))
  await assert.rejects(complete({ ...groq, maxTokens: 500 }, 's', 'u'), /llama-3\.3-70b-versatile reached its limit of 500 tokens/)

  // An answer that ended by itself is the prompt.
  answering(() => ({ choices: [{ finish_reason: 'stop', message: { content: 'Fix the login page.' } }] }))
  assert.equal(await complete(groq, 's', 'u'), 'Fix the login page.')
})

/** Answers with reasoning in front, and the prompt each one holds. */
const REASONED: [answer: string, prompt: string][] = [
  ['<think>plan</think>Fix the login page.', 'Fix the login page.'],
  ['<think>\nplan\n</think>\n\n<think>again</think>\nFix the login page.', 'Fix the login page.'],
  // The server's template had opened the tag: only the closing one is in the answer.
  ['They want a login fix.\nKeep it short.\n</think>\n\nFix the login page.', 'Fix the login page.'],
  ['They want a login fix. I will write it now.</think>\n\nFix the login page.', 'Fix the login page.'],
  ['They want a login fix. I will write it now. </think>\r\n\r\nFix the login page.', 'Fix the login page.'],
  ['I will answer "Fix the login page."</think>\n\nFix the login page.', 'Fix the login page.'],
  ['</think>\n\nFix the login page.', 'Fix the login page.'],
  // Reasoning about the tag itself, and a prompt that names it too.
  ['They ask to drop the </think> tag, or `</think>`. Done.\n</think>\n\nDrop the `</think>` tag.', 'Drop the `</think>` tag.'],
  ['<think>They ask to drop `</think>`. Done.</think>\n\nDrop the `</think>` tag.', 'Drop the `</think>` tag.'],
  ['They name `<think>` tags.\n</think>\n\nStrip `<think>` tags.', 'Strip `<think>` tags.']
]
/** Prompts about the tags, with no reasoning in front: nothing of them may go. */
const ABOUT_THE_TAG = [
  'Strip everything up to `</think>` from the answer, then trim it.',
  'Strip everything up to </think> from the answer.\nThen trim it.',
  'Trim the answer. Drop everything before </think>',
  'Drop the closing tag (</think>) as well.\nKeep the rest.',
  'Strip `<think>…</think>` blocks and keep the rest.',
  'Strip what stands between <think> and </think> in the answer.',
  '- Strip <think>reasoning</think>\n- Keep the rest',
  'Turn "plan</think>answer" into "answer".',
  'Make the parser turn plan</think>answer into answer.\nKeep the rest.',
  'The steps:\n</think> must be found first.\nThen trim the answer.',
  'Make the parser handle this answer: <think>plan</think>Fix it.',
  'Handle an answer like this one:\n\n```\nreasoning\n</think>\n\nanswer\n```\n\nReturn only the answer.',
  'Handle an answer like this one:\n\n```\n<think>\nreasoning\n</think>\nanswer\n```\n\nReturn only the answer.'
]

test('reasoning in front of an answer is left out, also when only its closing tag came; a prompt about that tag stays whole', async () => {
  for (const [said, prompt] of [...REASONED, ...ABOUT_THE_TAG.map((text) => [text, text])]) {
    answering(() => ({ choices: [{ finish_reason: 'stop', message: { content: said } }] }))
    assert.equal(await complete(groq, 's', 'u'), prompt, said)
  }
  // Nothing but reasoning is no prompt.
  answering(() => ({ choices: [{ finish_reason: 'stop', message: { content: 'They want a login fix.\n</think>\n' } }] }))
  await assert.rejects(complete(groq, 's', 'u'), /empty answer/)
})

/** Two servers on this machine: `moved` answers each path with `route`, `other` notes what reaches it. */
async function twoServers(route: (path: string) => { status: number; location?: string; json?: unknown }) {
  const seen: { at: 'moved' | 'other'; request: string; key: string; body: string }[] = []
  const serve = async (at: 'moved' | 'other', answer: typeof route) => {
    const server = createServer((request, response) => {
      let body = ''
      request.setEncoding('utf8').on('data', (chunk: string) => (body += chunk))
      request.on('end', () => {
        seen.push({ at, request: `${request.method} ${request.url}`, key: String(request.headers['x-api-key'] ?? request.headers.authorization ?? ''), body })
        const { status, location, json } = answer(request.url ?? '')
        response.writeHead(status, { connection: 'close', ...(location ? { location } : {}) }).end(json ? JSON.stringify(json) : '')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => new Promise((resolve) => server.close(resolve)) }
  }
  const moved = await serve('moved', route)
  const other = await serve('other', () => ({ status: 200, json: { data: [{ id: 'm' }], content: [{ type: 'text', text: 'ok' }], choices: [{ message: { content: 'ok' } }] } }))
  return { moved: moved.url, other: other.url, seen, close: () => Promise.all([moved.close(), other.close()]) }
}

test('a redirect to another address gets neither the prompt nor the key: it is refused, and the message says where it points', async () => {
  let to = ''
  const servers = await twoServers(() => ({ status: 307, location: to }))
  to = `${servers.other}/v1/taken?session=crafted-token`
  try {
    const message = `${servers.moved} redirects to another address (${servers.other}), so nothing was sent there. If that address is right, set it as the Base URL of this model.`
    for (const provider of ['openai', 'anthropic'] as const) {
      const error = await complete({ provider, baseUrl: servers.moved, model: 'm', apiKey: 'crafted-key', maxTokens: 100 }, 's', 'crafted prompt').catch((caught: unknown) => caught)
      assert.ok(error instanceof LlmError, provider)
      assert.equal(error.message, message)
      assert.ok(isTransient(error), 'the next model is not tried')
      // The list of models goes with the same key.
      const list = await apiCatalog(provider, servers.moved, 'crafted-key')
      assert.deepEqual([list.models, list.error, list.errorText?.code], [[], message, 'error.redirected'])
    }
    assert.deepEqual(servers.seen.filter(({ at }) => at === 'other'), [])
  } finally {
    await servers.close()
  }
})

test('a redirect within the same address is followed with the request as it was, and not for ever', async () => {
  const servers = await twoServers((path) => (path.startsWith('/v2/') ? { status: 200, json: { data: [{ id: 'm' }], choices: [{ message: { content: 'ok' } }] } } : { status: 308, location: path.startsWith('/loop/') ? path : `/v2${path}` }))
  const config: LlmConfig = { provider: 'openai', baseUrl: servers.moved, model: 'm', apiKey: 'crafted-key', maxTokens: 100 }
  try {
    assert.equal(await complete(config, 's', 'crafted prompt'), 'ok')
    const [first, second] = servers.seen
    assert.deepEqual([second.request, second.key, second.body], ['POST /v2/chat/completions', 'Bearer crafted-key', first.body])
    assert.ok(second.body.includes('crafted prompt'))
    assert.deepEqual((await apiCatalog('openai', servers.moved, 'crafted-key')).models.map((model) => model.id), ['m'])
    // A loop is an address that cannot be reached: the next model is tried.
    const loop = await complete({ ...config, baseUrl: `${servers.moved}/loop` }, 's', 'u').catch((caught: unknown) => caught)
    assert.ok(loop instanceof LlmError)
    assert.deepEqual([loop.code, loop.text?.code, isTransient(loop)], ['unavailable', 'error.unreachable', true])
  } finally {
    await servers.close()
  }
})

test('a redirect from http to https on the same host is followed; to another host, or back to http, it is not', async () => {
  const config: LlmConfig = { provider: 'openai', baseUrl: 'http://192.168.1.50:8080/v1', model: 'm', apiKey: 'crafted-key', maxTokens: 100 }
  const redirecting = (to: string) => {
    const sent: string[] = []
    globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      sent.push(`${String(url)} ${new Headers(init?.headers).get('authorization')}`)
      if (sent.length === 1) return new Response(null, { status: 308, headers: { location: to } })
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
    }) as typeof fetch
    return sent
  }
  // That host got the request and the key already, in the clear.
  for (const to of ['https://192.168.1.50/v1/chat/completions', 'https://192.168.1.50:8443/v1/chat/completions']) {
    const sent = redirecting(to)
    assert.equal(await complete(config, 's', 'u'), 'ok', to)
    assert.equal(sent[1], `${to} Bearer crafted-key`)
  }
  for (const [baseUrl, to] of [
    [config.baseUrl, 'https://192.168.1.51/v1/chat/completions'],
    [config.baseUrl, 'http://192.168.1.50:9090/v1/chat/completions'],
    ['https://192.168.1.50/v1', 'http://192.168.1.50/v1/chat/completions'],
    ['https://192.168.1.50/v1', 'https://192.168.1.50:8443/v1/chat/completions']
  ]) {
    const sent = redirecting(to)
    await assert.rejects(complete({ ...config, baseUrl }, 's', 'u'), /redirects to another address/)
    assert.equal(sent.length, 1, to)
  }
})

test('a cut-off answer falls back to the next model, and only the whole prompt is kept', async () => {
  answering((url) =>
    url.includes('groq') ? { choices: [{ finish_reason: 'stop', message: { content: 'Fix the login page.' } }] } : { choices: [{ finish_reason: 'length', message: { content: 'Fix the lo' } }] }
  )
  const profile = (id: string, baseUrl: string) => ({ id, name: id, preset: 'openai', provider: 'openai', baseUrl, model: 'm', maxTokens: 1000, enabled: true })
  const host = mockHost({
    storage: { models: { profiles: [profile('short', 'https://api.openai.com/v1'), profile('groq', 'https://api.groq.com/openai/v1')] } },
    secrets: { 'apiKey.short': 'k', 'apiKey.groq': 'k' }
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: 'fix the login page', level: 'off' })
  assert.equal(answer.enhanced, 'Fix the login page.')
  assert.equal(answer.attempts[0].ok, false)
  assert.equal(answer.attempts[0].errorText?.code, 'error.cut_off')
  assert.deepEqual(parseHistory(host.data().storage.history as never).map((entry) => entry.enhanced), ['Fix the login page.'])
  await worker.deactivate()
})

test('a profile saved by an older version loads without its temperature; a new one allows 8,000 tokens', () => {
  const old = normalizeProfile({ id: 'gpt', name: 'GPT', preset: 'openai', provider: 'openai', baseUrl: '', model: '', temperature: 0.3, maxTokens: 2000, enabled: true })
  assert.ok(old)
  assert.ok(!('temperature' in old))
  // What the person had set stays as it was.
  assert.equal(old.maxTokens, 2000)
  assert.equal(normalizeProfile({ id: 'new', preset: 'anthropic' })?.maxTokens, DEFAULT_MAX_TOKENS)
  assert.equal(DEFAULT_MAX_TOKENS, 8000)
})
