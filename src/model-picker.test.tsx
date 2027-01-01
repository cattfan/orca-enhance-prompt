// The composer's model menu: every model of every enabled profile, like the menu in ChatGPT or Claude.
import { read } from 'orca'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { enhanceNow } from './panel/actions.ts'
import { catalogs, draft, modelChoice, put } from './panel/state.ts'
import { mountPanel } from './panel/testing.ts'
import { currentModelValue, modelMenu, modelOptions, pickModel } from './panel/view.ts'
import { PRESETS, type ProfileView } from './presets.ts'
import * as main from './worker.ts'

const claude: ProfileView = {
  id: 'claude',
  name: 'Claude Code',
  preset: 'claude-code',
  provider: 'cli',
  baseUrl: '',
  model: 'haiku',
  maxTokens: 2000,
  enabled: true,
  command: '',
  args: '',
  keySource: 'subscription',
  envName: '',
  effectiveBaseUrl: '',
  effectiveModel: 'haiku'
}
const codex: ProfileView = { ...claude, id: 'codex', name: 'Codex', preset: 'codex', model: '', effectiveModel: '' }

test('lists each model of each profile and sends the one you pick', async () => {
  const sent: { profileId?: string | null; model?: string }[] = []
  const host = mockHost({
    requests: {
      'models.get': { profiles: [claude, codex], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'targets.list': { targets: [] },
      'models.detect': { found: [] },
      'models.catalog': ({ preset }: { preset: string }) => ({
        models:
          preset === 'claude-code'
            ? [
                { id: 'claude-opus-5-6', label: 'Opus 5.6', description: 'For complex work and everyday tasks', alias: 'opus' },
                { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6', alias: 'sonnet', isDefault: true },
                { id: 'claude-haiku-5-5', label: 'Haiku 5.5', alias: 'haiku' },
                { id: 'claude-opus-5-5', label: 'Opus 5.5', description: 'For complex work and everyday tasks' }
              ]
            : [{ id: 'gpt-6.1-sol', label: 'GPT-6.1-Sol' }, { id: 'openai/gpt-5', label: 'OpenAI: GPT-5' }],
        source: 'test',
        fetchedAt: 1
      }),
      'prompt.enhance': (input) => {
        sent.push(input)
        return { enhanced: 'ok', model: input.model ?? 'haiku', profileName: 'Claude Code', ms: 1, attempts: [], context: [], notes: [] }
      }
    }
  })
  const view = await mountPanel(host)
  assert.deepEqual(
    modelMenu().map((option) => option.label),
    [
      'Auto (fallback)',
      'Claude Code · Opus 5.6',
      'Claude Code · Sonnet 5.6',
      // The profile's saved "haiku" is shown as the model it is.
      'Claude Code · Haiku 5.5 · default',
      'Claude Code · Opus 5.5',
      'Codex · CLI default',
      'Codex · GPT-6.1-Sol',
      'Codex · OpenAI: GPT-5'
    ]
  )
  // Nothing picked yet: Auto, and no profile or model is named in the request.
  assert.equal(currentModelValue(), 'auto')

  pickModel('claude|claude-opus-5-5')
  assert.equal(currentModelValue(), 'claude|claude-opus-5-5')
  put(draft, 'fix it')
  await enhanceNow()
  assert.equal(sent.at(-1)?.model, 'claude-opus-5-5')

  // A short name picked in an earlier version still stands for its model.
  put(modelChoice, 'opus')
  assert.equal(currentModelValue(), 'claude|claude-opus-5-6')
  await enhanceNow()
  assert.equal(sent.at(-1)?.profileId, 'claude')
  assert.equal(sent.at(-1)?.model, 'opus')

  // The profile's own model is sent as no override, so editing the profile later still applies.
  pickModel('claude|claude-haiku-5-5')
  assert.equal(currentModelValue(), 'claude|claude-haiku-5-5')
  assert.deepEqual(modelOptions(read(catalogs).claude, 'haiku').map((option) => option.label), ['Opus 5.6 — For complex work and everyday tasks', 'Sonnet 5.6 · your default', 'Haiku 5.5', 'Opus 5.5 — For complex work and everyday tasks'])
  await enhanceNow()
  assert.equal(sent.at(-1)?.profileId, 'claude')
  assert.equal(sent.at(-1)?.model, undefined)

  // Back to Auto: the chain decides, no profile is forced.
  pickModel('auto')
  await enhanceNow()
  assert.equal(sent.at(-1)?.profileId, null)
  assert.equal(sent.at(-1)?.model, undefined)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('the worker runs the picked model on the picked profile only', async () => {
  const calls: { url: string; model: string }[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body))
    calls.push({ url: String(url), model: body.model })
    return new Response(JSON.stringify({ choices: [{ message: { content: 'done' } }] }), { status: 200 })
  }) as typeof fetch
  try {
    const profile = { id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }
    const host = mockHost({ storage: { models: { profiles: [profile] } }, secrets: { 'apiKey.oa': 'k' }, results: { 'workspace.readContext': null } })
    const worker = await mountWorker(main, { host })
    const answer = await worker.request('prompt.enhance', { prompt: 'x y z', level: 'off', profileId: 'oa', model: 'gpt-4.1' })
    assert.equal(calls[0].model, 'gpt-4.1')
    assert.equal(answer.model, 'gpt-4.1')
    // Saved profile untouched.
    const view = await worker.request('models.get')
    assert.equal(view.profiles[0].model, 'gpt-4.1-mini')
    await worker.deactivate()
  } finally {
    globalThis.fetch = realFetch
  }
})
