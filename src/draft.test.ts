// The shortcut that enhances what is typed in an agent's own input (src/draft.ts), on a stand-in for a
// CLI's input box: it takes the keys the plugin types, and shows the box as Codex draws it and Orca
// reads it: the text as the draft, its rows blank.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { after } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import { forgetTerminals } from './context/terminals.ts'
import { commandInInput, forgetDrafts, SCREENS } from './draft.ts'
import * as main from './worker.ts'

const profile = { id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }
const ENHANCED = 'Fix the login page on phones.\n\nSteps:\n- find the form\n- run the tests'

const real = { fetch: globalThis.fetch, screens: { ...SCREENS } }
afterEach(async () => {
  globalThis.fetch = real.fetch
  Object.assign(SCREENS, real.screens)
  forgetDrafts()
  await forgetTerminals()
})

// Every temporary folder a test makes is removed when the file's tests are done.
const tempDirs: string[] = []
after(() => {
  for (const folder of tempDirs) rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})
/** A project with these files. */
function projectOf(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'enhance-draft-'))
  tempDirs.push(root)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  return root
}

type Setup = { results?: Record<string, unknown>; storage?: Record<string, unknown>; text?: string; settings?: Record<string, boolean | string | number>; state?: string; shown?: string; answer?: () => Promise<string>; type?: (box: { text: string; looks: number }, keys: string) => boolean }

/** The worker, a terminal whose agent holds `text` in its input, and a model that answers ENHANCED. */
async function setup({ results = {}, storage = {}, text = 'login page is broken', settings = {}, state = 'done', shown = 't1', answer = async () => ENHANCED, type }: Setup = {}) {
  /** `away`: another workspace is in focus, so Orca's lists do not name this terminal. */
  const box = { text, typed: '', looks: 0, state, away: false }
  const take = (keys: string) => {
    for (const [, paste, key] of keys.matchAll(/\x1b\[200~([^]*?)\x1b\[201~|([^])/g)) {
      if (paste !== undefined) box.text += paste
      // Delete to the start of the line, then the break before it. (Nothing stands after the cursor for Ctrl+K.)
      else if (key === '\u0015') box.text = box.text.endsWith('\n') || !box.text.includes('\n') ? box.text.replace(/\n$|[^\n]*$/, '') : box.text.replace(/[^\n]*$/, '')
      else if (key !== '\u000b') box.text += key
    }
  }
  const draw = () => {
    box.looks += 1
    const rows = ['• Done.', '', box.text ? '›' : '› Ask Codex to do anything', '', '  gpt-5.4 high · ~/project', '  ? for shortcuts']
    return { terminalId: shown, rows, ...(box.text ? { draft: box.text } : {}) }
  }
  Object.assign(SCREENS, { shown: async () => draw(), of: async () => draw(), pauseMs: 1 })
  /** What the models were sent. */
  const sent: string[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    sent.push(String(init?.body ?? ''))
    const content = await Promise.race([answer(), new Promise<never>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))])
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  }) as typeof fetch
  const host = mockHost({
    settings: { contextLevel: 'basic', ...settings },
    storage: { models: { profiles: [profile] }, ...storage } as never,
    secrets: { 'apiKey.oa': 'k' },
    results: {
      'workspace.readContext': () => (box.away ? { branch: 'dev', displayName: 'other', terminals: [] } : { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Codex' }] }),
      'workspace.list': { workspaces: [], truncated: false },
      'agents.list': () => ({ agents: box.away ? [] : [{ terminalId: 't1', agent: 'codex', title: 'Codex', state: box.state, stateStartedAt: 0 }] }),
      'terminal.sendText': ({ text: keys }: { text: string }) => {
        box.typed += keys
        if (type) return { accepted: type(box, keys) }
        take(keys)
        return { accepted: true }
      },
      'statusBar.update': { ok: true },
      'notifications.show': { delivered: true },
      ...results
    }
  })
  let orca: Parameters<typeof main.default>[0] | null = null
  const worker = await mountWorker({ default: (api: Parameters<typeof main.default>[0]) => { orca = api; main.default(api) } }, { host })
  /** As the person changes it in Settings. */
  const set = (key: string, value: boolean) => orca!.settings.set(key, value)
  const bar = () => host.callsOf('statusBar.update').at(-1) as { text: string; tone: string; tooltip: string }
  const told = () => (host.callsOf('notifications.show') as { body: string }[]).map((call) => call.body)
  const history = () => (host.data().storage.history ?? []) as { original: string; enhanced: string }[]
  return { worker, host, set, sent, box, take, bar, told, history, press: () => worker.command('draft.enhance') as Promise<string> }
}

/** Until it holds: a run goes on after the command has answered. */
async function until(holds: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (holds()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.fail(`never: ${what}`)
}
/** Until the run is over: nothing looks at the screen any more, and the item is back. */
async function idle({ box, bar }: { box: { looks: number }; bar: () => { text: string } }): Promise<void> {
  for (let quiet = 0, seen = box.looks; quiet < 15; quiet = box.looks === seen ? quiet + 1 : 0, seen = box.looks) await new Promise((resolve) => setTimeout(resolve, 5))
  await until(() => bar().text !== 'Enhance…', 'the status bar item is back')
}

test('the shortcut puts the enhanced prompt in the place of the typed text, never presses Enter, and a second press puts the text back', async () => {
  const { worker, box, bar, told, history, press } = await setup()
  assert.match(await press(), /^Enhancing the text in the agent's input/)
  await until(() => box.text === ENHANCED, 'the prompt is in the input')
  await idle({ box, bar })
  assert.ok(!box.typed.includes('\r'))
  assert.deepEqual(told(), [])
  assert.deepEqual(history().map(({ original, enhanced }) => ({ original, enhanced })), [{ original: 'login page is broken', enhanced: ENHANCED }])

  assert.equal(await press(), 'Putting your own text back.')
  await until(() => box.text === 'login page is broken', 'the own text is back')
  await idle({ box, bar })
  assert.ok(!box.typed.includes('\r'))
  assert.equal(history().length, 1)

  // The own text again: the next press is a new run, not a third text.
  assert.match(await press(), /^Enhancing/)
  await until(() => box.text === ENHANCED, 'enhanced again')
  await idle({ box, bar })
  // Edited by the person, it is their text: it is enhanced, not taken away.
  box.text = `${ENHANCED} And add a test.`
  assert.match(await press(), /^Enhancing/)
  await until(() => history().length === 3, 'a third run')
  assert.equal(history()[0].original, `${ENHANCED} And add a test.`)
  await idle({ box, bar })
  await worker.deactivate()
})

test('the status bar item says that it works, and a press meanwhile stops it: nothing is typed or kept', async () => {
  let answered = () => {}
  const { worker, box, bar, history, press, told } = await setup({ answer: () => new Promise((resolve) => (answered = () => resolve(ENHANCED))) })
  await press()
  await until(() => bar().text === 'Enhance…', 'the item says it works')
  assert.match(bar().tooltip, /^Enhancing the text in the agent's input/)
  assert.equal(await press(), 'Stopped: your text stays as you typed it.')
  answered()
  await idle({ box, bar })
  assert.equal(box.typed, '')
  assert.equal(box.text, 'login page is broken')
  assert.deepEqual(history(), [])
  assert.deepEqual(told(), [])
  await worker.deactivate()
})

test('text that changed while the model worked, or an agent that began to ask something, is left alone; the prompt is in History', async () => {
  for (const change of [(box: { text: string }) => (box.text += ' and the footer'), (box: { text: string }) => (box.text = ''), (box: { state: string }) => (box.state = 'waiting')]) {
    let answered = () => {}
    const { worker, box, bar, history, press, told } = await setup({ answer: () => new Promise((resolve) => (answered = () => resolve(ENHANCED))) })
    await press()
    await new Promise((resolve) => setTimeout(resolve, 60))
    change(box as { text: string; state: string })
    const { text } = box
    answered()
    await until(() => told().length === 1, 'the person is told')
    assert.match(told()[0], /changed meanwhile, so it was left alone\. The enhanced prompt is in History\.$|is waiting for an answer from you/)
    assert.equal(box.typed, '')
    assert.equal(box.text, text)
    assert.equal(history().length, 1)
    await until(() => bar().tone === 'warning', 'the item warns')
    await worker.deactivate()
  }
})

test('nothing is read or typed when a switch is off, the agent waits for the person, or the terminal on screen is not of this workspace', async () => {
  const cases: [Setup, RegExp, number][] = [
    [{ settings: { allowTerminalRead: false } }, /^Terminal output is off in Settings\.$/, 0],
    [{ settings: { allowTerminalSend: false } }, /^Sending to terminals is off in Settings\.$/, 0],
    [{ state: 'waiting' }, /^Codex is waiting for an answer from you/, 1],
    [{ state: 'blocked' }, /^Codex is waiting for an answer from you/, 1],
    [{ shown: 'another' }, /^Could not tell which terminal is on screen\./, 1],
    [{ text: '' }, /^Nothing is typed in the agent's input\.$/, 1],
    [{ text: 'look at [Pasted text #1 +23 lines]' }, /does not show all of its text/, 1]
  ]
  for (const [options, says, looks] of cases) {
    const { worker, box, history, press, told } = await setup(options)
    const answer = await press()
    assert.match(answer, says)
    // A command a key started shows no answer in Orca: the person is told by a notification.
    assert.deepEqual(told(), [answer])
    assert.equal(box.looks, looks, String(says))
    assert.equal(box.typed, '')
    assert.deepEqual(history(), [])
    await worker.deactivate()
  }
})

test('a switch turned off while the model works, or while the screen is read, stops the typing; with terminal output off the screen is not read again', async () => {
  for (const [key, says] of [['allowTerminalSend', /^Sending to terminals is off in Settings\.$/], ['allowTerminalRead', /^Terminal output is off in Settings\.$/]] as const) {
    const model = held()
    const { worker, set, box, press, told, history } = await setup({ answer: model.answer })
    await press()
    await new Promise((resolve) => setTimeout(resolve, 60))
    await set(key, false)
    const { looks } = box
    model.now()
    await until(() => told().length === 1, 'the person is told')
    assert.match(told()[0], says)
    assert.deepEqual([box.typed, box.text], ['', 'login page is broken'])
    assert.equal(box.looks, looks, key)
    // The prompt that was written is not lost.
    assert.equal(history().length, 1)
    await worker.deactivate()

    // The second press, which types as well: turned off while its look at the screen takes its time.
    const back = await setup()
    await back.press()
    await until(() => back.box.text === ENHANCED, 'the prompt is in the input')
    await idle(back)
    const shown = SCREENS.shown
    SCREENS.shown = async (place) => {
      await back.set(key, false)
      return shown(place)
    }
    const { typed } = back.box
    assert.match(await back.press(), says)
    await idle(back)
    assert.deepEqual([back.box.typed, back.box.text], [typed, ENHANCED])
    await back.worker.deactivate()
  }
})

test('two projects both called "main": with the other one in focus by the time the screen is read, the run is still for the project of the input, and so is its entry in History', async () => {
  const shop = projectOf({ 'AGENTS.md': 'MARK-SHOP-RULES Use pnpm.', '.claude/commands/shipit.md': 'Ship the shop.' })
  const reup = projectOf({ 'AGENTS.md': 'MARK-REUP-RULES Use npm.', '.claude/commands/tdd.md': 'Test the reup first.' })
  const listed = (path: string) => path.replace(/\\/g, '/')
  for (const level of ['off', 'standard', 'max']) {
    let focus = 't1'
    const { worker, box, sent, press, history, bar } = await setup({
      text: '/shipit the login page with the new form',
      settings: { contextLevel: level, allowGit: false, allowOtherAgents: true },
      storage: { consents: { allowOtherAgents: true } },
      results: {
        'workspace.readContext': () => ({ branch: 'main', displayName: 'main', terminals: [{ id: focus, title: focus === 't1' ? 'Codex' : 'Reup migration' }] }),
        'workspace.list': {
          workspaces: [
            { id: 'identity:wt2:local:1111', kind: 'worktree', name: 'main', project: 'Shop', path: listed(shop), branch: 'main', hostId: 'local' },
            { id: 'identity:wt2:local:2222', kind: 'worktree', name: 'main', project: 'Reup', path: listed(reup), branch: 'main', hostId: 'local' }
          ],
          truncated: false
        },
        // An Orca that does not look at a workspace id here: it answers for the focus.
        'agents.list': () => ({ agents: [{ terminalId: focus, agent: 'codex', title: focus === 't1' ? 'Codex' : 'Reup migration', state: 'done', stateStartedAt: 0 }] }),
        'terminal.read': ({ terminalId }: { terminalId: string }) => ({ lines: [terminalId === 't1' ? 'MARK-SHOP-OUTPUT' : 'MARK-REUP-OUTPUT'], truncated: false })
      }
    })
    await worker.emit('agent.status.changed', { workspaceId: `repo-one::${shop}`, paneKey: 'p1', terminalId: 't1', title: 'Codex', state: 'done', receivedAt: Date.now() })
    await worker.emit('agent.status.changed', { workspaceId: `repo-two::${reup}`, paneKey: 'p2', terminalId: 't2', title: 'Reup migration', state: 'done', receivedAt: Date.now() })
    const { shown } = SCREENS
    SCREENS.shown = async (place) => {
      focus = 't2'
      return shown(place)
    }
    assert.match(await press(), /^Enhancing/)
    await until(() => box.text.includes('Fix the login page'), `${level}: typed`)
    await idle({ box, bar })
    // Its own command, by its own list.
    assert.equal(box.text, `/shipit ${ENHANCED}`, level)
    const body = sent.join('\n')
    assert.ok(!/MARK-REUP|Reup/.test(body), `${level}: the other project went to the model`)
    if (level !== 'off') assert.match(body, /MARK-SHOP-RULES/, level)
    if (level === 'max') assert.match(body, /MARK-SHOP-OUTPUT/)
    assert.deepEqual(history().map((entry) => (entry as { project?: string }).project), ['Shop'], level)
    await worker.deactivate()
    await forgetTerminals()
  }
})

test('a screen with no input box on it is left alone', async () => {
  const { worker, box, press } = await setup()
  SCREENS.shown = async () => ({ terminalId: 't1', rows: ['Do you trust this folder?', '', '> Yes, I trust this folder', '  No, exit'] })
  assert.match(await press(), /^No agent's input was found in the terminal on screen\./)
  assert.equal(box.typed, '')
  await worker.deactivate()
})

test('an input that is not emptied gets nothing typed on top; one that does not take the prompt gets the own text back', async () => {
  // Keys that do nothing: the prompt is never typed.
  const stuck = await setup({ type: () => true })
  await stuck.press()
  await until(() => stuck.told().length === 1, 'told that it is stuck')
  assert.match(stuck.told()[0], /could not be emptied, so the enhanced prompt was not typed\. The enhanced prompt is in History\.$/)
  assert.ok(!stuck.box.typed.includes('\x1b[200~'))
  assert.equal(stuck.box.text, 'login page is broken')
  await stuck.worker.deactivate()

  let refusals = 0
  const failing = await setup({
    type: (_box, keys) => {
      if (keys.includes('Steps:')) {
        refusals += 1
        return false
      }
      failing.take(keys)
      return true
    }
  })
  await failing.press()
  await until(() => failing.told().length === 1, 'told that it did not go in')
  assert.equal(refusals, 1)
  assert.match(failing.told()[0], /did not take the new text\. The enhanced prompt is in History\.$/)
  assert.equal(failing.box.text, 'login page is broken')
  await failing.worker.deactivate()
})

test('a run that fails leaves the text; the reason is in the tooltip, not in the notification, which can be seen by others', async () => {
  const { worker, box, bar, told, press } = await setup({
    answer: async () => {
      throw new Error('provider says: login page is broken')
    }
  })
  await press()
  await until(() => told().length === 1, 'told that it failed')
  assert.equal(told()[0], 'Could not enhance the text in the agent\'s input. Point at "Enhance" in the status bar to see why.')
  await until(() => bar().tone === 'warning', 'the item warns')
  assert.match(bar().tooltip, /^Could not enhance the text in the agent's input\. .*provider says/)
  assert.equal(box.typed, '')
  await worker.deactivate()
})

test('a prompt that is only a command stays as it is, and no model is asked', async () => {
  let asked = 0
  const { worker, box, told, press } = await setup({ text: '/compact', answer: async () => (asked++, ENHANCED) })
  await press()
  await until(() => told().length === 1, 'told why')
  assert.match(told()[0], /^This prompt is only a command/)
  assert.equal(asked, 0)
  assert.equal(box.typed, '')
  await worker.deactivate()
})

/** A project that lists one command, `/shipit`, and the answers that make it the workspace in focus. */
function inProject(files: Record<string, string> = { '.claude/commands/shipit.md': 'Ship it.' }) {
  const path = projectOf(files).replace(/\\/g, '/')
  return { 'workspace.list': { workspaces: [{ id: 'w', kind: 'folder', name: 'demo', path, branch: 'main', hostId: null }], truncated: false } }
}

test('a command the project does not list stays in front, as it was typed, and the request after it is rewritten', async () => {
  const typed = ['/tdd fix the login page', '/review the auth module please', '/my-plugin:deploy the staging site', '/gsd:2-plan the login page now', '/speckit.plan add an export button', '/Code_Review\nlook at the last commit', '/review 请检查登录页面的表单', '/review ログインページを直して']
  // With the project's list read (at every level), and where there is none to read.
  for (const [where, options] of Object.entries({ standard: { settings: { contextLevel: 'standard', allowGit: false }, results: inProject() }, off: { settings: { contextLevel: 'off', allowGit: false }, results: inProject() }, 'no list': {} } as Record<string, Setup>)) {
    for (const text of typed) {
      const { worker, box, bar, told, sent, press, history } = await setup({ ...options, text })
      const [command] = text.split(/\s/)
      await press()
      await until(() => box.text.endsWith(ENHANCED), `${where}: ${text}`)
      await idle({ box, bar })
      assert.equal(box.text, `${command} ${ENHANCED}`, where)
      // The model is told of the command, and gets the rest as the request.
      assert.match(sent.at(-1)!, /invokes the agent command or skill/)
      assert.ok(!sent.at(-1)!.includes(`<request>\\n${command}`), sent.at(-1))
      assert.deepEqual([told(), history().length], [[], 1])
      // And a second press brings all of it back.
      await press()
      await until(() => box.text === text, 'back')
      await idle({ box, bar })
      await worker.deactivate()
    }
  }
})

test('a command with no more than an argument after it is left as it is, and the person is told; one of the project goes on as before, and a path is no command', async () => {
  for (const options of [{ settings: { contextLevel: 'standard', allowGit: false }, results: inProject() }, {}] as Setup[]) {
    for (const text of ['/model opus', '/effort high', '/resume abc', '/model claude-opus-5-6', '/rename login fix', '/rename 登录', '/add-dir D:\\项目\\我的文档\\登录']) {
      const { worker, box, told, sent, press, history } = await setup({ ...options, text })
      await press()
      await until(() => told().length === 1, text)
      assert.match(told()[0], /^Your text begins with a command, and what follows is too short to be a request/)
      assert.deepEqual([box.text, box.typed, sent, history()], [text, '', [], []], text)
      await worker.deactivate()
    }
  }
  const inFront = { '/shipit storefront': `/shipit ${ENHANCED}`, '/api/users returns 500': ENHANCED, '/api/users returns 500 on every phone': ENHANCED, '/favicon.ico is missing on the login page': ENHANCED, '/v1.2 of the API returns 500': ENHANCED, '/localhost:3000 shows a blank page': ENHANCED, '/app.log shows errors since monday': ENHANCED, '/users: add pagination to it': ENHANCED }
  for (const [text, becomes] of Object.entries(inFront)) {
    const { worker, box, bar, told, press } = await setup({ text, settings: { contextLevel: 'standard', allowGit: false }, results: inProject() })
    await press()
    await until(() => box.text.endsWith(ENHANCED), text)
    await idle({ box, bar })
    assert.deepEqual([box.text, told()], [becomes, []], text)
    await worker.deactivate()
  }
})

test('with history off, a prompt that could not be typed is not said to be in History; "Single line" is kept to', async () => {
  const off = await setup({ settings: { saveHistory: false }, type: () => true })
  await off.press()
  await until(() => off.told().length === 1, 'told')
  assert.match(off.told()[0], /was not typed\.$/)
  await off.worker.deactivate()

  const single = await setup({ settings: { sendMode: 'single-line' } })
  await single.press()
  await until(() => single.box.text.startsWith('Fix the login'), 'typed')
  await idle(single)
  assert.ok(!single.box.text.includes('\n'))
  await single.worker.deactivate()
})

/** A model that answers when the test says so. */
function held() {
  let answered = () => {}
  return { answer: () => new Promise<string>((resolve) => (answered = () => resolve(ENHANCED))), now: () => answered() }
}

test('an agent in a workspace that is no longer in focus: what Orca\'s events said of it last decides', async () => {
  for (const [state, typed] of [['waiting', false], ['done', true]] as const) {
    const model = held()
    const { worker, box, press, told, bar } = await setup({ answer: model.answer })
    await press()
    await new Promise((resolve) => setTimeout(resolve, 60))
    box.away = true
    await worker.emit('agent.status.changed', { workspaceId: 'w', paneKey: 'p', terminalId: 't1', title: 'Codex', state, receivedAt: Date.now() })
    model.now()
    if (typed) await until(() => box.text === ENHANCED, 'typed in')
    else await until(() => told().length === 1, 'told that it waits')
    await until(() => bar().text !== 'Enhance…', 'over')
    if (!typed) {
      assert.match(told()[0], /^Codex is waiting for an answer from you/)
      assert.equal(box.typed, '')
      assert.equal(box.text, 'login page is broken')
    }
    await worker.deactivate()
  }
})

test('what the person types right after the prompt landed, or while the input is emptied, is never cleared away', async () => {
  const after = await setup({
    type: (box, keys) => {
      after.take(keys)
      if (keys.includes('Steps:')) box.text += ' and the tablet layout'
      return true
    }
  })
  await after.press()
  await until(() => after.box.text.endsWith('tablet layout'), 'typed on')
  await idle(after)
  // It is their text now: the next press enhances it.
  assert.match(await after.press(), /^Enhancing/)
  await until(() => after.history().length === 2, 'a second run')
  assert.equal(after.history()[0].original, `${ENHANCED} and the tablet layout`)
  await idle(after)
  await after.worker.deactivate()

  let once = true
  const during = await setup({
    type: (box, keys) => {
      during.take(keys)
      if (once && keys.startsWith('\u000b')) {
        once = false
        box.text = 'wait, also the footer'
      }
      return true
    }
  })
  await during.press()
  await until(() => during.told().length === 1, 'told')
  assert.match(during.told()[0], /changed meanwhile/)
  assert.equal(during.box.text, 'wait, also the footer')
  await idle(during)
  // The text that was cleared before is not lost: a press on the empty input brings it back.
  during.box.text = ''
  assert.equal(await during.press(), 'Putting your own text back.')
  await until(() => during.box.text === 'login page is broken', 'back')
  await idle(during)
  during.box.text = ''
  assert.equal(await during.press(), "Nothing is typed in the agent's input.")
  await during.worker.deactivate()
})

test('Enter pressed right after the prompt landed: it was sent, so nothing is typed back and nothing is said', async () => {
  // Between two looks at the input: the first one still saw the prompt. What Orca says of the agent is not needed.
  const between = await setup()
  const look = SCREENS.of
  SCREENS.of = async (id) => {
    const screen = await look(id)
    if (screen?.draft === ENHANCED) between.box.text = ''
    return screen
  }
  await between.press()
  await until(() => between.box.typed.includes('Steps:'), 'typed')
  await idle(between)
  assert.deepEqual([between.box.text, between.told()], ['', []])
  // The next message is typed into an empty input, and the old request does not come back with a press either.
  assert.equal(await between.press(), "Nothing is typed in the agent's input.")
  await between.worker.deactivate()

  // The own text that a second press brings back, sent just as quickly.
  const back = await setup()
  await back.press()
  await until(() => back.box.text === ENHANCED, 'typed')
  await idle(back)
  const lookBack = SCREENS.of
  SCREENS.of = async (id) => {
    const screen = await lookBack(id)
    if (screen?.draft === 'login page is broken') back.box.text = ''
    return screen
  }
  await back.press()
  await until(() => back.box.typed.endsWith('login page is broken\x1b[201~'), 'typed back')
  await idle(back)
  assert.deepEqual([back.box.text, back.told()], ['', []])
  await back.worker.deactivate()

  // Before the first look: the agent began to work, so it has the prompt.
  const before = await setup({
    type: (box, keys) => {
      before.take(keys)
      if (keys.includes('Steps:')) Object.assign(box, { text: '', state: 'working' })
      return true
    }
  })
  await before.press()
  await until(() => before.box.typed.includes('Steps:'), 'typed')
  await idle(before)
  assert.deepEqual([before.box.text, before.told()], ['', []])
  before.box.state = 'done'
  assert.equal(await before.press(), "Nothing is typed in the agent's input.")
  await before.worker.deactivate()
})

test('an input that is empty after the prompt was typed, with no sign that it was sent: nothing is typed back, and the own text waits for a press', async () => {
  // The agent worked before as well, or still seems to be at its prompt: neither says what became of the text.
  for (const state of ['done', 'working']) {
    const unsure = await setup({
      state,
      type: (box, keys) => {
        unsure.take(keys)
        if (keys.includes('Steps:')) box.text = ''
        return true
      }
    })
    await unsure.press()
    await until(() => unsure.told().length === 1, 'told')
    await idle(unsure)
    assert.match(unsure.told()[0], /^The new text was typed, but the agent's input is empty now: you may have sent it already\. .* The enhanced prompt is in History\.$/)
    assert.equal(unsure.box.text, '')
    assert.ok(!unsure.box.typed.includes('login page is broken'), 'the old request was typed back')
    assert.equal(await unsure.press(), 'Putting your own text back.')
    await until(() => unsure.box.text === 'login page is broken', 'back')
    await idle(unsure)
    await unsure.worker.deactivate()
  }
})

/** A prompt that goes into Codex in four writes. */
const STEPS = Array.from({ length: 60 }, (_, index) => `- step ${index}: check the width of the form at 360 px`).join('\n')

/** The shortcut with STEPS for an answer. `on` comes before every write of it, and every look since the first, with how many writes are in; false: the screen does not answer. */
async function inParts(on: (at: 'write' | 'look', written: number, box: { text: string }) => unknown) {
  let written = 0
  const parts = await setup({
    answer: async () => STEPS,
    type: (_box, keys) => {
      if (keys.includes('- step')) on('write', written++, parts.box)
      parts.take(keys)
      return true
    }
  })
  const { of } = SCREENS
  SCREENS.of = async (id) => (written > 0 && on('look', written, parts.box) === false ? null : of(id))
  return { ...parts, written: () => written }
}

test('a long prompt whose input cannot be read any more after a part of it: the rest is not typed, and the person is told', async () => {
  // After the second of the four writes, and after the last: the prompt is whole then, but nobody saw it.
  for (const last of [2, 4]) {
    let blind = true
    const half = await inParts((at, written) => !(blind && at === 'look' && written === last))
    await half.press()
    await until(() => half.told().length === 1, 'told')
    assert.match(half.told()[0], /did not take the new text\. The enhanced prompt is in History\.$/)
    assert.equal(half.written(), last)
    await idle(half)
    blind = false
    // As the notification's entry in docs/troubleshooting.md says.
    half.box.text = ''
    assert.equal(await half.press(), 'Putting your own text back.')
    await until(() => half.box.text === 'login page is broken', 'back')
    await idle(half)
    await half.worker.deactivate()
  }
})

test('a long prompt whose last part is on the screen only after a rest: a second press still brings the own text back', async () => {
  // As the real Codex did: the screen stood still for a second with two thirds of the prompt on it.
  let looks = 0
  let whole = ''
  const rests = await inParts((at, written, box) => {
    if (at !== 'look' || written !== 4) return
    looks += 1
    if (looks === 1) whole = box.text
    if (looks <= 5) box.text = whole.slice(0, -900)
    if (looks === 6) box.text = whole
  })
  await rests.press()
  await until(() => looks >= 6, 'all of it is on the screen')
  await idle(rests)
  assert.deepEqual([rests.box.text, rests.told()], [STEPS, []])
  assert.equal(await rests.press(), 'Putting your own text back.')
  await until(() => rests.box.text === 'login page is broken', 'back')
  await idle(rests)
  await rests.worker.deactivate()
})

test('the next part of a long prompt waits until the end of the one before is on the screen, also in an input too small for it', async () => {
  let written = 0
  let looks = 0
  /** How often the screen was looked at before each write. */
  const before: number[] = []
  const small = await setup({
    answer: async () => STEPS,
    type: (_box, keys) => {
      if (keys.includes('- step')) {
        before.push(looks)
        written += 1
        looks = 0
      }
      small.take(keys)
      return true
    }
  })
  const { of } = SCREENS
  // Codex without room for its status line, and Orca reads the last rows only: at first those of a moment ago.
  SCREENS.of = async (id) => (written === 0 || !small.box.text.includes('- step') ? of(id) : { terminalId: id, rows: ['• Done.', '›', '', ''], draft: small.box.text.slice(-700, ++looks <= 3 ? -350 : undefined) })
  await small.press()
  await until(() => written === 4, 'typed')
  await idle(small)
  assert.deepEqual(before.slice(1), [4, 4, 4])
  assert.deepEqual([small.box.text, small.told()], [STEPS, []])
  await small.worker.deactivate()
})

test('an input that could not be looked at after the prompt was typed is not said to be empty', async () => {
  const question = { terminalId: 't1', rows: ['Do you want to proceed?', '❯ 1. Yes', '  2. No', '', 'Enter to confirm · Esc to cancel'] }
  // No answer about the screen, for as long as the run waits or for good, and a question over the input.
  for (const [covered, looks] of [[null, 24], [null, Infinity], [question, Infinity]] as const) {
    let typed = false
    let missed = 0
    const unread = await setup({
      type: (_box, keys) => {
        unread.take(keys)
        typed ||= keys.includes('Steps:')
        return true
      }
    })
    const { of } = SCREENS
    SCREENS.of = async (id) => (typed && missed++ < looks ? covered : of(id))
    await unread.press()
    await until(() => unread.told().length === 1, 'told')
    assert.match(unread.told()[0], /^The agent's input did not take the new text\./)
    await idle(unread)
    // Read again in time, it has the own text back; else it is left as it is.
    assert.equal(unread.box.text, looks === 24 ? 'login page is broken' : ENHANCED)
    await unread.worker.deactivate()
  }
})

test('Enter, or another text, between two parts of a long prompt: nothing more is typed after it, and the person is told that the agent got only a part', async () => {
  const CUT = /^The agent's input was emptied or changed before all of the new text was in it\. If you pressed Enter, the agent got only a part of it\. .* The enhanced prompt is in History\.$/
  // Words of the prompt itself: they are the person's all the same.
  const next = 'check the width'
  const part = (from: string, to?: string) => STEPS.slice(STEPS.indexOf(from), to ? STEPS.indexOf(to) : undefined)
  const cases: [string, 'write' | 'look', number, (text: string) => string, number, (left: string) => boolean][] = [
    ['sent once the second part was seen', 'look', 2, () => '', 2, (left) => left === ''],
    ['sent before anything of it was seen', 'look', 1, () => '', 1, (left) => left === ''],
    ['sent, and the next message begun', 'look', 1, () => next, 1, (left) => left === next],
    ['typed on behind the first part', 'look', 1, (text) => `${text} ${next}`, 1, (left) => left.startsWith(part('- step 0:', '- step 9:')) && left.endsWith(next)],
    ['sent between the look and the second write', 'write', 1, () => '', 2, (left) => left !== '' && !left.includes('- step 0:') && !left.includes('- step 59:')],
    ['sent between the look and the last write', 'write', 3, () => '', 4, (left) => !left.includes('- step 30:') && left.endsWith(part('- step 59:'))],
    ['sent, and the next message begun, before the last write', 'write', 3, () => next, 4, (left) => left.startsWith(next) && left.endsWith(part('- step 59:'))]
  ]
  for (const [what, at, after, change, writes, isLeft] of cases) {
    let once = true
    const cut = await inParts((moment, written, box) => {
      if (!once || moment !== at || written !== after) return
      once = false
      box.text = change(box.text)
    })
    await cut.press()
    await until(() => cut.told().length === 1, `${what}: told`)
    assert.match(cut.told()[0], CUT, what)
    await idle(cut)
    assert.equal(cut.written(), writes, what)
    assert.ok(isLeft(cut.box.text), `${what}: ${cut.box.text.slice(0, 60)}`)
    assert.ok(!cut.box.typed.includes('login page is broken'), `${what}: the old request was typed back`)
    cut.box.text = ''
    assert.equal(await cut.press(), 'Putting your own text back.', what)
    await until(() => cut.box.text === 'login page is broken', `${what}: back`)
    await idle(cut)
    await cut.worker.deactivate()
  }

  // All of it was in: that is a prompt sent, and nothing to tell.
  const whole = await inParts((at, written, box) => {
    if (at === 'look' && written === 4) box.text = ''
  })
  await whole.press()
  await until(() => whole.written() === 4, 'typed')
  await idle(whole)
  assert.deepEqual([whole.box.text, whole.told()], ['', []])
  await whole.worker.deactivate()
})

test('an input that empties only after the run gave up: the own text comes back with a press', async () => {
  const keys: string[] = []
  let busy = true
  const slow = await setup({
    type: (_box, more) => {
      if (busy) keys.push(more)
      else slow.take(more)
      return true
    }
  })
  await slow.press()
  await until(() => slow.told().length === 1, 'told')
  assert.match(slow.told()[0], /could not be emptied/)
  await idle(slow)
  busy = false
  for (const late of keys) slow.take(late)
  assert.equal(slow.box.text, '')
  assert.equal(await slow.press(), 'Putting your own text back.')
  await until(() => slow.box.text === 'login page is broken', 'back')
  await idle(slow)
  await slow.worker.deactivate()
})

test('a word typed right after the prompt was sent is not replaced by the old request', async () => {
  let typed = false
  const sent = await setup({
    type: (box, keys) => {
      sent.take(keys)
      if (!keys.includes('Steps:')) return true
      typed = true
      box.text = ''
      return true
    },
    results: {
      // Asked once every look found the input empty: the next message is begun then, in a word the prompt has too.
      'agents.list': () => {
        if (typed) sent.box.text = 'run'
        return { agents: [{ terminalId: 't1', agent: 'codex', title: 'Codex', state: 'done', stateStartedAt: 0 }] }
      }
    }
  })
  await sent.press()
  await until(() => sent.told().length === 1, 'told')
  assert.match(sent.told()[0], /^The new text was typed, but the agent's input is empty now/)
  await idle(sent)
  assert.equal(sent.box.text, 'run')
  await sent.worker.deactivate()
})

test('a prompt, or the half of one, that stands in the input after the run gave up: a press brings the own text back instead of enhancing it', async () => {
  const late: string[] = []
  const slow = await setup({
    type: (_box, keys) => {
      if (keys.includes('Steps:')) late.push(keys)
      else slow.take(keys)
      return true
    }
  })
  await slow.press()
  await until(() => slow.told().length === 1, 'told')
  await idle(slow)
  for (const keys of late) slow.take(keys)
  assert.equal(slow.box.text, ENHANCED)
  assert.equal(await slow.press(), 'Putting your own text back.')
  await until(() => slow.box.text === 'login page is broken', 'back')
  await idle(slow)
  // That is their text again, and the next press enhances it.
  assert.match(await slow.press(), /^Enhancing/)
  await idle(slow)
  await slow.worker.deactivate()

  let blind = true
  const half = await inParts((at, written) => !(blind && at === 'look' && written === 2))
  await half.press()
  await until(() => half.told().length === 1, 'told')
  await idle(half)
  blind = false
  assert.ok(half.box.text.startsWith('- step 0:') && !half.box.text.includes('- step 59:'))
  assert.equal(await half.press(), 'Putting your own text back.')
  await until(() => half.box.text === 'login page is broken', 'back')
  await idle(half)
  await half.worker.deactivate()

  // The terminal takes nothing any more after the first part, so the own text could not be put back either.
  let dead = false
  let parts = 0
  const gone = await setup({
    answer: async () => STEPS,
    type: (_box, keys) => {
      if (keys.includes('- step') && ++parts === 2) dead = true
      if (dead) return false
      gone.take(keys)
      return true
    }
  })
  await gone.press()
  await until(() => gone.told().length === 1, 'told')
  await idle(gone)
  dead = false
  assert.ok(gone.box.text.startsWith('- step 0:') && !gone.box.text.includes('- step 59:'))
  assert.equal(await gone.press(), 'Putting your own text back.')
  await until(() => gone.box.text === 'login page is broken', 'back')
  await idle(gone)
  await gone.worker.deactivate()

  // Nothing was typed into an input that could not be emptied: a text of signs alone is not taken for it.
  const stuck = await setup({ type: () => true })
  await stuck.press()
  await until(() => stuck.told().length === 1, 'told')
  await idle(stuck)
  stuck.box.text = '???'
  assert.match(await stuck.press(), /^Enhancing/)
  await idle(stuck)
  await stuck.worker.deactivate()
})

test('a terminal that stops taking keys halfway: the own text is put back, or comes back with a press', async () => {
  const LONG = Array.from({ length: 160 }, (_, index) => `- step ${index}: check the width of the form`).join('\n')
  // The second of two writes is refused, or throws: a half of the prompt stands there.
  for (const fail of [() => false, () => { throw new Error('terminal busy') }]) {
    let writes = 0
    const half = await setup({
      answer: async () => LONG,
      type: (_box, keys) => {
        if (keys.includes('- step') && ++writes === 2) return fail()
        half.take(keys)
        return true
      }
    })
    await half.press()
    await until(() => half.told().length === 1, 'told')
    assert.match(half.told()[0], /did not take the new text\. The enhanced prompt is in History\.$/)
    assert.equal(half.box.text, 'login page is broken')
    await half.worker.deactivate()
  }
  // Nothing goes in any more, the own text neither: it is kept for the next press.
  let dead = true
  const gone = await setup({
    type: (_box, keys) => {
      if (dead && keys.includes('\x1b[200~')) return false
      gone.take(keys)
      return true
    }
  })
  await gone.press()
  await until(() => gone.told().length === 1, 'told')
  assert.equal(gone.box.text, '')
  dead = false
  await idle(gone)
  assert.equal(await gone.press(), 'Putting your own text back.')
  await until(() => gone.box.text === 'login page is broken', 'back')
  await idle(gone)
  await gone.worker.deactivate()
})

test('the own text comes back with its line breaks, also in "Single line"', async () => {
  const text = 'Fix login:\n- on phones\n  - and tablets'
  const single = await setup({ text, settings: { sendMode: 'single-line' } })
  await single.press()
  await until(() => single.box.text.startsWith('Fix the login'), 'typed')
  await idle(single)
  await single.press()
  await until(() => single.box.text === text, 'back as it was')
  await idle(single)
  await single.worker.deactivate()
})

test('keys held down start one run, not two; after "Delete everything" a press no longer brings a text back', async () => {
  let asked = 0
  const { worker, box, bar, press } = await setup({ answer: async () => (asked++, ENHANCED) })
  const answers = await Promise.all([press(), press()])
  for (const answer of answers) assert.match(answer, /^Enhancing/)
  await until(() => box.text === ENHANCED, 'typed')
  await idle({ box, bar })
  assert.equal(asked, 1)
  await worker.deactivate()

  const cleared = await setup({
    type: (_box, keys) => {
      if (keys.includes('Steps:')) forgetDrafts()
      cleared.take(keys)
      return true
    }
  })
  await cleared.press()
  await until(() => cleared.box.text === ENHANCED, 'typed')
  await idle(cleared)
  assert.match(await cleared.press(), /^Enhancing/)
  await idle(cleared)
  await cleared.worker.deactivate()
})

test('"Delete everything" while the shortcut\'s model answers: its request is not written into the history that was just emptied', async () => {
  const model = held()
  const { worker, box, bar, press, host } = await setup({
    answer: model.answer,
    results: {
      // The history is gone by now, the rest is being deleted.
      'secrets.delete': async () => {
        model.now()
        await new Promise((resolve) => setTimeout(resolve, 80))
        return { ok: true }
      }
    }
  })
  await press()
  await new Promise((resolve) => setTimeout(resolve, 60))
  await worker.request('data.clear', { what: 'all' })
  await idle({ box, bar })
  assert.ok(host.callsOf('secrets.delete').length > 0, 'the model answered outside of the deletion')
  assert.deepEqual([host.data().storage.history, box.typed, box.text], [undefined, '', 'login page is broken'])
  await worker.deactivate()
})

test('while Orca cannot say whether the agent waits for the person, nothing is typed, and the person is told', async () => {
  const { worker, host, box, press, told, history } = await setup()
  await worker.request('data.clear', { what: 'all' })
  host.respond('agents.list', () => {
    throw new Error('busy')
  })
  const answer = await press()
  assert.match(answer, /^Orca could not say whether the agent is waiting for an answer from you/)
  assert.deepEqual(told(), [answer])
  assert.equal(box.typed, '')
  assert.deepEqual(history(), [])
  await worker.deactivate()
})

test('a long prompt goes into Codex part by part, each once the one before is on the screen; folded all the same, a press still takes it back', async () => {
  const LONG = Array.from({ length: 60 }, (_, index) => `- step ${index}: check the width of the form at 360 px`).join('\n')
  let waiting = 0
  const paced = await setup({
    answer: async () => LONG,
    type: (box, keys) => {
      // The part before was looked at since it was typed.
      if (keys.includes('- step')) {
        if (waiting) assert.ok(box.looks > waiting, 'typed on without a look')
        waiting = box.looks
      }
      paced.take(keys)
      return true
    }
  })
  await paced.press()
  await until(() => paced.box.text === LONG, 'all of it is in')
  await idle(paced)
  await paced.worker.deactivate()

  const folded = await setup({ answer: async () => LONG })
  const real = SCREENS.of
  const draw = async (id: string) => {
    const screen = await real(id)
    return screen?.draft && screen.draft.length > 1000 ? { ...screen, draft: `${screen.draft.slice(0, 200)}[Pasted Content 1739 chars]${screen.draft.slice(1939)}` } : screen
  }
  Object.assign(SCREENS, { of: draw, shown: () => draw('t1') })
  await folded.press()
  await until(() => folded.box.text === LONG, 'in')
  await idle(folded)
  assert.equal(await folded.press(), 'Putting your own text back.')
  await until(() => folded.box.text === 'login page is broken', 'back')
  await idle(folded)
  await folded.worker.deactivate()
})

test('what the first word of an input is, by its shape alone: a command, or a file, an address, a word with a sign behind it', () => {
  for (const word of ['/tdd', '/gsd:2-plan', '/speckit.plan', '/speckit.tasks', '/my-plugin:deploy', '/Code_Review', '/git.diff']) {
    assert.deepEqual(commandInInput(`${word} the login page now`), { command: word, request: true }, word)
  }
  for (const word of ['/app.log', '/main.c', '/main.c:42', '/data.csv', '/App.swift', '/index.html5', '/main.tf', '/php.ini', '/nginx.conf', '/demo.mp4', '/favicon.ico', '/users:', '/users.', '/tasks...', '/v1.2', '/v1.2-beta', '/localhost:3000', '/app:8080:80', '/api/users']) {
    assert.equal(commandInInput(`${word} shows errors since monday`), null, word)
  }
  // A path is one word, in any script; a slash between two words of a sentence makes no path of it.
  for (const argument of ['D:\\项目\\我的文档\\登录', 'D:/项目/我的文档/登录', '~/项目/我的文档/登录', './项目/我的文档', '/项目/我的文档/登录', '文档/登录/说明.md', '"D:\\项目\\我的文档"', 'opus']) {
    assert.deepEqual(commandInInput(`/add-dir ${argument}`), { command: '/add-dir', request: false }, argument)
  }
  for (const request of ['修复登录/注册页面的错误', '请检查登录页面的表单', '检查 D:\\项目\\登录 的错误']) {
    assert.deepEqual(commandInInput(`/review ${request}`), { command: '/review', request: true }, request)
  }
})

test('a long run is announced once its prompt is in the input, and not when a press stopped it after the model had answered', async () => {
  const { now } = Date
  try {
    for (const stops of [false, true]) {
      let clock = 0
      let answer: string | null = null
      Date.now = () => now() + clock
      const long = await setup({ settings: { notifyWhenDone: true }, answer: async () => ((clock = 9000), ENHANCED) })
      const { of } = SCREENS
      SCREENS.of = async (id) => {
        // The first look since the model answered.
        if (stops && answer === null) answer = await ((answer = ''), long.press())
        return of(id)
      }
      await long.press()
      await until(() => (stops ? !!answer : long.box.text === ENHANCED), 'typed or stopped')
      await idle(long)
      if (stops) assert.equal(answer, 'Stopped: your text stays as you typed it.')
      assert.deepEqual([long.told(), long.box.text], stops ? [[], 'login page is broken'] : [['Enhanced prompt ready (gpt-4.1-mini, 9 s)'], ENHANCED])
      await long.worker.deactivate()
    }
  } finally {
    Date.now = now
  }
})

test('"Delete everything" while a press still reads the screen: that press asks no model and saves nothing', async () => {
  const key = process.env.OPENAI_API_KEY
  // A model that needs nothing saved: it is still there when everything is deleted.
  process.env.OPENAI_API_KEY = 'k'
  try {
    const reading = await setup({ settings: { allowEnvKeys: true }, storage: { models: null } })
    const { shown } = SCREENS
    SCREENS.shown = async (place) => {
      await reading.worker.request('data.clear', { what: 'all' })
      return shown(place)
    }
    const answer = await reading.press()
    await idle(reading)
    assert.deepEqual([reading.sent.length, reading.history(), reading.box.text], [0, [], 'login page is broken'])
    assert.equal(answer, 'Stopped: your text stays as you typed it.')
    SCREENS.shown = shown
    // The next press is a new one.
    assert.match(await reading.press(), /^Enhancing/)
    await until(() => reading.box.text === ENHANCED, 'typed')
    await idle(reading)
    await reading.worker.deactivate()
  } finally {
    if (key === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = key
  }
})

test('a switch turned off during the last look before the input is changed stops the typing as well', async () => {
  for (const [key, says] of [['allowTerminalSend', /^Sending to terminals is off in Settings\.$/], ['allowTerminalRead', /^Terminal output is off in Settings\.$/]] as const) {
    let answered = false
    const late = await setup({ answer: async () => ((answered = true), ENHANCED) })
    const { of } = SCREENS
    SCREENS.of = async (id) => {
      if (answered) await late.set(key, false)
      return of(id)
    }
    await late.press()
    await until(() => late.told().length === 1, 'told')
    assert.match(late.told()[0], says)
    await idle(late)
    assert.deepEqual([late.box.typed, late.box.text], ['', 'login page is broken'], key)
    await late.worker.deactivate()
  }
})
