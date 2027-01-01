// actions.ts: what the panel does (what its buttons call): requests to the worker, and the changes
// to the state (state.ts) that follow. No UI here; the web panel (web/src) and the tests call these.
import { files as orcaFiles, plugin, read, set, settings, shell, update, type JsonValue } from 'orca'
import { MAX_RULE_CHARS, MAX_RULES, MAX_SECTIONS, MAX_STRUCTURES, newId, projectScope, type RulesConfig } from '../rules.ts'
import { exportName, feedbackDue, historyMarkdown, ISSUES_URL, pickedLead, pickedProfileId, stripLeadTrigger, targetLabel, testAnswer, withTrigger, type QuickMode } from './view.ts'
import { type HistoryEntry } from '../history.ts'
import { attachmentItemId } from '../image-limits.ts'
import { type Message } from '../messages.ts'
import { DEFAULT_MAX_TOKENS, isContextLevel, presetById, type ContextItemView, type ProfileView } from '../presets.ts'
import { isStyle } from '../prompts.ts'
import { t, uiLanguageSetting } from '../i18n.ts'
import { NEEDS_CONSENT, parseOtherAgentsLimits, parsePrivacy } from '../privacy.ts'
import { stepPercent, totalPercent, type Step } from '../progress.ts'
import { needsPerson, PANEL_REQUEST_LIMIT_MS, type ProfileInput } from '../protocol.ts'
import { pathInWorkspaceId, pathKey } from '../workspaces.ts'
import { capabilities, capabilitiesKnown, capabilitiesOpen, pickedTrigger, consents, feedbackAsk, feedbackOff, feedbackShown, files, ruleDraft, ruleEdit, ruleScope, structureDraft, type Form, terminalWorkspaces, workspaceChoices, tick, workspaceKey, projectName, parked, MAX_PARKED, type Slot, rulesState, structureChoice, workspaceName, tab, draft, result, style, level, modelChoice, outputChoice, excluded, target, historyRaw, confirmClearHistory, form, detected, catalogs, catalogLoading, customModel, type Run, run, dataSummary, privacy, confirmWipe, busy, notice, lastRun, contextShown, contextNotes, KEPT, mayKeep, put, forgetSaved, targets, chats, chatOnly, models, defaults, effectiveStyle, effectiveLevel, effectiveEnter, say, message, errorMessage, historyOpen, hookLast, resultFor, sendAfterEnhance, filteredHistory, personalSkillsEnabled, toolkits, composerTerminals, modelsBusy, confirmDelete, sendNote, runWaits, uploads, uploadsTo, type AttachedFile, type Home, type Notice, type NoticeAction, type Target, type Upload } from './state.ts'

let inFlight: AbortController | null = null
/** The enhance-and-send in flight (enhanceAndSend), so that Cancel and a closing panel stop its send too. */
let oneStep: { cancelled: boolean } | null = null
/**
 * The prompts the one-step send typed into agents, each by its terminal. Nobody had read them, so
 * Ctrl+Enter does not type the same one there a second time unasked (enhanceOrSend), also once the
 * person went to another project and came back. A new run forgets those of its project; an edited
 * request or result is another text, and another terminal never had it.
 */
const wentUnread = new Map<string, Enhanced>()
/** Whether the one-step send typed what the composer holds, for this request, into this terminal. */
function wentTo(terminalId: string | null): boolean {
  const went = wentUnread.get(terminalId ?? '')
  return went !== undefined && went.prompt === read(draft).trim() && went.enhanced === read(result)
}
/** The project of the run in flight; filled in if the panel learns its key only after the run started. */
let runOrigin: Home | null = null
/** The projects something was asked for in and is not answered yet (a run, a read of the context list, attached files), or has an Undo in. */
const homes = new Set<Home>()
/** Projects Orca has removed: an answer for one of them is dropped, never shown elsewhere. */
const removedWorkspaces = new Set<string>()
/** The key each project was shown under, by its folder (see workspaceRemoved). */
const keyByFolder = new Map<string, string>()

// ---------------------------------------------------------------- projects

/**
 * The project in view, held for what is asked for in it now: whatever comes back is put where this
 * says (`isHere`), not where the person has gone meanwhile. Given back with `homes.delete`.
 */
function homeHere(): Home {
  const home = { key: read(workspaceKey), name: projectTitle() }
  homes.add(home)
  return home
}
const isHere = (home: Home) => home.key === read(workspaceKey)
/** A project's composer is known by another key from now on. */
function moveHomes(from: string | null, to: string): void {
  for (const home of homes) if (home.key === from) home.key = to
}

/** What the focused project is called in the panel's messages: its own name, else the workspace's. */
const projectTitle = () => read(projectName) ?? read(workspaceName)

/** The composer as it is now, to park under its project. */
function snapshot(): Slot {
  return {
    name: projectTitle(),
    draft: read(draft),
    result: read(result),
    lastRun: read(lastRun),
    contextShown: read(contextShown),
    contextNotes: read(contextNotes),
    excluded: read(excluded),
    files: read(files),
    at: Date.now()
  }
}

const isEmpty = (slot: Slot) => !slot.draft.trim() && !slot.result.trim() && slot.contextShown.length === 0 && (slot.files ?? []).length === 0

/** Keeps a project's composer, newest first, at most MAX_PARKED projects. */
function park(key: string, slot: Slot): void {
  const next = { ...read(parked) }
  delete next[key]
  if (!isEmpty(slot)) next[key] = slot
  const keys = Object.keys(next).sort((a, b) => next[b].at - next[a].at)
  for (const old of keys.slice(MAX_PARKED)) delete next[old]
  put(parked, next)
}

/**
 * The key a project's composer is parked under. A project Orca cannot tell apart has only its
 * workspace's name for a key, and others share it: the terminals it was listed with go into the key
 * (a terminal is in one project only), so two such projects never share a parked composer.
 */
const parkKey = (key: string, terminalIds: string[]) => (key.startsWith('name:') && terminalIds.length > 0 ? [key, ...terminalIds].join('\n') : key)

/** The key of what is parked for the project now listed with these terminals; null when nothing parked can be told to be its own. */
function parkedKey(key: string, terminalIds: string[]): string | null {
  const named = key.startsWith('name:')
  if (terminalIds.length === 0 || (!named && read(parked)[key])) return key
  // A project Orca can tell now may have been left while it could not: it was parked under its name then.
  const own = (entry: string) => entry.startsWith(named ? `${key}\n` : 'name:') && entry.split('\n').slice(1).some((id) => terminalIds.includes(id))
  // Also a composer with nothing in it but what is still on its way to it (an attached file).
  return [...Object.keys(read(parked)), ...[...homes].map((home) => home.key ?? '')].find(own) ?? (named ? null : key)
}

/**
 * The focused project changed: what the composer holds goes back to the project it was written in, and
 * the new project's own draft and result (or an empty composer) come in. A prompt is never shown, and
 * so never sent, in a project other than its own. `terminalIds`: the terminals listed for it now.
 */
function switchWorkspace(key: string, name: string | null, terminalIds: string[] = []): void {
  const old = read(workspaceKey)
  const seen = read(composerTerminals)
  const sameTerminals = terminalIds.some((id) => seen.includes(id))
  // Projects Orca cannot tell apart share one key. With terminals listed and none of them among
  // those this composer was listed with, it is another project of the same name.
  const another = old === key && key.startsWith('name:') && seen.length > 0 && terminalIds.length > 0 && !sameTerminals
  if (old === key && !another) {
    set(workspaceName, name)
    // An empty list says nothing: the project may have closed its last terminal.
    if (terminalIds.length > 0) set(composerTerminals, terminalIds)
    return
  }
  if (old === null) {
    // First answer since the panel opened: the composer already belongs to this project.
    put(workspaceKey, key)
    set(workspaceName, name)
    set(composerTerminals, terminalIds)
    moveHomes(null, key)
    return
  }
  // Orca could not tell which workspace this was (several share its name and branch), so the panel
  // knew the project by its name; now Orca knows. It is still the project the composer belongs to
  // when it has the terminals that were shown (a terminal is in one workspace only): what the
  // person wrote stays where it is, and a run in flight answers here. Parking it under the name
  // would lose it, since this project is never known by its name again.
  const running = (runOrigin !== null && runOrigin.key === old) || uploadsTo(old).length > 0
  if (sameTerminals && name !== null && old === `name:${name}` && !key.startsWith('name:') && (running || !isEmpty(snapshot()))) {
    put(workspaceKey, key)
    set(workspaceName, name)
    set(composerTerminals, terminalIds)
    moveHomes(old, key)
    return
  }
  const away = parkKey(old, seen)
  park(away, snapshot())
  // A run still going answers to the composer that was just put away, under the key it has there.
  moveHomes(old, away)
  const from = parkedKey(key, terminalIds)
  const incoming = from === null ? undefined : read(parked)[from]
  // Back in the project a run was started in: it answers in the composer again.
  if (from !== null) moveHomes(from, key)
  put(draft, incoming?.draft ?? '')
  put(result, incoming?.result ?? '')
  put(lastRun, incoming?.lastRun ?? null)
  put(contextShown, incoming?.contextShown ?? [])
  put(contextNotes, incoming?.contextNotes ?? [])
  put(excluded, incoming?.excluded ?? [])
  put(files, incoming?.files ?? [])
  if (incoming && from !== null) park(from, { ...incoming, draft: '', result: '', contextShown: [], files: [] })
  // Which request the result on screen was made from is known for the composer that was just
  // put away, not for this one: Ctrl+Enter enhances here until a run says otherwise.
  set(resultFor, null)
  opened = null
  put(workspaceKey, key)
  set(workspaceName, name)
  set(composerTerminals, terminalIds)
  set(capabilities, [])
  set(capabilitiesKnown, false)
  set(toolkits, [])
  set(notice, null)
}

/** Remembers the workspace of these terminals (newest 300). */
export function learnTerminals(terminalIds: string[], workspaceId: string): void {
  const known = read(terminalWorkspaces)
  if (terminalIds.every((id) => known[id] === workspaceId)) return
  const next = { ...known }
  for (const id of terminalIds) {
    delete next[id]
    next[id] = workspaceId
  }
  const ids = Object.keys(next)
  for (const id of ids.slice(0, Math.max(0, ids.length - 300))) delete next[id]
  set(terminalWorkspaces, next)
}

/** The person says which folder the focused workspace is: its terminals are remembered as being there. */
export async function pickWorkspace(workspaceId: string): Promise<void> {
  learnTerminals(read(targets).map((item) => item.terminalId), workspaceId)
  set(workspaceChoices, [])
  await refreshTargets()
}

/** Orca's id of the workspace the composer belongs to, or of the project with this key, when it is known (not just its name). */
export function knownWorkspaceId(key = read(workspaceKey)): Record<string, string> {
  return key && !key.startsWith('name:') ? { workspaceId: key } : {}
}

/**
 * Orca removed a project: forget what was parked for it. The event names it by another id than the
 * one the panel knows it by (workspaces.ts), so the project is also looked up by its folder.
 */
export function workspaceRemoved(workspaceId: string, path?: string): void {
  const folder = path ?? pathInWorkspaceId(workspaceId)
  const shownAs = folder ? keyByFolder.get(pathKey(folder)) : undefined
  let next = read(parked)
  for (const key of new Set([workspaceId, ...(shownAs ? [shownAs] : [])])) {
    removedWorkspaces.add(key)
    if (next[key]) {
      next = { ...next }
      delete next[key]
    }
  }
  if (next !== read(parked)) put(parked, next)
}

// ---------------------------------------------------------------- data

export async function refreshDefaults(): Promise<void> {
  const all = await settings.get().catch(() => ({}) as Record<string, JsonValue>)
  set(defaults, {
    style: typeof all.defaultStyle === 'string' && isStyle(all.defaultStyle) ? all.defaultStyle : 'balanced',
    level: typeof all.contextLevel === 'string' && isContextLevel(all.contextLevel) ? all.contextLevel : 'standard',
    pressEnter: all.sendPressEnter === true,
    fallbackEnabled: all.fallbackEnabled !== false,
    fallbackOn: all.fallbackOn === 'transient' ? 'transient' : 'any',
    outputLanguage: typeof all.outputLanguage === 'string' ? all.outputLanguage : 'auto',
    autoEnhanceMode: typeof all.autoEnhanceMode === 'string' ? all.autoEnhanceMode : 'off',
    notifyWhenDone: all.notifyWhenDone === true,
    otherAgents: parseOtherAgentsLimits(all)
  })
  const { allowProjectFiles: prevFiles, allowEnvKeys: prevEnvKeys } = read(privacy)
  set(uiLanguageSetting, typeof all.uiLanguage === 'string' ? all.uiLanguage : 'auto')
  const nextPrivacy = parsePrivacy(all)
  set(privacy, nextPrivacy)
  // Saving history is off: nothing typed or produced stays on disk after the panel closes.
  if (!mayKeep()) forgetSaved()
  if (prevFiles !== undefined && prevFiles !== nextPrivacy.allowProjectFiles) void refreshCapabilities()
  // Which key a model has, and what the model form says of it, goes by this switch.
  if (prevEnvKeys !== undefined && prevEnvKeys !== nextPrivacy.allowEnvKeys) void refreshModels()
}

export async function changeUiLanguage(value: string): Promise<void> {
  set(uiLanguageSetting, value)
  await settings.set('uiLanguage', value).catch(() => undefined)
}

export async function refreshModels(): Promise<void> {
  try {
    const view = await plugin.request('models.get')
    set(models, view)
    // Lists come from cache (a day) or the CLI/API; cards use them for quick model switching.
    for (const profile of view.profiles) {
      if (!read(catalogs)[profile.id]) void loadCatalog(profile.id, { preset: profile.preset, profileId: profile.id })
    }
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

export async function loadCatalog(
  key: string,
  input: { preset: string; profileId?: string; baseUrl?: string; provider?: string; command?: string; apiKey?: string },
  refresh = false
): Promise<void> {
  update(catalogLoading, (map) => ({ ...map, [key]: true }))
  try {
    const clean = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined && value !== ''))
    const catalog = await plugin.request('models.catalog', { preset: input.preset, ...clean, refresh }, { timeoutMs: 40_000 })
    update(catalogs, (map) => ({ ...map, [key]: catalog }))
  } catch (error) {
    update(catalogs, (map) => ({ ...map, [key]: { models: [], source: '', fetchedAt: Date.now(), error: message(error) } }))
  } finally {
    update(catalogLoading, (map) => ({ ...map, [key]: false }))
  }
}

/** An API address as it is compared: a slash at its end, or a space around it, is not another address. */
const sameAddress = (one: string, other: string) => one.trim().replace(/\/+$/, '') === other.trim().replace(/\/+$/, '')

/**
 * What the model form asks a model list with. The saved model's id goes along only while the form
 * still holds that model's own provider and address: the id stands for the key saved for it, and a
 * list asked for another provider picked, or another address typed, is the form's own (a key typed
 * there, or that provider's key from the environment). The worker checks the address again.
 */
export function formCatalogInput(current: Form) {
  const saved = current.id ? read(models)?.profiles.find((profile) => profile.id === current.id) : undefined
  const own = saved !== undefined && saved.preset === current.preset && sameAddress(current.baseUrl || presetById(current.preset).baseUrl, saved.effectiveBaseUrl)
  return {
    preset: current.preset,
    ...(own ? { profileId: saved.id } : {}),
    baseUrl: current.baseUrl,
    provider: current.provider,
    command: current.command ?? '',
    apiKey: current.apiKey
  }
}

/** A row with neither an agent's kind nor a state: a terminal with no agent in it (a shell, a dev server). */
const runsNoAgent = (item: Target) => !item.agent && !item.state

/** The terminal with no agent in it that the person chose in the menu (pickTarget), or null: see refreshTargets. */
let pickedShell: string | null = null

/**
 * The person chooses a terminal in the "Send to" menu. A terminal that runs no agent is remembered
 * as their choice: beside an agent in Orca's chat view it is never picked by itself (refreshTargets).
 */
export function pickTarget(terminalId: string): void {
  const item = read(targets).find((entry) => entry.terminalId === terminalId)
  pickedShell = item && runsNoAgent(item) ? terminalId : null
  set(target, terminalId)
}

/** The lists of terminals asked for so far, and the newest of them that was answered. */
let listsAsked = 0
let listAnswered = 0
/** The list asked for last: what it says counts (newestTargets). */
let newestList: Promise<boolean> = Promise.resolve(true)

/**
 * Reads the terminals of the project in focus. Two lists asked for in a row (Orca's events come close
 * together) can be answered in the other order: an answer older than the one shown is dropped, or
 * the panel would go back to a project the person has left. False: Orca did not answer.
 */
export function refreshTargets(): Promise<boolean> {
  newestList = readTargets((listsAsked += 1))
  return newestList
}

/** Waits until the list asked for last is in, also one asked for while this waits. False: Orca did not answer that one. */
async function newestTargets(): Promise<boolean> {
  let known = true
  for (let list: Promise<boolean> | null = null; list !== newestList; ) {
    list = newestList
    known = await list
  }
  return known
}

async function readTargets(asked: number): Promise<boolean> {
  const overtaken = () => {
    if (asked < listAnswered) return true
    listAnswered = asked
    return false
  }
  try {
    const { targets: list, chats: chatList, workspace, project, workspaceId, workspacePath, choices } = await plugin.request('targets.list', { known: read(terminalWorkspaces) })
    if (overtaken()) return true
    set(workspaceChoices, choices ?? [])
    // Once known, the workspace of these terminals stays known (the next lookup needs no guess).
    if (workspaceId) learnTerminals(list.map((item) => item.terminalId), workspaceId)
    if (workspaceId && workspacePath) keyByFolder.set(pathKey(workspacePath), workspaceId)
    // A project that is open again is not a removed one (a folder added back keeps its id).
    if (workspaceId) removedWorkspaces.delete(workspaceId)
    // Before the terminals: the composer must follow the project first, so that a target of the new
    // project is never shown next to a prompt of the old one.
    switchWorkspace(workspaceId ?? (workspace ? `name:${workspace}` : ''), workspace ?? null, list.map((item) => item.terminalId))
    // After the switch: what was parked just now carries the name of the project it was written in.
    set(projectName, project ?? null)
    set(targets, list)
    set(chats, chatList ?? [])
    // Beside an agent in Orca's chat view the prompt is most likely for that agent, and a terminal
    // that runs no agent would run the prompt's first line as a command. So such a terminal is the
    // place Send types into only when the person chose it (pickTarget); picked by itself earlier,
    // or not at all, it leaves nothing picked and Copy comes first (state.ts: chatOnly).
    const besideChat = (chatList ?? []).length > 0
    const current = list.find((item) => item.terminalId === read(target))
    if (!current || (besideChat && runsNoAgent(current) && pickedShell !== current.terminalId)) {
      // Back where a prompt went out by itself, the agent that has it: another one would get it unasked.
      const had = list.find((item) => !runsNoAgent(item) && wentTo(item.terminalId))
      const first = had ?? list.find((item) => item.agent) ?? (besideChat ? list.find((item) => !runsNoAgent(item)) : list[0])
      set(target, first?.terminalId ?? null)
      pickedShell = null
    }
    void refreshCapabilities()
    return true
  } catch {
    // No answer, so it makes no other list an old one; and it says nothing about a newer one's answer.
    if (asked < listAnswered) return false
    set(targets, [])
    set(chats, [])
    return false
  }
}

/** Loads project-local (and opt-in personal) skills, slash commands and subagents. */
export async function refreshCapabilities(): Promise<void> {
  const key = read(workspaceKey)
  const answer = await plugin.request('project.capabilities', knownWorkspaceId()).catch(() => null)
  if (read(workspaceKey) !== key) return
  set(capabilities, answer?.items ?? [])
  // A request that failed says nothing about the project's list.
  set(capabilitiesKnown, answer?.known === true)
  set(toolkits, answer?.toolkits ?? [])
  if (typeof answer?.personalEnabled === 'boolean') set(personalSkillsEnabled, answer.personalEnabled)
}

/** Turns opt-in personal skills (`~/.claude`, `~/.agents`, `~/.codex`, `~/.gemini`) on or off. */
export async function setPersonalSkills(enabled: boolean): Promise<void> {
  try {
    const answer = await plugin.request('personalSkills.set', { enabled })
    set(personalSkillsEnabled, answer.enabled)
    await refreshCapabilities()
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

/**
 * Applies a one-click quick mode chip. A style chip sets the style and nothing else: the structure
 * picked under Options stays, as it does when a style is picked there. The SDD chip alone sets a
 * structure (its hint says so) and leaves the style; pressed again it gives the structure back to
 * the style ("By style"), since no other chip takes it off.
 */
export function pickQuickMode(mode: QuickMode): void {
  if (mode.structureId) set(structureChoice, read(structureChoice) === mode.structureId ? '' : mode.structureId)
  else if (mode.style) set(style, mode.style)
}

/**
 * Inserts or replaces a leading `/command`, `$skill` or `@agent` trigger in the composer: the pick
 * of the "/" menu, the Skills list and the Rules tab. The pick is remembered (`pickedTrigger`), so
 * a starter the project does not list is kept in front like a command of its own.
 */
export function applyCapability(trigger: string): void {
  put(draft, withTrigger(read(draft), trigger))
  set(pickedTrigger, trigger)
  set(capabilitiesOpen, false)
}

/** Removes the active leading command/skill trigger while keeping the prompt text intact. */
export function clearCapability(): void {
  put(draft, stripLeadTrigger(read(draft)))
  set(pickedTrigger, null)
}

/** Switches to the Enhance tab and applies a capability trigger (called from the Rules tab inventory). */
export function useCapability(trigger: string): void {
  set(tab, 'enhance')
  applyCapability(trigger)
}

/** How many lists were shown: one asked for before the last of them is old (previewContext). */
let listsShown = 0

export function showContext(items: ContextItemView[], notes: (Message | string)[]): void {
  listsShown += 1
  put(contextShown, withUnticked(items, { excluded: read(excluded), contextShown: read(contextShown) }))
  put(contextNotes, notes)
}

/** A list just read, and the unticked rows it no longer holds: they stay, or nothing could tick them again. */
function withUnticked(items: ContextItemView[], before: Pick<Slot, 'excluded' | 'contextShown'>): ContextItemView[] {
  const ex = new Set(before.excluded)
  return [...items, ...before.contextShown.filter((item) => ex.has(item.id) && !items.some((i) => i.id === item.id))]
}

// ---------------------------------------------------------------- actions

/**
 * The read of the context list that has the composer (busy: preview), or null. A run or a send may
 * start over it (takeComposer): it then goes on by itself, and no longer says when the composer is free.
 */
let reading: object | null = null

/** Whether the composer is taken by a run or a send. A context list being read stands in nobody's way. */
const inUse = () => read(busy) !== null && read(busy) !== 'preview'

/** Takes the composer for a run or a send; false while another one has it. */
function takeComposer(use: 'enhance' | 'send'): boolean {
  if (inUse()) return false
  reading = null
  set(busy, use)
  return true
}

export async function enhanceNow(): Promise<void> {
  if (takeBack()) return
  await runEnhance()
}

// ---- attached files

/** Aborted when everything is deleted: a file on its way is not written to the disk after that. */
let uploadsStop = new AbortController()
/** The run that waits for files on their way to its prompt (filesReady), and how it is told to start or not to. */
let waitingRun: { home: Home; tell: (start: boolean) => void } | null = null

/**
 * Attaches files to the prompt in view. `upload` brings one to the worker (web/src/attach.ts), one
 * after the other. Each belongs to the project it was attached in: the person may be in another one
 * by the time it is there.
 */
export async function attach(list: readonly { name: string; upload: (signal: AbortSignal) => Promise<AttachedFile> }[]): Promise<void> {
  const { signal } = uploadsStop
  const home = homeHere()
  const coming = list.map(({ name, upload }) => ({ id: newId('upload'), name, upload }))
  set(uploads, [...read(uploads), ...coming.map(({ id, name }) => ({ id, name, home }))])
  for (const { id, name, upload } of coming) {
    if (signal.aborted) break
    const file = await upload(signal).catch((error: unknown) => ({ error }))
    if (signal.aborted) break
    const undo = read(uploads).find((entry) => entry.id === id)?.undo
    if (!('error' in file)) keepFile(home, undo, file)
    set(uploads, read(uploads).filter((entry) => entry.id !== id))
    const run = undo === undefined && waitingRun?.home.key === home.key ? waitingRun : null
    if ('error' in file) {
      const why = message(file.error)
      set(notice, { tone: 'danger', text: run ? t('Not enhanced: {name} could not be attached. {error}', { name, error: why }) : why })
      run?.tell(false)
    } else if (run && uploadsTo(home.key).length === 0) run.tell(true)
  }
  homes.delete(home)
}

/** An attached file is there: it joins the prompt it was attached to, wherever that is now. */
function keepFile(home: Home, undo: string | undefined, file: AttachedFile): void {
  if (undo !== undefined) {
    const kept = undos.find((entry) => entry.id === undo)
    if (kept) kept.back = { ...kept.back, files: [...(kept.back.files ?? []), file] }
  } else if (isHere(home)) put(files, [...read(files), file])
  else if (home.key !== null && !removedWorkspaces.has(home.key)) {
    const slot = read(parked)[home.key] ?? snapshotFor(home.name)
    park(home.key, { ...slot, files: [...(slot.files ?? []), file], at: Date.now() })
  }
}

/** Waits for the files on their way to this project's prompt. False: one of them failed, or the run was cancelled. */
function filesReady(home: Home, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const tell = (start: boolean) => {
      waitingRun = null
      set(runWaits, null)
      resolve(start)
    }
    waitingRun = { home, tell }
    set(runWaits, home)
    signal.addEventListener('abort', () => (waitingRun?.tell === tell ? tell(false) : undefined), { once: true })
  })
}

/** A second press while the run asked for here waits for its files: it is taken back. */
function takeBack(): boolean {
  if (!waitingRun || !isHere(waitingRun.home)) return false
  cancel()
  return true
}

// ---- the run

/** What a run left in this composer: the request it was made from, and the prompt it wrote. */
type Enhanced = { prompt: string; enhanced: string }

/**
 * One enhance run. Answers with what it put into the composer on screen, or null when nothing is
 * there to act on: it failed or was cancelled, or its project is no longer the one in focus. Asked
 * for while a file of the prompt is on its way, it begins once the file is there, and only while
 * that project is still the one in focus: the worker writes for the project in focus.
 */
async function runEnhance(sendTo?: string): Promise<Enhanced | null> {
  const prompt = read(draft).trim()
  // One run at a time: not while the composer is in use, and never beside a run still in flight.
  if (!prompt || inFlight || !takeComposer('enhance')) return null
  let shown: Enhanced | null = null
  const controller = new AbortController()
  inFlight = controller
  const origin = homeHere()
  runOrigin = origin
  const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
  try {
    // The picked model while it is still switched on; one switched off since shows as Auto, and is Auto.
    const choice = pickedProfileId()
    // As they are at the press; what is held back is read when the run begins (below).
    const asked = {
      prompt,
      runId,
      // Orca ends a request after 120 s; a slower run goes on in the worker and is asked about again.
      resumable: true,
      style: read(effectiveStyle),
      ...(read(structureChoice) ? { structureId: read(structureChoice) } : {}),
      // The command picked in the panel, while the prompt still begins with it (view.ts: pickedLead).
      ...(pickedLead(prompt) ? { picked: pickedLead(prompt) as string } : {}),
      terminalId: read(target),
      profileId: choice,
      ...(choice && read(modelChoice) ? { model: read(modelChoice) } : {}),
      // Leave the key out (not undefined): request inputs must be plain JSON.
      ...(read(outputChoice) === 'default' ? {} : { language: read(outputChoice) })
    }
    // Orca removed the project while its file was on its way: there is nothing left to write for.
    const removed = () => origin.key !== null && removedWorkspaces.has(origin.key)
    let known = true
    if (uploadsTo(origin.key).length > 0) {
      if (!(await filesReady(origin, controller.signal)) || removed()) return null
      // The press was a while ago: Orca is asked again which project is in focus.
      await refreshTargets()
      known = await newestTargets()
      if (controller.signal.aborted) return null
    }
    if (removed()) return null
    if (!isHere(origin) || !known) {
      const text = isHere(origin)
        ? t('Not enhanced: Orca could not tell which project this is. Press Enter to try again.')
        : t('Not enhanced: another project was in focus when the attached files were ready. The prompt and its files are kept for {name}: go back to that project and press Enter.', { name: origin.name ?? '?' })
      set(notice, { tone: 'warning', text })
      return null
    }
    beginRun(runId, origin, sendTo)
    set(notice, null)
    set(sendNote, null)
    for (const item of read(targets)) wentUnread.delete(item.terminalId)
    set(feedbackShown, false)
    const attached = read(files)
    // Also what was unticked, and the level picked, while the run waited for its files.
    const held = { level: read(effectiveLevel), exclude: read(excluded) }
    const input = { ...asked, ...held, ...(attached.length > 0 ? { files: attached.map((file) => file.path) } : {}), ...knownWorkspaceId(origin.key) }
    const waiting = { timeoutMs: PANEL_REQUEST_LIMIT_MS, signal: controller.signal }
    let answer = await plugin.request('prompt.enhance', input, waiting)
    // Still going when the request had to answer: wait for it again, until it is done or cancelled.
    while (answer.pending) answer = await plugin.request('prompt.enhance', { prompt, runId, resume: true }, waiting)
    // Cancelled as the answer came in: it is not shown or saved either.
    if (controller.signal.aborted) throw new Error('cancelled')
    const ran = { model: answer.model, profileName: answer.profileName, ms: answer.ms, attempts: answer.attempts, notes: answer.notes }
    if (isHere(origin)) {
      put(result, answer.enhanced)
      // While the composer still holds this request, Ctrl+Enter sends the result (enhanceOrSend).
      set(resultFor, prompt)
      put(lastRun, ran)
      showContext(answer.context, answer.notes)
      askForFeedback()
      shown = { prompt, enhanced: answer.enhanced }
    } else if (origin.key !== null && !removedWorkspaces.has(origin.key)) {
      // The person moved to another project meanwhile: the prompt waits in its own project.
      const slot = read(parked)[origin.key] ?? snapshotFor(origin.name)
      park(origin.key, { ...slot, result: answer.enhanced, lastRun: ran, contextShown: withUnticked(answer.context, slot), contextNotes: answer.notes, at: Date.now() })
      set(notice, { tone: 'neutral', text: t('The enhanced prompt is kept for {name}: go back to that project to send it.', { name: origin.name ?? '?' }) })
    } else {
      // Its project is gone (or unknown): showing it here could send it to the wrong agent.
      set(notice, { tone: 'warning', text: t('The project this prompt was written for is closed, so its enhanced prompt was dropped.') })
    }
    finishRun(runId, 'done')
  } catch (error) {
    if (controller.signal.aborted) finishRun(runId, 'cancelled')
    else finishRun(runId, 'error', message(error))
  } finally {
    if (inFlight === controller) inFlight = null
    if (runOrigin === origin) runOrigin = null
    homes.delete(origin)
    set(busy, null)
  }
  return shown
}

/** An empty composer of a project that has nothing parked. */
function snapshotFor(name: string | null): Slot {
  return { name, draft: '', result: '', lastRun: null, contextShown: [], contextNotes: [], excluded: [], at: Date.now() }
}

/** Starts a fresh run; progress from an older run is ignored by its id. Exported for tests. */
export function beginRun(runId: string, workspace?: { key: string | null; name: string | null }, sendTo?: string): string {
  const now = Date.now()
  // The card's clock only moves while a run goes: start it with the run, or the time since the last
  // run would show as a negative duration until the first tick.
  set(tick, now)
  set(run, { runId, startedAt: now, steps: [], status: 'running', ...(workspace ? { workspace } : {}), ...(sendTo ? { sendTo } : {}) })
  startTicking()
  return runId
}

let ticker: ReturnType<typeof setInterval> | null = null
/** Moves the run card's clock while a run goes, so time-estimated shares grow; stops on its own. */
function startTicking(): void {
  if (ticker) return
  ticker = setInterval(() => {
    if (read(run)?.status !== 'running') stopTicking()
    else set(tick, Date.now())
  }, 500)
}
export function stopTicking(): void {
  if (ticker) clearInterval(ticker)
  ticker = null
}

/** Takes a worker snapshot when it belongs to the running run. Exported for tests. */
export function applyProgress(snapshot: { runId: string; startedAt: number; steps: { key: string; status: Step['status']; detail?: string; fraction?: number; startedAt?: number }[] }): void {
  const current = read(run)
  if (current && current.runId === snapshot.runId && current.status === 'running') {
    set(run, { ...current, startedAt: snapshot.startedAt, steps: snapshot.steps.map((entry) => ({ ...entry, key: entry.key as Step['key'] })) })
  }
}

/** What a step still running becomes when the run ends this way. */
export const OPEN_STEP_ENDS: Record<Run['status'], Step['status']> = { running: 'running', done: 'done', error: 'failed', cancelled: 'skipped' }

/** Ends a run: a step still running is done, failed or (when cancelled) skipped. */
export function finishRun(runId: string, status: Run['status'], error?: string): void {
  const current = read(run)
  if (!current || current.runId !== runId || current.status !== 'running') return
  const now = Date.now()
  // A step still running keeps the share it had reached (its estimate included), so the card shows
  // where the run stopped; the bar keeps the run's share at that moment and never jumps to 100.
  const steps: Step[] = current.steps.map((entry) => {
    if (entry.status !== 'running') return entry
    const reached = (stepPercent(entry, now) ?? 0) / 100
    return { ...entry, status: OPEN_STEP_ENDS[status], ...(status === 'done' ? {} : { fraction: reached }) }
  })
  const endPercent = status === 'done' ? 100 : totalPercent(current.steps, now)
  set(run, { ...current, steps, status, finishedAt: now, endPercent, ...(error ? { error } : {}) })
  set(tick, now)
  stopTicking()
}

export function removeFile(path: string): void {
  put(files, read(files).filter((file) => file.path !== path))
  // Its text leaves the context list with it, ticked or not.
  const id = attachmentItemId(path)
  put(contextShown, read(contextShown).filter((item) => item.id !== id))
  put(excluded, read(excluded).filter((entry) => entry !== id))
}

/**
 * Asks for the context of the project in view, at the level shown. `inView`: both are still the same
 * once it is there. `newest`: no other list was shown meanwhile, that of a run for example.
 */
async function askContext(more: { files?: string[]; text?: true } = {}) {
  const home = homeHere()
  const asked = read(effectiveLevel)
  const before = listsShown
  const request = plugin.request(
    'context.preview',
    { prompt: read(draft), level: asked, terminalId: read(target), exclude: read(excluded), ...more, ...knownWorkspaceId() },
    { timeoutMs: 60_000 }
  )
  const answer = await request.catch((error: unknown) => ({ error }))
  homes.delete(home)
  return { answer, inView: isHere(home) && asked === read(effectiveLevel), newest: before === listsShown }
}

/** `keep`: a notice that stays when the list is there (copyContext). */
export async function previewContext(keep: Notice = null): Promise<void> {
  // Not under a run or a send: ending would clear the flag that says the composer is in use.
  if (read(busy)) return
  const mine = {}
  reading = mine
  set(busy, 'preview')
  // Read once more when the project or the level changed while it was being read: the list is for what
  // is shown. Not once a run or a send has the composer: a run brings its own list.
  for (let done = false; !done && reading === mine; ) {
    const { answer, inView, newest } = await askContext()
    done = inView
    if (!inView) continue
    if ('error' in answer) {
      if (reading === mine) set(notice, { tone: 'danger', text: message(answer.error) })
      break
    }
    if (newest) showContext(answer.context, answer.notes)
    if (reading === mine && read(notice) !== keep) set(notice, null)
  }
  if (reading !== mine) return
  reading = null
  set(busy, null)
}

/**
 * "Copy what will be sent", beside the list's refresh: the context exactly as a run sends it to the
 * model (masked, cut to the level, only the ticked items, the attached texts in, every Privacy
 * switch kept), read by the Preview's own path and written by the worker as a run writes it, so the
 * person can read what masking left before it goes. The list then shows what was copied. Where the
 * person went to another project meanwhile, the text is still the one they asked for, and the list is
 * read again for the project in view.
 */
export async function copyContext(): Promise<void> {
  if (read(busy)) return
  const mine = {}
  reading = mine
  set(busy, 'preview')
  const { answer, inView, newest } = await askContext({ files: read(files).map((file) => file.path), text: true })
  if ('error' in answer) set(notice, { tone: 'danger', text: message(answer.error) })
  else {
    if (inView && newest) showContext(answer.context, answer.notes)
    await copy(answer.text ?? '')
  }
  if (reading !== mine) return
  reading = null
  set(busy, null)
  if (!inView) await previewContext(read(notice))
}

/**
 * The context level picked in the options. The list under it was read for the level before, and it
 * says what will be sent: it is read again for the new level. Not during a run, whose own list
 * replaces it when the run ends.
 */
export async function pickLevel(value: string): Promise<void> {
  const before = read(effectiveLevel)
  set(level, value)
  if (value !== before) await previewContext()
}

export function cancel(): void {
  // The request's signal stops the worker; enhanceNow then records the run as cancelled.
  inFlight?.abort()
  // A one-step send whose model has already answered has no request left to stop: it is told so.
  if (oneStep) oneStep.cancelled = true
}

export function toggleItem(id: string, include: boolean): void {
  const list = read(excluded)
  put(excluded, include ? list.filter((entry) => entry !== id) : [...new Set([...list, id])])
}

export async function send(text: string): Promise<void> {
  const terminalId = read(target)
  if (!text.trim()) return
  // Orca's chat view takes no text from a plugin: the prompt is copied, for the person to paste.
  // So too while a terminal that runs no agent is open beside the chat agent and was not chosen.
  if (!terminalId) return chatOnly() ? copy(text, t("Copied: paste it into Orca's chat.")) : undefined
  await sendTo(terminalId, text, false)
}

/**
 * Types the text into one terminal. An agent that is waiting for an answer from the person is not
 * typed into unasked (the worker refuses): the notice offers to type it without Enter (`force`).
 */
async function sendTo(terminalId: string, text: string, force: boolean): Promise<void> {
  if (!takeComposer('send')) return
  try {
    await typeInto(terminalId, text, force)
  } finally {
    set(busy, null)
  }
}

/**
 * The request behind sendTo, and the notice that says how it went. The caller holds `busy`.
 * Answers whether the terminal took the text.
 */
async function typeInto(terminalId: string, text: string, force: boolean): Promise<boolean> {
  const item = read(targets).find((entry) => entry.terminalId === terminalId)
  if (!item) {
    set(notice, { tone: 'warning', text: t('That terminal is no longer open.') })
    return false
  }
  const label = targetLabel(item)
  try {
    const { accepted, withoutEnter } = await plugin.request('prompt.send', { terminalId, text, enter: read(effectiveEnter), ...(force ? { force: true } : {}) })
    const done = force || withoutEnter ? t('Typed into {label}, without Enter.', { label }) : t('Sent to {label}.', { label })
    set(notice, accepted ? { tone: 'success', text: done } : { tone: 'warning', text: t('{label} did not accept the text.', { label }) })
    // The notice goes after a few seconds: the result card keeps the line (view.ts: sendLine).
    set(sendNote, { tone: accepted ? 'success' : 'warning', text: accepted ? done : t('{label} did not accept the text.', { label }), at: Date.now(), of: text })
    return accepted
  } catch (error) {
    if (!force && errorMessage(error)?.code === 'error.agent_blocked') {
      set(notice, { tone: 'warning', text: message(error), action: { label: t('Type it without Enter'), run: { kind: 'send.anyway', terminalId, text } } })
    } else set(notice, { tone: 'danger', text: message(error) })
    return false
  }
}

/**
 * Ctrl+Enter in the composer: sends the result while it is the one made from what the composer
 * still holds (the person has it in front of them), and enhances otherwise. With "Send right after
 * enhancing" on, the enhance goes on to the send by itself (enhanceAndSend). A result the one-step
 * send has already typed into the picked terminal is not typed there again by this key: the notice
 * says it went and offers "Send again" (the Send button stays a plain send).
 */
export async function enhanceOrSend(): Promise<void> {
  const output = read(result)
  const item = !inUse() && wentTo(read(target)) ? read(targets).find((entry) => entry.terminalId === read(target)) : undefined
  if (item) {
    // A held key, or a person who looked away while the one-step send went: asked, not repeated.
    set(notice, {
      tone: 'warning',
      text: t('This prompt already went to {label}.', { label: targetLabel(item) }),
      action: { label: t('Send again'), run: { kind: 'send.again', terminalId: item.terminalId, text: output } }
    })
    return
  }
  const current = output.trim() !== '' && read(resultFor) !== null && read(resultFor) === read(draft).trim()
  if (!current || !(read(target) || chatOnly()) || inUse()) return enhanceAndSend()
  return send(output)
}

/** Whether a one-step send is on: its own switch, and "Send to terminals", which it needs. */
export const sendsAfterEnhance = () => read(sendAfterEnhance) && allowed('allowTerminalSend')

/**
 * The agent states in which nothing is going on in the terminal: its turn is over and it sits at
 * its prompt. `waiting` is not one of them: it is how an agent that asks for a permission or an
 * answer is reported (`needsPerson`).
 */
const IDLE_STATES = new Set(['done'])

/**
 * Why a prompt that was just enhanced is not sent by itself, as a sentence for the person, or null
 * when every condition holds. `start` is what was fixed when the run began.
 */
function heldBack(start: { terminalId: string | null; key: string | null }, done: Enhanced): string | null {
  if (!start.terminalId && chatOnly()) return t('Orca does not let plugins type into its chat.')
  const key = read(workspaceKey)
  // Orca tells several same-named projects apart only by their terminals; while it could not (when
  // the run began, or now), this could be a terminal of another project.
  // An empty key is no project at all (the terminals were listed but Orca named no workspace).
  const unknown = (value: string | null) => !value || value.startsWith('name:')
  if (unknown(key) || unknown(start.key)) return t('Orca could not tell which project this is.')
  if (key !== start.key) return t('The project in focus changed while it ran; the prompt waits in the project it was written in.')
  // None was picked (a workspace with no terminal yet): "closed or no longer the one picked" would not be true.
  if (!start.terminalId) return t('No terminal was picked when you started.')
  const item = read(targets).find((entry) => entry.terminalId === start.terminalId)
  if (!item || read(target) !== start.terminalId) return t('The terminal picked when you started is closed or no longer the one picked.')
  // A plain terminal would run the prompt's first line as a command. Orca lists an agent with a
  // state, sometimes without saying which kind it is; a row with neither is a terminal with no agent.
  if (runsNoAgent(item)) return t('{label} is a plain terminal, not an agent.', { label: targetLabel(item) })
  // A working agent can ask for an answer at any moment, and what is typed then could be taken as it.
  const name = item.title ?? item.agent ?? item.label
  if (item.state === 'working') return t('{name} is still working.', { name })
  if (needsPerson(item.state)) return t('{name} is waiting for an answer from you.', { name })
  if (!item.state || !IDLE_STATES.has(item.state)) return t('Orca does not say whether {name} is idle.', { name })
  if (read(draft).trim() !== done.prompt || read(result) !== done.enhanced) return t('The text changed while it ran.')
  return null
}

/**
 * Enhances, then types the result into the picked terminal with no read in between. Only while
 * "Send right after enhancing" is on (Settings: off until the person has read what it does);
 * otherwise this is a plain enhance. Nothing is sent on a doubt, and the result then waits in the
 * composer like any other:
 * - the terminal is fixed when the run starts, and must still be open and still be the one picked;
 * - the project must be one Orca can tell from the others, and the one the run started in;
 * - the agent there must be idle, as Orca reports it once the run is over;
 * - the text sent is the run's own answer, and only while the composer still holds its request.
 * Enter follows the Enter switch, and the worker's own checks (the Send switch, an agent that is
 * waiting for an answer) apply as for any send.
 */
export async function enhanceAndSend(): Promise<void> {
  if (!sendsAfterEnhance()) return enhanceNow()
  // A second press while a run or a send is going (a key repeat is enough) starts nothing, and it
  // must leave `oneStep` alone: Cancel and a closing panel reach the run in flight through it. Only a
  // run that waits for its files is taken back by it.
  if (takeBack() || inUse()) return
  const start = { terminalId: read(target), key: read(workspaceKey) }
  const step = { cancelled: false }
  oneStep = step
  // The run card says where the answer goes unread (view.ts: runSendLine).
  const item = read(targets).find((entry) => entry.terminalId === start.terminalId)
  const done = await runEnhance(item ? (item.title ?? item.agent ?? item.label) : undefined)
  // The switch was turned off while the model wrote: this is a plain enhance after all.
  if (!done || !sendsAfterEnhance()) {
    if (oneStep === step) oneStep = null
    return
  }
  set(busy, 'send')
  try {
    // The states as they are now, not as they were when the run began, and by the list asked for last:
    // Orca may say meanwhile that another project is in focus.
    await refreshTargets()
    await newestTargets()
    // Cancelled, or the panel is closing, after the model had answered: nothing goes out.
    if (step.cancelled) return
    const why = heldBack(start, done)
    if (why) {
      const held = `${t('Not sent by itself.')} ${why}`
      // Where only Orca's chat runs nothing can send it: the result's row offers Copy there. With
      // no terminal picked at the start, Send may still be grey: copying is what can always be done.
      const advice = start.terminalId
        ? t('Read the prompt and send it yourself.')
        : chatOnly()
          ? t("Read the prompt, then copy it into Orca's chat.")
          : t('Read the prompt, then copy it, or send it once a terminal is picked.')
      set(notice, { tone: 'warning', text: `${held} ${advice}` })
      set(sendNote, { tone: 'warning', text: held, at: Date.now(), of: done.enhanced })
      return
    }
    if (await typeInto(start.terminalId!, done.enhanced, false)) wentUnread.set(start.terminalId!, done)
  } finally {
    if (oneStep === step) oneStep = null
    set(busy, null)
  }
}

/**
 * The switch itself. Turning it on is a confirmation: the Settings section calls this from the
 * dialog that says what it does and what can go wrong.
 */
export function setSendAfterEnhance(on: boolean): void {
  set(sendAfterEnhance, on)
}

/** Runs what a notice's button stands for (state.ts: NoticeAction). */
export async function runNoticeAction(action: NoticeAction): Promise<void> {
  // The composer is in use (a run, a send): what the button would do waits, and says so. An Undo is
  // offered again with it: what it brings back is nowhere else.
  if (action.kind !== 'history.restore' && inUse()) {
    const again = action.kind === 'composer.restore' ? { action: undoButton(action.id) } : {}
    set(notice, { tone: 'warning', text: t('Something is still running here. Try again when it has finished.'), ...again })
    return
  }
  if (action.kind === 'composer.restore') restoreComposer(action.id)
  else if (action.kind === 'send.anyway') await sendTo(action.terminalId, action.text, true)
  else if (action.kind === 'send.again') await sendTo(action.terminalId, action.text, false)
  else {
    const answer = await plugin.request('history.restore', { id: action.id }).catch(() => ({ restored: false }))
    set(notice, answer.restored ? { tone: 'success', text: t('Back in the history.') } : { tone: 'warning', text: t('It could not be brought back.') })
  }
}

/** `done`: what the notice says once it is copied. */
export async function copy(text: string, done = t('Copied to clipboard.')): Promise<void> {
  if (!text.trim()) return
  const answer = await plugin.request('prompt.copy', { text }).catch((error) => ({ copied: false, error: message(error) }))
  set(notice, answer.copied ? { tone: 'success', text: done } : { tone: 'danger', text: t('Copy failed: {error}', { error: answer.error ?? 'unknown error' }) })
}

/**
 * Offers a text in Orca's save dialog, as a Markdown file. Called at once, inside the press: Orca
 * opens the dialog only from a gesture. The person picks the place; the plugin never learns it.
 */
async function saveFile(name: string, data: string): Promise<void> {
  try {
    const { status } = await orcaFiles.saveAs({ suggestedName: name, mimeType: 'text/markdown', data })
    if (status === 'saved') set(notice, { tone: 'success', text: t('Saved as a file.') })
  } catch {
    set(notice, { tone: 'danger', text: t('The file could not be saved.') })
  }
}

/** The enhanced prompt as a file, as it reads in the box (edits included). */
export async function savePrompt(text: string): Promise<void> {
  if (!text.trim()) return
  await saveFile(exportName('prompt'), text.endsWith('\n') ? text : `${text}\n`)
}

/** The history entries the list shows (the search and the project filter apply), as one file. */
export async function exportHistory(): Promise<void> {
  const entries = read(filteredHistory)
  if (entries.length === 0) return
  await saveFile(exportName('history'), historyMarkdown(entries))
}

type Back = Partial<Slot> & { style?: string | null }
/**
 * What a notice's Undo puts back, by the id its button carries: what the composer held before a
 * history entry was opened in it, or before its result was cleared or moved up. It is for the
 * composer of its project (`home`) only: the notice stays on screen when another one comes into
 * focus. `left`: what stood there once `back` was taken out; anything else there came since
 * (restoreComposer).
 */
type Undo = { id: string; home: Home; back: Back; left: { draft?: string; result: string }; resultFor: string | null }
const MAX_UNDOS = 5
let undos: Undo[] = []
/** The history entry in the composer as it was opened, and the Undo that holds the person's own text from before it (null: there was none). */
let opened: { draft: string; result: string; undo: string | null } | null = null

function keepForUndo(back: Back, left: Undo['left']): string {
  const id = newId('undo')
  setUndos([...undos, { id, home: homeHere(), back, left, resultFor: read(resultFor) }].slice(-MAX_UNDOS))
  return id
}

function setUndos(next: Undo[]): void {
  for (const { home } of undos) if (!next.some((entry) => entry.home === home)) homes.delete(home)
  undos = next
}

const undoButton = (id: string) => ({ label: t('Undo'), run: { kind: 'composer.restore' as const, id } })

function forgetUndo(): void {
  setUndos([])
  opened = null
}

function restoreComposer(id: string): void {
  const kept = undos.find((entry) => entry.id === id)
  if (!kept) return
  if (!isHere(kept.home)) {
    set(notice, { tone: 'warning', text: t('That text belongs to {name}: go back to that project, then press Undo.', { name: kept.home.name ?? '?' }), action: undoButton(id) })
    return
  }
  setUndos(undos.filter((entry) => entry !== kept))
  if (opened?.undo === id) opened = null
  const { back, left } = kept
  // An answer, the person's own words or a file that came since is perhaps nowhere else: it gets an Undo of its own.
  const since = (now: string, was: string | undefined) => was !== undefined && now !== was && now.trim() !== ''
  const coming = back.files === undefined ? [] : uploadsTo(read(workspaceKey))
  const replaced = since(read(draft), left.draft) || since(read(result), left.result) || (back.files !== undefined && read(files).length + coming.length > 0)
  const now: Back = { ...snapshot(), style: read(style) }
  const undo = replaced ? keepForUndo(Object.fromEntries(Object.keys(back).map((key) => [key, now[key as keyof Back]])), { ...(back.draft === undefined ? {} : { draft: '' }), result: '' }) : null
  // What was not taken away stays as it is now.
  const slot = { ...snapshot(), ...back }
  put(draft, slot.draft)
  put(result, slot.result)
  put(lastRun, slot.lastRun)
  put(contextShown, slot.contextShown)
  put(contextNotes, slot.contextNotes)
  put(excluded, slot.excluded)
  put(files, slot.files ?? [])
  set(resultFor, kept.resultFor)
  if (back.style !== undefined) set(style, back.style)
  // Files that were on their way to this prompt when it was put away come to it again; those on
  // their way to what is put away now wait with that.
  const own = ({ id: upload, name, home }: Upload): Upload => ({ id: upload, name, home })
  set(uploads, read(uploads).map((entry) => (entry.undo === id ? own(entry) : undo !== null && coming.includes(entry) ? { ...entry, undo } : entry)))
  if (undo !== null) set(notice, { tone: 'neutral', text: t('Brought back. What had come since was replaced.'), action: undoButton(undo) })
}

/** Clear, above the result. An edited result is in no history, so the notice offers Undo. */
export function clearResult(): void {
  const undo = keepForUndo({ result: read(result), lastRun: read(lastRun) }, { result: '' })
  put(result, '')
  set(notice, { tone: 'neutral', text: t('Enhanced prompt cleared.'), action: undoButton(undo) })
}

/** Refine: the enhanced prompt becomes the request, to enhance it again. The notice's Undo brings the person's own request back. */
export function refineResult(): void {
  const undo = keepForUndo({ draft: read(draft), result: read(result), lastRun: read(lastRun) }, { draft: read(result), result: '' })
  put(draft, read(result))
  put(result, '')
  set(notice, { tone: 'neutral', text: t('The enhanced prompt took the place of your request.'), action: undoButton(undo) })
}

/**
 * Opens a history entry in the composer. What the composer held is replaced, so the notice offers
 * Undo; an entry written in another project says so, since it is about to be sent in this one.
 */
export function reuse(entry: HistoryEntry): void {
  // A run that still waits for a file was asked for with the prompt that is put away now, and is
  // taken back. One that is writing puts its answer and its list in this composer, for its own request.
  if (!takeBack() && runOrigin !== null && isHere(runOrigin)) {
    set(notice, { tone: 'warning', text: t('Something is still running here. Try again when it has finished.') })
    return
  }
  const had = snapshot()
  const coming = uploadsTo(read(workspaceKey))
  const attached = read(files).length > 0 || coming.length > 0
  const replaced = (!isEmpty(had) || attached) && (had.draft !== entry.original || had.result !== entry.enhanced || attached || had.excluded.length > 0)
  // One entry opened after another: what is the person's own is what stood there before the first,
  // as long as they changed nothing of what was opened. An entry itself is in the history.
  const untouched = opened !== null && had.draft === opened.draft && had.result === opened.result && !attached
  const left = { draft: entry.original, result: entry.enhanced }
  const undo = untouched ? opened!.undo : replaced ? keepForUndo({ ...had, style: read(style) }, left) : null
  setUndos(undos.map((kept) => (kept.id === undo ? { ...kept, left } : kept)))
  if (undo !== null && coming.length > 0) set(uploads, read(uploads).map((upload) => (coming.includes(upload) ? { ...upload, undo } : upload)))
  opened = { ...left, undo }
  put(draft, entry.original)
  put(result, entry.enhanced)
  // What the composer showed about its last run was about another prompt, and so were the items
  // unticked and the files attached for it: with its list gone, an unticked one could not be ticked again.
  put(lastRun, null)
  put(contextShown, [])
  put(contextNotes, [])
  put(excluded, [])
  put(files, [])
  if (isStyle(entry.style)) set(style, entry.style)
  set(tab, 'enhance')
  // Written in another project, or (where Orca cannot tell which project is open) in one that may
  // be another: it says where it is from, and Ctrl+Enter does not send it before it was read.
  const here = read(projectName)
  const elsewhere = entry.project && entry.project !== here ? entry.project : null
  set(resultFor, elsewhere ? null : entry.original.trim())
  if (!elsewhere && undo === null) return
  set(notice, {
    tone: elsewhere ? 'warning' : 'neutral',
    text: elsewhere ? t('This prompt was written in {name}: read it before you send it here.', { name: elsewhere }) : t('Opened from the history. What the composer held was replaced.'),
    ...(undo !== null ? { action: undoButton(undo) } : {})
  })
}

/** History changes go through the worker, in order with the entries it is saving. */
export async function removeEntry(id: string): Promise<void> {
  try {
    await plugin.request('history.remove', { id })
    if (read(historyOpen) === id) set(historyOpen, null)
    // Delete sits next to Copy: one press too many is put right with Undo (the worker keeps the entry for a minute).
    set(notice, { tone: 'neutral', text: t('Removed from the history.'), action: { label: t('Undo'), run: { kind: 'history.restore', id } } })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

export async function clearHistory(): Promise<void> {
  set(confirmClearHistory, null)
  try {
    await plugin.request('history.clear')
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

/**
 * "Clear history" asks twice wherever it is: the first press arms the button that was pressed (it
 * then says "Press again to clear history"), the second press on the same button clears. `from`:
 * the History tab's button, or the trash beside the count under "Stored on this machine".
 */
export async function pressClearHistory(from: 'history' | 'settings'): Promise<void> {
  if (read(confirmClearHistory) !== from) {
    set(confirmClearHistory, from)
    return
  }
  set(confirmClearHistory, null)
  await (from === 'settings' ? clearData('history') : clearHistory())
}

export async function setSetting(key: string, value: JsonValue): Promise<void> {
  try {
    await settings.set(key, value)
    await refreshDefaults()
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

// ---- model profiles

export function openForm(profile?: ProfileView): void {
  set(customModel, false)
  if (profile) {
    set(form, {
      id: profile.id,
      name: profile.name,
      preset: profile.preset,
      provider: profile.provider,
      baseUrl: profile.baseUrl,
      model: profile.model,
      maxTokens: profile.maxTokens,
      enabled: profile.enabled,
      command: profile.command,
      args: profile.args,
      apiKey: ''
    })
  } else {
    const preset = presetById('openai')
    set(form, { name: preset.label, preset: preset.id, provider: preset.provider, baseUrl: preset.baseUrl, model: preset.model, maxTokens: DEFAULT_MAX_TOKENS, enabled: true, command: '', args: '', apiKey: '' })
  }
  const current = read(form)
  if (current) void loadCatalog('form', formCatalogInput(current))
}

export async function detectClis(): Promise<void> {
  try {
    const { found } = await plugin.request('models.detect')
    set(detected, found)
  } catch {
    set(detected, [])
  }
}

/**
 * One of Orca's other agents, found on this machine: the form opens as a Custom CLI with its name and
 * program filled in, and the person gives the arguments that run it for one answer.
 */
export function setUpDetected(name: string, path: string): void {
  set(customModel, false)
  set(form, { name, preset: 'custom-cli', provider: 'cli', baseUrl: '', model: '', maxTokens: DEFAULT_MAX_TOKENS, enabled: true, command: path, args: '', apiKey: '' })
  set(tab, 'models')
  const current = read(form)
  if (current) void loadCatalog('form', formCatalogInput(current))
}

/** One click: adds a detected subscription CLI as a model with its defaults. */
export async function addDetected(presetId: string, path: string): Promise<void> {
  if (read(modelsBusy)) return
  const preset = presetById(presetId)
  set(modelsBusy, 'save')
  try {
    set(
      models,
      await plugin.request('models.save', {
        name: preset.label.replace(/ \(.*\)$/, ''),
        preset: preset.id,
        provider: preset.provider,
        baseUrl: '',
        model: preset.model,
        maxTokens: DEFAULT_MAX_TOKENS,
        enabled: true,
        command: path,
        args: ''
      })
    )
    await detectClis()
    set(notice, { tone: 'success', text: t('Added {name}. Use Test in the Models tab to check it is signed in.', { name: preset.label }) })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  } finally {
    set(modelsBusy, null)
  }
}

export function applyPreset(id: string): void {
  const preset = presetById(id)
  update(form, (current) => {
    if (!current) return current
    const name = current.id ? current.name : preset.label
    return { ...current, preset: preset.id, provider: preset.provider, baseUrl: preset.baseUrl, model: preset.model, command: '', args: '', name }
  })
  const current = read(form)
  if (current) void loadCatalog('form', formCatalogInput(current))
}

export const patchForm = (patch: Partial<Form>) => update(form, (current) => (current ? { ...current, ...patch } : current))

export async function saveForm(): Promise<void> {
  const current = read(form)
  if (!current) return
  set(modelsBusy, 'save')
  try {
    const { apiKey, ...rest } = current
    // Editing: an empty key field keeps the saved key, as long as the model stays at the address it was saved for.
    const input: ProfileInput = { ...rest, ...(apiKey.trim() || !current.id ? { apiKey: apiKey.trim() } : {}) }
    set(models, await plugin.request('models.save', input))
    set(form, null)
    set(notice, { tone: 'success', text: t('Saved {name}.', { name: current.name }) })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  } finally {
    set(modelsBusy, null)
  }
}

export async function modelAction(action: { remove: string } | { move: string; to: number }): Promise<void> {
  try {
    const next =
      'remove' in action
        ? await plugin.request('models.delete', { id: action.remove })
        : await plugin.request('models.move', { id: action.move, to: action.to })
    set(models, next)
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

export async function toggleProfile(profile: ProfileView, enabled: boolean): Promise<void> {
  try {
    set(models, await plugin.request('models.save', { ...profile, enabled }))
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

export async function testProfile(id: string): Promise<void> {
  set(modelsBusy, 'test')
  try {
    const answer = await plugin.request('models.test', { id }, { timeoutMs: 40_000 })
    // The key is named as the model's card names it (view.ts: testAnswer).
    const said = say(answer.text ? testAnswer(answer.text) : answer.message)
    set(notice, { tone: answer.ok ? 'success' : 'danger', text: answer.ok ? `${said} (${answer.ms} ms)` : said })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  } finally {
    set(modelsBusy, null)
  }
}

export async function setRoles(patch: { hookProfileId?: string | null; selectorProfileId?: string | null }): Promise<void> {
  const current = read(models)
  try {
    set(
      models,
      await plugin.request('models.roles', {
        hookProfileId: patch.hookProfileId !== undefined ? patch.hookProfileId : (current?.hookProfileId ?? null),
        selectorProfileId: patch.selectorProfileId !== undefined ? patch.selectorProfileId : (current?.selectorProfileId ?? null)
      })
    )
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

export async function switchModel(profile: ProfileView, model: string): Promise<void> {
  try {
    set(models, await plugin.request('models.save', { ...profile, model }))
    set(notice, { tone: 'success', text: t('{name} now uses {model}.', { name: profile.name, model: model || t('CLI default') }) })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

// ---- Orca integrations

export async function refreshConsents(): Promise<void> {
  const answer = await plugin.request('consents.get').catch(() => null)
  if (answer) set(consents, answer.granted)
}

/** A switch that needs confirmation: the person read what it allows and pressed Turn on. */
export async function confirmSwitch(key: string): Promise<void> {
  try {
    set(consents, (await plugin.request('consent.set', { key, granted: true })).granted)
    await setSetting(key, true)
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

/** Turning a switch off also withdraws its confirmation: on again asks again. */
export async function turnSwitchOff(key: string): Promise<void> {
  await setSetting(key, false)
  if (read(consents).includes(key)) {
    const answer = await plugin.request('consent.set', { key, granted: false }).catch(() => null)
    if (answer) set(consents, answer.granted)
  }
}

/** What the worker may really do: the switch, and its confirmation when it needs one. */
export function allowed(key: string): boolean {
  const on = read(privacy)[key] === true
  return NEEDS_CONSENT.has(key as never) ? on && read(consents).includes(key) : on
}

/** Starts a new agent of this kind in the focused workspace with the prompt. */
export async function launchAgent(agent: string, prompt: string): Promise<void> {
  if (!prompt.trim() || read(busy)) return
  set(busy, 'send')
  try {
    await plugin.request('agent.launch', { agent, prompt, ...knownWorkspaceId() })
    set(notice, { tone: 'success', text: t('Started a new {agent} agent with the prompt.', { agent }) })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  } finally {
    set(busy, null)
  }
}

/** Opens a file of the project in Orca's editor. */
export async function openFile(path: string): Promise<void> {
  try {
    await plugin.request('editor.open', { path, ...knownWorkspaceId() })
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

/** What auto-enhance did with the last prompt it saw (the Settings section shows it). */
export async function refreshHookLast(): Promise<void> {
  set(hookLast, await plugin.request('hook.last').catch(() => null))
}

export async function refreshDataSummary(): Promise<void> {
  set(dataSummary, await plugin.request('data.summary').catch(() => null))
}

/** Before everything is deleted: a run, a context list or a file still on its way would be saved after it, in whichever project it was asked for. */
function stopEverything(): void {
  cancel()
  listsShown += 1
  if (reading) {
    reading = null
    set(busy, null)
  }
  uploadsStop.abort()
  uploadsStop = new AbortController()
  set(uploads, [])
}

export async function clearData(what: 'history' | 'catalogs' | 'all'): Promise<void> {
  try {
    if (what === 'all') stopEverything()
    await plugin.request('data.clear', { what })
    if (what === 'history' || what === 'all') set(historyRaw, [])
    if (what === 'catalogs' || what === 'all') set(catalogs, {})
    if (what === 'all') {
      const here = read(workspaceKey)
      set(consents, [])
      for (const [now, , empty] of KEPT) set(now, empty as never)
      set(rulesState, { rules: [], structures: [] })
      set(hookLast, null)
      set(resultFor, null)
      wentUnread.clear()
      set(sendNote, null)
      // A confirmation like the others: gone with everything else, and asked for again.
      set(sendAfterEnhance, false)
      set(personalSkillsEnabled, false)
      set(capabilities, [])
      set(capabilitiesKnown, false)
      set(pickedTrigger, null)
      set(toolkits, [])
      set(run, null)
      forgetUndo()
      forgetSaved()
      // What is typed from now on is this project's, not that of whichever one Orca lists next.
      put(workspaceKey, here)
      void refreshTargets()
    }
    set(confirmWipe, false)
    const done: Record<typeof what, () => string> = {
      all: () => t('All plugin data deleted.'),
      history: () => t('History cleared.'),
      catalogs: () => t('Model lists cleared.')
    }
    set(notice, { tone: 'success', text: done[what]() })
    await refreshModels()
    await refreshDataSummary()
  } catch (error) {
    set(notice, { tone: 'danger', text: message(error) })
  }
}

// ---- rules and structures

export async function refreshRules(): Promise<void> {
  set(rulesState, await plugin.request('rules.get').catch(() => read(rulesState)))
}

/** Shown at once; the worker saves it and answers with what it kept. */
export function saveRules(change: (config: RulesConfig) => RulesConfig): void {
  const next = change(read(rulesState))
  set(rulesState, next)
  plugin.request('rules.save', { config: next }).catch((error: unknown) => set(notice, { tone: 'danger', text: message(error) }))
}

export function addRule(): void {
  const text = read(ruleDraft).trim().slice(0, MAX_RULE_CHARS)
  if (!text) return
  // For this project when the panel knows which project this is, else for every project (the
  // workspace's own name is shared by projects: a rule kept under it was followed in all of them).
  const project = read(projectName)
  const scope = read(ruleScope) === 'workspace' && project ? projectScope(project) : ''
  saveRules((config) => ({ ...config, rules: [...config.rules, { id: newId('rule'), text, enabled: true, scope }].slice(0, MAX_RULES) }))
  set(ruleDraft, '')
}

/**
 * A rule's pencil: its row becomes the box a new rule is typed in, holding the rule's words, so a
 * rule that reads almost right is reworded rather than deleted (which cannot be undone) and typed again.
 */
export function editRule(id: string): void {
  const rule = read(rulesState).rules.find((entry) => entry.id === id)
  if (!rule) return
  set(confirmDelete, null)
  set(ruleEdit, { id, text: rule.text })
}

/**
 * Enter in that box: the rule takes the new words and keeps its place, its project and its switch.
 * An emptied box saves nothing and stays open; the same words close it without a save.
 */
export function saveRuleEdit(): void {
  const editing = read(ruleEdit)
  if (!editing) return
  const text = editing.text.trim().slice(0, MAX_RULE_CHARS)
  if (!text) return
  set(ruleEdit, null)
  const rule = read(rulesState).rules.find((entry) => entry.id === editing.id)
  if (!rule || rule.text === text) return
  saveRules((config) => ({ ...config, rules: config.rules.map((entry) => (entry.id === editing.id ? { ...entry, text } : entry)) }))
}

/** Escape (or Cancel): the rule stays as it was. */
export function cancelRuleEdit(): void {
  set(ruleEdit, null)
}

/** Saves the structure form: a new structure, or (with an id) an edit of one, built-in ones included. */
export function addStructure(id?: string): void {
  const { name, sections } = read(structureDraft)
  const list = sections
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, MAX_SECTIONS)
  if (!name.trim() || list.length === 0) return
  const structure = { id: id ?? newId('structure'), name: name.trim().slice(0, 40), sections: list }
  saveRules((config) => {
    const exists = config.structures.some((entry) => entry.id === structure.id)
    const structures = exists ? config.structures.map((entry) => (entry.id === structure.id ? structure : entry)) : [...config.structures, structure]
    return { ...config, structures: structures.slice(0, MAX_STRUCTURES) }
  })
  set(structureDraft, { name: '', sections: '' })
}

export function removeStructure(id: string): void {
  saveRules((config) => ({ ...config, structures: config.structures.filter((structure) => structure.id !== id) }))
  if (read(structureChoice) === id) set(structureChoice, '')
}

/** Whether this row's Delete was pressed once and now asks for the second press. */
export const deleteArmed = (kind: 'rule' | 'structure', id: string) => read(confirmDelete) === `${kind}:${id}`

/**
 * Delete on a rule or on a structure of your own asks twice, as "Clear history" does: the first
 * press arms that row's button, the second removes it. What is removed cannot be brought back, and
 * the trash sits beside the switch a row is used for most.
 */
export function pressDelete(kind: 'rule' | 'structure', id: string): void {
  if (!deleteArmed(kind, id)) {
    set(confirmDelete, `${kind}:${id}`)
    return
  }
  set(confirmDelete, null)
  if (kind === 'structure') removeStructure(id)
  else saveRules((config) => ({ ...config, rules: config.rules.filter((rule) => rule.id !== id) }))
}

/** The plugin's issue page, in the browser (Orca asks before opening a site the first time). */
export async function openIssues(): Promise<void> {
  await openLink(ISSUES_URL)
}

/** A web page in the browser, such as a link in the changelog; only https addresses are opened. */
export async function openLink(url: string): Promise<void> {
  if (!url.startsWith('https://')) return
  const opened = await shell.openExternal(url).catch(() => ({ opened: false }))
  if (!opened.opened) set(notice, { tone: 'neutral', text: t('Open {url} in your browser.', { url }) })
}

/**
 * A prompt was enhanced and its result is on screen: shows the note that asks for ideas and feedback
 * when it is due (view.ts: after the first few prompts, then now and then). Prompts are counted only
 * until the note has shown once, and not at all while the person has turned the note off. Exported
 * for tests.
 */
export function askForFeedback(now = Date.now()): void {
  if (read(feedbackOff)) return
  const ask = read(feedbackAsk)
  const counted = ask.shownAt === 0 ? { ...ask, runs: ask.runs + 1 } : ask
  if (feedbackDue(counted, now)) {
    set(feedbackAsk, { ...counted, shownAt: now })
    set(feedbackShown, true)
  } else if (counted !== ask) {
    set(feedbackAsk, counted)
  }
}

export function closeFeedback(): void {
  set(feedbackShown, false)
}

/** The note's button: the plugin's issue page, like Feedback in the settings. */
export async function sendFeedback(): Promise<void> {
  set(feedbackShown, false)
  // Called at once, inside the press: Orca opens a link only from a gesture.
  await openIssues()
}

/** The switch under Feedback in the settings section: whether the note may come at all. */
export function setFeedbackNotes(on: boolean): void {
  set(feedbackOff, !on)
  if (!on) set(feedbackShown, false)
}

/**
 * "Don't ask again" in the note: the same switch, turned off, and a word on where to turn it back
 * on, so the choice is never a dead end.
 */
export function stopFeedback(): void {
  setFeedbackNotes(false)
  set(notice, { tone: 'neutral', text: t('No more feedback notes. To turn them back on, open the gear icon and look under Feedback.') })
}
