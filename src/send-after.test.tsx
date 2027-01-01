// "Send right after enhancing" (a switch of the panel's own, off until confirmed) and saving as a
// file, with nothing drawn (src/panel/testing.ts). The one-step send types a prompt nobody has read
// into an agent, so what matters most here is every case in which it must not.
import { after } from 'node:test'
import { Button, read, set } from 'orca'
import { assert, mockHost, mount, test, type MockHost } from 'orca/testing'
import { attach, cancel, clearData, enhanceAndSend, enhanceNow, enhanceOrSend, exportHistory, previewContext, refreshTargets, runNoticeAction, savePrompt, send, sendsAfterEnhance, setSendAfterEnhance } from './panel/actions.ts'
import { busy, contextShown, draft, files, historyFilter, lastRun, notice, parked, put, result, run, runWaits, sendAfterEnhance, target, uploads, type AttachedFile, type Target } from './panel/state.ts'
import { closePanel, wirePanel } from './panel/setup.ts'
import { dictionaries } from './i18n.ts'
import { mountPanel } from './panel/testing.ts'
import { DISCLOSURES, exportName, fenced, historyMarkdown, runSendLine, SEND_AFTER_ROW, sendLine, stamp, switchRow } from './panel/view.ts'
import { PRESETS } from './presets.ts'
import type { HistoryEntry } from './history.ts'

const models = { profiles: [], hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS }
const answer = (enhanced: string) => ({ enhanced, model: 'm', profileName: 'P', ms: 900, attempts: [], context: [], notes: [] })
const agent = (state: string, terminalId = 't1'): Target => ({ terminalId, label: `Claude · ${state}`, agent: 'claude', title: 'Claude', state })

/**
 * A panel in project Shop (workspace w1) with one idle agent (`done`: its turn is over). `place` is what `targets.list`
 * answers and `during` runs while the model writes: a test changes either to say what happened
 * meanwhile.
 */
async function panel(options: { settings?: Record<string, boolean>; fail?: boolean } = {}) {
  const sent: { terminalId: string; text: string }[] = []
  const world = {
    place: { targets: [agent('done')], workspace: 'main', project: 'Shop', workspaceId: 'w1' } as { targets: Target[]; chats?: { agent: string | null; state: string }[]; workspace: string | null; project: string | null; workspaceId?: string },
    during: () => undefined as void,
    /** Runs each time the panel reads the terminals. */
    listed: () => undefined as void,
    runs: 0
  }
  const host = mockHost({
    settings: options.settings ?? {},
    requests: {
      'models.get': models,
      'targets.list': () => {
        world.listed()
        return world.place
      },
      'prompt.enhance': (input) => {
        world.runs += 1
        world.during()
        if (options.fail) throw new Error('the model failed')
        return answer(`Better: ${input.prompt}`)
      },
      'prompt.send': (input) => {
        sent.push({ terminalId: input.terminalId, text: input.text })
        return { accepted: true }
      },
      'data.clear': { ok: true },
      'data.summary': { history: 0, profiles: 0, keys: 0, catalogs: 0 }
    }
  })
  const view = await mountPanel(host)
  set(sendAfterEnhance, false)
  put(draft, 'fix the login page')
  put(result, '')
  return { view, host, sent, world }
}

test('the one-step send is off until it is turned on; on, Ctrl+Enter enhances and sends the run\'s answer to an idle agent', async () => {
  const { view, sent, world } = await panel()
  // Off (the default): Ctrl+Enter stops at the result, as it always did.
  assert.equal(read(sendAfterEnhance), false)
  assert.equal(sendsAfterEnhance(), false)
  await enhanceOrSend()
  assert.equal(world.runs, 1)
  assert.equal(read(result), 'Better: fix the login page')
  assert.deepEqual(sent, [])
  // The explicit action is a plain enhance too while the switch is off.
  put(result, '')
  await enhanceAndSend()
  assert.equal(world.runs, 2)
  assert.deepEqual(sent, [])

  // On: one press enhances and sends, to the terminal that was picked, the text the run answered.
  setSendAfterEnhance(true)
  put(draft, 'fix the signup page')
  await enhanceOrSend()
  assert.equal(world.runs, 3)
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: fix the signup page' }])
  assert.equal(read(notice)?.tone, 'success')
  // The button next to Enhance does the same.
  put(draft, 'fix the cart page')
  await enhanceAndSend()
  assert.equal(sent.length, 2)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send holds back, and says why, whenever the agent is not idle', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const cases: [string, Target, RegExp][] = [
    ['working', agent('working'), /Claude is still working\./],
    ['waiting for an answer', agent('blocked'), /Claude is waiting for an answer from you\./],
    ['asking for a permission, which Orca reports as waiting', agent('waiting'), /Claude is waiting for an answer from you\./],
    ['a state Orca did not give', { terminalId: 't1', label: 'Claude', agent: 'claude' }, /Orca does not say whether claude is idle\./],
    ['a plain terminal', { terminalId: 't1', label: 'pwsh', agent: null }, /plain terminal, not an agent/]
  ]
  for (const [name, item, why] of cases) {
    // Idle when the run starts, and this by the time it is over: the state is read after the run.
    world.place = { ...world.place, targets: [agent('done')] }
    put(draft, `fix it (${name})`)
    world.during = () => {
      world.place = { ...world.place, targets: [item] }
    }
    await enhanceAndSend()
    assert.deepEqual(sent, [], name)
    assert.equal(read(notice)?.tone, 'warning', name)
    assert.match(read(notice)?.text ?? '', why, name)
    assert.match(read(notice)?.text ?? '', /^Not sent by itself\..*Read the prompt and send it yourself\.$/, name)
    // The result is there to be read and sent by hand.
    assert.equal(read(result), `Better: fix it (${name})`, name)
  }
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send never goes to an agent Orca reports as waiting, by the button or by Ctrl+Enter: only an agent whose turn is over is idle', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const { refreshTargets } = await import('./panel/actions.ts')
  // `waiting` is how Claude Code and Codex report a permission request or a question of theirs: a
  // prompt nobody has read, typed there with Enter, would be the answer.
  world.place = { ...world.place, targets: [agent('waiting')] }
  await refreshTargets()
  await enhanceAndSend()
  assert.deepEqual(sent, [], 'the button sent an unread prompt to an agent that is asking something')
  assert.equal(read(notice)?.text, 'Not sent by itself. Claude is waiting for an answer from you. Read the prompt and send it yourself.')
  assert.equal(read(result), 'Better: fix the login page')
  put(draft, 'fix the signup page')
  await enhanceOrSend()
  assert.equal(world.runs, 2)
  assert.deepEqual(sent, [], 'Ctrl+Enter sent an unread prompt to an agent that is asking something')
  assert.match(sendLine()?.text ?? '', /Not sent by itself\. Claude is waiting for an answer from you\.$/)
  // The person answered it and its turn ended: now it is idle.
  world.place = { ...world.place, targets: [agent('done')] }
  put(draft, 'fix the cart page')
  await enhanceOrSend()
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: fix the cart page' }])
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send holds back when the terminal, the project or the text is not what it was at the start', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const start = { ...world.place }

  // The terminal closed while the model wrote.
  world.during = () => {
    world.place = { ...start, targets: [agent('done', 't2')] }
  }
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /closed or no longer the one picked/)

  // Another terminal was picked meanwhile: the prompt was written for the first one.
  world.place = { ...start, targets: [agent('done'), agent('done', 't2')] }
  set(target, 't1')
  world.during = () => set(target, 't2')
  put(draft, 'fix it (other terminal)')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /closed or no longer the one picked/)

  // The person went on typing: the result is no longer for what the composer holds.
  world.place = start
  set(target, 't1')
  world.during = () => put(draft, 'fix it, and also the footer')
  put(draft, 'fix it (edited)')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /text changed while it ran/)

  // The focus moved to another project: its terminals are not this prompt's.
  world.during = () => {
    world.place = { targets: [agent('done', 't9')], workspace: 'main', project: 'Blog', workspaceId: 'w2' }
  }
  put(draft, 'fix it (moved)')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /project in focus changed/)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send never sends while Orca cannot tell which project this is', async () => {
  const { view, sent, world } = await panel()
  // Several projects share this name and branch, so the panel knows this one by its name only.
  world.place = { targets: [agent('done')], workspace: 'main', project: null }
  const { refreshTargets } = await import('./panel/actions.ts')
  await refreshTargets()
  setSendAfterEnhance(true)
  put(draft, 'fix the login page')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /could not tell which project/)
  // Orca learnt which project it is while the run went: still not sent, since the terminal was
  // picked before that was known.
  world.during = () => {
    world.place = { targets: [agent('done')], workspace: 'main', project: 'Shop', workspaceId: 'w1' }
  }
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /could not tell which project/)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send needs "Send to terminals", sends nothing after a failed run, and goes with Delete everything', async () => {
  const off = await panel({ settings: { allowTerminalSend: false } })
  setSendAfterEnhance(true)
  assert.equal(read(sendAfterEnhance), true)
  // The switch it depends on is off: it is a plain enhance, and no send is even asked for.
  assert.equal(sendsAfterEnhance(), false)
  await enhanceAndSend()
  assert.equal(read(result), 'Better: fix the login page')
  assert.deepEqual(off.sent, [])
  assert.deepEqual(off.view.errors, [])
  set(sendAfterEnhance, false)
  await off.view.unmount()

  const failing = await panel({ fail: true })
  setSendAfterEnhance(true)
  await enhanceAndSend()
  assert.deepEqual(failing.sent, [])
  assert.equal(read(result), '')
  // Delete everything withdraws the confirmation with the others.
  await clearData('all')
  assert.equal(read(sendAfterEnhance), false)
  await failing.view.unmount()
})

test('the one-step send stops when the person stops it after the model has answered, and with no project at all', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const { refreshTargets } = await import('./panel/actions.ts')

  // The switch is turned off while the model writes: the run ends as a plain enhance, with no note.
  world.during = () => setSendAfterEnhance(false)
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.equal(read(result), 'Better: fix the login page')
  assert.notEqual(read(notice)?.tone, 'warning')

  // Cancel (or the panel closing) once the model has answered, while the terminals are read again:
  // there is no request left to stop, and still nothing goes out.
  setSendAfterEnhance(true)
  let answered = false
  world.during = () => {
    answered = true
  }
  // The read of the terminals that follows the model's answer is where the cancel falls.
  world.listed = () => {
    if (answered) cancel()
  }
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.equal(read(result), 'Better: fix the signup page')
  world.listed = () => undefined

  // A later run is not held back by that cancel.
  world.during = () => undefined
  put(draft, 'fix the cart page')
  await enhanceAndSend()
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: fix the cart page' }])
  sent.length = 0

  // Orca lists the terminals but names no workspace: there is no project to be sure of.
  world.place = { targets: [agent('done')], workspace: null, project: null }
  await refreshTargets()
  put(draft, 'fix the footer')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /could not tell which project/)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('a second Ctrl+Enter while the model writes leaves the one-step run its cancel: stopped after the answer, nothing goes out', async () => {
  const sent: { terminalId: string; text: string }[] = []
  const place = { targets: [agent('done')], workspace: 'main', project: 'Shop', workspaceId: 'w1' }
  let release: (() => void) | null = null
  let answered = false
  let listedAfter = 0
  let releaseList: () => void = () => undefined
  const host = mockHost({
    requests: {
      'models.get': models,
      // After the model's answer the terminals are read again: that read waits here, so the cancel falls in it.
      'targets.list': async () => {
        if (answered) {
          listedAfter += 1
          await new Promise<void>((resolve) => (releaseList = resolve))
        }
        return place
      },
      'prompt.enhance': (input) =>
        new Promise((resolve) => {
          release = () => {
            answered = true
            resolve(answer(`Better: ${input.prompt}`))
          }
        }),
      'prompt.send': (input) => {
        sent.push({ terminalId: input.terminalId, text: input.text })
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 200 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.ok(check(), 'timed out waiting')
  }
  setSendAfterEnhance(true)
  put(draft, 'fix the login page')
  put(result, '')
  const first = enhanceAndSend()
  await until(() => release !== null)
  // The key repeats, or is pressed twice: Ctrl+Enter again while the model writes. It starts nothing.
  await enhanceOrSend()
  release!()
  await until(() => listedAfter > 0)
  // Cancel, or the panel closing (closePanel calls cancel): nothing may go out now.
  cancel()
  releaseList()
  await first
  assert.deepEqual(sent, [], 'the second press dropped the cancel flag of the run, and the unread prompt went out after Cancel')
  assert.equal(read(result), 'Better: fix the login page')
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('what became of the result stays on its card once the notice is gone: sent and where, or held back and why, until the text changes or the next run', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  // Sent by the one-step run. The notice is shown once and emptied (web/src/common.tsx); the line stays.
  await enhanceAndSend()
  assert.equal(sent.length, 1)
  set(notice, null)
  assert.deepEqual([sendLine()?.tone, sendLine()?.text.replace(/^\d\d:\d\d · /, '')], ['success', 'Sent to Claude · done.'])
  assert.match(sendLine()?.text ?? '', /^\d\d:\d\d · /)
  // Held back: the same picture a moment later, were it not for the line, which gives the reason.
  world.during = () => {
    // A new run speaks for itself: the line of the result before it is gone while it writes.
    assert.equal(sendLine(), null)
    world.place = { ...world.place, targets: [agent('blocked')] }
  }
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.equal(sent.length, 1)
  set(notice, null)
  assert.deepEqual([sendLine()?.tone, sendLine()?.text.replace(/^\d\d:\d\d · /, '')], ['warning', 'Not sent by itself. Claude is waiting for an answer from you.'])
  // The box is edited: it holds another text now, about which nothing is known.
  put(result, `${read(result)} (edited)`)
  assert.equal(sendLine(), null)
  // Sent by hand, as it reads now.
  world.place = { ...world.place, targets: [agent('done')] }
  world.during = () => undefined
  const { refreshTargets, send } = await import('./panel/actions.ts')
  await refreshTargets()
  await send(read(result))
  assert.equal(sent.at(-1)?.text, 'Better: fix the signup page (edited)')
  set(notice, null)
  assert.equal(sendLine()?.tone, 'success')
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('after a one-step send, Ctrl+Enter does not type the same prompt again: it says the prompt already went and offers Send again, and the Send button still sends', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  await enhanceOrSend()
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: fix the login page' }])
  // The notice has gone (the person looked away), and the key is pressed again: no run, no send.
  set(notice, null)
  await enhanceOrSend()
  assert.equal(world.runs, 1)
  assert.equal(sent.length, 1, `the same prompt was typed ${sent.length} times into ${sent.map((item) => item.terminalId).join(', ')}`)
  const asked = read(notice)
  assert.equal(asked?.text, 'This prompt already went to Claude · done.')
  assert.deepEqual(asked?.action, { label: 'Send again', run: { kind: 'send.again', terminalId: 't1', text: 'Better: fix the login page' } })
  for (const [lang, dict] of Object.entries(dictionaries)) {
    for (const text of ['This prompt already went to {label}.', 'Send again']) assert.ok((dict as Record<string, string>)[text], `${lang} has no words for "${text}"`)
  }
  // The notice's button sends it once more, as asked; the key goes on asking.
  await runNoticeAction(asked!.action!.run)
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[1], sent[0])
  assert.equal(read(notice)?.text, 'Sent to Claude · done.')
  await enhanceOrSend()
  assert.equal(sent.length, 2)
  assert.equal(read(notice)?.action?.run.kind, 'send.again')
  // The Send button is a plain send of what the box holds.
  await send(read(result))
  assert.equal(sent.length, 3)
  // To another terminal the prompt never went: Ctrl+Enter sends the result the person has in front of them.
  world.place = { ...world.place, targets: [agent('done'), agent('done', 't2')] }
  await refreshTargets()
  set(target, 't2')
  await enhanceOrSend()
  assert.deepEqual(sent.at(-1), { terminalId: 't2', text: 'Better: fix the login page' })
  // An edited result is another text, which never went anywhere.
  set(target, 't1')
  put(result, 'Better: fix the login page, and the footer')
  await enhanceOrSend()
  assert.deepEqual(sent.at(-1), { terminalId: 't1', text: 'Better: fix the login page, and the footer' })
  assert.equal(sent.length, 5)
  // A new run forgets it: Enter writes the prompt again (the same words here), the person reads it,
  // and Ctrl+Enter sends it as it sends any result.
  await enhanceNow()
  assert.equal(world.runs, 2)
  assert.equal(read(result), 'Better: fix the login page')
  await enhanceOrSend()
  assert.equal(world.runs, 2)
  assert.deepEqual(sent.at(-1), { terminalId: 't1', text: 'Better: fix the login page' })
  assert.equal(sent.length, 6)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('a prompt the one-step send held back, or one the agent did not accept, did not go: Ctrl+Enter sends it without asking', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  // Held back: the agent was working when the run ended.
  world.during = () => {
    world.place = { ...world.place, targets: [agent('working')] }
  }
  await enhanceOrSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /^Not sent by itself\./)
  // The person has read it by now: the key sends it.
  await enhanceOrSend()
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: fix the login page' }])
  assert.equal(read(notice)?.text, 'Sent to Claude · working.')
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('a one-step run says on its card that the answer goes to the agent unread, and to which one; a plain run says nothing', async () => {
  const { view, sent, world } = await panel()
  const seen: (string | null)[] = []
  world.during = () => {
    const current = read(run)
    seen.push(current ? runSendLine(current) : 'no run')
  }
  // A plain run (Enter): its card is about the writing only.
  await enhanceNow()
  // The same press with "Send right after enhancing" on: the card says what the end of this run does.
  setSendAfterEnhance(true)
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.deepEqual(seen, [null, 'When it is done, it goes to Claude unread.'], 'the card of a one-step run is the card of a plain run')
  assert.equal(sent.length, 1)
  // Over: the line was about the run in flight (what became of the result is on the result card).
  const ended = read(run)
  assert.equal(ended ? runSendLine(ended) : 'no run', null)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send goes to an idle agent Orca lists without its kind, and never to a row that is no agent', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const { refreshTargets } = await import('./panel/actions.ts')
  // Orca knows an agent runs there and that its turn is over, but not which CLI it is.
  world.place = { ...world.place, targets: [{ terminalId: 't1', label: 'Agent · done', agent: null, title: 'Agent', state: 'done' }] }
  await refreshTargets()
  await enhanceAndSend()
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: fix the login page' }])
  // No kind and no state: a terminal with no agent in it.
  world.place = { ...world.place, targets: [{ terminalId: 't1', label: 'pwsh', agent: null }] }
  await refreshTargets()
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.equal(sent.length, 1)
  assert.match(read(notice)?.text ?? '', /pwsh is a plain terminal, not an agent/)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test("the one-step send holds back where only Orca's chat runs, and says why", async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const { refreshTargets } = await import('./panel/actions.ts')
  // The chat view has no terminal: an idle agent there still cannot be typed into.
  world.place = { ...world.place, targets: [], chats: [{ agent: 'claude', state: 'done' }] }
  await refreshTargets()
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.equal(read(notice)?.text, "Not sent by itself. Orca does not let plugins type into its chat. Read the prompt, then copy it into Orca's chat.")
  assert.equal(read(result), 'Better: fix the login page')
  // A terminal that runs no agent is open beside the chat agent: it is not picked by itself, so
  // the run starts with no terminal, and the reason and the advice are the chat's.
  world.place = { ...world.place, targets: [{ terminalId: 't1', label: 'pwsh', agent: null }] }
  await refreshTargets()
  assert.equal(read(target), null)
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.equal(read(notice)?.text, "Not sent by itself. Orca does not let plugins type into its chat. Read the prompt, then copy it into Orca's chat.")
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('with no terminal picked when the run began, the one-step run says so, and what can be done then: copy, or send once one is picked', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const { refreshTargets } = await import('./panel/actions.ts')
  // A workspace with no terminal: nothing is picked, and Send under the result is grey.
  world.place = { ...world.place, targets: [] }
  await refreshTargets()
  assert.equal(read(target), null)
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.equal(read(notice)?.tone, 'warning')
  // Not "the terminal picked when you started is closed": none was. Not "send it yourself" alone: Send is grey.
  assert.equal(read(notice)?.text, 'Not sent by itself. No terminal was picked when you started. Read the prompt, then copy it, or send it once a terminal is picked.')
  assert.match(sendLine()?.text ?? '', /Not sent by itself\. No terminal was picked when you started\.$/)
  assert.equal(read(result), 'Better: fix the login page')

  // A terminal that opens while the model writes was not picked at the start either: nothing goes to it unread.
  world.during = () => {
    world.place = { ...world.place, targets: [agent('done', 't5')] }
  }
  put(draft, 'fix it (a terminal opened)')
  await enhanceAndSend()
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /No terminal was picked when you started\./)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the one-step send holds back when the result box was edited after the answer came: what would go out is no longer what the box shows', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  // The answer is in the box, and the terminals are being read again before the send: in that
  // moment the person changes the result. The request in the composer stays as it was.
  world.listed = () => {
    if (read(result) === 'Better: fix the login page') put(result, 'Better: fix the login page, and nothing else')
  }
  await enhanceAndSend()
  assert.equal(world.runs, 1)
  assert.equal(read(draft), 'fix the login page')
  // Neither text goes out: not the run's answer, which the box no longer shows, nor the edited one, which is not the run's.
  assert.deepEqual(sent, [])
  assert.equal(read(notice)?.tone, 'warning')
  assert.equal(read(notice)?.text, 'Not sent by itself. The text changed while it ran. Read the prompt and send it yourself.')
  // The edit is kept: the box is not put back to the answer.
  assert.equal(read(result), 'Better: fix the login page, and nothing else')
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test("held back where only Orca's chat runs, the notice says to copy the prompt into the chat: nothing there can send it", async () => {
  const { view, world } = await panel()
  setSendAfterEnhance(true)
  const { refreshTargets } = await import('./panel/actions.ts')
  world.place = { ...world.place, targets: [], chats: [{ agent: 'claude', state: 'done' }] }
  await refreshTargets()
  await enhanceAndSend()
  // The result's own row offers Copy here, not Send (web/src/enhance.tsx).
  const advice = "Read the prompt, then copy it into Orca's chat."
  assert.equal(read(notice)?.text, `Not sent by itself. Orca does not let plugins type into its chat. ${advice}`)
  for (const [lang, dict] of Object.entries(dictionaries)) assert.ok((dict as Record<string, string>)[advice], `${lang} has no words for it`)
  // Held back for another reason, with a terminal to send to: the advice is to send it.
  world.place = { ...world.place, targets: [agent('working')], chats: [] }
  await refreshTargets()
  put(draft, 'fix the signup page')
  await enhanceAndSend()
  assert.match(read(notice)?.text ?? '', /is still working\. Read the prompt and send it yourself\.$/)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('the switch is described like the others: what it does, what can go wrong, when to turn it on', () => {
  assert.equal(switchRow('sendAfterEnhance'), SEND_AFTER_ROW)
  assert.equal(switchRow('allowGit')?.key, 'allowGit')
  assert.equal(switchRow('nothing'), null)
  assert.equal(SEND_AFTER_ROW.group, 'acts')
  for (const text of [SEND_AFTER_ROW.hint, SEND_AFTER_ROW.risk, SEND_AFTER_ROW.when]) assert.ok(text.length > 60)
  // Its dialog names every condition under which it sends, and what happens otherwise.
  const points = (DISCLOSURES.sendAfterEnhance ?? []).join(' ')
  for (const word of ['still open', 'which project', 'idle', 'did not change the text', 'nothing is sent', 'Send to terminals']) assert.ok(points.includes(word), word)
})

// ---------------------------------------------------------------- saving as a file

const entry = (id: string, original: string, enhanced: string, extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id,
  at: new Date(2026, 10, 13, 9, 5).getTime(),
  original,
  enhanced,
  style: 'balanced',
  model: 'sonnet',
  source: 'panel',
  ...extra
})

test('a saved history is one Markdown document whose code blocks hold the texts as they are', () => {
  assert.equal(stamp(new Date(2026, 0, 2, 3, 4).getTime()), '2026-01-02 03:04')
  assert.equal(exportName('history', new Date(2026, 10, 13, 14, 5).getTime()), 'enhance-prompt-history-2026-11-13-1405.md')
  assert.equal(exportName('prompt', new Date(2026, 10, 13, 14, 5).getTime()), 'prompt-2026-11-13-1405.md')
  // A text with a code fence of its own gets a longer fence around it.
  assert.equal(fenced('plain'), '```text\nplain\n```')
  assert.equal(fenced('run:\n```sh\nnpm test\n```'), '````text\nrun:\n```sh\nnpm test\n```\n````')
  const text = historyMarkdown(
    [entry('h1', 'fix login', '## Goal\nFix the login page.', { project: 'Shop' }), entry('h2', 'tidy', 'Tidy up.', { source: 'hook', style: 'concise' })],
    new Date(2026, 10, 13, 14, 5).getTime()
  )
  assert.match(text, /^# Enhance Prompt: History\n\nSaved 2026-11-13 14:05 · 2 prompts\n/)
  assert.ok(text.includes('## 2026-11-13 09:05 · Shop · Balanced · sonnet\n\n### Your prompt\n\n```text\nfix login\n```\n\n### Enhanced prompt\n\n```text\n## Goal\nFix the login page.\n```'))
  // An entry of auto-enhance says so; one without a project has no empty place for it.
  assert.ok(text.includes('## 2026-11-13 09:05 · Concise · sonnet · auto\n'))
  assert.ok(text.endsWith('```\n'))
})

/**
 * The panel with the two Save buttons drawn, each calling its action at once: Orca opens its save
 * dialog only from a press, and the test host refuses the call the same way without one.
 */
async function panelWithSaveButtons(host: MockHost, prompt: () => string) {
  const view = await mount(
    {
      setup: () => {
        const stop = wirePanel()
        return () => {
          closePanel()
          stop()
        }
      },
      default: () => (
        <>
          <Button onPress={() => void savePrompt(prompt())}>Save prompt</Button>
          <Button onPress={() => void exportHistory()}>Save history</Button>
        </>
      )
    },
    { host }
  )
  await view.settled()
  return view
}

test('Save as a file offers the prompt, or the history the list shows, in Orca\'s save dialog', async () => {
  const host = mockHost({
    storage: { history: [entry('h1', 'fix login', 'Fix the login page.'), entry('h2', 'tidy the cart', 'Tidy the cart.')] },
    results: { 'files.saveAs': { status: 'saved' } },
    requests: { 'models.get': models, 'targets.list': { targets: [] } }
  })
  let prompt = 'Fix the login page.'
  const view = await panelWithSaveButtons(host, () => prompt)
  await view.press({ text: 'Save prompt' })
  let saved = host.callsOf('files.saveAs') as { suggestedName: string; mimeType: string; data: string }[]
  assert.equal(saved.length, 1)
  assert.match(saved[0].suggestedName, /^prompt-\d{4}-\d\d-\d\d-\d{4}\.md$/)
  assert.equal(saved[0].mimeType, 'text/markdown')
  assert.equal(saved[0].data, 'Fix the login page.\n')
  assert.deepEqual(read(notice), { tone: 'success', text: 'Saved as a file.' })
  // Nothing to save: no dialog.
  prompt = '   '
  await view.press({ text: 'Save prompt' })
  assert.equal(host.callsOf('files.saveAs').length, 1)

  // The search applies: what the list shows is what goes into the file.
  set(historyFilter, 'cart')
  await view.press({ text: 'Save history' })
  saved = host.callsOf('files.saveAs') as typeof saved
  assert.equal(saved.length, 2)
  assert.match(saved[1].suggestedName, /^enhance-prompt-history-/)
  assert.ok(saved[1].data.includes('tidy the cart'))
  assert.ok(!saved[1].data.includes('fix login'))
  assert.match(saved[1].data, / · 1 prompts\n/)
  // A search that finds nothing saves nothing.
  set(historyFilter, 'no such prompt')
  await view.press({ text: 'Save history' })
  assert.equal(host.callsOf('files.saveAs').length, 2)
  set(historyFilter, '')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a save the person cancels says nothing, and one Orca refuses says so', async () => {
  const cancelled = mockHost({ results: { 'files.saveAs': { status: 'cancelled' } }, requests: { 'models.get': models, 'targets.list': { targets: [] } } })
  const pressed = await panelWithSaveButtons(cancelled, () => 'Fix the login page.')
  set(notice, null)
  await pressed.press({ text: 'Save prompt' })
  assert.equal(cancelled.callsOf('files.saveAs').length, 1)
  assert.equal(read(notice), null)
  await pressed.unmount()

  // No press came first (as when Orca's dialog cannot open): the host refuses the call.
  const refused = mockHost({ requests: { 'models.get': models, 'targets.list': { targets: [] } } })
  const view = await mountPanel(refused)
  await savePrompt('Fix the login page.')
  assert.deepEqual(read(notice), { tone: 'danger', text: 'The file could not be saved.' })
  await view.unmount()
})

const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 5))
  assert.ok(check(), 'timed out waiting')
}

test('the one-step send judges by the newest list of terminals: a project focused while the list was read holds it back', async () => {
  const sent: string[] = []
  const lists: ((place: { targets: Target[]; workspace: string; project: string; workspaceId: string }) => void)[] = []
  const shop = { targets: [agent('done')], workspace: 'main', project: 'Shop', workspaceId: 'w1' }
  const billing = { targets: [agent('done', 't2')], workspace: 'main', project: 'Billing', workspaceId: 'w2' }
  let answered = false
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': () => (answered ? new Promise((resolve) => lists.push(resolve)) : shop),
      'prompt.enhance': (input) => {
        answered = true
        return answer(`Better: ${input.prompt}`)
      },
      'prompt.send': (input) => {
        sent.push(input.text)
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  setSendAfterEnhance(true)
  put(draft, 'fix the login page')
  const sending = enhanceAndSend()
  await until(() => lists.length === 1)
  // Another project comes into focus while the list asked for after the run is on its way.
  const switched = refreshTargets()
  await until(() => lists.length === 2)
  lists[0](shop)
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(sent, [], 'it was sent by a list older than the one on its way')
  lists[1](billing)
  await Promise.all([sending, switched])
  assert.deepEqual(sent, [])
  assert.match(read(notice)?.text ?? '', /The project in focus changed while it ran/)
  assert.deepEqual(view.errors, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('what is typed after "Delete everything" stays in the project it was typed in, also while Orca lists no terminals', async () => {
  const { view, world } = await panel()
  const shop = world.place
  world.listed = () => {
    throw new Error('no answer')
  }
  await clearData('all')
  put(draft, 'only for Shop')
  world.listed = () => undefined
  world.place = { targets: [agent('done', 't2')], workspace: 'main', project: 'Billing', workspaceId: 'w2' }
  await refreshTargets()
  assert.equal(read(draft), '', 'what was typed in Shop shows in Billing')
  world.place = shop
  await refreshTargets()
  assert.equal(read(draft), 'only for Shop')
  // The terminals and the commands of the project are read again right after the wipe.
  let lists = 0
  world.listed = () => void (lists += 1)
  await clearData('all')
  assert.equal(lists, 1)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a prompt that went out by itself is not sent again after going to another project and back: Ctrl+Enter says where it went', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const shop = { ...world.place, targets: [agent('done'), agent('done', 't2')] }
  world.place = shop
  await refreshTargets()
  set(target, 't2')
  await enhanceOrSend()
  // In another project one goes out as well: that is no new run of the first.
  world.place = { targets: [agent('done', 't9')], workspace: 'main', project: 'Billing', workspaceId: 'w2' }
  await refreshTargets()
  put(draft, 'add an invoice')
  await enhanceOrSend()
  assert.deepEqual(sent.map((item) => item.terminalId), ['t2', 't9'])
  world.place = shop
  await refreshTargets()
  await enhanceOrSend()
  assert.deepEqual([world.runs, sent.length], [2, 2], 'the same prompt was written and sent a second time')
  assert.equal(read(notice)?.text, 'This prompt already went to Claude · done.')
  assert.deepEqual(read(notice)?.action?.run, { kind: 'send.again', terminalId: 't2', text: 'Better: fix the login page' })
  // A new run here forgets it, as it does without going away.
  await enhanceNow()
  await enhanceOrSend()
  assert.deepEqual(sent.slice(2), [{ terminalId: 't2', text: 'Better: fix the login page' }])
  set(sendAfterEnhance, false)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('the one-step send waits for a file still being attached, and a second Ctrl+Enter takes it back', async () => {
  const { view, sent, world } = await panel()
  setSendAfterEnhance(true)
  const shot: AttachedFile = { path: '/tmp/attachments/att-1/shot.png', name: 'shot.png', bytes: 10, type: 'image/png' }
  let finish: (file: AttachedFile) => void = () => undefined
  const slow = () => attach([{ name: 'shot.png', upload: () => new Promise((resolve) => (finish = resolve)) }])
  let attaching = slow()
  let sending = enhanceOrSend()
  assert.ok(read(runWaits), 'nothing says the run waits')
  await enhanceOrSend()
  assert.equal(read(runWaits), null, 'the run still waits')
  await sending
  assert.equal(read(busy), null)
  finish(shot)
  await attaching
  assert.deepEqual([world.runs, sent], [0, []], 'a run taken back still started')
  attaching = slow()
  sending = enhanceOrSend()
  finish(shot)
  await Promise.all([attaching, sending])
  assert.deepEqual([world.runs, sent], [1, [{ terminalId: 't1', text: 'Better: fix the login page' }]])
  assert.deepEqual(view.errors, [])
  put(files, [])
  set(sendAfterEnhance, false)
  await view.unmount()
})

test('"Delete everything" stops what is still going first: the answer of a run, a context list and a file on its way are not saved after it', async () => {
  const order: string[] = []
  const shop = { targets: [agent('done')], workspace: 'main', project: 'Shop', workspaceId: 'w1' }
  let place = shop
  let respond: (() => void) | null = null
  let listed: (() => void) | null = null
  const item = { id: 'file:secret-plan.ts', kind: 'file', label: 'secret-plan.ts', chars: 10 }
  const host = mockHost({
    requests: {
      'models.get': models,
      'targets.list': () => place,
      'prompt.enhance': (input) => new Promise((resolve) => (respond = () => resolve({ ...answer(`Better: ${input.prompt}`), context: [item] }))),
      'context.preview': () => new Promise((resolve) => (listed = () => resolve({ context: [item], notes: [], chars: 10 }))),
      'data.clear': () => {
        order.push('clear')
        return { ok: true }
      },
      'data.summary': { history: 0, profiles: 0, keys: 0, catalogs: 0 }
    }
  })
  const view = await mountPanel(host)
  const abort = AbortController.prototype.abort
  after(() => (AbortController.prototype.abort = abort))
  const saved = () => JSON.stringify(view.persisted.plugin)
  const nothingLeft = (when: string) => {
    assert.deepEqual([read(result), read(lastRun), read(contextShown), read(files), read(parked)], ['', null, [], [], {}], when)
    assert.ok(!/fix the login page|secret-plan/.test(saved()), `${when}: ${saved()}`)
    assert.equal(read(busy), null, when)
    assert.equal(read(run), null, when)
  }

  // A run of the project in view, and one of a project that is no longer in view.
  for (const moved of [false, true]) {
    place = shop
    await refreshTargets()
    respond = null
    put(draft, 'fix the login page')
    const running = enhanceNow()
    await until(() => respond !== null)
    if (moved) {
      place = { targets: [agent('done', 't2')], workspace: 'main', project: 'Billing', workspaceId: 'w2' }
      await refreshTargets()
    }
    // The worker is told to stop before it is told to delete.
    order.length = 0
    AbortController.prototype.abort = function (reason?: unknown) {
      order.push('stop')
      abort.call(this, reason)
    }
    await clearData('all')
    AbortController.prototype.abort = abort
    assert.equal(order[0], 'stop', `the run was still going when the data was deleted: ${order.join(', ')}`)
    respond!()
    await running
    nothingLeft(moved ? 'a run of another project' : 'a run')
  }

  put(draft, 'fix the login page')
  const reading = previewContext()
  await until(() => listed !== null)
  await clearData('all')
  listed!()
  await reading
  nothingLeft('a context list')

  let finish: (file: AttachedFile) => void = () => undefined
  let signal: AbortSignal | undefined
  const attaching = attach([
    { name: 'plan.png', upload: (stop) => new Promise((resolve) => ((signal = stop), (finish = resolve))) },
    { name: 'next.png', upload: () => Promise.reject(new Error('a file after the wipe was still uploaded')) }
  ])
  await clearData('all')
  assert.equal(signal?.aborted, true, 'the upload goes on writing to the disk')
  set(notice, null)
  finish({ path: '/tmp/attachments/att-9/plan.png', name: 'plan.png', bytes: 10, type: 'image/png' })
  await attaching
  nothingLeft('a file on its way')
  assert.deepEqual([read(uploads), read(notice)], [[], null])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
