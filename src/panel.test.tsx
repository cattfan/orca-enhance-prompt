// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses. The panel's
// state and actions run here without anything drawn (src/panel/testing.ts): what the web panel's
// buttons call is called directly, and what it shows is read from the state.
import { readdirSync, readFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { read, set } from 'orca'
import { assert, mockHost, test } from 'orca/testing'
import { loadFiles, putChunk, TEXT_MAX } from './attachments.ts'
import { dictionaries, t } from './i18n.ts'
import { attachmentItemId } from './image-limits.ts'
import { addDetected, attach, cancel, setUpDetected, applyCapability, applyPreset, clearCapability, closeFeedback, copyContext, enhanceNow, enhanceOrSend, formCatalogInput, loadCatalog, openForm, patchForm, pickLevel, pickQuickMode, previewContext, refreshCapabilities, removeFile, saveForm, send, sendFeedback, setFeedbackNotes, setPersonalSkills, stopFeedback, testProfile, toggleItem, toggleProfile, useCapability } from './panel/actions.ts'
import { busy, capabilities, capabilitiesKnown, capabilitiesOpen, contextNotes, contextShown, draft, enabledProfiles, excluded, feedbackAsk, feedbackOff, feedbackShown, files, form, lastRun, notice, personalSkillsEnabled, pickedTrigger, put, result, run, runWaits, structureChoice, style, tab, toolkits, uploads, type AttachedFile } from './panel/state.ts'
import { mountPanel } from './panel/testing.ts'
import { activeLead, addsInOnePress, activeLevelLabel, activeModeLabel, attachedTextChars, cliName, compactChars, currentModelValue, FEEDBACK_EVERY_DAYS, FEEDBACK_FIRST_RUNS, feedbackDue, filterCapabilities, isQuickModeActive, ISSUES_URL, KEY_LABEL, listedContext, matchingCapabilities, modelWarning, openablePath, optionsSummary, pickModel, QUICK_MODES, resultNotes, SECTION_LABELS, statusSummaryLabel, stripLeadTrigger, withTrigger, writtenBy } from './panel/view.ts'
import type { Message } from './messages.ts'
import { DEFAULT_MAX_TOKENS, PRESETS, type ProfileView } from './presets.ts'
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
  // Enter and Tab pick the first one: a command typed in full comes first, then those that begin with
  // what was typed, then the rest in the list's own order.
  const command = (name: string, description = '') => ({ id: `command:${name}`, kind: 'command' as const, name, trigger: `/${name}`, description, path: '', source: 'claude' })
  const reviews = [command('ask', 'Asks for a review'), command('code-review'), command('review-tests'), command('review'), command('review-docs')]
  const offered = (text: string) => matchingCapabilities(text, reviews).map((c) => c.trigger)
  assert.deepEqual(offered('/review'), ['/review', '/review-tests', '/review-docs', '/ask', '/code-review'])
  assert.deepEqual(offered('/Rev'), ['/review-tests', '/review', '/review-docs', '/ask', '/code-review'])
  assert.deepEqual(offered('/'), ['/ask', '/code-review', '/review-tests', '/review', '/review-docs'])
  // Sorted before the list is cut to what the menu has room for.
  assert.deepEqual(matchingCapabilities('/review', reviews, 1).map((c) => c.trigger), ['/review'])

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
  // The style is still Bug fix: the SDD chip set the structure and nothing else.
  assert.equal(isQuickModeActive(bugfix), true)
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

test('a style chip sets the style and leaves the structure picked under Options alone; the SDD chip alone sets a structure, says so in four languages, and gives it back when pressed again', async () => {
  const view = await mountPanel(mockHost({ requests: { 'models.get': modelsView([gpt]), 'targets.list': { targets: [] } } }))
  const chip = (id: string) => QUICK_MODES.find((mode) => mode.id === id)!
  // A structure picked on purpose under Options: the strip names it.
  set(structureChoice, 'steps')
  assert.equal(statusSummaryLabel(), 'Steps · Standard')
  // Every style chip sets its style and leaves that structure where it is.
  for (const mode of QUICK_MODES.filter((entry) => entry.style)) {
    pickQuickMode(mode)
    assert.deepEqual([read(style), read(structureChoice)], [mode.style, 'steps'], mode.id)
    // The pressed chip shows as pressed, alone among the style chips, and the strip still names
    // the structure the prompt is written under.
    assert.deepEqual(QUICK_MODES.filter((entry) => isQuickModeActive(entry)).map((entry) => entry.id), [mode.id])
    assert.equal(statusSummaryLabel(), 'Steps · Standard', mode.id)
  }
  // The SDD chip is the one chip that sets a structure, and it leaves the style.
  assert.deepEqual(QUICK_MODES.filter((entry) => entry.structureId).map((entry) => entry.id), ['spec'])
  pickQuickMode(chip('spec'))
  assert.deepEqual([read(style), read(structureChoice)], ['plan', 'spec'])
  assert.deepEqual(QUICK_MODES.filter((entry) => isQuickModeActive(entry)).map((entry) => entry.id), ['plan', 'spec'])
  // Its chip shows the structure, so the strip does not repeat it.
  assert.equal(statusSummaryLabel(), 'Context: Standard')
  // Pressed again it gives the structure back to the style, as "By style" under Options does.
  pickQuickMode(chip('spec'))
  assert.deepEqual([read(style), read(structureChoice)], ['plan', ''])
  assert.deepEqual(QUICK_MODES.filter((entry) => isQuickModeActive(entry)).map((entry) => entry.id), ['plan'])
  // A style no chip shows is named in the strip, with or without a chip's structure.
  set(style, 'refactor')
  assert.equal(statusSummaryLabel(), 'Refactor · Standard')
  // Only the chip that sets a structure carries a hint, and the hint says so in every language.
  for (const mode of QUICK_MODES) assert.equal(typeof mode.hint === 'string', Boolean(mode.structureId), mode.id)
  const hint = chip('spec').hint ?? ''
  assert.match(hint, /structure/)
  assert.match(dictionaries.vi[hint as keyof typeof dictionaries.vi] ?? '', /cấu trúc/)
  assert.match(dictionaries.zh[hint as keyof typeof dictionaries.zh] ?? '', /结构/)
  assert.match(dictionaries.es[hint as keyof typeof dictionaries.es] ?? '', /estructura/)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('the command bar shows what a run will keep: a command of the list that was read, a name under a namespace where no list was read, and a command picked from the menu', async () => {
  const listed = [{ id: 'command:shipit', kind: 'command' as const, name: 'shipit', trigger: '/shipit', description: 'Ship it', path: '.claude/commands/shipit.md', source: 'claude' }]
  // The list was read: only what it has is a command. No list: only a name under a namespace.
  assert.equal(activeLead('/shipit write the notes', listed, true)?.command, '/shipit')
  assert.equal(activeLead('/tasks returns 500 when the list is empty', listed, true), null)
  assert.equal(activeLead('/speckit.plan add an export', listed, true), null)
  assert.equal(activeLead('/speckit.plan add an export', [], false)?.command, '/speckit.plan')
  assert.equal(activeLead('/tdd fix the login', [], false), null)
  assert.equal(activeLead('$scope is undefined after login', [], false), null)
  // A command the person picked counts while the text begins with it.
  assert.equal(activeLead('/tdd fix the login', listed, true, '/tdd')?.command, '/tdd')
  assert.equal(activeLead('/tasks returns 500 when the list is empty', listed, true, '/tdd'), null)

  const asked: { prompt: string; picked?: string }[] = []
  let known = true
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · done', agent: 'claude' }], workspace: 'main', project: 'demo', workspaceId: 'ws-1' },
      // A project that was read and has no command of its own: the "/" menu offers the starters.
      'project.capabilities': () => ({ items: [], toolkits: [], known }),
      'prompt.enhance': (input) => {
        asked.push({ prompt: input.prompt, ...(input.picked ? { picked: input.picked } : {}) })
        return { enhanced: `Better: ${input.prompt}`, model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 5, attempts: [], context: [], notes: [] }
      }
    }
  })
  const view = await mountPanel(host)
  const bar = () => activeLead(read(draft), read(capabilities), read(capabilitiesKnown), read(pickedTrigger))?.command ?? null
  assert.equal(read(capabilitiesKnown), true)
  // Typed by hand: the project does not list it, so no bar, and the run is told of no pick.
  put(draft, '/tdd fix the login')
  assert.equal(bar(), null)
  await enhanceNow()
  // Picked from the menu (a starter): the bar shows it, and the run is told which command was picked.
  put(draft, 'fix the login')
  applyCapability('/tdd')
  assert.equal(read(draft), '/tdd fix the login')
  assert.equal(bar(), '/tdd')
  await enhanceNow()
  // Another first word typed over it is not the pick.
  put(draft, '/tasks returns 500 when the list is empty')
  assert.equal(bar(), null)
  await enhanceNow()
  // Taken off with the bar's button, then typed by hand again: a word of the request again.
  put(draft, '/tdd fix the login')
  clearCapability()
  assert.equal(read(draft), 'fix the login')
  put(draft, '/tdd fix the login')
  assert.equal(bar(), null)
  await enhanceNow()
  assert.deepEqual(asked, [
    { prompt: '/tdd fix the login' },
    { prompt: '/tdd fix the login', picked: '/tdd' },
    { prompt: '/tasks returns 500 when the list is empty' },
    { prompt: '/tdd fix the login' }
  ])
  // The worker could not read the list (a remote workspace, "Read project files" off): a name under a namespace still shows.
  known = false
  await refreshCapabilities()
  assert.equal(read(capabilitiesKnown), false)
  put(draft, '/speckit.plan add an export')
  assert.equal(bar(), '/speckit.plan')
  put(draft, '/tdd fix the login')
  assert.equal(bar(), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a notice with a button stays readable in a narrow sidebar: the button goes under the text when the two do not fit', () => {
  // The notices are sonner's toasts, which keep the button beside the text at its full width: in a
  // 219 px panel that left the sentence 0 to 8 px. Layout cannot be measured here, so this holds the
  // stylesheet to the three things the fix is made of.
  const css = readFileSync(new URL('../web/src/index.css', import.meta.url), 'utf8')
  const rule = (selector: string) => css.split('}').find((block) => block.trim().replace(/\/\*[\s\S]*?\*\//g, '').trim().startsWith(`${selector} {`)) ?? ''
  const toast = "[data-sonner-toaster] [data-sonner-toast][data-styled='true']"
  assert.match(rule(toast), /flex-wrap:\s*wrap/, 'the notice keeps its button on the row of its text')
  // The text's own least width: what makes the button wrap instead of squeezing the sentence.
  const basis = Number(/flex:\s*1\s+1\s+(\d+)px/.exec(rule(`${toast} [data-content]`))?.[1] ?? 0)
  assert.ok(basis >= 100, `the text of a notice may shrink to ${basis} px`)
  assert.match(rule(`${toast} [data-button]`), /max-width:\s*100%/, 'a long label can leave the notice')
})

/**
 * The classes of a row of the web panel, read from its source: of the last <div> opened before
 * `marker`, or of the first one opened after it. Nothing is drawn here, so layout cannot be
 * measured: the tests below hold a row to the classes its fix is made of, and the widths themselves
 * were measured in a browser, in a panel 219 px wide.
 */
function rowClasses(file: string, marker: string, where: 'before' | 'after' = 'before', tag = 'div'): string[] {
  const source = readFileSync(new URL(`../web/src/${file}`, import.meta.url), 'utf8')
  const at = source.indexOf(marker)
  assert.ok(at >= 0, `${file} no longer holds ${marker}`)
  const opened = [...(where === 'after' ? source.slice(at) : source.slice(0, at)).matchAll(new RegExp(`<${tag} className="([^"]*)"`, 'g'))]
  return (where === 'after' ? opened[0] : opened.at(-1))?.[1].split(/\s+/) ?? []
}
/** The least width, in px, a class list gives its element before its row wraps (`basis-[180px]`). */
const basisOf = (classes: string[]): number => Number(/^basis-\[(\d+)px\]$/.exec(classes.find((name) => name.startsWith('basis-')) ?? '')?.[1] ?? 0)

test('the "Send to" picker has a line of its own in a narrow sidebar: its row wraps, and the picker keeps the width of a name and its state', () => {
  // Beside the Enter switch and Send, which do not shrink, the picker had 46 to 61 px of a 219 px
  // panel: 5 to 20 px of "Claude Code · waiting", and never the state after the dot.
  const row = rowClasses('enhance.tsx', '<TargetPicker />')
  assert.ok(row.includes('flex-wrap'), `the row of the picker, the Enter switch and Send does not wrap: "${row.join(' ')}"`)
  const picker = rowClasses('enhance.tsx', "label={t('Send to')}")
  // "Claude Code · esperando" is 138 px, and the picker's own padding and arrow 41 px.
  assert.ok(basisOf(picker) >= 160, `the picker may shrink to ${basisOf(picker)} px before the row wraps: "${picker.join(' ')}"`)
  assert.ok(picker.includes('grow'), 'the picker does not take the whole line once it has one')
})

test('"Or start a new agent" stays inside a narrow sidebar: its words go over the agent picker and Start, which stay together', () => {
  // The words, the picker and the button on one row that could not wrap needed 16 to 34 px more
  // than a 219 px panel has: the picker shrank to an empty box and Start ran off the panel's edge.
  const row = rowClasses('enhance.tsx', "{t('Or start a new agent')}")
  assert.ok(row.includes('flex-wrap'), `the row of the words, the picker and Start does not wrap: "${row.join(' ')}"`)
  // The picker and its button wrap as one piece: a picker on the words' line and Start alone under it reads as two things.
  const pair = rowClasses('enhance.tsx', "label={t('Agent')}")
  assert.notDeepEqual(pair, row, 'the agent picker and Start are not kept together')
  assert.ok(pair.includes('flex') && !pair.includes('flex-wrap'), `the agent picker and Start may part: "${pair.join(' ')}"`)
})

test('the four pickers under Options are one under the other in a narrow sidebar: each has the width of the panel for its value', () => {
  // Two columns at every width left each picker 48 px for its value in a 219 px panel: "Đầu ra:" and
  // "Resultad" whichever output language was set, "Sâu: + g" and "Profund" for the context level.
  const grid = rowClasses('enhance.tsx', "<Field label={t('Style')}>")
  const narrow = grid.find((name) => /^@max-\[\d+px\]:grid-cols-1$/.test(name))
  assert.ok(narrow, `the pickers are in two columns however narrow the panel is: "${grid.join(' ')}"`)
  // Two columns only where each picker has about 100 px for its value (its padding and arrow take 41 px).
  const below = Number(/\[(\d+)px\]/.exec(narrow)?.[1])
  assert.ok(below >= 260 && below <= 320, `one column below ${below} px: the widest panel (380 px, a box of 346 px) keeps two`)
  // The width asked about is that of the options' own box, so the preview's narrow column (a wide
  // window) and a real sidebar draw the same thing.
  const box = rowClasses('enhance.tsx', `<div className="${grid.join(' ')}">`)
  assert.ok(box.includes('@container'), `the box the pickers are in is not the one whose width is asked: "${box.join(' ')}"`)
})

test('the two buttons of a confirmation dialog stay inside it in a narrow sidebar: Cancel goes over the button that confirms', () => {
  // On one row that could not wrap, the two needed 214 px of the 167 px a dialog has inside in a
  // 219 px panel: "Cancel" began 20 px left of the window and read "ancel".
  const footer = rowClasses('sections.tsx', "{t('I understand, turn it on')}")
  assert.ok(footer.includes('flex-wrap'), `the row of Cancel and the confirming button does not wrap: "${footer.join(' ')}"`)
  assert.ok(footer.includes('justify-end'), 'the buttons left the side of the dialog they were on')
  // The same two buttons end the confirmation drawn inside the composer ("Read personal skills",
  // asked from the picker of skills and commands): there "Cancel" began at the window's own edge.
  const inline = rowClasses('enhance.tsx', "{t('I understand, turn it on')}")
  assert.ok(inline.includes('flex-wrap') && inline.includes('justify-end'), `the two buttons of the confirmation inside the composer do not wrap: "${inline.join(' ')}"`)
})

/** The source of one function of the web panel: from its declaration to the next function. */
function functionSource(file: string, name: string): string {
  const source = readFileSync(new URL(`../web/src/${file}`, import.meta.url), 'utf8')
  const start = source.indexOf(`function ${name}(`)
  assert.ok(start >= 0, `${file} no longer holds ${name}`)
  const next = /\n(export )?function /g
  next.lastIndex = start + 1
  return source.slice(start, next.exec(source)?.index)
}

test('a confirmation says what can go wrong before what the switch does, and its text shows when more of it is below', () => {
  // In a 219 px panel the dialog showed 509 of 946 px of its text and the card in the skills drawer
  // 156 of 882: "What can go wrong" was out of sight in five of the six confirmations, the button
  // that confirms was in view, and no scrollbar said the text went on (index.css hides them).
  for (const [file, name] of [['sections.tsx', 'SwitchDialog'], ['enhance.tsx', 'PersonalSkillsConfirm']]) {
    const source = functionSource(file, name)
    const [risk, does, when] = ["t('What can go wrong')", "t('What it does')", "t('When to turn it on')"].map((text) => source.indexOf(text))
    assert.ok(risk >= 0 && does >= 0 && when >= 0, `${name} no longer holds its three parts`)
    assert.ok(risk < does && risk < when, `${name} says what can go wrong after what the switch does`)
    // The box that scrolls is the one the cue watches, and the cue is drawn under it.
    assert.match(source, /<div ref=\{(\w+)\.ref\} className="[^"]*overflow-y-auto/, `${name}'s text box is not watched for what is below what it shows`)
    assert.match(source, /<MoreBelow cut=\{\w+\} \/>/, `${name} draws no cue under its text box`)
  }
})

test('a list the panel cuts shows that it goes on: the skills list and the result box say so under them, and a pick list takes the height the window has', () => {
  // The panel hides every scrollbar (index.css). In a 219 px panel the skills drawer showed 5 of 7
  // rows and the result box 454 of 657 px of a prompt, with nothing under them; every pick list was
  // cut to 234 px, so the ninth style was out of sight even in a 1200 px window.
  const drawer = functionSource('enhance.tsx', 'CapabilitiesDrawer')
  assert.match(drawer, /<div ref=\{(\w+)\.ref\} role="listbox"[^>]*overflow-y-auto/, 'the list of skills and commands is not watched for what is below what it shows')
  assert.match(drawer, /<MoreBelow cut=\{\w+\} \/>/, 'the list of skills and commands draws no cue under it')
  const result = functionSource('enhance.tsx', 'ResultCard')
  assert.match(result, /<Textarea\s+ref=\{(\w+)\.ref\}\s+aria-label=\{t\('Enhanced prompt'\)\}/, 'the result box is not watched for what is below what it shows')
  assert.match(result, /<MoreBelow cut=\{\w+\} \/>/, 'the result box draws no cue under it')
  // So did an opened history entry and What's new, whose boxes were cut with nothing under them.
  const opened = functionSource('sections.tsx', 'EntryText')
  assert.match(opened, /<div ref=\{(\w+)\.ref\} className="[^"]*max-h-64 overflow-y-auto/, 'an opened history entry is not watched for what is below what it shows')
  assert.match(opened, /<MoreBelow cut=\{\w+\} \/>/, 'an opened history entry draws no cue under it')
  const news = functionSource('whats-new.tsx', 'WhatsNew')
  assert.match(news, /<div ref=\{(\w+)\.ref\} className="[^"]*overflow-y-auto/, "What's new is not watched for what is below what it shows")
  assert.match(news, /<MoreBelow cut=\{\w+\} \/>/, "What's new draws no cue under its text")
  // A pick list has no height of its own: it gets the room Radix reports, and where even that is too
  // little, its arrows stand on a line at the cut edge.
  const content = /<SelectContent[^>]*>/.exec(functionSource('common.tsx', 'Pick'))?.[0]
  assert.ok(content, 'Pick no longer draws a SelectContent')
  assert.ok(!/max-h-/.test(content), `a pick list is cut to a height of its own: ${content}`)
  assert.match(functionSource('components/ui/select.tsx', 'SelectContent'), /max-h-\(--radix-select-content-available-height\)/, 'the menu no longer takes the height the window has')
  for (const [arrow, line] of [['SelectScrollDownButton', 'border-t'], ['SelectScrollUpButton', 'border-b']]) {
    const classes = /className=\{cn\(\s*"([^"]*)"/.exec(functionSource('components/ui/select.tsx', arrow))?.[1].split(/\s+/) ?? []
    assert.ok(classes.includes(line), `${arrow} is drawn with no line at the cut edge: "${classes.join(' ')}"`)
  }
})

test('no text of the panel is drawn under 11 px', () => {
  // DESIGN.md's floor. Two labels were 10 px (the Tab hint of the "/" menu, the "personal" badge of
  // the Rules tab) beside 11 px and more everywhere else.
  const files = readdirSync(new URL('../web/src/', import.meta.url)).filter((name) => name.endsWith('.tsx'))
  assert.ok(files.length >= 5, `only ${files.length} files found`)
  const small = files.flatMap((name) => {
    const source = readFileSync(new URL(`../web/src/${name}`, import.meta.url), 'utf8')
    return [...source.matchAll(/text-\[(\d+(?:\.\d+)?)(px|rem)\]/g)]
      .filter(([, size, unit]) => Number(size) * (unit === 'rem' ? 13 : 1) < 11)
      .map(([found]) => `${name}: ${found}`)
  })
  assert.deepEqual(small, [], 'text under the 11 px floor')
})

test('the list of what will be sent is drawn whole: no box of its own that scrolls while the panel shows no scrollbar', () => {
  // The list was cut to a box 234 px high (`max-h-72`, scrolling inside): with ten sources, five
  // were whole, the sixth cut through and four out of sight, and nothing showed that the box goes
  // on, since the stylesheet hides every scrollbar. The panel itself scrolls.
  const css = readFileSync(new URL('../web/src/index.css', import.meta.url), 'utf8')
  const hidesScrollbars = /scrollbar-width:\s*none/.test(css)
  const source = readFileSync(new URL('../web/src/enhance.tsx', import.meta.url), 'utf8')
  const start = source.indexOf('function ContextList()')
  assert.ok(start >= 0, 'enhance.tsx no longer holds the context list')
  const list = source.slice(start, source.indexOf('\nfunction ', start + 1))
  // Its rows are drawn in it: the right function was read.
  assert.match(list, /toggleItem\(item\.id/)
  const capped = /\bmax-h-|overflow-y-(auto|scroll)|overflow-(auto|scroll)/.exec(list)?.[0]
  assert.ok(!(hidesScrollbars && capped), `the context list is cut to a box that scrolls (${capped}) and no scrollbar says so`)
})

test('a group\'s heading and its button stay inside a narrow sidebar: the button goes under the heading when the two do not fit', () => {
  // "Prompt structures" and "Add structure" on one row that could not wrap: with 12 px type the
  // Spanish button ended 27 px past a 219 px panel, and the whole Rules tab could be dragged sideways.
  const row = rowClasses('common.tsx', '{title ? (', 'after')
  assert.ok(row.includes('flex-wrap'), `the row of a group's heading and its button does not wrap: "${row.join(' ')}"`)
  const action = rowClasses('common.tsx', '{action}')
  assert.ok(action.includes('ml-auto'), 'under the heading, the button is no longer at the right')
})

test('the two amounts of "Read other agents\' sessions" are one under the other in a narrow sidebar', () => {
  // Side by side each picker had 27 px for its value in a 219 px panel: "4 age" and "80 lir".
  const grid = rowClasses('sections.tsx', "<Field label={t('Agents read')}>", 'before', 'span')
  assert.ok(grid.some((name) => /^@max-\[\d+px\]:grid-cols-1$/.test(name)), `the two pickers are side by side however narrow the panel is: "${grid.join(' ')}"`)
  const box = rowClasses('sections.tsx', `<span className="${grid.join(' ')}">`, 'before', 'span')
  assert.ok(box.includes('@container'), `the box the two pickers are in is not the one whose width is asked: "${box.join(' ')}"`)
})

test('Test on a model that answers names the key as the model\'s card does, in the panel\'s language: "key saved", never the bare word "secret"', async () => {
  // The worker says where the key came from by a bare word (`secret`, `env`, `not-needed`,
  // `subscription`), and the notice showed it as it came: "answered (key: secret)", which reads as
  // if "secret" were the key, on a card that says "key saved"; the word stayed English in every language.
  const literal: Record<string, string> = { en: 'OpenAI · gpt-4.1-mini answered (key saved). (5 ms)', zh: 'OpenAI · gpt-4.1-mini 已回复（已保存 key）。 (5 ms)' }
  for (const language of ['en', 'vi', 'zh', 'es']) {
    const host = mockHost({
      settings: { uiLanguage: language },
      requests: {
        'models.get': modelsView([gpt]),
        'targets.list': { targets: [] },
        'models.test': { ok: true, message: 'ok', text: { code: 'result.test_ok', params: { name: 'OpenAI', model: 'gpt-4.1-mini', key: 'secret' } }, ms: 5 }
      }
    })
    const view = await mountPanel(host)
    await testProfile('gpt')
    const shown = read(notice)?.text ?? ''
    // What the card of this model says about its key (web/src/sections.tsx draws t(KEY_LABEL[keySource])).
    const onCard = t(KEY_LABEL[gpt.keySource])
    assert.ok(shown.includes(onCard), `${language}: the notice does not name the key as the card does ("${onCard}"): "${shown}"`)
    assert.ok(!/secret/.test(shown), `${language}: the notice shows the worker's own word for the key: "${shown}"`)
    if (literal[language]) assert.equal(shown, literal[language])
    assert.deepEqual(view.errors, [])
    await view.unmount()
  }
})

test('the edit form of a saved model asks for another provider\'s list, or another address\'s, without the saved model\'s id: the id stands for its saved key', async () => {
  const asked: Record<string, unknown>[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      'models.catalog': (input: Record<string, unknown>) => {
        asked.push(input)
        return { models: [], source: 'test', fetchedAt: 1 }
      }
    }
  })
  const view = await mountPanel(host)
  const lists = async (act: () => unknown): Promise<[unknown, unknown][]> => {
    asked.length = 0
    await act()
    await view.settled()
    return asked.map((input) => [input.profileId ?? null, input.baseUrl ?? null])
  }
  // Opening the form asks for the saved model's own list, under its id: its key was saved for that address.
  assert.deepEqual(await lists(() => openForm(gpt)), [['gpt', 'https://api.openai.com/v1']])
  // Another provider picked: its list is asked at once, before anything is saved, and not as the saved model.
  const deepseek = PRESETS.find((preset) => preset.id === 'deepseek')!
  assert.deepEqual(await lists(() => applyPreset('deepseek')), [[null, deepseek.baseUrl]])
  // Back on the model's own provider and address, it is the saved model again.
  assert.deepEqual(await lists(() => applyPreset('openai')), [['gpt', 'https://api.openai.com/v1']])
  // Another address typed, then "Refresh model list" (what its button calls).
  patchForm({ baseUrl: 'https://llm.example.net/v1' })
  assert.deepEqual(await lists(() => loadCatalog('form', formCatalogInput(read(form)!), true)), [[null, 'https://llm.example.net/v1']])
  // The model's own address written with a slash at its end is still its own.
  patchForm({ baseUrl: 'https://api.openai.com/v1/' })
  assert.deepEqual(await lists(() => loadCatalog('form', formCatalogInput(read(form)!), true)), [['gpt', 'https://api.openai.com/v1/']])
  // The form of a new model never had an id to send.
  assert.deepEqual(await lists(() => openForm()), [[null, 'https://api.openai.com/v1']])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a model switched off in the Models tab is no longer asked for by the composer that had it picked: the picker shows Auto and the run names no profile', async () => {
  const profile = (id: string, enabled: boolean): ProfileView => ({ ...gpt, id, name: id, preset: 'custom', baseUrl: `https://${id}.example.com/v1`, effectiveBaseUrl: `https://${id}.example.com/v1`, model: 'm', effectiveModel: 'm', enabled })
  const asked: { profileId?: string | null; model?: string }[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([profile('paid', true), profile('free', true)]),
      'models.save': (input: ProfileInput) => modelsView([profile('paid', input.enabled !== false), profile('free', true)]),
      'models.catalog': { models: [], source: 'test', fetchedAt: 1 },
      'targets.list': { targets: [] },
      'prompt.enhance': (input: { prompt: string; profileId?: string | null; model?: string }) => {
        asked.push({ profileId: input.profileId, ...(input.model ? { model: input.model } : {}) })
        return { enhanced: `Better: ${input.prompt}`, model: 'm', profileName: 'x', ms: 1, attempts: [], context: [], notes: [] }
      }
    }
  })
  const view = await mountPanel(host)
  const run = async (prompt: string) => {
    put(draft, prompt)
    await enhanceNow()
    return asked.at(-1)
  }
  // Picked in the composer, with a model of its list: the run asks for both.
  pickModel('paid|big')
  assert.equal(currentModelValue(), 'paid|big')
  assert.deepEqual(await run('first'), { profileId: 'paid', model: 'big' })
  // Switched off in the Models tab: the picker shows Auto, and so the run asks for no profile and no model of it.
  await toggleProfile(profile('paid', true), false)
  assert.equal(currentModelValue(), 'auto')
  assert.deepEqual(await run('second'), { profileId: null }, 'the composer shows Auto and the request still names the switched-off model')
  // Switched on again, it is the picked model again, as the picker says.
  await toggleProfile(profile('paid', false), true)
  assert.equal(currentModelValue(), 'paid|big')
  assert.deepEqual(await run('third'), { profileId: 'paid', model: 'big' })
  assert.deepEqual(view.errors, [])
  pickModel('auto')
  await view.unmount()
})

test('a model test, a save or a context preview while a prompt is being enhanced leaves the run in charge of the composer', async () => {
  const started: string[] = []
  const releases: (() => void)[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'models.catalog': { models: [], source: '', fetchedAt: 1 },
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · waiting', agent: 'claude' }] },
      'models.test': { ok: true, message: 'ok', ms: 5 },
      'models.save': modelsView([gpt]),
      'context.preview': { context: [], notes: [], chars: 0 },
      'prompt.enhance': (input) =>
        new Promise((resolve) => {
          started.push(input.prompt)
          releases.push(() => resolve({ enhanced: `Better: ${input.prompt}`, model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 5, attempts: [], context: [], notes: [] }))
        })
    }
  })
  const view = await mountPanel(host)
  const pause = () => new Promise((resolve) => setTimeout(resolve, 30))
  try {
    put(draft, 'first request')
    const first = enhanceNow()
    for (let i = 0; i < 100 && started.length === 0; i++) await pause()
    assert.equal(read(busy), 'enhance')
    // Models tab: Test on a card, then Save in its form. Each ends while the run still waits.
    await testProfile('gpt')
    assert.equal(read(busy), 'enhance', 'the test took the run for finished: Cancel is gone and Enhance is live')
    openForm(gpt)
    await saveForm()
    assert.equal(read(busy), 'enhance', 'the save took the run for finished')
    // Options: the context list is not read again under a run either.
    await previewContext()
    assert.equal(read(busy), 'enhance', 'the preview took the run for finished')
    // Enter again: no second run beside the first.
    put(draft, 'second request')
    const second = enhanceNow()
    await pause()
    assert.deepEqual(started, ['first request'], 'a second run started beside the first')
    for (const release of releases.splice(0)) release()
    await Promise.all([first, second])
    assert.equal(read(busy), null)
    assert.deepEqual(view.errors, [])
  } finally {
    for (const release of releases.splice(0)) release()
    await view.unmount()
  }
})

test('an item unticked in the context list stays unticked when the panel is opened again, and the next run leaves it out', async () => {
  const inputs: { exclude?: string[] }[] = []
  const items = [
    { id: 'rules:AGENTS.md', kind: 'rules', label: 'AGENTS.md', chars: 120 },
    { id: 'git:diff', kind: 'git', label: 'Uncommitted changes', chars: 800 }
  ]
  const requests = {
    'models.get': modelsView([gpt]),
    'targets.list': { targets: [] },
    'prompt.enhance': (input: { prompt: string; exclude?: string[] }) => {
      inputs.push(input)
      return { enhanced: 'Better', model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 5, attempts: [], context: items.filter((item) => !(input.exclude ?? []).includes(item.id)), notes: [] }
    }
  }
  const first = await mountPanel(mockHost({ requests }))
  put(draft, 'add tests')
  await enhanceNow()
  toggleItem('git:diff', false)
  await first.settled()
  const before = { shown: read(contextShown).map((item) => item.id), excluded: read(excluded) }
  assert.deepEqual(before, { shown: ['rules:AGENTS.md', 'git:diff'], excluded: ['git:diff'] })
  // What Orca keeps for the panel, as the next panel run gets it (the sidebar closed, or Orca restarted).
  const saved = JSON.parse(JSON.stringify(first.persisted.plugin)) as Record<string, never>
  await first.unmount()
  const second = await mountPanel(mockHost({ requests }), { persisted: { plugin: saved } })
  assert.deepEqual({ shown: read(contextShown).map((item) => item.id), excluded: read(excluded) }, before, 'the list came back with the unticked item ticked again')
  await enhanceNow()
  assert.deepEqual(inputs.at(-1)?.exclude, ['git:diff'], 'the next run sends the item that was unticked')
  assert.deepEqual(second.errors, [])
  await second.unmount()
  // With "Save history" off nothing of it stays on disk.
  const third = await mountPanel(mockHost({ settings: { saveHistory: false }, requests }))
  put(draft, 'add tests')
  await enhanceNow()
  toggleItem('git:diff', false)
  await third.settled()
  assert.deepEqual(third.persisted.plugin.excluded ?? [], [])
  await third.unmount()
})

test('an attached text file is a row of the context list from the moment it is attached: unticked there, the first run leaves its text out', async () => {
  const inputs: { exclude?: string[]; files?: string[] }[] = []
  const rules = { id: 'rules:AGENTS.md', kind: 'rules', label: 'AGENTS.md', chars: 120 }
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      // A preview takes no files: its answer never lists an attached one.
      'context.preview': { context: [rules], notes: [], chars: 120 },
      // A run lists an attached text itself, unless it was unticked (src/worker.ts).
      'prompt.enhance': (input: { prompt: string; exclude?: string[]; files?: string[] }) => {
        inputs.push(input)
        const attached = (input.files ?? []).filter((path) => path.endsWith('.log')).map((path) => ({ id: attachmentItemId(path), kind: 'file', label: 'console.log', chars: 18 }))
        return { enhanced: 'Better', model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 5, attempts: [], context: [...attached.filter((item) => !(input.exclude ?? []).includes(item.id)), rules], notes: [] }
      }
    }
  })
  const view = await mountPanel(host)
  // What the panel measures when a file is attached (web/src/attach.ts): a text has a length; a
  // picture, or any file with a NUL byte, has none and goes by its path only.
  const log = new TextEncoder().encode('line one\nline two\n')
  const long = new TextEncoder().encode('0123456789abcde\n'.repeat(2000))
  const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
  const binary = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0x01])
  assert.deepEqual([attachedTextChars(log), attachedTextChars(long), attachedTextChars(picture), attachedTextChars(binary)], [18, TEXT_MAX, null, null])
  // The worker tells them apart the same way, and counts the same (src/attachments.ts).
  const stored: string[] = []
  for (const [name, bytes] of [['console.log', log], ['long.log', long], ['shot.png', picture], ['report.pdf', binary]] as const) {
    const done = await putChunk({ id: `att-row-${stored.length}`, name, index: 0, total: 1, data: Buffer.from(bytes).toString('base64') })
    stored.push('path' in done ? done.path : '')
  }
  const loaded = await loadFiles(stored)
  await Promise.all(stored.map((path) => rm(dirname(path), { recursive: true, force: true })))
  assert.deepEqual(loaded.texts.map((text) => [text.name, text.cut > 0 ? TEXT_MAX : text.content.length]), [['console.log', 18], ['long.log', TEXT_MAX]])

  const path = stored[0]
  const id = attachmentItemId(path)
  put(files, [
    { path, name: 'console.log', bytes: log.length, type: 'text/plain', chars: 18 },
    { path: stored[2], name: 'shot.png', bytes: picture.length, type: 'image/png' }
  ])
  put(draft, 'fix the login error')
  // Before anything was read, and after the options read the list:
  assert.deepEqual(listedContext().map((item) => [item.id, item.kind, item.label, item.chars]), [[id, 'file', 'console.log', 18]], 'no row for the attached log before a run')
  await previewContext()
  assert.deepEqual(listedContext().map((item) => item.id), [id, 'rules:AGENTS.md'])
  // Unticked before the first run: that run is told to leave its text out, and the row stays, unticked.
  toggleItem(id, false)
  await enhanceNow()
  assert.deepEqual([inputs.at(-1)?.files, inputs.at(-1)?.exclude], [[path, stored[2]], [id]])
  assert.deepEqual([listedContext().map((item) => item.id), read(excluded)], [[id, 'rules:AGENTS.md'], [id]])
  // Ticked again: the run lists it, and it is one row, the run's own.
  toggleItem(id, true)
  await enhanceNow()
  assert.deepEqual(read(contextShown).map((item) => item.id), [id, 'rules:AGENTS.md'])
  assert.deepEqual(listedContext().map((item) => item.id), [id, 'rules:AGENTS.md'])
  // Taken off the prompt: its row goes with it.
  removeFile(path)
  assert.deepEqual(listedContext().map((item) => item.id), ['rules:AGENTS.md'])
  assert.deepEqual(view.errors, [])
  put(files, [])
  await view.unmount()
})

test('what a run could not do is said on the card of its result, and stays there when the context list is read again', async () => {
  const quiet = { enhanced: 'Better', model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 5, attempts: [], context: [], notes: [] }
  let notes: Message[] = [{ code: 'note.images_paths_only' }, { code: 'note.picker_skipped', params: { reason: 'no API model' } }]
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      'context.preview': { context: [], notes: [{ code: 'note.preview_no_picker' }], chars: 0 },
      'prompt.enhance': () => ({ ...quiet, notes })
    }
  })
  const view = await mountPanel(host)
  assert.deepEqual(resultNotes(), [])
  put(draft, 'match the screenshot')
  await enhanceNow()
  const told = ['This model cannot see images: it got their paths only, and the prompt lists them for the agent.', 'AI file picker skipped: no API model']
  assert.deepEqual(resultNotes(), told, 'the run said what it could not do, and the result does not')
  // The options read the list again (opened, a new level, Refresh): the list has that reading's notes,
  // the result keeps those of the run that wrote it.
  await previewContext()
  assert.deepEqual(read(contextNotes), [{ code: 'note.preview_no_picker' }])
  assert.deepEqual(resultNotes(), told)
  // They come back with the result when the panel is opened again.
  await view.settled()
  const saved = JSON.parse(JSON.stringify(view.persisted.plugin)) as Record<string, never>
  await view.unmount()
  const again = await mountPanel(host, { persisted: { plugin: saved } })
  assert.deepEqual([read(result), resultNotes()], ['Better', told])
  // A run with nothing to say leaves no line.
  notes = []
  await enhanceNow()
  assert.deepEqual(resultNotes(), [])
  assert.deepEqual(again.errors, [])
  await again.unmount()
})

test('the result names the model that wrote it, also when the picked one failed and another answered', async () => {
  let answer = {
    enhanced: 'Better',
    model: 'gpt-4.1-mini',
    profileName: 'OpenAI',
    ms: 5300,
    attempts: [
      { profileId: 'cc', name: 'Claude Code', model: 'opus', ok: false, error: 'usage limit reached', ms: 900 },
      { profileId: 'gpt', name: 'OpenAI', model: 'gpt-4.1-mini', ok: true, ms: 4400 }
    ],
    context: [],
    notes: []
  }
  const host = mockHost({ requests: { 'models.get': modelsView([gpt]), 'targets.list': { targets: [] }, 'prompt.enhance': () => answer } })
  const view = await mountPanel(host)
  assert.equal(writtenBy(read(lastRun)), null)
  put(draft, 'fix the login error')
  await enhanceNow()
  assert.equal(writtenBy(read(lastRun)), 'OpenAI · gpt-4.1-mini', 'the card of a result written by the fallback model does not name it')
  // A command line tool run with its own default model has no model name: the profile's name alone.
  answer = { ...answer, model: '', profileName: 'Claude Code', attempts: [] }
  await enhanceNow()
  assert.equal(writtenBy(read(lastRun)), 'Claude Code')
  // A prompt that is only a command was written by no model.
  answer = { ...answer, model: '', profileName: '' }
  await enhanceNow()
  assert.equal(writtenBy(read(lastRun)), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('the card of a command line model names its tool once: "Codex CLI", not "Codex CLI CLI"', () => {
  const tools = PRESETS.filter((preset) => preset.provider === 'cli').map((preset) => cliName(preset.label))
  assert.deepEqual(tools, ['Claude Code CLI', 'Codex CLI', 'Gemini CLI', 'Antigravity CLI', 'OMP CLI', 'Custom CLI'])
})

test("Set up on one of Orca's other agents opens the form as a Custom CLI with its program; only a CLI with a one-shot mode is added in one press", async () => {
  const host = mockHost({ requests: { 'models.get': modelsView([]), 'targets.list': { targets: [] }, 'models.detect': { found: [] } } })
  const view = await mountPanel(host)
  set(tab, 'enhance')
  setUpDetected('Kimi Code', 'C:/tools/kimi.cmd')
  assert.equal(read(tab), 'models')
  assert.deepEqual(
    { ...read(form) },
    { name: 'Kimi Code', preset: 'custom-cli', provider: 'cli', baseUrl: '', model: '', maxTokens: DEFAULT_MAX_TOKENS, enabled: true, command: 'C:/tools/kimi.cmd', args: '', apiKey: '' }
  )
  assert.equal(addsInOnePress({ preset: 'antigravity' }), true)
  assert.equal(addsInOnePress({ preset: 'omp' }), true)
  assert.equal(addsInOnePress({ preset: 'custom-cli' }), false)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('"Use Codex" on the first screen says where its Test is: the advice names the Models tab, in every language', async () => {
  const codex: ProfileView = { ...gpt, id: 'codex', name: 'Codex CLI', preset: 'codex', provider: 'cli', baseUrl: '', model: '', command: 'C:/tools/codex.cmd', keySource: 'subscription', envName: '', effectiveBaseUrl: '', effectiveModel: '' }
  const host = mockHost({ requests: { 'models.get': modelsView([]), 'targets.list': { targets: [] }, 'models.detect': { found: [] }, 'models.save': modelsView([codex]) } })
  const view = await mountPanel(host)
  // The button is on the Enhance tab, where nothing is named Test: the test button is on the model's card.
  await addDetected('codex', 'C:/tools/codex.cmd')
  const said = 'Added {name}. Use Test in the Models tab to check it is signed in.'
  assert.deepEqual(read(notice), { tone: 'success', text: said.replace('{name}', 'Codex CLI (ChatGPT subscription)') })
  for (const [lang, dict] of Object.entries(dictionaries)) {
    const words = dict as Record<string, string>
    assert.ok((words[said] ?? '').includes(words[SECTION_LABELS.models] ?? '?'), `${lang}: "${words[said]}" does not name the tab "${words[SECTION_LABELS.models]}"`)
  }
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('changing the context level reads the list again, so it stays what the next run sends', async () => {
  const item = (id: string, kind: string, chars: number) => ({ id, kind, label: id, chars })
  const byLevel: Record<string, ReturnType<typeof item>[]> = {
    off: [],
    basic: [item('workspace', 'workspace', 30)],
    max: [item('workspace', 'workspace', 30), item('tree', 'tree', 800), item('git:diff', 'git', 2000)]
  }
  const asked: string[] = []
  const waiting: (() => void)[] = []
  let slow = false
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      'context.preview': async (input) => {
        const level = input.level ?? ''
        asked.push(level)
        if (slow) await new Promise<void>((resolve) => waiting.push(resolve))
        return { context: byLevel[level] ?? [], notes: [], chars: 0 }
      }
    }
  })
  const view = await mountPanel(host)
  const shown = () => read(contextShown).map((entry) => entry.id)
  put(draft, 'fix the login page')
  await pickLevel('max')
  assert.deepEqual(shown(), ['workspace', 'tree', 'git:diff'])
  // "Off: prompt only" sends nothing: the ten items of the level before must not stand there ticked.
  await pickLevel('off')
  assert.deepEqual(shown(), [], 'the list of the level before still stands as what will be sent')
  // The other way: what the higher level adds is listed before its first send, so it can be unticked.
  await pickLevel('max')
  assert.deepEqual(shown(), ['workspace', 'tree', 'git:diff'])
  // A level picked while the list is being read: the list that stays is the one of the level shown.
  slow = true
  const first = pickLevel('off')
  const second = pickLevel('basic')
  for (let i = 0; i < 100 && waiting.length === 0; i++) await new Promise((resolve) => setTimeout(resolve, 5))
  slow = false
  for (const release of waiting.splice(0)) release()
  await Promise.all([first, second])
  await view.settled()
  assert.equal(asked.at(-1), 'basic')
  assert.deepEqual(shown(), ['workspace'])
  assert.equal(read(busy), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('"Copy what will be sent" asks the Preview for the text a run sends, with what is unticked and the attached files, copies that text and lists what it copied', async () => {
  const TEXT = '<project_context>\n<item kind="workspace" label="Workspace">\nshop (branch main)\n</item>\n</project_context>'
  const asked: Record<string, unknown>[] = []
  const copied: string[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [] },
      'context.preview': async (input) => {
        asked.push({ ...input })
        return { context: [{ id: 'workspace', kind: 'workspace', label: 'Workspace', chars: 18 }], notes: [], chars: 18, ...(input.text ? { text: TEXT } : {}) }
      },
      'prompt.copy': (input) => {
        copied.push(input.text)
        return { copied: true }
      }
    }
  })
  const view = await mountPanel(host)
  put(draft, 'fix the login page')
  put(excluded, ['tree'])
  put(files, [{ path: 'C:/attachments/att-1/console.log', name: 'console.log', bytes: 40, type: 'text/plain', chars: 40 }])
  await copyContext()
  const last = asked.at(-1) ?? {}
  assert.deepEqual([last.prompt, last.exclude, last.files, last.text], ['fix the login page', ['tree'], ['C:/attachments/att-1/console.log'], true])
  // The worker's text, as it is: nothing of it is put together in the panel.
  assert.deepEqual(copied, [TEXT])
  assert.deepEqual(read(notice), { tone: 'success', text: 'Copied to clipboard.' })
  // The list shows what was copied.
  assert.deepEqual(read(contextShown).map((entry) => entry.id), ['workspace'])
  assert.equal(read(busy), null)
  // The list's own refresh asks for no text.
  await previewContext()
  assert.equal(asked.at(-1)?.text, undefined)
  assert.equal(copied.length, 1)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

/** A panel whose runs are recorded, and a way to attach files whose uploads end when the test says so. */
async function attaching() {
  const runs: { prompt: string; files?: string[] }[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'prompt.enhance': (input) => {
        runs.push({ prompt: input.prompt, files: input.files })
        return { enhanced: `Better: ${input.prompt}`, model: 'gpt-4.1-mini', profileName: 'OpenAI', ms: 5, attempts: [], context: [], notes: [] }
      }
    }
  })
  const view = await mountPanel(host)
  const slow = (...names: string[]) => {
    const ends = names.map(() => ({ finish: () => undefined as void, fail: (_why: string) => undefined as void }))
    const items = names.map((name, index) => ({
      name,
      upload: () =>
        new Promise<AttachedFile>((resolve, reject) => {
          ends[index].finish = () => resolve({ path: `/tmp/attachments/${name}`, name, bytes: 10, type: 'image/png' })
          ends[index].fail = (why) => reject(new Error(why))
        })
    }))
    return { ends, done: attach(items) }
  }
  const pause = () => new Promise((resolve) => setTimeout(resolve, 10))
  return { view, runs, slow, pause }
}

test('a run asked for while a file is being attached waits for it, says so, and goes with the file', async () => {
  const { view, runs, slow, pause } = await attaching()
  // Two files of one paste go up one after the other: the run waits for both.
  const { ends, done } = slow('shot.png', 'second.png')
  assert.deepEqual(read(uploads).map((entry) => entry.name), ['shot.png', 'second.png'])
  put(draft, 'fix the header as in the picture')
  const running = enhanceNow()
  assert.ok(read(runWaits), 'nothing says the run waits')
  assert.equal(read(busy), 'enhance', 'Cancel is not there while it waits')
  // No run has begun: no card with steps.
  assert.equal(read(run), null)
  ends[0].finish()
  await pause()
  assert.deepEqual(runs, [], 'the run started without a file whose chip still spins')
  ends[1].finish()
  await Promise.all([done, running])
  assert.deepEqual(runs, [{ prompt: 'fix the header as in the picture', files: ['/tmp/attachments/shot.png', '/tmp/attachments/second.png'] }])
  assert.deepEqual([read(runWaits), read(uploads), read(busy)], [null, [], null])
  assert.equal(read(result), 'Better: fix the header as in the picture')
  assert.deepEqual(view.errors, [])
  put(files, [])
  await view.unmount()
})

test('a file that cannot be attached stops the run that waited for it, and the notice says why', async () => {
  const { view, runs, slow } = await attaching()
  const { ends, done } = slow('shot.png')
  put(draft, 'fix the header as in the picture')
  const running = enhanceNow()
  ends[0].fail('The disk is full.')
  await Promise.all([done, running])
  assert.deepEqual(runs, [], 'the run started without the file')
  assert.deepEqual(read(notice), { tone: 'danger', text: 'Not enhanced: shot.png could not be attached. The disk is full.' })
  assert.deepEqual([read(runWaits), read(busy), read(draft)], [null, null, 'fix the header as in the picture'])
  // With no run waiting, only the file is spoken of.
  const later = slow('other.png')
  later.ends[0].fail('The disk is full.')
  await later.done
  assert.equal(read(notice)?.text, 'The disk is full.')
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('a second press, or Cancel, while the run waits for a file takes it back: the file is attached and nothing runs', async () => {
  const { view, runs, slow } = await attaching()
  put(draft, 'fix the header as in the picture')
  for (const stop of [enhanceNow, enhanceOrSend, cancel]) {
    const { ends, done } = slow('shot.png')
    const running = enhanceNow()
    await stop()
    assert.equal(read(runWaits), null, 'the run still waits')
    await running
    assert.deepEqual([read(runWaits), read(busy)], [null, null])
    ends[0].finish()
    await done
    assert.deepEqual(runs, [], 'a run that was taken back started when the file was there')
    assert.equal(read(files).length, 1)
    put(files, [])
  }
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('Enter while the context list is being read starts the run, and the list read before it neither ends the run nor replaces its list', async () => {
  const item = (id: string) => ({ id, kind: 'file', label: id, chars: 10 })
  const lists: (() => void)[] = []
  const runs: (() => void)[] = []
  const sent: string[] = []
  const host = mockHost({
    requests: {
      'models.get': modelsView([gpt]),
      'targets.list': { targets: [{ terminalId: 't1', label: 'Claude · done', agent: 'claude', title: 'Claude', state: 'done' }], workspace: 'main', project: 'Shop', workspaceId: 'w1' },
      'context.preview': () => new Promise((resolve) => lists.push(() => resolve({ context: [item('file:before.ts')], notes: [], chars: 10 }))),
      'prompt.enhance': (input) =>
        new Promise((resolve) => runs.push(() => resolve({ enhanced: `Better: ${input.prompt}`, model: 'm', profileName: 'OpenAI', ms: 5, attempts: [], context: [item('file:used.ts')], notes: [] }))),
      'prompt.send': (input) => {
        sent.push(input.text)
        return { accepted: true }
      }
    }
  })
  const view = await mountPanel(host)
  const until = async (check: () => boolean, what: string) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.ok(check(), what)
  }
  const shown = () => read(contextShown).map((entry) => entry.id)
  put(draft, 'fix the login page')
  // The list comes while the model writes: it is shown, and the run stays in charge of the composer.
  let reading = previewContext()
  await until(() => lists.length === 1, 'the list was not asked for')
  let running = enhanceNow()
  await until(() => runs.length === 1, 'Enter was ignored while the list was being read')
  lists[0]()
  await reading
  assert.deepEqual([shown(), read(busy)], [['file:before.ts'], 'enhance'])
  runs[0]()
  await running
  assert.deepEqual([shown(), read(busy)], [['file:used.ts'], null])

  // The list comes after the run: what the run used stays.
  put(draft, 'fix the signup page')
  reading = previewContext()
  await until(() => lists.length === 2, 'the list was not asked for again')
  running = enhanceNow()
  await until(() => runs.length === 2, 'Enter was ignored')
  runs[1]()
  await running
  lists[1]()
  await reading
  assert.deepEqual([shown(), read(busy)], [['file:used.ts'], null], 'a list older than the run replaced the one the run used')

  // Ctrl+Enter on a result that is there sends it, and does not write another one.
  reading = previewContext()
  await until(() => lists.length === 3, 'the list was not asked for a third time')
  await enhanceOrSend()
  assert.deepEqual([sent, runs.length], [['Better: fix the signup page'], 2])
  lists[2]()
  await reading
  assert.equal(read(busy), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
