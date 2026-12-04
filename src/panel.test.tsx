// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses. The panel's
// state and actions run here without anything drawn (src/panel/testing.ts): what the web panel's
// buttons call is called directly, and what it shows is read from the state.
import { read, set } from 'orca'
import { assert, mockHost, test } from 'orca/testing'
import { attachmentItemId } from './image-limits.ts'
import { applyCapability, applyPreset, clearCapability, closeFeedback, enhanceNow, openForm, patchForm, pickQuickMode, removeFile, saveForm, send, sendFeedback, setFeedbackNotes, setPersonalSkills, stopFeedback, toggleItem, useCapability } from './panel/actions.ts'
import { capabilities, capabilitiesOpen, contextShown, draft, enabledProfiles, excluded, feedbackAsk, feedbackOff, feedbackShown, files, form, lastRun, notice, personalSkillsEnabled, put, result, structureChoice, style, tab, toolkits } from './panel/state.ts'
import { mountPanel } from './panel/testing.ts'
import { activeLead, activeLevelLabel, activeModeLabel, compactChars, FEEDBACK_EVERY_DAYS, FEEDBACK_FIRST_RUNS, feedbackDue, filterCapabilities, isQuickModeActive, ISSUES_URL, matchingCapabilities, modelWarning, openablePath, optionsSummary, QUICK_MODES, statusSummaryLabel, stripLeadTrigger, withTrigger } from './panel/view.ts'
import { PRESETS, type ProfileView } from './presets.ts'
import type { ModelsView, ProfileInput } from './protocol.ts'

const gpt: ProfileView = {
  id: 'gpt',
  name: 'OpenAI',
  preset: 'openai',
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4.1-mini',
  maxTokens: 2000,
  enabled: true,
  command: '',
  args: '',
  keySource: 'secret',
  envName: 'OPENAI_API_KEY',
  effectiveBaseUrl: 'https://api.openai.com/v1',
  effectiveModel: 'gpt-4.1-mini'
}
const modelsView = (profiles: ProfileView[]): ModelsView => ({ profiles, hookProfileId: null, selectorProfileId: null, fromEnv: false, presets: PRESETS })

test('enhances with context, then sends to the chosen agent', async () => {
  const sent: { terminalId: string; text: string }[] = []
  const enhanceInputs: { level?: string; exclude?: string[] }[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · waiting', agent: 'claude' }] },
      'prompt.enhance': (input) => {
        enhanceInputs.push(input)
        return {
          enhanced: `Better: ${input.prompt}`,
          model: 'gpt-4.1-mini',
          profileName: 'OpenAI',
          ms: 1200,
          attempts: [
            { profileId: 'x', name: 'Down', model: 'm', ok: false, error: '503: overloaded', ms: 10 },
            { profileId: 'gpt', name: 'OpenAI', model: 'gpt-4.1-mini', ok: true, ms: 1100 }
          ],
          context: [
            { id: 'rules:AGENTS.md', kind: 'rules', label: 'AGENTS.md', chars: 120 },
            { id: 'tree', kind: 'tree', label: 'Repository tree', chars: 800 }
          ],
          notes: []
        }
      },
      'prompt.send': (input) => {
        sent.push(input)
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  assert.equal(modelWarning(), null)
  put(draft, 'add tests')
  await enhanceNow()
  assert.equal(read(result), 'Better: add tests')
  assert.equal(enhanceInputs[0].level, 'standard')
  // The model that failed first stays with the result (the card says "Fell back after: …").
  assert.deepEqual(
    read(lastRun)?.attempts.filter((attempt) => !attempt.ok).map((attempt) => `${attempt.name} (${attempt.error})`),
    ['Down (503: overloaded)']
  )
  assert.deepEqual(read(contextShown).map((item) => item.id), ['rules:AGENTS.md', 'tree'])

  // Untick the tree, enhance again: the worker is told, and the item stays listed (unticked).
  toggleItem('tree', false)
  // The options button names the current choice.
  assert.equal(optionsSummary(), 'Balanced · Standard')
  await enhanceNow()
  assert.deepEqual(enhanceInputs[1].exclude, ['tree'])
  assert.deepEqual(read(contextShown).map((item) => item.id), ['rules:AGENTS.md', 'tree'])

  await send(read(result))
  assert.deepEqual(sent, [{ terminalId: 't1', text: 'Better: add tests', enter: false }])
  assert.deepEqual(read(notice), { tone: 'success', text: 'Sent to Claude · waiting.' })
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('an attached text can be unticked like any context item, and leaves the list when its file is removed', async () => {
  const log = { path: '/tmp/enhance-prompt-attachments/att-abc123/build.log', name: 'build.log', bytes: 30, type: 'text/plain' }
  // A second file of the same name (another folder's build.log): its own item.
  const other = { path: 'C:\\Temp\\enhance-prompt-attachments\\att-def456\\build.log', name: 'build.log', bytes: 40, type: 'text/plain' }
  const inputs: { files?: string[]; exclude?: string[] }[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      'prompt.enhance': (input) => {
        inputs.push(input)
        const attached = (input.files ?? []).map((path) => ({ id: attachmentItemId(path), kind: 'file', label: 'build.log', chars: 30 }))
        return {
          enhanced: 'Better',
          model: 'gpt-4.1-mini',
          profileName: 'OpenAI',
          ms: 10,
          attempts: [],
          // As the worker answers: an unticked item is not in the context of the run.
          context: [...attached, { id: 'tree', kind: 'tree', label: 'Repository tree', chars: 800 }].filter((item) => !(input.exclude ?? []).includes(item.id)),
          notes: []
        }
      }
    }
  })
  const view = await mountPanel(host)
  put(files, [log, other])
  put(draft, 'fix the build')
  await enhanceNow()
  assert.deepEqual(inputs[0].files, [log.path, other.path])
  assert.deepEqual(read(contextShown).map((item) => item.id), ['attach:att-abc123/build.log', 'attach:att-def456/build.log', 'tree'])

  // Unticked: the worker is told to leave its text out, and the item stays listed to tick again.
  toggleItem('attach:att-abc123/build.log', false)
  await enhanceNow()
  assert.deepEqual(inputs[1].exclude, ['attach:att-abc123/build.log'])
  assert.deepEqual(inputs[1].files, [log.path, other.path])
  assert.deepEqual(read(contextShown).map((item) => item.id).sort(), ['attach:att-abc123/build.log', 'attach:att-def456/build.log', 'tree'])

  // The file is removed: its item goes with it (nothing left to tick), the other build.log stays.
  removeFile(log.path)
  assert.deepEqual(read(files), [other])
  assert.deepEqual(read(contextShown).map((item) => item.id).sort(), ['attach:att-def456/build.log', 'tree'])
  assert.deepEqual(read(excluded), [])
  await enhanceNow()
  assert.deepEqual(inputs[2].files, [other.path])
  assert.deepEqual(inputs[2].exclude, [])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a note asks for ideas and feedback now and then: after the fifth enhanced prompt, then at most once in 3 days, and never once it is turned off', async () => {
  const DAY = 24 * 3600_000
  let fail = false
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      'prompt.enhance': (input) => {
        if (fail) throw Object.assign(new Error('All models failed.'), { code: 'action_failed' })
        return { enhanced: `Better: ${input.prompt}`, model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 10, attempts: [], context: [], notes: [] }
      }
    }
  })
  const view = await mountPanel(host)
  put(draft, 'add tests')
  assert.deepEqual(read(feedbackAsk), { runs: 0, shownAt: 0 })

  // The first four prompts are counted and nothing shows; a run that fails is not counted.
  for (let prompts = 1; prompts <= 4; prompts++) {
    await enhanceNow()
    assert.equal(read(feedbackShown), false, `shown after ${prompts} prompts`)
  }
  fail = true
  await enhanceNow()
  fail = false
  assert.deepEqual(read(feedbackAsk), { runs: 4, shownAt: 0 })

  // The fifth: the note shows, and when it did is kept across panel runs.
  const before = Date.now()
  await enhanceNow()
  assert.equal(read(feedbackShown), true)
  const first = read(feedbackAsk)
  assert.equal(first.runs, 5)
  assert.ok(first.shownAt >= before && first.shownAt <= Date.now())
  await view.settled()
  assert.deepEqual(view.persisted.plugin.feedbackAsk, first)

  // The next prompt takes the note away. It stays away, and prompts are no longer counted.
  await enhanceNow()
  assert.equal(read(feedbackShown), false)
  assert.deepEqual(read(feedbackAsk), first)

  // Two days after it showed: still quiet. Three: it shows again, from then on.
  assert.equal(FEEDBACK_EVERY_DAYS, 3)
  set(feedbackAsk, { runs: 5, shownAt: Date.now() - 2 * DAY })
  await enhanceNow()
  assert.equal(read(feedbackShown), false)
  set(feedbackAsk, { runs: 5, shownAt: Date.now() - 3 * DAY - 1000 })
  await enhanceNow()
  assert.equal(read(feedbackShown), true)
  assert.equal(read(feedbackShown), true)
  assert.ok(Date.now() - read(feedbackAsk).shownAt < 5000)
  // A run that fails takes it away too, and does not bring it back.
  fail = true
  await enhanceNow()
  fail = false
  assert.equal(read(feedbackShown), false)

  // Its close button hides it; its Send feedback button opens the plugin's issue page.
  set(feedbackShown, true)
  closeFeedback()
  assert.equal(read(feedbackShown), false)
  set(feedbackShown, true)
  await sendFeedback()
  assert.equal(read(feedbackShown), false)
  assert.deepEqual(host.callsOf('shell.openExternal'), [{ url: ISSUES_URL }])

  // "Don't ask again" in the note: the notes are off from then on, across panel runs, the note goes,
  // and a notice says where the switch is, so it can be turned back on.
  assert.equal(read(feedbackOff), false)
  set(feedbackShown, true)
  stopFeedback()
  assert.equal(read(feedbackShown), false)
  assert.equal(read(feedbackOff), true)
  assert.deepEqual(read(notice), { tone: 'neutral', text: 'No more feedback notes. To turn them back on, open the gear icon and look under Feedback.' })
  await view.settled()
  assert.equal(view.persisted.plugin.feedbackOff, true)
  // Off: prompts are not counted, and a note that is due does not come.
  set(feedbackAsk, { runs: 2, shownAt: 0 })
  for (let prompts = 0; prompts < 4; prompts++) await enhanceNow()
  assert.deepEqual(read(feedbackAsk), { runs: 2, shownAt: 0 })
  const longAgo = { runs: 5, shownAt: Date.now() - 30 * DAY }
  set(feedbackAsk, longAgo)
  await enhanceNow()
  assert.equal(read(feedbackShown), false)
  assert.deepEqual(read(feedbackAsk), longAgo)
  // Turned back on with the switch under Feedback: it is due, so the next prompt brings it.
  setFeedbackNotes(true)
  assert.equal(read(feedbackOff), false)
  await enhanceNow()
  assert.equal(read(feedbackShown), true)
  // Turned off with that switch while the note is on screen: it goes at once.
  setFeedbackNotes(false)
  assert.equal(read(feedbackShown), false)
  assert.equal(read(feedbackOff), true)
  // None of this touches Orca's settings: the switch is the panel's own.
  assert.deepEqual(host.callsOf('settings.set'), [])

  // The rule itself: a clock set back does not silence the note for good.
  const now = Date.now()
  assert.equal(feedbackDue({ runs: FEEDBACK_FIRST_RUNS - 1, shownAt: 0 }, now), false)
  assert.equal(feedbackDue({ runs: FEEDBACK_FIRST_RUNS, shownAt: 0 }, now), true)
  assert.equal(feedbackDue({ runs: 5, shownAt: now - FEEDBACK_EVERY_DAYS * DAY + 60_000 }, now), false)
  assert.equal(feedbackDue({ runs: 5, shownAt: now - FEEDBACK_EVERY_DAYS * DAY }, now), true)
  assert.equal(feedbackDue({ runs: 5, shownAt: now + DAY }, now), false)
  assert.equal(feedbackDue({ runs: 5, shownAt: now + 30 * DAY }, now), true)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('warns when no model is configured, and adds one from the Models tab', async () => {
  const saved: ProfileInput[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([]),
      'targets.list': { targets: [] },
      'models.save': (input) => {
        saved.push(input)
        return modelsView([{ ...gpt, ...input, id: 'new', keySource: 'secret', envName: 'GROQ_API_KEY' }])
      }
    }
  })
  const view = await mountPanel(host)
  assert.equal(modelWarning(), 'no-model')
  // Add model: pick the Groq preset, type its key, Save.
  openForm()
  applyPreset('groq')
  patchForm({ apiKey: 'gsk-1' })
  await saveForm()
  assert.equal(saved[0].preset, 'groq')
  assert.equal(saved[0].baseUrl, 'https://api.groq.com/openai/v1')
  assert.equal(saved[0].apiKey, 'gsk-1')
  // The form closes, the model is there and the warning is gone.
  assert.equal(read(form), null)
  assert.deepEqual(read(enabledProfiles).map((profile) => profile.id), ['new'])
  assert.equal(modelWarning(), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('an enabled model without a key warns about the key, not about a missing model', async () => {
  const host = mockHost({ requests: { 'models.get': modelsView([{ ...gpt, keySource: 'none' }]), 'targets.list': { targets: [] } } })
  const view = await mountPanel(host)
  assert.equal(modelWarning(), 'no-key')
  await view.unmount()
})

test('panel loads project skills and commands, completes triggers, and opens rule/spec/skill context files', async () => {
  const sampleCaps = [
    { id: 'command:speckit.plan', kind: 'command' as const, name: 'speckit.plan', trigger: '/speckit.plan', description: 'Technical plan', path: '.claude/commands/speckit.plan.md', source: 'claude' },
    { id: 'skill:tdd', kind: 'skill' as const, name: 'tdd', trigger: '/tdd', description: 'Test-driven workflow', path: '.claude/skills/tdd/SKILL.md', source: 'claude' },
    { id: 'agent:security-reviewer', kind: 'agent' as const, name: 'security-reviewer', trigger: '@security-reviewer', description: 'Security audit', path: '.claude/agents/security-reviewer.md', source: 'claude' }
  ]
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · waiting', agent: 'claude' }], workspace: 'main', project: 'demo', workspaceId: 'ws-1' },
      'project.capabilities': { items: sampleCaps, toolkits: ['claude', 'spec-kit', 'skills'] }
    }
  })
  const view = await mountPanel(host)
  assert.deepEqual(read(capabilities).map((c) => c.trigger), ['/speckit.plan', '/tdd', '@security-reviewer'])
  assert.deepEqual(read(toolkits), ['claude', 'spec-kit', 'skills'])

  // Trigger insertion, replacement, clearing and active command bar detection keep user text intact.
  set(capabilitiesOpen, true)
  put(draft, 'add dark mode')
  applyCapability('/speckit.plan')
  assert.equal(read(draft), '/speckit.plan add dark mode')
  assert.equal(read(capabilitiesOpen), false)
  const lead = activeLead(read(draft), sampleCaps)
  assert.equal(lead?.command, '/speckit.plan')
  assert.equal(lead?.phase, 'plan')
  assert.equal(lead?.capability?.path, '.claude/commands/speckit.plan.md')
  applyCapability('/tdd')
  assert.equal(read(draft), '/tdd add dark mode')
  clearCapability()
  assert.equal(read(draft), 'add dark mode')
  assert.equal(stripLeadTrigger('/tdd fix login'), 'fix login')
  assert.equal(withTrigger('', '/tdd'), '/tdd ')

  // Rules tab "Use" switches back to Enhance and inserts the trigger.
  set(tab, 'rules')
  useCapability('/speckit.plan')
  assert.equal(read(tab), 'enhance')
  assert.equal(read(draft), '/speckit.plan add dark mode')

  // Searchable drawer filtering by kind & query, plus compact char formatting.
  assert.deepEqual(filterCapabilities(sampleCaps, 'security').map((c) => c.trigger), ['@security-reviewer'])
  assert.deepEqual(filterCapabilities(sampleCaps, '', 'skill').map((c) => c.trigger), ['/tdd'])
  assert.equal(compactChars(850), '850')
  assert.equal(compactChars(6420), '6.4k')

  // Inline suggestions filter by prefix and query.
  assert.deepEqual(matchingCapabilities('/spec', sampleCaps).map((c) => c.trigger), ['/speckit.plan'])
  assert.deepEqual(matchingCapabilities('$td', sampleCaps).map((c) => c.trigger), ['/tdd'])
  assert.deepEqual(matchingCapabilities('@sec', sampleCaps).map((c) => c.trigger), ['@security-reviewer'])
  assert.deepEqual(matchingCapabilities('/tdd fix login', sampleCaps), [])

  // Context item openability covers workspace file, rules, spec and skill items, never personal (~/) skills, aggregate items or attachments.
  assert.equal(openablePath('file:src/a.ts'), 'src/a.ts')
  assert.equal(openablePath('rules:.claude/rules/common/style.md'), '.claude/rules/common/style.md')
  assert.equal(openablePath('spec:specs/001/spec.md'), 'specs/001/spec.md')
  assert.equal(openablePath('skill:.claude/skills/tdd/SKILL.md'), '.claude/skills/tdd/SKILL.md')
  assert.equal(openablePath('skill:~/.agents/skills/rust/SKILL.md'), null)
  assert.equal(openablePath('skills'), null)
  assert.equal(openablePath('attach:123/notes.txt'), null)

  // Quick-mode pills switch style or SDD structure in one click, and the top bar reflects them.
  const bugfix = QUICK_MODES.find((m) => m.id === 'bugfix')!
  const spec = QUICK_MODES.find((m) => m.id === 'spec')!
  pickQuickMode(bugfix)
  assert.equal(read(style), 'bugfix')
  assert.equal(read(structureChoice), '')
  assert.equal(isQuickModeActive(bugfix), true)
  assert.equal(activeModeLabel(), 'Bug fix')
  assert.equal(activeLevelLabel(), 'Standard')
  // Quick mode already highlighted in QuickModeBar: status strip shows only Context level (no duplicate mode name).
  assert.equal(statusSummaryLabel(), 'Context: Standard')
  pickQuickMode(spec)
  assert.equal(read(structureChoice), 'spec')
  assert.equal(isQuickModeActive(spec), true)
  assert.equal(isQuickModeActive(bugfix), false)
  assert.equal(activeModeLabel(), 'Feature spec (SDD)')
  assert.equal(statusSummaryLabel(), 'Context: Standard')
  // Non-quick structure or style: status strip surfaces both mode and level.
  set(structureChoice, 'plan')
  assert.equal(statusSummaryLabel(), 'Technical plan (SDD) · Standard')
  set(structureChoice, '')
  set(style, 'refactor')
  assert.equal(statusSummaryLabel(), 'Refactor · Standard')

  assert.deepEqual(view.errors, [])
  await view.unmount()

  // Turning on personal skills calls personalSkills.set and refreshes capabilities.
  let personalOn = false
  const host2 = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [], workspace: 'main', project: 'demo', workspaceId: 'ws-1' },
      'personalSkills.set': ({ enabled }) => {
        personalOn = enabled
        return { enabled }
      },
      'project.capabilities': () => ({
        items: personalOn ? [{ id: 'skill:rust', kind: 'skill', name: 'rust', trigger: '/rust', description: 'Rust', path: '~/.agents/skills/rust/SKILL.md', source: 'agents', scope: 'personal' }] : [],
        toolkits: [],
        personalEnabled: personalOn
      })
    }
  })
  const view2 = await mountPanel(host2)
  assert.equal(read(personalSkillsEnabled), false)
  assert.deepEqual(read(capabilities), [])
  await setPersonalSkills(true)
  assert.equal(read(personalSkillsEnabled), true)
  assert.deepEqual(read(capabilities).map((c) => c.trigger), ['/rust'])
  assert.deepEqual(view2.errors, [])
  await view2.unmount()
})
