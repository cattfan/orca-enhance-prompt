// What the panel does around sending and the history, with nothing drawn (src/panel/testing.ts):
// a notice that carries a button (Undo, send anyway), Ctrl+Enter, an agent that is waiting for an
// answer, and the history by project.
import { plugin, read, set } from 'orca'
import { assert, mockHost, mountWorker, test, type MockRequests } from 'orca/testing'
import { attach, changeUiLanguage, clearResult, enhanceNow, enhanceOrSend, pickLevel, pickTarget, pressClearHistory, refineResult, refreshTargets, removeEntry, reuse, runNoticeAction, send, toggleItem } from './panel/actions.ts'
import { busy, chatOnly, chats, confirmClearHistory, contextShown, draft, excluded, files, filteredHistory, history, historyByProject, historyOpen, historyScope, lastRun, level, notice, put, result, resultFor, runWaits, style, tab, target, targets, type AttachedFile, type Target } from './panel/state.ts'
import { mountPanel } from './panel/testing.ts'
import { contextUnread, enterKey, listedContext, targetLabel, type EnterPress } from './panel/view.ts'
import { msg, withMessage } from './messages.ts'
import { PRESETS } from './presets.ts'
import type { HistoryEntry } from './history.ts'
import * as main from './worker.ts'

const models = { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS }
const answer = (enhanced: string) => ({ enhanced, model: 'm', profileName: 'P', ms: 900, attempts: [], context: [], notes: [] })
const entry = (id: string, original: string, project?: string): HistoryEntry => ({
  id,
  at: Date.now() - Number(id.slice(1)) * 60_000,
  original,
  enhanced: `Better: ${original}`,
  style: 'balanced',
  model: 'm',
  source: 'panel',
  ...(project ? { project } : {})
})

test('Ctrl+Enter sends the result while it is the one for what the composer holds, and enhances otherwise', async () => {
  const sent: { text: string; enter?: boolean }[] = []
  let runs = 0
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · done', agent: 'claude', title: 'Claude', state: 'done' }], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'prompt.enhance': (input) => {
        runs += 1
        return answer(`Better ${runs}: ${input.prompt}`)
      },
      'prompt.send': (input) => {
        sent.push({ text: input.text, ...(input.enter === undefined ? {} : { enter: input.enter }) })
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  put(draft, 'fix the login page')
  // Nothing to send yet: it enhances.
  await enhanceOrSend()
  assert.equal(runs, 1)
  assert.equal(read(result), 'Better 1: fix the login page')
  assert.equal(sent.length, 0)
  // The result is in front of the person and belongs to this text: it is sent, as it reads now.
  put(result, 'Better 1: fix the login page (edited)')
  await enhanceOrSend()
  assert.deepEqual(sent.map((item) => item.text), ['Better 1: fix the login page (edited)'])
  assert.equal(runs, 1)
  // The request changed: the result on screen is not for it, so nothing old is sent.
  put(draft, 'fix the signup page')
  await enhanceOrSend()
  assert.equal(runs, 2)
  assert.equal(sent.length, 1)
  assert.equal(read(resultFor), 'fix the signup page')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test("with only Orca's chat, Send and Ctrl+Enter copy the prompt and say where to paste it", async () => {
  const copied: string[] = []
  const typed: string[] = []
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': { targets: [], chats: [{ agent: 'claude', state: 'working' }], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'prompt.enhance': (input) => answer(`Better: ${input.prompt}`),
      'prompt.copy': (input) => {
        copied.push(input.text)
        return { copied: true }
      },
      'prompt.send': (input) => {
        typed.push(input.text)
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  assert.equal(chatOnly(), true)
  put(draft, 'fix the login page')
  // No result yet: Ctrl+Enter enhances, then copies the result that is for what the composer holds.
  await enhanceOrSend()
  assert.deepEqual(copied, [])
  await enhanceOrSend()
  assert.deepEqual(copied, ['Better: fix the login page'])
  assert.deepEqual(read(notice), { tone: 'success', text: "Copied: paste it into Orca's chat." })
  // The button does the same with what the box holds, edits included.
  await send('Better, edited')
  assert.deepEqual(copied, ['Better: fix the login page', 'Better, edited'])
  // No chat and no terminal: nothing to send to, and nothing is copied unasked.
  set(chats, [])
  assert.equal(chatOnly(), false)
  await send('Better, edited')
  assert.equal(copied.length, 2)
  assert.deepEqual(typed, [])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test("beside an agent in Orca's chat view, a terminal that runs no agent is not picked by itself: Send and Ctrl+Enter copy until the person chooses it", async () => {
  const copied: string[] = []
  const typed: { terminalId: string; text: string }[] = []
  const shell: Target = { terminalId: 't1', label: 'pwsh', agent: null }
  let place: { targets: Target[]; chats: { agent: string | null; state: string }[]; workspace: string; project: string; workspaceId: string } = { targets: [shell], chats: [], workspace: 'main', project: 'Shop', workspaceId: 'w1' }
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': () => place,
      'prompt.enhance': (input) => answer(`Clean the build:\nrm -rf dist\nnpm run build (${input.prompt})`),
      'prompt.copy': (input) => {
        copied.push(input.text)
        return { copied: true }
      },
      'prompt.send': (input) => {
        typed.push({ terminalId: input.terminalId, text: input.text })
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  // No agent anywhere: the only terminal is picked by itself, as it always was.
  assert.equal(read(target), 't1')
  assert.equal(chatOnly(), false)
  // An agent starts in the chat view. The prompt is most likely for it, and the shell would run the
  // prompt's first line as a command: the shell is no longer the place Send types into.
  place = { ...place, chats: [{ agent: 'claude', state: 'working' }] }
  await refreshTargets()
  assert.equal(read(target), null, 'the plain terminal stayed picked beside the chat agent')
  assert.equal(chatOnly(), true)
  // It is still in the menu, for the person to choose.
  assert.deepEqual(read(targets), [shell])
  put(draft, 'clean the build')
  await enhanceOrSend()
  await enhanceOrSend()
  assert.deepEqual(typed, [], 'Ctrl+Enter typed the prompt into the shell')
  assert.deepEqual(copied, ['Clean the build:\nrm -rf dist\nnpm run build (clean the build)'])
  assert.deepEqual(read(notice), { tone: 'success', text: "Copied: paste it into Orca's chat." })
  await send('Clean the build, edited')
  assert.deepEqual([typed.length, copied.length], [0, 2])
  // The person chooses the shell in the menu: it stays chosen when the terminals are read again,
  // and Send types into it.
  pickTarget('t1')
  await refreshTargets()
  assert.equal(read(target), 't1')
  assert.equal(chatOnly(), false)
  await send('npm run build')
  assert.deepEqual(typed, [{ terminalId: 't1', text: 'npm run build' }])
  assert.equal(copied.length, 2)
  // An agent in a terminal is picked by itself, with or without an agent in the chat view; when it
  // ends, its terminal is a shell again, which the person did not choose as one.
  const codex: Target = { terminalId: 't2', label: 'Codex · done', agent: 'codex', title: 'Codex', state: 'done' }
  place = { ...place, targets: [codex] }
  await refreshTargets()
  assert.equal(read(target), 't2')
  pickTarget('t2')
  place = { ...place, targets: [{ terminalId: 't2', label: 'pwsh', agent: null }] }
  await refreshTargets()
  assert.equal(read(target), null)
  assert.equal(chatOnly(), true)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('an agent waiting for an answer is not typed into unasked: the notice offers to type without Enter', async () => {
  const calls: { force?: boolean; enter?: boolean }[] = []
  const blocked = Object.assign(new Error(withMessage(msg('error.agent_blocked', { name: 'Claude' }))), { code: 'conflict' })
  const host = mockHost({
    settings: { uiLanguage: 'vi' },
    requests: {
      'models.get': models,
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · blocked', agent: 'claude', title: 'Claude', state: 'blocked' }], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'prompt.send': (input) => {
        calls.push({ ...(input.force ? { force: true } : {}), ...(input.enter === undefined ? {} : { enter: input.enter }) })
        if (!input.force) throw blocked
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  // The picker words an agent's state in the panel's language.
  assert.equal(targetLabel(read(targets)[0]), 'Claude · cần bạn')
  await send('Do the thing')
  const asked = read(notice)
  assert.equal(asked?.tone, 'warning')
  assert.match(asked?.text ?? '', /Claude đang chờ bạn trả lời/)
  assert.deepEqual(asked?.action?.run, { kind: 'send.anyway', terminalId: 't1', text: 'Do the thing' })
  // The person presses the button: now it is typed, and the worker is told they were asked.
  await runNoticeAction(asked!.action!.run)
  assert.deepEqual(calls.map((call) => call.force ?? false), [false, true])
  assert.match(read(notice)?.text ?? '', /không nhấn Enter/)
  // A terminal that closed meanwhile gets nothing.
  set(targets, [])
  await runNoticeAction({ kind: 'send.anyway', terminalId: 't1', text: 'Do the thing' })
  assert.equal(calls.length, 2)
  assert.deepEqual(view.errors, [])
  await changeUiLanguage('en')
  await view.unmount()
})

test('Send and Ctrl+Enter type nothing into an agent Orca reports as waiting until the person says so, and then without Enter', async () => {
  // The panel on the plugin's own worker, so both see what Orca lists: one agent in state `waiting`,
  // which is how Claude Code and Codex report a permission request or a question.
  const orca = mockHost({
    settings: { sendPressEnter: true },
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
      'agents.list': { agents: [{ terminalId: 't1', title: 'Claude', agent: 'claude', state: 'waiting', stateStartedAt: 0 }] },
      'terminal.sendText': { accepted: true }
    }
  })
  const worker = await mountWorker(main, { host: orca })
  const typed = () => (orca.callsOf('terminal.sendText') as { text: string }[]).map((call) => call.text)
  const host = mockHost({
    settings: { sendPressEnter: true },
    requests: {
      'models.get': models,
      'targets.list': (input) => worker.request('targets.list', input),
      'prompt.enhance': (input) => answer(`Better: ${input.prompt}`),
      'prompt.send': (input) => worker.request('prompt.send', input)
    }
  })
  const view = await mountPanel(host)
  // The picker says of it what it says of a blocked agent.
  assert.equal(targetLabel(read(targets)[0]), 'Claude · needs you')
  // The Send button: asked first, nothing typed.
  await send('yes, and then do the next task')
  assert.deepEqual(typed(), [], 'Send typed into an agent that is asking for a permission or an answer')
  assert.equal(read(notice)?.tone, 'warning')
  assert.equal(read(notice)?.text, 'Claude is waiting for an answer from you, and what is typed now could be taken as that answer.')
  assert.equal(read(notice)?.action?.run.kind, 'send.anyway')
  // Ctrl+Enter on the result that is the one for the composer's text: the same question.
  put(draft, 'fix the login page')
  await enhanceOrSend()
  set(notice, null)
  await enhanceOrSend()
  assert.deepEqual(typed(), [], 'Ctrl+Enter typed into an agent that is asking for a permission or an answer')
  const asked = read(notice)
  assert.deepEqual(asked?.action?.run, { kind: 'send.anyway', terminalId: 't1', text: 'Better: fix the login page' })
  // The notice's button: the text is typed, and Enter is left to the person although its switch is on.
  await runNoticeAction(asked!.action!.run)
  assert.deepEqual(typed(), ['Better: fix the login page'])
  assert.equal(read(notice)?.text, 'Typed into Claude · needs you, without Enter.')
  assert.deepEqual(view.errors, [])
  await view.unmount()
  await worker.deactivate()
})

test('a history entry removed by mistake comes back with Undo', async () => {
  const asked: string[] = []
  const host = mockHost({
    storage: { history: [entry('h1', 'one'), entry('h2', 'two')] },
    requests: {
      'models.get': models,
      'targets.list': { targets: [] },
      'history.remove': (input) => {
        asked.push(`remove ${input.id}`)
        return { ok: true as const }
      },
      'history.restore': (input) => {
        asked.push(`restore ${input.id}`)
        return { restored: input.id === 'h1' }
      }
    }
  })
  const view = await mountPanel(host)
  set(historyOpen, 'h1')
  await removeEntry('h1')
  assert.equal(read(historyOpen), null)
  const undo = read(notice)?.action
  assert.deepEqual(undo?.run, { kind: 'history.restore', id: 'h1' })
  await runNoticeAction(undo!.run)
  assert.deepEqual(asked, ['remove h1', 'restore h1'])
  assert.equal(read(notice)?.tone, 'success')
  // Too late (the worker keeps a removed entry for a minute only): it says so.
  await runNoticeAction({ kind: 'history.restore', id: 'h9' })
  assert.equal(read(notice)?.tone, 'warning')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('opening a history entry replaces the composer, says so, and Undo brings the composer back', async () => {
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': { targets: [], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'prompt.enhance': (input) => answer(`Better: ${input.prompt}`)
    }
  })
  const view = await mountPanel(host)
  // An empty composer: nothing is lost, so nothing is said.
  reuse(entry('h3', 'older request', 'Shop'))
  assert.equal(read(notice), null)
  assert.equal(read(tab), 'enhance')
  // What the composer said about its last run was about another prompt.
  assert.equal(read(lastRun), null)
  assert.deepEqual(read(contextShown), [])

  put(draft, 'my unsent draft')
  await enhanceNow()
  assert.equal(read(result), 'Better: my unsent draft')
  set(notice, null)
  reuse(entry('h4', 'from the history', 'Shop'))
  assert.equal(read(draft), 'from the history')
  const replaced = read(notice)
  assert.equal(replaced?.tone, 'neutral')
  assert.equal(replaced?.action?.run.kind, 'composer.restore')
  await runNoticeAction(replaced!.action!.run)
  assert.equal(read(draft), 'my unsent draft')
  assert.equal(read(result), 'Better: my unsent draft')

  // Written in another project: it is about to be sent in this one, so it says where it is from.
  set(notice, null)
  reuse(entry('h5', 'deploy the billing service', 'Billing'))
  assert.equal(read(notice)?.tone, 'warning')
  assert.match(read(notice)?.text ?? '', /written in Billing: read it before you send it here/)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('the history shows every project, or only the one in focus', async () => {
  const stored = [entry('h1', 'shop one', 'Shop'), entry('h2', 'billing one', 'Billing'), entry('h3', 'shop two', 'Shop'), entry('h4', 'before projects were kept')]
  const host = mockHost({
    storage: { history: stored },
    requests: { 'models.get': models, 'targets.list': { targets: [], workspace: 'main', project: 'Shop', workspaceId: 'w1' } }
  })
  const view = await mountPanel(host)
  assert.equal(read(history).length, 4)
  assert.equal(read(historyByProject), true)
  assert.equal(read(filteredHistory).length, 4)
  set(historyScope, 'project')
  assert.deepEqual(read(filteredHistory).map((item) => item.id), ['h1', 'h3'])
  set(historyScope, 'all')
  await view.unmount()

  // Where Orca cannot tell which project is open, there is nothing to narrow to: everything shows.
  const unknown = mockHost({ storage: { history: stored }, requests: { 'models.get': models, 'targets.list': { targets: [], workspace: 'main', project: null } } })
  const second = await mountPanel(unknown)
  set(historyScope, 'project')
  assert.equal(read(historyByProject), false)
  assert.equal(read(filteredHistory).length, 4)
  set(historyScope, 'all')
  await second.unmount()
})

test('the test panel is handed a refusal the way Orca hands it: a handler whose message is a field of its error, not inside the text, is not understood', async () => {
  // What a worker handler throws when it forgets hostError(): the message is a field (an LlmError has
  // it so). Orca passes on the code and the text only, and so does the panel under test.
  const forgot = Object.assign(new Error('Claude is waiting for an answer from you.'), { code: 'conflict', text: msg('error.agent_blocked', { name: 'Claude' }), retries: 2 })
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · blocked', agent: 'claude', title: 'Claude', state: 'blocked' }] },
      'prompt.send': () => {
        throw forgot
      }
    }
  })
  const view = await mountPanel(host)
  const caught: unknown = await plugin.request('prompt.send', { terminalId: 't1', text: 'Do the thing' }).then(
    () => null,
    (error: unknown) => error
  )
  assert.ok(caught instanceof Error)
  assert.deepEqual({ text: caught.message, fields: Object.keys(caught), code: (caught as { code?: string }).code }, { text: 'Claude is waiting for an answer from you.', fields: ['code'], code: 'conflict' })
  // So the panel does here what it would do in Orca: the sentence as a failure, and no offer to type anyway.
  await send('Do the thing')
  assert.deepEqual(read(notice), { tone: 'danger', text: 'Claude is waiting for an answer from you.' })
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('in the real Orca a refusal comes as a code and a text only: the blocked agent is still recognised', async () => {
  // Orca passes on no other field of a thrown error (AGENTS.md): the message travels inside the text.
  const wire = Object.assign(new Error(withMessage(msg('error.agent_blocked', { name: 'Claude' }))), { code: 'conflict' })
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · blocked', agent: 'claude', title: 'Claude', state: 'blocked' }] },
      'prompt.send': () => {
        throw wire
      }
    }
  })
  const view = await mountPanel(host)
  await send('Do the thing')
  assert.equal(read(notice)?.action?.run.kind, 'send.anyway')
  assert.equal(read(notice)?.text, 'Claude is waiting for an answer from you, and what is typed now could be taken as that answer.')
  // Pressed while a run is going: it says so, and types nothing.
  set(busy, 'enhance')
  await runNoticeAction({ kind: 'send.anyway', terminalId: 't1', text: 'Do the thing' })
  assert.match(read(notice)?.text ?? '', /still running/)
  set(busy, null)
  await view.unmount()
})

test('Ctrl+Enter never sends what belongs to another project or was opened from one', async () => {
  const sent: string[] = []
  let focus = { workspace: 'main', project: 'Shop', workspaceId: 'w-shop' }
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': () => ({ targets: [{ terminalId: 't1', label: 'Claude · done', agent: 'claude', title: 'Claude', state: 'done' }], ...focus }),
      'prompt.enhance': (input) => answer(`Better: ${input.prompt}`),
      'prompt.send': (input) => {
        sent.push(input.text)
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  // In Shop: a result for "fix tests", then the request is retyped, so that result is not for it.
  put(draft, 'fix tests')
  await enhanceNow()
  put(draft, 'fix the failing tests')
  // In Reup the same words are enhanced.
  focus = { workspace: 'main', project: 'Reup', workspaceId: 'w-reup' }
  await refreshTargets()
  put(draft, 'fix the failing tests')
  await enhanceNow()
  assert.equal(read(resultFor), 'fix the failing tests')
  // Back in Shop: its composer holds the old result, and what Reup's result was made from says
  // nothing here. Ctrl+Enter enhances; the old prompt is not sent.
  focus = { workspace: 'main', project: 'Shop', workspaceId: 'w-shop' }
  await refreshTargets()
  assert.equal(read(draft), 'fix the failing tests')
  assert.equal(read(result), 'Better: fix tests')
  assert.equal(read(resultFor), null)
  await enhanceOrSend()
  assert.deepEqual(sent, [])
  assert.equal(read(result), 'Better: fix the failing tests')

  // An entry written in another project is opened here: one Ctrl+Enter must not send it unread.
  reuse(entry('h7', 'deploy the billing service', 'Billing'))
  assert.equal(read(resultFor), null)
  await enhanceOrSend()
  assert.deepEqual(sent, [])
  // An entry of this project is the person's own choice, in front of them: Ctrl+Enter sends it.
  reuse(entry('h8', 'add a coupon field', 'Shop'))
  await enhanceOrSend()
  assert.deepEqual(sent, ['Better: add a coupon field'])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('"Clear history" asks for a second press wherever it is: in the History tab and under "Stored on this machine"', async () => {
  const asked: string[] = []
  const host = mockHost({
    storage: { history: [entry('h1', 'one'), entry('h2', 'two')] },
    requests: {
      'models.get': models,
      'targets.list': { targets: [] },
      'history.clear': () => {
        asked.push('history.clear')
        return { ok: true as const }
      },
      'data.clear': (input) => {
        asked.push(`data.clear ${input.what}`)
        return { ok: true as const }
      },
      'data.summary': { history: 0, profiles: 0, keys: 0, catalogs: 0 }
    }
  })
  const view = await mountPanel(host)
  // Settings, the trash beside the history count: one press deletes nothing, it asks.
  await pressClearHistory('settings')
  assert.deepEqual(asked, [], 'one press on the trash deleted the whole history')
  assert.equal(read(history).length, 2)
  assert.equal(read(confirmClearHistory), 'settings')
  // The button of the other tab was not pressed: its first press asks too.
  await pressClearHistory('history')
  assert.deepEqual(asked, [])
  assert.equal(read(confirmClearHistory), 'history')
  await pressClearHistory('history')
  assert.deepEqual(asked, ['history.clear'])
  assert.equal(read(confirmClearHistory), null)
  // Settings again: the second press clears, and says so.
  await pressClearHistory('settings')
  await pressClearHistory('settings')
  assert.deepEqual(asked, ['history.clear', 'data.clear history'])
  assert.equal(read(notice)?.text, 'History cleared.')
  assert.equal(read(confirmClearHistory), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

/** A panel in project Shop that records what each run was asked with. */
async function shop(options: Parameters<typeof mountPanel>[1] = {}, answers: Partial<MockRequests> = {}) {
  const inputs: { prompt: string; exclude?: string[]; files?: string[]; level?: string }[] = []
  const sent: string[] = []
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · done', agent: 'claude', title: 'Claude', state: 'done' }], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'prompt.enhance': (input) => {
        inputs.push(input)
        return answer(`Better: ${input.prompt}`)
      },
      'prompt.send': (input) => {
        sent.push(input.text)
        return { accepted: true }
      },
      ...answers
    }
  })
  const view = await mountPanel(host, options)
  return { view, inputs, sent }
}
/** Presses the button of the notice on screen. */
async function pressUndo(): Promise<void> {
  const action = read(notice)?.action
  assert.ok(action, 'the notice offers no Undo')
  await runNoticeAction(action.run)
}
const tree = { id: 'tree', kind: 'tree', label: 'Repository tree', chars: 800 }
const shot: AttachedFile = { path: '/tmp/attachments/att-1/shot.png', name: 'shot.png', bytes: 10, type: 'image/png' }

test('a history entry opens without what was unticked and attached for the prompt before it, and Undo brings both back', async () => {
  const { view, inputs } = await shop()
  put(draft, 'my own request')
  put(contextShown, [tree])
  toggleItem('tree', false)
  put(files, [shot])
  reuse(entry('h1', 'from the history', 'Shop'))
  assert.deepEqual([read(excluded), read(files)], [[], []])
  const undo = read(notice)?.action
  await enhanceNow()
  assert.deepEqual([inputs[0].exclude, inputs[0].files], [[], undefined], 'the run left out an item no row shows, or sent the file of another prompt')
  await runNoticeAction(undo!.run)
  assert.deepEqual([read(draft), read(excluded), read(files)], ['my own request', ['tree'], [shot]])
  assert.deepEqual(listedContext().map((item) => item.id), ['tree'], 'the unticked item came back with no row')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a file still being attached when a history entry is opened belongs to the prompt that was put away: Undo brings it back', async () => {
  const { view, inputs } = await shop()
  let finish: (file: AttachedFile) => void = () => undefined
  const attaching = attach([{ name: 'shot.png', upload: () => new Promise((resolve) => (finish = resolve)) }])
  put(draft, 'my own request')
  // Enter was pressed for that prompt, and its run waits for the file.
  const running = enhanceNow()
  reuse(entry('h1', 'from the history', 'Shop'))
  assert.equal(read(runWaits), null, 'the run of the prompt that was put away still waits')
  await running
  finish(shot)
  await attaching
  assert.deepEqual(read(files), [], 'the file joined the prompt opened from the history')
  assert.equal(inputs.length, 0, 'the run of the prompt that was put away still started')
  await pressUndo()
  assert.deepEqual([read(draft), read(files)], ['my own request', [shot]])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('what is unticked while a run waits for a file, and a lower context level picked then, count for that run', async () => {
  const { view, inputs } = await shop()
  const before = read(level)
  let finish: (file: AttachedFile) => void = () => undefined
  const attaching = attach([{ name: 'shot.png', upload: () => new Promise((resolve) => (finish = resolve)) }])
  put(draft, 'my own request')
  put(contextShown, [tree])
  const running = enhanceNow()
  toggleItem('tree', false)
  await pickLevel('off')
  finish(shot)
  await Promise.all([attaching, running])
  assert.deepEqual([inputs[0].exclude, inputs[0].level], [['tree'], 'off'], 'the run sent what was held back while it waited')
  set(level, before)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('an unticked item that no row shows, as 3.0.1 left behind, gets a row when the panel opens again and stays unticked: nothing held back is sent without a tick', async () => {
  const log = { path: '/tmp/attachments/att-2/build.log', name: 'build.log', bytes: 30, type: 'text/plain', chars: 30 }
  const slot = { name: 'Other', draft: 'other request', result: '', lastRun: null, contextShown: [], contextNotes: [], excluded: ['git:diff'], at: 1 }
  const saved = { draft: 'my request', contextShown: [tree], files: [log], excluded: ['git:diff', 'tree', 'attach:att-2/build.log'], workspaceKey: 'w1', parked: { w2: slot } }
  const { view, inputs } = await shop({ persisted: { plugin: JSON.parse(JSON.stringify(saved)) } })
  assert.deepEqual(read(excluded), ['git:diff', 'tree', 'attach:att-2/build.log'], 'opening the panel ticked what the person had unticked')
  const row = { id: 'git:diff', kind: 'git', label: 'git:diff', chars: 0 }
  assert.deepEqual(listedContext().map((item) => item.id), ['attach:att-2/build.log', 'tree', 'git:diff'], 'an item is left out of every run and nothing shows it')
  assert.deepEqual(read(contextShown), [tree, row])
  // The options read the project's context when they open: such a row alone is no list that was read.
  assert.equal(contextUnread(), false)
  put(contextShown, [row])
  assert.equal(contextUnread(), true)
  put(contextShown, [tree, row])
  await enhanceNow()
  assert.deepEqual(inputs[0].exclude, ['git:diff', 'tree', 'attach:att-2/build.log'], 'an item the person had unticked was sent')
  // The same for the project that waits, and in what is saved.
  const kept = view.persisted.plugin as unknown as { excluded: string[]; contextShown: unknown[]; parked: Record<string, { draft: string; excluded: string[]; contextShown: unknown[] }> }
  assert.deepEqual([kept.excluded, kept.contextShown], [['git:diff', 'tree', 'attach:att-2/build.log'], [tree, row]])
  assert.deepEqual([kept.parked.w2.draft, kept.parked.w2.excluded, kept.parked.w2.contextShown], ['other request', ['git:diff'], [row]])
  // The person's own tick sends it again.
  toggleItem('git:diff', true)
  await enhanceNow()
  assert.deepEqual(inputs[1].exclude, ['tree', 'attach:att-2/build.log'])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test("two history entries opened one after the other: both Undo buttons give back the person's own text, until they change what was opened", async () => {
  const { view } = await shop()
  put(draft, 'my own request')
  reuse(entry('h1', 'first entry', 'Shop'))
  const first = read(notice)?.action
  reuse(entry('h2', 'second entry', 'Shop'))
  const second = read(notice)?.action
  assert.ok(first && second)
  await runNoticeAction(second.run)
  assert.equal(read(draft), 'my own request', 'Undo gave back the first entry, and the typed text is lost')
  // The same by the first notice's button, and through a third entry.
  reuse(entry('h1', 'first entry', 'Shop'))
  const again = read(notice)?.action
  reuse(entry('h2', 'second entry', 'Shop'))
  reuse(entry('h3', 'third entry', 'Shop'))
  await runNoticeAction(again!.run)
  assert.equal(read(draft), 'my own request')
  // Their own text may be the entry's, word for word: with an item unticked, each opening offers an Undo that works.
  for (let i = 0; i < 2; i++) {
    put(draft, 'first entry')
    put(result, 'Better: first entry')
    put(contextShown, [{ id: 'tree', kind: 'tree', label: 'tree', chars: 10 }])
    put(excluded, ['tree'])
    reuse(entry('h1', 'first entry', 'Shop'))
    await pressUndo()
    assert.deepEqual(read(excluded), ['tree'])
  }
  put(contextShown, [])
  put(excluded, [])
  put(result, '')
  // What was opened is changed: that is the person's text now.
  reuse(entry('h1', 'first entry', 'Shop'))
  put(draft, 'first entry, and my change')
  reuse(entry('h2', 'second entry', 'Shop'))
  await pressUndo()
  assert.equal(read(draft), 'first entry, and my change')
  // Nothing of their own stood there: going through the history takes nothing away, and says nothing.
  put(draft, '')
  put(result, '')
  put(contextShown, [])
  reuse(entry('h1', 'first entry', 'Shop'))
  set(notice, null)
  reuse(entry('h2', 'second entry', 'Shop'))
  assert.equal(read(notice), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a history entry is not opened over a run: its answer and its context list stay with the request they were made for', async () => {
  const place = (workspaceId: string, terminalId: string) => ({ targets: [{ terminalId, label: 'Claude · done', agent: 'claude', title: 'Claude', state: 'done' }], workspace: 'main', project: workspaceId, workspaceId })
  let here = place('w1', 't1')
  const runs: (() => void)[] = []
  const { view } = await shop({}, {
    'targets.list': () => here,
    'prompt.enhance': (input) => new Promise((resolve) => runs.push(() => resolve({ ...answer(`Better: ${input.prompt}`), context: [tree] })))
  })
  const begun = async (count: number) => {
    for (let i = 0; i < 100 && runs.length < count; i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(runs.length, count)
  }
  put(draft, 'my own request')
  const running = enhanceNow()
  await begun(1)
  reuse(entry('h1', 'from the history', 'w1'))
  assert.equal(read(notice)?.text, 'Something is still running here. Try again when it has finished.')
  runs[0]()
  await running
  assert.deepEqual([read(draft), read(result), read(contextShown)], ['my own request', 'Better: my own request', [tree]], 'the answer stands under another request')
  // Now it opens, with nothing of that run, and Undo brings the run's answer back.
  reuse(entry('h1', 'from the history', 'w1'))
  assert.deepEqual([read(draft), read(result), read(contextShown)], ['from the history', 'Better: from the history', []])
  await pressUndo()
  assert.deepEqual([read(draft), read(result)], ['my own request', 'Better: my own request'])
  // A run of another project stands in nobody's way.
  const away = enhanceNow()
  await begun(2)
  here = place('w2', 't2')
  await refreshTargets()
  reuse(entry('h1', 'from the history', 'w2'))
  assert.equal(read(draft), 'from the history')
  runs[1]()
  await away
  assert.deepEqual([read(draft), read(result)], ['from the history', 'Better: from the history'])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('Undo of an opened history entry brings back the style that was picked before it, and leaves it alone after Clear', async () => {
  const { view } = await shop()
  set(style, 'detailed')
  put(draft, 'my own request')
  reuse(entry('h1', 'first entry', 'Shop'))
  reuse({ ...entry('h2', 'second entry', 'Shop'), style: 'concise' })
  assert.equal(read(style), 'concise')
  await pressUndo()
  assert.deepEqual([read(draft), read(style)], ['my own request', 'detailed'])
  put(result, 'edited by hand')
  clearResult()
  set(style, 'concise')
  await pressUndo()
  assert.deepEqual([read(result), read(style)], ['edited by hand', 'concise'])
  set(style, null)
  put(result, '')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('Undo after an answer arrived loses neither: what it replaces is offered back', async () => {
  const { view } = await shop()
  // Clear, and the next answer is there before Undo is pressed.
  put(draft, 'fix the login page')
  put(result, 'edited by hand')
  clearResult()
  let undo = read(notice)?.action
  await enhanceNow()
  await runNoticeAction(undo!.run)
  assert.equal(read(result), 'edited by hand')
  assert.equal(read(notice)?.text, 'Brought back. What had come since was replaced.')
  await pressUndo()
  assert.deepEqual([read(result), read(resultFor), read(lastRun)?.model], ['Better: fix the login page', 'fix the login page', 'm'], 'the answer is lost')
  await pressUndo()
  assert.equal(read(result), 'edited by hand')
  // Refine.
  refineResult()
  undo = read(notice)?.action
  await enhanceNow()
  await runNoticeAction(undo!.run)
  assert.deepEqual([read(draft), read(result)], ['fix the login page', 'edited by hand'])
  await pressUndo()
  assert.deepEqual([read(draft), read(result)], ['edited by hand', 'Better: edited by hand'])
  // A history entry, changed and enhanced, with a file.
  put(draft, 'my own request')
  put(result, '')
  reuse(entry('h1', 'from the history', 'Shop'))
  undo = read(notice)?.action
  put(draft, 'from the history, on phones')
  put(files, [shot])
  await enhanceNow()
  await runNoticeAction(undo!.run)
  assert.deepEqual([read(draft), read(result), read(files)], ['my own request', '', []])
  await pressUndo()
  assert.deepEqual([read(draft), read(result), read(files)], ['from the history, on phones', 'Better: from the history, on phones', [shot]])
  // Nothing came since: Undo is all there is to say.
  put(files, [])
  clearResult()
  const said = read(notice)
  await pressUndo()
  assert.equal(read(notice), said)
  put(result, '')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a file still being attached to an opened history entry does not join the prompt Undo brings back: it waits with the entry', async () => {
  const { view } = await shop()
  put(draft, 'my own request')
  reuse(entry('h1', 'from the history', 'Shop'))
  const undo = read(notice)?.action
  let finish: (file: AttachedFile) => void = () => undefined
  const attaching = attach([{ name: 'shot.png', upload: () => new Promise((resolve) => (finish = resolve)) }])
  await runNoticeAction(undo!.run)
  finish(shot)
  await attaching
  assert.deepEqual([read(draft), read(files)], ['my own request', []], "the entry's file joined the person's own prompt")
  await pressUndo()
  assert.deepEqual([read(draft), read(files)], ['from the history', [shot]])
  put(files, [])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('Clear and Refine offer Undo: the result, and the request Refine replaced, come back as they were', async () => {
  const { view, sent } = await shop()
  put(draft, 'fix the login page')
  await enhanceNow()
  put(result, 'Better: fix the login page, with my edits')
  const info = read(lastRun)
  clearResult()
  assert.equal(read(result), '')
  // A file attached, or words typed, since then stay: Clear took the result alone.
  put(files, [shot])
  put(draft, 'fix the login page on phones')
  await pressUndo()
  assert.deepEqual([read(result), read(draft), read(files)], ['Better: fix the login page, with my edits', 'fix the login page on phones', [shot]])
  put(draft, 'fix the login page')

  refineResult()
  assert.deepEqual([read(draft), read(result)], ['Better: fix the login page, with my edits', ''])
  await pressUndo()
  assert.deepEqual([read(draft), read(result)], ['fix the login page', 'Better: fix the login page, with my edits'])
  assert.deepEqual(read(lastRun), info)
  // It is the result of this request again: Ctrl+Enter sends it.
  await enhanceOrSend()
  assert.deepEqual(sent, ['Better: fix the login page, with my edits'])

  // Undo pressed while a run is going cannot be done now; the button is offered again with the reason.
  clearResult()
  const undo = read(notice)?.action
  set(busy, 'enhance')
  await runNoticeAction(undo!.run)
  assert.equal(read(result), '')
  set(busy, null)
  await pressUndo()
  assert.equal(read(result), 'Better: fix the login page, with my edits')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a held key presses Enter once: its repeats neither enhance nor send, in the prompt box and in the result box', () => {
  const press = (more: Partial<EnterPress> = {}): EnterPress => ({ key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, repeat: false, composing: false, ...more })
  // The prompt box: Enter enhances, Ctrl+Enter (⌘ on a Mac) sends, Shift+Enter is a new line.
  assert.equal(enterKey(press(), 'prompt'), 'enhance')
  assert.equal(enterKey(press({ ctrlKey: true }), 'prompt'), 'send')
  assert.equal(enterKey(press({ metaKey: true }), 'prompt'), 'send')
  assert.equal(enterKey(press({ shiftKey: true }), 'prompt'), null)
  // The result box: Enter is a new line, Ctrl+Enter sends.
  assert.equal(enterKey(press(), 'result'), null)
  assert.equal(enterKey(press({ ctrlKey: true }), 'result'), 'send')
  // Held down: each repeat was another enhance or another send.
  for (const keys of [{}, { ctrlKey: true }, { metaKey: true }]) assert.equal(enterKey(press({ ...keys, repeat: true }), 'prompt'), 'held')
  for (const keys of [{ ctrlKey: true }, { metaKey: true }]) assert.equal(enterKey(press({ ...keys, repeat: true }), 'result'), 'held')
  // New lines still repeat, and a key that picks a word of an input method is not ours.
  assert.equal(enterKey(press({ shiftKey: true, repeat: true }), 'prompt'), null)
  assert.equal(enterKey(press({ repeat: true }), 'result'), null)
  for (const repeat of [false, true]) assert.equal(enterKey(press({ composing: true, repeat }), 'prompt'), null)
  assert.equal(enterKey(press({ key: 'a', ctrlKey: true, repeat: true }), 'prompt'), null)
})
