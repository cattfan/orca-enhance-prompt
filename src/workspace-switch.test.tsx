// An enhanced prompt belongs to the project (workspace) it was written in: switching projects while
// it is being written, or after, never puts it in front of another project's agent.
import { read, set } from 'orca'
import { assert, mockHost, test, type MockRequests, type TestPanel } from 'orca/testing'
import { attach, cancel, clearResult, copyContext, enhanceNow, enhanceOrSend, pickWorkspace, previewContext, refreshTargets, runNoticeAction, send, toggleItem } from './panel/actions.ts'
import { busy, contextShown, draft, excluded, files, lastRun, notice, parked, put, result, run, target, targets, workspaceChoices, workspaceKey, type AttachedFile } from './panel/state.ts'
import { mountPanel } from './panel/testing.ts'
import { PRESETS, type ProfileView } from './presets.ts'

type Space = { id: string; name: string; agent: string; terminal: string }
const A: Space = { id: 'ws-a', name: 'app-a', agent: 'Claude A', terminal: 'term-a' }
const B: Space = { id: 'ws-b', name: 'app-b', agent: 'Claude B', terminal: 'term-b' }
const C: Space = { id: 'ws-c', name: 'app-c', agent: 'Claude C', terminal: 'term-c' }

const gpt: ProfileView = {
  id: 'gpt', name: 'gpt', preset: 'openai', provider: 'openai', baseUrl: '', model: '', maxTokens: 2000, enabled: true,
  command: '', args: '', effectiveBaseUrl: 'https://api.openai.com/v1', effectiveModel: 'gpt-4.1-mini', keySource: 'secret', envName: ''
}

const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !check(); i++) await wait(10)
  assert.ok(check(), 'timed out waiting')
}

/** A panel host whose focused project can be switched, and whose Enhance answers when told to. */
function world() {
  let focused = A
  const pending: { prompt: string; resolve: (text: string) => void }[] = []
  const sent: { terminalId: string; text: string }[] = []
  const requests: MockRequests = {
    'models.get': { profiles: [gpt], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
    'models.detect': { found: [] },
    'models.catalog': { models: [], source: '', fetchedAt: 1 },
    'rules.get': { rules: [], structures: [] },
    'targets.list': () => ({
      targets: [{ terminalId: focused.terminal, label: `${focused.agent} · waiting`, agent: 'claude' }],
      workspace: focused.name,
      workspaceId: focused.id
    }),
    'prompt.enhance': (input) =>
      new Promise((resolve) => {
        pending.push({
          prompt: input.prompt,
          resolve: (text) => resolve({ enhanced: text, model: 'm', profileName: 'gpt', ms: 5, attempts: [], context: [], notes: [] })
        })
      }),
    'prompt.send': (input) => {
      sent.push({ terminalId: input.terminalId, text: input.text })
      return { accepted: true }
    }
  }
  return {
    host: mockHost({ requests }),
    pending,
    sent,
    /** Focuses a project as Orca does: the event, then the panel asks for its terminals. Not awaited:
     *  the panel cannot settle while an Enhance is still waiting for its answer. */
    switchTo: (view: TestPanel, space: Space) => {
      focused = space
      return view.emit('workspace.changed', { context: { branch: 'main', displayName: space.name, terminals: [{ id: space.terminal, title: space.agent }] } })
    }
  }
}

/** The enhanced prompt the composer shows (the result card is drawn only when there is one). */
const shownResult = () => read(result) || null
const draftText = () => read(draft)
/** Pressing Send: whatever the composer shows goes to the terminal it shows. Nothing shown, nothing sent. */
const pressSend = () => send(read(result))

/** Runs a test body with every still-waiting answer released at the end, so a failure never hangs. */
async function scenario(body: (view: TestPanel, w: ReturnType<typeof world>) => Promise<void>) {
  const w = world()
  const view = await mountPanel(w.host)
  try {
    await body(view, w)
    assert.deepEqual(view.errors, [])
  } finally {
    for (const answer of w.pending) answer.resolve('')
    await view.unmount()
  }
}

test('switching projects while the prompt is being written: it lands in its own project, never in the other one', () =>
  scenario(async (view, w) => {
    put(draft, 'fix login in app A')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)

    // The person moves to project B before the answer comes back: the run still says whose it is
    // (the card in B reads "Writing the prompt for app-a…").
    const switching = w.switchTo(view, B)
    await wait()
    assert.equal(read(workspaceKey), B.id)
    assert.deepEqual(read(run)?.workspace, { key: A.id, name: A.name })
    assert.equal(read(run)?.status, 'running')
    w.pending[0].resolve('Enhanced for A')
    await Promise.all([enhancing, switching])
    await view.settled()

    // B shows neither A's prompt nor A's result, so Send cannot paste it into B's agent.
    assert.equal(shownResult(), null, 'project B shows the prompt written for A')
    assert.notEqual(draftText(), 'fix login in app A')
    assert.match(read(notice)?.text ?? '', /kept for app-a/)
    assert.equal(read(target), B.terminal)
    await pressSend()
    assert.deepEqual(w.sent, [])

    // Back in A, the result is there and goes to A's agent.
    await w.switchTo(view, A)
    await view.settled()
    assert.equal(shownResult(), 'Enhanced for A')
    assert.equal(draftText(), 'fix login in app A')
    await pressSend()
    assert.deepEqual(w.sent, [{ terminalId: A.terminal, text: 'Enhanced for A' }])
  }))

test('a finished prompt stays in its project: a project opened for the first time starts empty', () =>
  scenario(async (view, w) => {
    put(draft, 'task for A')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)
    w.pending[0].resolve('Enhanced for A')
    await enhancing
    assert.equal(shownResult(), 'Enhanced for A')
    assert.ok(read(lastRun))

    // B has never been opened: nothing of A's shows there, so nothing of A's can be sent from there.
    await w.switchTo(view, B)
    await view.settled()
    assert.equal(read(workspaceKey), B.id)
    assert.equal(shownResult(), null)
    assert.equal(draftText(), '')
    assert.equal(read(lastRun), null)
    await pressSend()
    assert.deepEqual(w.sent, [])

    // A still has all of it.
    await w.switchTo(view, A)
    await view.settled()
    assert.equal(shownResult(), 'Enhanced for A')
    assert.equal(draftText(), 'task for A')
    assert.ok(read(lastRun))
  }))

test('back and forth over several projects: each keeps its own draft and result', () =>
  scenario(async (view, w) => {
    put(draft, 'task for A')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)
    const toB = w.switchTo(view, B)
    await wait()
    const toC = w.switchTo(view, C)
    await wait()
    w.pending[0].resolve('Enhanced for A')
    await Promise.all([enhancing, toB, toC])
    await view.settled()
    assert.equal(shownResult(), null)
    put(draft, 'task for C')

    // B runs its own Enhance while A's result waits for A.
    await w.switchTo(view, B)
    await view.settled()
    assert.equal(shownResult(), null)
    assert.equal(draftText(), '')
    put(draft, 'task for B')
    const enhancingB = enhanceNow()
    await until(() => w.pending.length === 2)
    assert.equal(w.pending[1].prompt, 'task for B')
    w.pending[1].resolve('Enhanced for B')
    await enhancingB
    await view.settled()
    assert.equal(shownResult(), 'Enhanced for B')
    await pressSend()

    await w.switchTo(view, C)
    await view.settled()
    assert.equal(shownResult(), null)
    assert.equal(draftText(), 'task for C')
    await w.switchTo(view, A)
    await view.settled()
    assert.equal(shownResult(), 'Enhanced for A')
    await pressSend()
    assert.deepEqual(w.sent, [
      { terminalId: B.terminal, text: 'Enhanced for B' },
      { terminalId: A.terminal, text: 'Enhanced for A' }
    ])
  }))

test('a project removed before its answer comes back: the answer goes nowhere else', () =>
  scenario(async (view, w) => {
    put(draft, 'task for A')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)
    const toB = w.switchTo(view, B)
    await wait()
    const removed = view.emit('workspace.removed', { workspaceId: A.id, kind: 'worktree', path: '/repo/a' })
    await wait()
    w.pending[0].resolve('Enhanced for A')
    await Promise.all([enhancing, toB, removed])
    await view.settled()
    assert.equal(shownResult(), null)
    assert.match(read(notice)?.text ?? '', /is closed, so its enhanced prompt was dropped/)
    await w.switchTo(view, C)
    await view.settled()
    assert.equal(shownResult(), null)
    await pressSend()
    assert.deepEqual(w.sent, [])
  }))

test('a project that is open again after Orca removed it is not a closed one: its answer is kept for it', () =>
  scenario(async (view, w) => {
    // A folder taken out of Orca and added back keeps its id.
    await view.emit('workspace.removed', { workspaceId: A.id, kind: 'folder', path: '/repo/a' })
    await w.switchTo(view, B)
    await view.settled()
    await w.switchTo(view, A)
    await view.settled()
    put(draft, 'task for A')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)
    const toB = w.switchTo(view, B)
    await wait()
    w.pending[0].resolve('Enhanced for A')
    await Promise.all([enhancing, toB])
    await view.settled()
    assert.match(read(notice)?.text ?? '', /is kept for app-a: go back to that project to send it/)
    await w.switchTo(view, A)
    await view.settled()
    assert.equal(shownResult(), 'Enhanced for A')
  }))

test('a project Orca removes is forgotten, although the event names it by another id than the panel knows it by', async () => {
  // The panel knows a project by the id workspace.list answers ("identity:…"); workspace.removed
  // carries the worktree's own id and its folder, written with the other kind of slash.
  const one = { id: 'identity:wt2:local:1111', path: 'C:/work/one', terminal: 'term-1' }
  const two = { id: 'identity:wt2:local:2222', path: 'C:/work/two', terminal: 'term-2' }
  let focused = one
  const host = mockHost({
    requests: {
      'models.get': { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'models.detect': { found: [] },
      'rules.get': { rules: [], structures: [] },
      'targets.list': () => ({ targets: [{ terminalId: focused.terminal, label: 'Claude · waiting', agent: 'claude' }], workspace: 'main', workspaceId: focused.id, workspacePath: focused.path })
    }
  })
  const view = await mountPanel(host)
  put(draft, 'a task for the first project')
  focused = two
  await view.emit('workspace.changed', { context: { branch: 'main', displayName: 'main', terminals: [{ id: two.terminal, title: 'Claude' }] } })
  await view.settled()
  assert.equal(read(parked)[one.id]?.draft, 'a task for the first project')
  await view.emit('workspace.removed', { workspaceId: 'repo-one::C:\\work\\one', kind: 'worktree', path: 'C:\\work\\one' })
  await view.settled()
  assert.equal(read(parked)[one.id], undefined)
  // Another folder's removal leaves the rest alone.
  put(draft, 'a task for the second project')
  focused = one
  await view.emit('workspace.changed', { context: { branch: 'main', displayName: 'main', terminals: [{ id: one.terminal, title: 'Claude' }] } })
  await view.settled()
  await view.emit('workspace.removed', { workspaceId: 'repo-x::C:\\work\\elsewhere', kind: 'worktree', path: 'C:\\work\\elsewhere' })
  await view.settled()
  assert.equal(read(parked)[two.id]?.draft, 'a task for the second project')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('two projects named "main": a prompt that finishes after you moved on is kept for its project, called by the project\'s own name', async () => {
  const shop = { id: 'identity:wt2:local:1111', project: 'Shop', terminal: 'term-1' }
  const reup = { id: 'identity:wt2:local:2222', project: 'Reup', terminal: 'term-2' }
  let focused = shop
  const pending: ((text: string) => void)[] = []
  const host = mockHost({
    requests: {
      'models.get': { profiles: [gpt], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'models.detect': { found: [] },
      'models.catalog': { models: [], source: '', fetchedAt: 1 },
      'rules.get': { rules: [], structures: [] },
      // Both workspaces are "main" to Orca; the worker adds each one's project.
      'targets.list': () => ({ targets: [{ terminalId: focused.terminal, label: 'Claude · waiting', agent: 'claude' }], workspace: 'main', project: focused.project, workspaceId: focused.id }),
      'prompt.enhance': () => new Promise((resolve) => pending.push((text) => resolve({ enhanced: text, model: 'm', profileName: 'gpt', ms: 5, attempts: [], context: [], notes: [] })))
    }
  })
  const view = await mountPanel(host)
  try {
    put(draft, 'a task for the shop')
    const enhancing = enhanceNow()
    await until(() => pending.length === 1)
    focused = reup
    const moving = view.emit('workspace.changed', { context: { branch: 'main', displayName: 'main', terminals: [{ id: reup.terminal, title: 'Claude' }] } })
    await wait()
    pending[0]('Enhanced for the shop')
    await Promise.all([enhancing, moving])
    await view.settled()
    // "kept for main" would name both projects.
    assert.match(read(notice)?.text ?? '', /is kept for Shop: go back to that project to send it/)
    assert.equal(read(parked)[shop.id]?.name, 'Shop')
    assert.equal(read(parked)[shop.id]?.result, 'Enhanced for the shop')
    assert.equal(read(result), '')
    assert.deepEqual(view.errors, [])
  } finally {
    for (const answer of pending) answer('')
    await view.unmount()
  }
})

test('the panel learns a terminal\'s workspace from Orca\'s agent events, and asks for the folder when it cannot tell', async () => {
  const known: Record<string, string>[] = []
  let choices: { id: string; path: string }[] | undefined = [
    { id: 'ws-1', path: 'C:/work/app-one' },
    { id: 'ws-2', path: 'C:/work/app-two' }
  ]
  const host = mockHost({
    requests: {
      'models.get': { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'models.detect': { found: [] },
      'rules.get': { rules: [], structures: [] },
      'targets.list': (input) => {
        known.push({ ...(input?.known ?? {}) })
        const resolved = input?.known?.['term-x']
        return { targets: [{ terminalId: 'term-x', label: 'Claude · waiting', agent: 'claude' }], workspace: 'main', workspaceId: resolved ?? null, ...(resolved ? {} : { choices }) }
      }
    }
  })
  const view = await mountPanel(host)
  // Several projects are named "main" on the same branch: the panel offers their folders to pick from.
  assert.deepEqual(read(workspaceChoices), choices)
  await pickWorkspace('ws-2')
  await view.settled()
  assert.equal(known.at(-1)?.['term-x'], 'ws-2')
  assert.deepEqual(read(workspaceChoices), [])
  assert.equal(read(workspaceKey), 'ws-2')
  // An agent event from Orca names the workspace of another terminal: remembered for next time.
  choices = undefined
  await view.emit('agent.status.changed', { workspaceId: 'ws-9', paneKey: 'p', terminalId: 'term-y', state: 'working', receivedAt: Date.now() })
  await view.settled()
  assert.equal(known.at(-1)?.['term-y'], 'ws-9')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

// ---- several workspaces with one name and branch: the panel knows the project by its name only,
// until the person picks its folder or an agent event names its workspace.

const sameName = [
  { id: 'ws-1', path: 'C:/work/app-one' },
  { id: 'ws-2', path: 'C:/work/app-two' }
]

for (const how of ['the person picks the folder', 'an agent event names the workspace'] as const) {
  test(`a project known by its name only keeps its draft and its answer when ${how} while the prompt is being written`, async () => {
    let release: (text: string) => void = () => undefined
    const sent: { terminalId: string; text: string }[] = []
    const host = mockHost({
      requests: {
        'models.get': { profiles: [gpt], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
        'models.detect': { found: [] },
        'models.catalog': { models: [], source: '', fetchedAt: 1 },
        'rules.get': { rules: [], structures: [] },
        'targets.list': (input) => {
          const resolved = input?.known?.['term-x']
          return { targets: [{ terminalId: 'term-x', label: 'Claude · waiting', agent: 'claude' }], workspace: 'main', workspaceId: resolved ?? null, ...(resolved ? {} : { choices: sameName }) }
        },
        'prompt.enhance': () => new Promise((resolve) => (release = (text) => resolve({ enhanced: text, model: 'm', profileName: 'gpt', ms: 5, attempts: [], context: [], notes: [] }))),
        'prompt.send': (input) => {
          sent.push({ terminalId: input.terminalId, text: input.text })
          return { accepted: true }
        }
      }
    })
    const view = await mountPanel(host)
    try {
      assert.equal(read(workspaceKey), 'name:main')
      put(draft, 'fix the login page')
      const running = enhanceNow()
      await wait()
      if (how === 'the person picks the folder') void pickWorkspace('ws-2')
      else void view.emit('agent.status.changed', { workspaceId: 'ws-2', paneKey: 'p', terminalId: 'term-x', state: 'working', receivedAt: Date.now() })
      await until(() => read(workspaceKey) === 'ws-2')
      // It is the same project, now known by Orca's id: nothing the person wrote goes away.
      assert.equal(read(draft), 'fix the login page', 'the draft left the composer')
      assert.equal(read(run)?.status, 'running')
      release('Enhanced for main')
      await running
      assert.equal(read(result), 'Enhanced for main', 'the answer did not come back to its own project')
      assert.equal(read(notice), null)
      await pressSend()
      assert.deepEqual(sent, [{ terminalId: 'term-x', text: 'Enhanced for main' }])
      assert.deepEqual(view.errors, [])
    } finally {
      release('')
      await view.unmount()
    }
  })
}

test('two projects of one name: what was written in the one Orca cannot tell does not follow into the other', async () => {
  // The first "main" cannot be told apart (terminal term-x); the second "main" is known (ws-9, term-y).
  let focused: 'first' | 'second' = 'first'
  const host = mockHost({
    requests: {
      'models.get': { profiles: [gpt], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'models.detect': { found: [] },
      'models.catalog': { models: [], source: '', fetchedAt: 1 },
      'rules.get': { rules: [], structures: [] },
      'targets.list': () =>
        focused === 'first'
          ? { targets: [{ terminalId: 'term-x', label: 'Claude · waiting', agent: 'claude' }], workspace: 'main', workspaceId: null, choices: sameName }
          : { targets: [{ terminalId: 'term-y', label: 'Codex · waiting', agent: 'codex' }], workspace: 'main', workspaceId: 'ws-9' }
    }
  })
  const view = await mountPanel(host)
  const focus = async (which: 'first' | 'second') => {
    focused = which
    await view.emit('workspace.changed', { context: { branch: 'main', displayName: 'main', terminals: [] } })
    await view.settled()
  }
  assert.equal(read(workspaceKey), 'name:main')
  put(draft, 'written in the first main')
  await focus('second')
  assert.equal(read(workspaceKey), 'ws-9')
  assert.equal(read(draft), '', "the other project shows the first one's draft")
  assert.equal(read(target), 'term-y')
  // Back in the first one, it is there again.
  await focus('first')
  assert.equal(read(workspaceKey), 'name:main')
  assert.equal(read(draft), 'written in the first main')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

// ---- two projects of one name, neither of which Orca can tell: only their terminals differ.

/** A panel host where every "main" is unknown to Orca (no id, no project) and lists `terminals`. */
function unknownMains() {
  let terminals = ['term-first']
  const sent: { terminalId: string; text: string }[] = []
  const pending: ((text: string) => void)[] = []
  const host = mockHost({
    requests: {
      'models.get': { profiles: [gpt], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'models.detect': { found: [] },
      'models.catalog': { models: [], source: '', fetchedAt: 1 },
      'rules.get': { rules: [], structures: [] },
      'targets.list': () => ({
        targets: terminals.map((terminalId) => ({ terminalId, label: 'Claude · waiting', agent: 'claude', title: 'Claude', state: 'waiting' })),
        workspace: 'main',
        project: null,
        workspaceId: null,
        choices: sameName
      }),
      'prompt.enhance': () => new Promise((resolve) => pending.push((text) => resolve({ enhanced: text, model: 'm', profileName: 'gpt', ms: 5, attempts: [], context: [], notes: [] }))),
      'prompt.send': (input) => {
        sent.push({ terminalId: input.terminalId, text: input.text })
        return { accepted: true }
      }
    }
  })
  return {
    host,
    sent,
    pending,
    /** Orca's focus moves to a "main" that lists these terminals. Not awaited while an Enhance still waits. */
    open: (view: TestPanel, ids: string[]) => {
      terminals = ids
      return view.emit('workspace.changed', { context: { branch: 'main', displayName: 'main', terminals: ids.map((id) => ({ id, title: 'Claude' })) } })
    }
  }
}

test('two projects of one name that Orca cannot tell apart: what was written in the first is neither shown nor sent in the second, and is there again in the first', async () => {
  const w = unknownMains()
  const view = await mountPanel(w.host)
  try {
    assert.equal(read(workspaceKey), 'name:main')
    put(draft, 'drop the old customers table')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)
    w.pending[0]('Enhanced for the first main')
    await enhancing
    assert.equal(read(result), 'Enhanced for the first main')
    // The other "main": the same name and branch, another terminal.
    await w.open(view, ['term-second'])
    await view.settled()
    assert.equal(read(target), 'term-second')
    assert.deepEqual({ draft: read(draft), result: read(result) }, { draft: '', result: '' }, "the second project shows the first one's prompt")
    // Ctrl+Enter, then Send.
    await enhanceOrSend()
    await pressSend()
    assert.deepEqual(w.sent, [], "the first project's prompt was typed into the second one's agent")
    // Back in the first one all of it is there, and goes to its own agent.
    await w.open(view, ['term-first'])
    await view.settled()
    assert.deepEqual({ draft: read(draft), result: read(result) }, { draft: 'drop the old customers table', result: 'Enhanced for the first main' })
    await pressSend()
    assert.deepEqual(w.sent, [{ terminalId: 'term-first', text: 'Enhanced for the first main' }])
    assert.deepEqual(view.errors, [])
  } finally {
    for (const answer of w.pending) answer('')
    await view.unmount()
  }
})

test('the other project of the same name has no terminal yet: once one opens there, the first one\'s prompt is not in front of it', async () => {
  const w = unknownMains()
  const view = await mountPanel(w.host)
  try {
    put(draft, 'written in the first main')
    put(result, 'Enhanced for the first main')
    await w.open(view, [])
    await view.settled()
    await w.open(view, ['term-second'])
    await view.settled()
    assert.equal(read(target), 'term-second')
    assert.deepEqual({ draft: read(draft), result: read(result) }, { draft: '', result: '' })
    // A terminal more in the same project is no other project: what is written here stays.
    put(draft, 'written in the second main')
    await w.open(view, ['term-second', 'term-third'])
    await view.settled()
    assert.equal(read(draft), 'written in the second main')
    assert.deepEqual(view.errors, [])
  } finally {
    await view.unmount()
  }
})

test('a prompt still being written when the other project of the same name is opened: its answer waits for its own project', async () => {
  const w = unknownMains()
  const view = await mountPanel(w.host)
  try {
    put(draft, 'a task for the first main')
    const enhancing = enhanceNow()
    await until(() => w.pending.length === 1)
    const moving = w.open(view, ['term-second'])
    await wait()
    w.pending[0]('Enhanced for the first main')
    await Promise.all([enhancing, moving])
    await view.settled()
    assert.equal(read(result), '', 'the second project shows the answer written for the first')
    assert.match(read(notice)?.text ?? '', /is kept for main: go back to that project to send it/)
    await pressSend()
    assert.deepEqual(w.sent, [])
    await w.open(view, ['term-first'])
    await view.settled()
    assert.deepEqual({ draft: read(draft), result: read(result) }, { draft: 'a task for the first main', result: 'Enhanced for the first main' })
    assert.deepEqual(view.errors, [])
  } finally {
    for (const answer of w.pending) answer('')
    await view.unmount()
  }
})

/** A file as the web panel hands it over (web/src/attach.ts): its upload ends when the test says so. */
function slowFile(name: string) {
  let finish: (file: AttachedFile) => void = () => undefined
  const uploaded = new Promise<AttachedFile>((resolve) => (finish = resolve))
  const file: AttachedFile = { path: `/tmp/attachments/att-1/${name}`, name, bytes: 10, type: 'image/png' }
  return { file, item: { name, upload: () => uploaded }, finish: () => finish(file) }
}

/** Two projects: what the panel asks about the focused one is answered when the test says so. */
function twoProjects(answers: Partial<MockRequests> = {}) {
  let focused = A
  const runs: { prompt: string; files?: string[]; workspaceId?: string; resolve: (text: string) => void }[] = []
  const place = (space: Space) => ({ targets: [{ terminalId: space.terminal, label: space.agent, agent: 'claude' }], workspace: space.name, workspaceId: space.id })
  const host = mockHost({
    requests: {
      'models.get': { profiles: [gpt], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS },
      'models.catalog': { models: [], source: '', fetchedAt: 1 },
      'targets.list': () => place(focused),
      'prompt.enhance': (input) =>
        new Promise((resolve) => {
          runs.push({ prompt: input.prompt, files: input.files, workspaceId: input.workspaceId, resolve: (text) => resolve({ enhanced: text, model: 'm', profileName: 'gpt', ms: 5, attempts: [], context: [], notes: [] }) })
        }),
      ...answers
    }
  })
  const focus = async (space: Space) => {
    focused = space
    await refreshTargets()
  }
  return { host, runs, place, focus }
}

test('a file attached in one project stays in it when another is in focus before its upload ends: the other project neither shows nor sends it', async () => {
  const w = twoProjects()
  const view = await mountPanel(w.host)
  // Nothing typed yet: the picture is all this composer has, and it is still on its way.
  const shot = slowFile('shot.png')
  const attaching = attach([shot.item])
  await w.focus(B)
  shot.finish()
  await attaching
  assert.deepEqual(read(files), [], "A's file joined B's composer")
  put(draft, 'task for B')
  const inB = enhanceNow()
  await until(() => w.runs.length === 1)
  assert.deepEqual([w.runs[0].prompt, w.runs[0].files], ['task for B', undefined], "B's run sent A's file")
  w.runs[0].resolve('Enhanced for B')
  await inB
  // Back in A, it is there and goes with A's run.
  await w.focus(A)
  assert.deepEqual(read(files), [shot.file])
  put(draft, 'fix the header as in the picture')
  const inA = enhanceNow()
  await until(() => w.runs.length === 2)
  assert.deepEqual(w.runs[1].files, [shot.file.path])
  w.runs[1].resolve('Enhanced for A')
  await inA
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a run that waited for its file is not written in another project: nothing is asked, the prompt and the file stay in their own, and the notice says so', async () => {
  const w = twoProjects()
  const view = await mountPanel(w.host)
  put(draft, 'fix the header as in the picture')
  const shot = slowFile('shot.png')
  const attaching = attach([shot.item])
  const running = enhanceNow()
  await wait()
  assert.equal(w.runs.length, 0, 'the run started without the file')
  await w.focus(B)
  shot.finish()
  await attaching
  await wait()
  // The worker reads the project in focus, so this run would be written from B's rules and files.
  assert.equal(w.runs.length, 0, "A's prompt was asked for while B is in focus")
  await running
  assert.deepEqual(read(notice), { tone: 'warning', text: 'Not enhanced: another project was in focus when the attached files were ready. The prompt and its files are kept for app-a: go back to that project and press Enter.' })
  assert.deepEqual([read(draft), read(result), read(files), read(busy), read(run)], ['', '', [], null, null], "B's composer took something of A's")
  // Back in A, Enter goes on with both.
  await w.focus(A)
  assert.deepEqual([read(draft), read(files)], ['fix the header as in the picture', [shot.file]])
  const again = enhanceNow()
  await until(() => w.runs.length === 1)
  assert.deepEqual([w.runs[0].prompt, w.runs[0].files, w.runs[0].workspaceId], ['fix the header as in the picture', [shot.file.path], A.id])
  w.runs[0].resolve('Enhanced for A')
  await again
  assert.equal(read(result), 'Enhanced for A')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a run that waited for its file asks Orca which project is in focus before it starts: one the panel has not heard of yet, and one Orca does not name, stop it', async () => {
  let listed: 'at once' | 'later' | 'never' = 'at once'
  const lists: (() => void)[] = []
  let focused = A
  const w = twoProjects({
    'targets.list': () => {
      if (listed === 'never') throw new Error('no answer')
      const here = w.place(focused)
      return listed === 'later' ? new Promise((resolve) => lists.push(() => resolve(here))) : here
    }
  })
  const view = await mountPanel(w.host)
  put(draft, 'fix the header as in the picture')
  const waits = async (meanwhile: () => void) => {
    const shot = slowFile('shot.png')
    const attaching = attach([shot.item])
    const running = enhanceNow()
    meanwhile()
    shot.finish()
    await attaching
    await wait()
    // In an object: a run that should not have started never ends here, and would be awaited with it.
    return { running }
  }
  // Still in the project it was asked for in.
  const stayed = await waits(() => undefined)
  assert.equal(w.runs.length, 1)
  w.runs[0].resolve('Enhanced for A')
  await stayed.running

  // The person is in B, and the panel has not heard of it: only the list says so.
  const unheard = await waits(() => (focused = B))
  assert.equal(w.runs.length, 1, 'it started while Orca had B in focus')
  await unheard.running
  assert.equal(read(workspaceKey), B.id)
  assert.match(read(notice)?.text ?? '', /^Not enhanced: another project was in focus .* kept for app-a/)

  // Orca does not answer: the project in focus is not known.
  focused = A
  await refreshTargets()
  const unknown = await waits(() => (listed = 'never'))
  assert.equal(w.runs.length, 1, 'it started while nobody knew which project is in focus')
  await unknown.running
  assert.equal(read(notice)?.text, 'Not enhanced: Orca could not tell which project this is. Press Enter to try again.')
  assert.equal(read(draft), 'fix the header as in the picture')

  // Orca removed the project while its file was on its way, and its list still names it.
  listed = 'at once'
  await refreshTargets()
  set(notice, null)
  const removed = await waits(() => void view.emit('workspace.removed', { workspaceId: A.id, kind: 'folder', path: '/repo/a' }))
  assert.equal(w.runs.length, 1, 'it started for a project that was removed')
  await removed.running

  // Cancelled while Orca is asked: nothing starts, and nothing more is said.
  await refreshTargets()
  set(notice, null)
  const cancelled = await waits(() => (listed = 'later'))
  assert.equal(lists.length, 1)
  cancel()
  lists[0]()
  await cancelled.running
  assert.deepEqual([w.runs.length, read(notice), read(busy)], [1, null, null])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('two projects of one name that Orca cannot tell apart: a file still being attached in the first is not in the second, and is there again in the first', async () => {
  const main = (terminalId: string) => ({ targets: [{ terminalId, label: 'Claude', agent: 'claude' }], workspace: 'main' })
  let place = main('t-first')
  const view = await mountPanel(twoProjects({ 'targets.list': () => place }).host)
  const shot = slowFile('shot.png')
  const attaching = attach([shot.item])
  place = main('t-second')
  await refreshTargets()
  place = main('t-first')
  await refreshTargets()
  place = main('t-second')
  await refreshTargets()
  shot.finish()
  await attaching
  assert.deepEqual(read(files), [], 'the file joined the other project of the same name')
  place = main('t-first')
  await refreshTargets()
  assert.deepEqual(read(files), [shot.file])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a newer list of terminals that Orca did not answer does not hide the older one it did', async () => {
  const lists: { answer: () => void; fail: () => void }[] = []
  let slow = false
  const w = twoProjects({
    'targets.list': () => {
      const here = w.place(A)
      return slow ? new Promise((resolve, reject) => lists.push({ answer: () => resolve(here), fail: () => reject(new Error('no answer')) })) : here
    }
  })
  const view = await mountPanel(w.host)
  slow = true
  const older = refreshTargets()
  const newer = refreshTargets()
  await until(() => lists.length === 2)
  lists[1].fail()
  await newer
  lists[0].answer()
  await older
  assert.deepEqual(read(targets).map((item) => item.terminalId), [A.terminal], 'the terminals Orca listed are not shown')
  // The other way round: a failure older than the list shown says nothing about it.
  const first = refreshTargets()
  const second = refreshTargets()
  await until(() => lists.length === 4)
  lists[3].answer()
  await second
  lists[2].fail()
  await first
  assert.deepEqual(read(targets).map((item) => item.terminalId), [A.terminal])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a draft written while Orca could not name the project is there again once it can, and in no other project', async () => {
  const main = (terminalId: string, workspaceId?: string) => ({ targets: [{ terminalId, label: 'Claude', agent: 'claude' }], workspace: 'main', ...(workspaceId ? { workspaceId } : {}) })
  let place = main('t-first')
  const view = await mountPanel(twoProjects({ 'targets.list': () => place }).host)
  const visit = async (next: typeof place) => {
    place = next
    await refreshTargets()
    return read(draft)
  }
  put(draft, 'a task for the first main')
  assert.equal(await visit(main('t-second', 'ws-second')), '')
  assert.equal(await visit(main('t-first', 'ws-first')), 'a task for the first main', 'the draft is lost: nothing looks for it under the name')
  assert.equal(await visit(main('t-second', 'ws-second')), '')
  assert.equal(await visit(main('t-first', 'ws-first')), 'a task for the first main')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a project Orca cannot tell apart gets its file also when the upload ends after the person came back to it', async () => {
  const main = (terminalId: string) => ({ targets: [{ terminalId, label: 'Claude', agent: 'claude' }], workspace: 'main' })
  let place = main('t-first')
  const view = await mountPanel(twoProjects({ 'targets.list': () => place }).host)
  // Nothing but the file on its way: nothing is parked that would say where it belongs.
  const shot = slowFile('shot.png')
  const attaching = attach([shot.item])
  for (const terminalId of ['t-second', 't-first']) {
    place = main(terminalId)
    await refreshTargets()
  }
  shot.finish()
  await attaching
  assert.deepEqual(read(files), [shot.file], 'the file is not in the project in view')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('Undo works after going to another project and back, and brings nothing into the other one', async () => {
  const w = twoProjects()
  const view = await mountPanel(w.host)
  put(draft, 'task for A')
  put(result, 'edited by hand')
  clearResult()
  const undo = read(notice)?.action
  await w.focus(B)
  put(draft, 'task for B')
  // The notice stays on screen for a few seconds, whichever project is in view.
  await runNoticeAction(undo!.run)
  assert.deepEqual([read(draft), read(result)], ['task for B', ''])
  assert.deepEqual(read(notice), { tone: 'warning', text: 'That text belongs to app-a: go back to that project, then press Undo.', action: undo })
  await w.focus(A)
  await runNoticeAction(undo!.run)
  assert.deepEqual([read(draft), read(result)], ['task for A', 'edited by hand'], 'what Undo held is gone')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

const listItem = (id: string) => ({ id, kind: 'file', label: id, chars: 10 })

test('a context list read for one project is not shown or saved under another: the one in view is read instead', async () => {
  const asked: { workspaceId?: string; answer: () => void }[] = []
  const w = twoProjects({
    'context.preview': (input) =>
      new Promise((resolve) => {
        asked.push({ workspaceId: input.workspaceId, answer: () => resolve({ context: [listItem(`file:${input.workspaceId}.ts`)], notes: [], chars: 10 }) })
      })
  })
  const view = await mountPanel(w.host)
  put(draft, 'task for A')
  const reading = previewContext()
  await until(() => asked.length === 1)
  await w.focus(B)
  asked[0].answer()
  await wait()
  assert.deepEqual(read(contextShown), [], "A's list is shown under B")
  await until(() => asked.length === 2)
  assert.equal(asked[1].workspaceId, B.id)
  asked[1].answer()
  await reading
  assert.deepEqual(read(contextShown).map((item) => item.id), ['file:ws-b.ts'])
  assert.equal(read(busy), null)
  await w.focus(A)
  assert.deepEqual(read(contextShown), [])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('"Copy what will be sent" pressed before another project came into focus copies what was asked for and lists nothing of it there', async () => {
  const asked: { workspaceId?: string; text: boolean; answer: () => void }[] = []
  const copied: string[] = []
  const w = twoProjects({
    'context.preview': (input) =>
      new Promise((resolve) => {
        const answer = () => resolve({ context: [listItem(`file:${input.workspaceId}.ts`)], notes: [], chars: 10, ...(input.text ? { text: `text of ${input.workspaceId}` } : {}) })
        asked.push({ workspaceId: input.workspaceId, text: input.text === true, answer })
      }),
    'prompt.copy': (input) => {
      copied.push(input.text)
      return { copied: true }
    }
  })
  const view = await mountPanel(w.host)
  put(draft, 'task for A')
  const copying = copyContext()
  await until(() => asked.length === 1)
  await w.focus(B)
  asked[0].answer()
  await wait()
  assert.deepEqual(read(contextShown), [], "A's list is shown under B")
  await until(() => asked.length === 2)
  asked[1].answer()
  await copying
  // The press was made in A, so the clipboard has A's text; the list on screen is B's own.
  assert.deepEqual(copied, ['text of ws-a'])
  assert.equal(read(notice)?.text, 'Copied to clipboard.', 'the second read took the answer to the press away')
  assert.deepEqual([asked[1].workspaceId, asked[1].text], [B.id, false])
  assert.deepEqual(read(contextShown).map((item) => item.id), ['file:ws-b.ts'])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('an item unticked for a run that ends after you moved on keeps its row in its own project, so it can be ticked again', async () => {
  const w = twoProjects({
    // As the worker answers: an unticked item is not in the context of the run.
    'prompt.enhance': (input) =>
      new Promise((resolve) => {
        w.runs.push({ prompt: input.prompt, resolve: (text) => resolve({ enhanced: text, model: 'm', profileName: 'gpt', ms: 5, attempts: [], context: [listItem('file:a.ts')], notes: [] }) })
      })
  })
  const view = await mountPanel(w.host)
  put(draft, 'task for A')
  put(contextShown, [listItem('file:a.ts'), listItem('tree')])
  toggleItem('tree', false)
  const running = enhanceNow()
  await until(() => w.runs.length === 1)
  await w.focus(B)
  w.runs[0].resolve('Enhanced for A')
  await running
  await w.focus(A)
  assert.deepEqual(read(excluded), ['tree'])
  assert.deepEqual(read(contextShown).map((item) => item.id), ['file:a.ts', 'tree'], 'the unticked item is left out of every run with no row to tick it back')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('an answer about the terminals that comes after a newer one is dropped: the panel stays on the project focused last', async () => {
  const asked: ((space: Space | null) => void)[] = []
  let held = false
  const w = twoProjects({
    'targets.list': () => (held ? new Promise((resolve, reject) => asked.push((space) => (space ? resolve(w.place(space)) : reject(new Error('no answer'))))) : w.place(A))
  })
  const view = await mountPanel(w.host)
  held = true
  // B, then C at once: C's answer comes first.
  const first = refreshTargets()
  const second = refreshTargets()
  await until(() => asked.length === 2)
  asked[1](C)
  await second
  asked[0](B)
  await first
  assert.deepEqual([read(workspaceKey), read(target)], [C.id, C.terminal], 'the slower answer put the panel back on B')
  // An older request that fails says nothing about the terminals either.
  const third = refreshTargets()
  const fourth = refreshTargets()
  await until(() => asked.length === 4)
  asked[3](B)
  await fourth
  asked[2](null)
  await third
  assert.deepEqual([read(workspaceKey), read(target)], [B.id, B.terminal])
  // In order, each is shown as it comes: a row of quick events never leaves the panel without an answer.
  const fifth = refreshTargets()
  const sixth = refreshTargets()
  await until(() => asked.length === 6)
  asked[4](A)
  await fifth
  assert.equal(read(workspaceKey), A.id)
  asked[5](C)
  await sixth
  assert.equal(read(workspaceKey), C.id)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
