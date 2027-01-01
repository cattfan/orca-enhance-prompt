// The plugin's worker: gathers project context at the chosen level, runs the model chain with
// fallback, sends prompts to agent terminals, keeps history, manages model profiles, and runs the
// optional agent.prompt.before auto-enhance hook.
import type { PluginRequests } from 'orca'
import type { JsonValue, OrcaWorkerApi } from 'orca/worker'
import { apiCatalog, claudeCatalog, claudeProgramSignature, codexCatalog, geminiCatalog, parseCatalog, type Catalog } from './catalog.ts'
import { CLI_BINARIES, detectClis, detectOtherClis } from './cli.ts'
import { copyToClipboard } from './clipboard.ts'
import { commandInInput, forgetDrafts, pressDraft } from './draft.ts'
import { fillWrites } from './input-box.ts'
import { forgetActivity, recordSave, recordStatus, recordTool } from './context/activity.ts'
import { clearPersonalCache, discoverPersonalCapabilities, mergeCapabilities } from './context/ecosystem.ts'
import { isSensitive } from './context/files.ts'
import { resolveLanguage, translate, type UiLanguage } from './i18n-dict.ts'
import { atLeast, cachedStatic, contextItem, findFocusedWorkspace, focusedCandidates, focusedProject, gatherContext, isLocalWorkspace, projectNameOf, staticParts, workspaceOfTerminal, type ContextItem, type Workspace } from './context/index.ts'
import { byFolder } from './context/relevance.ts'
import { forgetTerminals, learnTerminal, loadTerminals } from './context/terminals.ts'
import { workspaceTitle } from './workspaces.ts'
import { imagesBlock, imageSupport, withImagePaths } from './images.ts'
import { cleanAttachments, clearAttachments, loadFiles, putChunk } from './attachments.ts'
import { attachmentItemId } from './image-limits.ts'
import { parseRulesConfig, RULES_KEY, rulesFor, rulesToJson, structureById, type RulesConfig, type RuleWhere } from './rules.ts'
import { capHistory, HISTORY_KEY, parseHistory, toJson, trimForHistory, type HistoryEntry } from './history.ts'
import {
  candidates,
  ChainError,
  effectiveBaseUrl,
  envKeyNames,
  loadModels,
  resolveKey,
  runChain,
  saveModels,
  secretName,
  viewProfiles,
  type Attempt,
  type ChainOptions
} from './models.ts'
import { isContextLevel, newProfileId, normalizeProfile, presetById, PRESETS, type ContextLevel, type ModelProfile, type ModelsConfig } from './presets.ts'
import { buildSystemPrompt, buildUserMessage, cleanOutput, contextBlock, isBareCommand, isStyle, PASTE_END, PASTE_START, restoreLeadCommand, splitLeadCommand, terminalChunks, terminalSafe, type Style } from './prompts.ts'
import { needsPerson, PANEL_REQUEST_LIMIT_MS, type HookRecord, type ModelsView } from './protocol.ts'
import { CONSENTS_KEY, NEEDS_CONSENT, parseConsents, parseOtherAgentsLimits, parsePrivacy, type OtherAgentsLimits, type Privacy, type PrivacyKey } from './privacy.ts'
import { createProgress, planSteps, type StepReporter } from './progress.ts'
import { MODELS_KEY } from './presets.ts'
import { BRAND, BRAND_SHORT } from './brand.ts'
import { asksForKey, keepsSavedKey, LlmError, messageOf, sameEndpoint } from './llm.ts'
import { english, msg, raw, render, withMessage, type Message } from './messages.ts'

const AUTO_MODES = ['off', 'rules', 'ai'] as const
type AutoMode = (typeof AUTO_MODES)[number]
/** Orca waits 2 s for a hook; leave room to answer. */
const HOOK_BUDGET_MS = 1700
/** The part of that time a prompt may wait for its project to be read (see `MAY_BE_COMMAND`). */
const HOOK_READ_WAIT_MS = 600
/** A first word in the shape of a command, a skill or a subagent: what `splitLeadCommand` looks at. */
const MAY_BE_COMMAND = /^\s*[/$@][A-Za-z][A-Za-z0-9._:-]{0,63}(?:\s|$)/
/** That shape alone: what the panel may name as the command the person picked there. */
const IS_COMMAND = /^[/$@][A-Za-z][A-Za-z0-9._:-]{0,63}$/
/**
 * How long a panel run may take. Orca ends a panel's request after 120 s, so:
 * - `budgetMs`: a run that must answer within one request (a caller that does not say it keeps
 *   waiting): the whole run, AI file picker and every model of the chain, a few seconds under the
 *   panel's limit;
 * - `sliceMs`: how long one request waits for a run the panel keeps waiting for, before it answers
 *   "still going" and the panel asks again. Well under the 120 s: starting a large CLI program can
 *   hold the worker for seconds (13.5 s was seen for a 5 s wait on Windows), and an answer that
 *   comes after Orca ended the request is lost;
 * - `totalMs`: how long such a run may take in all;
 * - `orphanMs`: how long it goes on with nobody waiting (the moment between two requests), before
 *   it is stopped: a run lives only while a panel waits for it.
 * Mutable for tests only.
 */
export const RUN_LIMITS = { budgetMs: PANEL_REQUEST_LIMIT_MS - 5_000, pickerMs: 25_000, sliceMs: 90_000, totalMs: 300_000, orphanMs: 10_000 }
/** How long "Delete everything" waits for a change of the models that is being saved. Mutable for tests only. */
export const WIPE_LIMITS = { modelsMs: 3_000 }
/** Opt-in flag kept in plugin storage (no manifest change): read personal skills from ~/.claude, ~/.agents, ~/.codex, ~/.gemini. */
export const PERSONAL_SKILLS_KEY = 'personalSkills'
/** Mutable for tests only: redirects personal skills lookup away from the real home directory. */
export const PERSONAL_HOME: { dir: string | undefined } = { dir: undefined }

async function personalSkillsEnabled(orca: OrcaWorkerApi): Promise<boolean> {
  return (await orca.storage.get(PERSONAL_SKILLS_KEY).catch(() => null)) === true
}

/** Model lists are fetched again after a day, or on Refresh. */
const CATALOG_TTL_MS = 24 * 3600_000

export type Settings = {
  defaultStyle: Style
  outputLanguage: string
  customInstructions: string
  contextLevel: ContextLevel
  terminalLines: number
  extraContextFiles: string[]
  excludePatterns: string
  adaptToAgent: boolean
  fallbackEnabled: boolean
  fallbackOn: 'any' | 'transient'
  timeoutSeconds: number
  sendMode: string
  sendPressEnter: boolean
  historyLimit: number
  autoEnhanceMode: AutoMode
  autoEnhanceAppend: string
  autoEnhanceMinLength: number
  autoEnhanceContext: boolean
  /** A desktop notification when a long run finishes. */
  notifyWhenDone: boolean
  /** Read other agents' sessions: how many agents and lines (within OTHER_AGENTS_LIMITS). */
  otherAgentsLimits: OtherAgentsLimits
  uiLanguage: string
  /** The switches as the worker may use them (confirmed where they need it). */
  privacy: Privacy
}

const str = (value: JsonValue | undefined, fallback = '') => (typeof value === 'string' ? value : fallback)
const num = (value: JsonValue | undefined, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback
const bool = (value: JsonValue | undefined, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)

export async function readSettings(orca: OrcaWorkerApi): Promise<Settings> {
  const [all, consents] = await Promise.all([orca.settings.get(), orca.storage.get(CONSENTS_KEY).catch(() => null)])
  const mode = str(all.autoEnhanceMode, 'off')
  const style = str(all.defaultStyle, 'balanced')
  const level = str(all.contextLevel, 'standard')
  return {
    defaultStyle: isStyle(style) ? style : 'balanced',
    outputLanguage: str(all.outputLanguage, 'auto'),
    customInstructions: str(all.customInstructions),
    contextLevel: isContextLevel(level) ? level : 'standard',
    terminalLines: num(all.terminalLines, 100),
    extraContextFiles: str(all.extraContextFiles)
      .split('\n')
      .map((line) => line.trim().replace(/\\/g, '/').replace(/^\.\//, ''))
      .filter((line) => line && !line.startsWith('/') && !line.includes('..'))
      .slice(0, 10),
    excludePatterns: str(all.excludePatterns),
    adaptToAgent: bool(all.adaptToAgent, true),
    fallbackEnabled: bool(all.fallbackEnabled, true),
    fallbackOn: str(all.fallbackOn) === 'transient' ? 'transient' : 'any',
    timeoutSeconds: num(all.timeoutSeconds, 60),
    sendMode: str(all.sendMode, 'paste'),
    sendPressEnter: bool(all.sendPressEnter, false),
    historyLimit: num(all.historyLimit, 50),
    autoEnhanceMode: (AUTO_MODES as readonly string[]).includes(mode) ? (mode as AutoMode) : 'off',
    autoEnhanceAppend: str(all.autoEnhanceAppend),
    autoEnhanceMinLength: num(all.autoEnhanceMinLength, 8),
    autoEnhanceContext: bool(all.autoEnhanceContext, true),
    notifyWhenDone: bool(all.notifyWhenDone, false),
    otherAgentsLimits: parseOtherAgentsLimits(all),
    uiLanguage: str(all.uiLanguage, 'auto'),
    privacy: parsePrivacy(all, parseConsents(consents))
  }
}

/**
 * An error for the panel: a code, and the message as a code and parameters, which the panel shows
 * in its own language. Orca passes on an error's code and text only, so the message travels inside
 * the text, after the English sentence (messages.ts); `text` is there for callers in this process.
 */
function hostError(text: Message, code: string): Error {
  return Object.assign(new Error(withMessage(text)), { code, text })
}

function chainOptions(settings: Settings, signal?: AbortSignal, extra: Partial<ChainOptions> = {}): ChainOptions {
  return {
    signal,
    timeoutMs: settings.timeoutSeconds * 1000,
    fallback: settings.fallbackEnabled,
    fallbackOn: settings.fallbackOn,
    ...extra
  }
}

/**
 * History is read, changed and written back, so two writers at once (a panel run and the hook, or
 * Clear history) would lose one change. Every history change runs after the previous one.
 */
let historyQueue: Promise<unknown> = Promise.resolve()
export function withHistory<T>(change: () => Promise<T>): Promise<T> {
  const next = historyQueue.then(change, change)
  historyQueue = next.catch(() => undefined)
  return next
}

/**
 * The state each agent was last seen in, by its terminal, in memory only: Orca's list answers for the
 * focused workspace, its events for every one. The shortcut goes by it when the person looks at another
 * workspace while its model works. A state and a name, nothing of what the agent did.
 */
const agentStates = new Map<string, { state: string; name: string }>()
const AGENT_STATES = 200
function noteAgentState(terminalId: string, seen: { state: string; title?: string | null; agent?: string | null }): void {
  const name = seen.title ?? agentStates.get(terminalId)?.name ?? seen.agent ?? 'agent'
  agentStates.delete(terminalId)
  agentStates.set(terminalId, { state: seen.state, name })
  for (const old of [...agentStates.keys()].slice(0, Math.max(0, agentStates.size - AGENT_STATES))) agentStates.delete(old)
}

/**
 * What Orca says of the agent in this terminal. `blocked`: its name when it needs the person (the
 * states `blocked` and `waiting`: a permission request, a question), else null. `known` is false
 * when Orca could not say: the list failed, or the terminal is neither one of the listed agents
 * nor a terminal of the focused workspace (`agents.list` answers for the focused workspace only,
 * and the focus may have moved since the terminal was picked).
 */
async function agentState(orca: OrcaWorkerApi, terminalId: string): Promise<{ blocked: string | null; known: boolean; agent?: string }> {
  const list = await orca.host.call('agents.list', {}).catch(() => null)
  const agent = list?.agents.find((entry) => entry.terminalId === terminalId)
  if (agent) {
    noteAgentState(terminalId, agent)
    return { blocked: needsPerson(agent.state) ? (agent.title ?? agent.agent ?? 'agent') : null, known: true, ...(agent.agent ? { agent: agent.agent } : {}) }
  }
  if (!list) return { blocked: null, known: false }
  const focus = await orca.host.call('workspace.readContext', {}).catch(() => null)
  return { blocked: null, known: focus?.terminals.some((terminal) => terminal.id === terminalId) ?? false }
}

/** Entries removed a moment ago, for Undo: in memory only, a few of them, for a short while. */
const UNDO_MS = 60_000
const UNDO_KEPT = 10
const removedEntries = new Map<string, { entry: HistoryEntry; until: number }>()

async function addHistory(orca: OrcaWorkerApi, settings: Settings, entry: Omit<HistoryEntry, 'id' | 'at'>): Promise<void> {
  if (settings.historyLimit <= 0 || !settings.privacy.saveHistory) return
  await withHistory(async () => {
    const list = parseHistory(await orca.storage.get(HISTORY_KEY))
    const at = Date.now()
    const added: HistoryEntry = {
      id: `${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      at,
      ...entry,
      original: trimForHistory(entry.original),
      enhanced: trimForHistory(entry.enhanced)
    }
    const next = capHistory([added, ...list], settings.historyLimit)
    await orca.storage.set(HISTORY_KEY, next.map(toJson))
  })
}

/**
 * Asks a model to choose relevant files from a list, and for the names it would search the code for.
 * Answers both, and as `by` the model that chose them, named as the progress card names a model;
 * `asking` hears each model when it is asked, since the prompt and the file list go to it.
 */
async function pickFilesWithModel(
  orca: OrcaWorkerApi,
  list: ModelProfile[],
  settings: Settings,
  tree: string[],
  prompt: string,
  signal?: AbortSignal,
  totalMs: number = RUN_LIMITS.pickerMs,
  asking?: (model: string) => void
): Promise<{ paths: string[]; terms: string[]; by: string }> {
  const system = [
    'You pick source files relevant to a coding task. The list names each folder once, ending in "/", with the files in it below.',
    'Answer ONLY a JSON object, no prose: {"files": [...], "terms": [...]}.',
    '"files": up to 8 full paths (folder and file name joined, exactly as in the list), most relevant first.',
    '"terms": up to 6 single words or identifiers that the code of this task most likely contains, in the language of the code (English for a request in another language).'
  ].join('\n')
  const user = `<task>\n${prompt}\n</task>\n<files>\n${byFolder(tree)}\n</files>`
  const result = await runChain(
    orca,
    list,
    system,
    user,
    chainOptions(settings, signal, {
      timeoutMs: RUN_LIMITS.pickerMs,
      totalMs,
      onAttempt: (profile, model, attempt, total) => asking?.(`${profile.name} · ${model || 'default'}${attempt > 1 ? ` · ${attempt}/${total}` : ''}`)
    })
  )
  const by = `${result.profile.name} · ${result.attempts.find((attempt) => attempt.ok)?.model ?? ''}`
  return { ...pickerAnswer(result.text), by }
}

/** What the picker answered: the object asked for, or (a small model does so) only an array of paths. Exported for tests. */
export function pickerAnswer(text: string): { paths: string[]; terms: string[] } {
  const strings = (value: unknown, max: number) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string').map((entry) => entry.trim()).slice(0, max) : [])
  for (const shape of [/\{[\s\S]*\}/, /\[[\s\S]*\]/]) {
    const match = shape.exec(text)
    if (!match) continue
    try {
      const parsed = JSON.parse(match[0]) as unknown
      const { files, terms } = Array.isArray(parsed) ? { files: parsed, terms: [] } : (parsed as { files?: unknown; terms?: unknown })
      return { paths: strings(files, 8).map((path) => path.replace(/^\.\//, '')), terms: strings(terms, 6).filter((term) => term.length <= 60) }
    } catch {
      // not JSON in this shape
    }
  }
  return { paths: [], terms: [] }
}

/**
 * The Rules tab: the saved rules and structures, and the rules that are followed in the focused
 * project. `hint` is what the panel knows this workspace as (several can share a name).
 */
async function ownRules(orca: OrcaWorkerApi, hint?: string | null): Promise<{ config: RulesConfig; rules: string[]; where: RuleWhere }> {
  const config = parseRulesConfig(await orca.storage.get(RULES_KEY).catch(() => null))
  // Which project this is: for a rule kept for one project, and for the run's entry in the history.
  const where = await focusedProject(orca, hint)
  return { config, rules: rulesFor(config, where), where }
}

/** Makes sure the prompt names every attached file the rewriter left out. */
function withAttachedPaths(prompt: string, paths: readonly string[]): string {
  const missing = paths.filter((path) => !prompt.includes(path))
  return missing.length === 0 ? prompt : `${prompt.trimEnd()}\n\nAttached files (open them):\n${missing.map((path) => `- ${path}`).join('\n')}`
}

/**
 * The Privacy switches a context gather obeys, the same for a run and for Preview: git, the target
 * terminal, and the other agents' sessions (which are terminal output too, so they need both).
 */
export function gatherPrivacy(settings: Settings): {
  allowGit: boolean
  allowTerminal: boolean
  allowOtherAgents: boolean
  otherAgentsLimits?: OtherAgentsLimits
  allowAgentActivity: boolean
  allowEditorSaves: boolean
} {
  const otherAgents = settings.privacy.allowTerminalRead && settings.privacy.allowOtherAgents
  return {
    allowGit: settings.privacy.allowGit,
    allowTerminal: settings.privacy.allowTerminalRead,
    allowOtherAgents: otherAgents,
    // The amounts matter only while the switch is on (and confirmed).
    ...(otherAgents ? { otherAgentsLimits: settings.otherAgentsLimits } : {}),
    allowAgentActivity: settings.privacy.allowAgentActivity,
    allowEditorSaves: settings.privacy.allowEditorSaves
  }
}

/** Privacy: without project files, nothing beyond workspace and agent names. */
export function allowedLevel(requested: ContextLevel, settings: Settings): ContextLevel {
  return !settings.privacy.allowProjectFiles && atLeast(requested, 'standard') ? 'basic' : requested
}

const PROJECT_FILES_OFF = msg('note.project_files_off')

/**
 * The commands, skills and subagents the panel lists (`project.capabilities`): the project's while
 * "Read project files" is on, whatever the context level, and the person's own with their opt-in.
 * A run asks the same list for the command its prompt begins with, so what the panel shows as kept
 * is kept. `hint` is what the panel knows the workspace as. `known` says the project's own list
 * was read: only then does a name it lacks tell that a first word is no command. It is false with
 * "Read project files" off, for a workspace on another machine and for one Orca cannot tell.
 */
async function listedCapabilities(orca: OrcaWorkerApi, settings: Settings, hint: string | null, signal?: AbortSignal) {
  const personalEnabled = await personalSkillsEnabled(orca)
  let projectItems: Awaited<ReturnType<typeof staticParts>>['capabilities'] = []
  let toolkits: string[] = []
  let known = false
  if (settings.privacy.allowProjectFiles) {
    const focused = await orca.host.call('workspace.readContext', {}).catch(() => null)
    const workspace = focused ? await findFocusedWorkspace(orca, focused, hint) : null
    if (workspace && isLocalWorkspace(workspace)) {
      const parts = await staticParts(workspace.path, settings.extraContextFiles, false, settings.privacy.allowGit, signal, undefined, settings.excludePatterns)
      projectItems = parts.capabilities
      toolkits = parts.toolkits
      known = true
    }
  }
  const personalItems = personalEnabled ? await discoverPersonalCapabilities(PERSONAL_HOME.dir, signal) : []
  return { items: mergeCapabilities(projectItems, personalItems), toolkits, personalEnabled, known }
}

/** Waits for `work` to end, `ms` at most. */
function atMost(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, ms)
    void work.then(done, done)
  })
}

export async function enhance(
  orca: OrcaWorkerApi,
  input: {
    prompt: string
    style?: string
    terminalId?: string | null
    level?: string
    profileId?: string | null
    model?: string
    language?: string
    exclude?: string[]
    structureId?: string
    /** Attached files of any kind (the panel's paste, drop and picker), by the path attachments.put answered. */
    files?: string[]
    /** Orca's id of the workspace the panel is in (several can share a name and branch). */
    workspaceId?: string
    /** The command the person picked in the panel ("/" menu, Skills list), while the prompt begins with it. */
    picked?: string
  },
  signal?: AbortSignal,
  progress?: (level: ContextLevel, allowProjectFiles: boolean, readsOtherAgents: boolean) => StepReporter,
  budgetMs?: number
) {
  const deadline = budgetMs === undefined ? undefined : Date.now() + budgetMs
  /** What is left of the run's budget; undefined without one. */
  const left = () => (deadline === undefined ? undefined : Math.max(0, deadline - Date.now()))
  const prompt = input.prompt.trim()
  if (!prompt) throw hostError(msg('error.no_prompt'), 'invalid_params')
  const settings = await readSettings(orca)
  const config = await loadModels(orca)
  const style: Style = isStyle(input.style) ? input.style : settings.defaultStyle
  // A prompt that is only a command has no request in it: it goes out as it came, no model is
  // asked and nothing is read. (With a file attached there is something to write about.)
  const noFiles = (input.files ?? []).length === 0
  const asItCame = () => ({ enhanced: prompt, profile: null, attempts: [] as Attempt[], items: [] as ContextItem[], notes: [msg('note.command_only')], settings, style, project: null })
  if (noFiles && isBareCommand(prompt)) return asItCame()
  const requested: ContextLevel = isContextLevel(input.level) ? input.level : settings.contextLevel
  const level = allowedLevel(requested, settings)
  const privacy = gatherPrivacy(settings)
  const step = progress?.(level, settings.privacy.allowProjectFiles, privacy.allowOtherAgents) ?? (() => undefined)
  // Which project this run is for, settled before anything slow: the person may look at another
  // project while the context is gathered, and the rules and the history entry are this one's.
  const own = await ownRules(orca, typeof input.workspaceId === 'string' ? input.workspaceId : null)

  const chosenModel = input.model?.trim().slice(0, 200)
  // The picked model applies to the picked profile only; the rest of the chain keeps its own models.
  const list = candidates(config.profiles, input.profileId ?? null, settings.fallbackEnabled).map((profile) =>
    chosenModel && profile.id === input.profileId ? { ...profile, model: chosenModel } : profile
  )
  // The Max level's file picker asks the "File picker model" of the Models tab when one is set, else
  // the models of this run: the prompt and the file list go to no model the run would not use.
  const pickers = config.selectorProfileId ? candidates(config.profiles, config.selectorProfileId, settings.fallbackEnabled) : list

  const allowPersonalSkills = await personalSkillsEnabled(orca)
  const gathered = await gatherContext(orca, {
    level,
    prompt,
    terminalId: input.terminalId ?? null,
    terminalLines: settings.terminalLines,
    exclude: new Set(input.exclude ?? []),
    extraFiles: settings.extraContextFiles,
    excludePatterns: settings.excludePatterns,
    // The picker gets its own share, so the rewrite itself always has time left.
    // Its step names the model that is asked, as the last step names the one that writes the prompt.
    pickFiles: (tree, task) =>
      pickFilesWithModel(orca, pickers, settings, tree, task, signal, Math.min(RUN_LIMITS.pickerMs, (left() ?? Infinity) / 2), (model) => step('pick', 'running', model)),
    ...privacy,
    allowPersonalSkills,
    personalHomeDir: PERSONAL_HOME.dir,
    onStep: step,
    signal,
    workspaceId: typeof input.workspaceId === 'string' ? input.workspaceId : null
  })
  if (level !== requested) gathered.notes.push(PROJECT_FILES_OFF)
  const agentItem = gathered.items.find((entry) => entry.kind === 'agent')
  const language = input.language && /^[a-z]{2,4}$/.test(input.language) ? input.language : settings.outputLanguage
  // Preserve a leading `/command`, `$skill` or known `@agent` trigger mechanically around the rewrite.
  // Which first word is one, the project's list says: from Standard on the gather read it (`root`:
  // the project's folder, when it could be read).
  let listed = { triggers: gathered.capabilities.map((cap) => cap.trigger), read: gathered.root !== null }
  // Below Standard the gather reads no project, while the panel lists the project's commands at
  // every level and shows the one a prompt begins with as kept: the run asks that same list. A
  // read that fails leaves no list, like a project that cannot be read.
  if (!atLeast(level, 'standard') && MAY_BE_COMMAND.test(prompt)) {
    const list = await listedCapabilities(orca, settings, typeof input.workspaceId === 'string' ? input.workspaceId : null, signal).catch((error: unknown) => {
      if (signal?.aborted) throw error
      return null
    })
    listed = { triggers: list?.items.map((cap) => cap.trigger) ?? listed.triggers, read: list?.known === true }
  }
  // A command picked in the panel is one whatever the list says: the menu offers starters to a
  // project that lists none of its own.
  const picked = typeof input.picked === 'string' && IS_COMMAND.test(input.picked) ? [input.picked] : []
  const lead = splitLeadCommand(prompt, [...listed.triggers, ...picked], listed.read)
  // Only a command as well, by a trigger the project's own list knows (`@agent`).
  if (noFiles && lead && !lead.rest) return asItCame()
  const promptForModel = lead?.rest || prompt
  const system = buildSystemPrompt({
    style,
    language,
    customInstructions: settings.customInstructions,
    agent: settings.adaptToAgent ? (agentItem?.content.split(' ')[0] ?? null) : null,
    rules: own.rules,
    structure: structureById(own.config, input.structureId),
    request: prompt,
    activeCommand: lead?.command ?? null,
    hasSkillsCatalog: gathered.items.some((entry) => entry.kind === 'skills')
  })
  // Attached files, read before any model is called: images are shown to models that read images,
  // text goes in the context, and the user message lists every file by its path.
  const { files, texts: attachedTexts } = await readAttached(input.files, input.exclude)
  const images = files.images
  if (attachedTexts.length > 0) gathered.items = [...attachedTexts, ...gathered.items]
  const otherFiles = files.paths.filter((path) => !images.some((image) => image.path === path))
  const user = [buildUserMessage(promptForModel, gathered.items), imagesBlock(images), otherFiles.length > 0 ? `<attached_files>\n${otherFiles.map((path, index) => `${index + 1}. ${path}`).join('\n')}\n</attached_files>` : '']
    .filter(Boolean)
    .join('\n\n')
  /** The model being tried, as the progress card names it. */
  let tried = ''
  try {
    const result = await runChain(
      orca,
      list,
      system,
      user,
      chainOptions(settings, signal, {
        ...(deadline === undefined ? {} : { totalMs: left() }),
        images,
        onAttempt: (profile, model, attempt, total) => {
          tried = `${profile.name} · ${model || 'default'}${attempt > 1 ? ` · ${attempt}/${total}` : ''}`
          step('model', 'running', tried)
        }
      })
    )
    step('model', 'done', `${result.profile.name} · ${result.attempts.find((attempt) => attempt.ok)?.model ?? ''}`)
    // A model that cannot see images still got their paths; say so, and keep every path in the prompt.
    if (images.length > 0 && imageSupport(result.profile) === 'none') gathered.notes.push(msg('note.images_paths_only'))
    const cleaned = cleanOutput(result.text)
    const restored = lead ? restoreLeadCommand(lead.command, cleaned) : cleaned
    return {
      enhanced: withAttachedPaths(withImagePaths(restored, images), otherFiles),
      profile: result.profile,
      attempts: result.attempts,
      items: gathered.items,
      notes: gathered.notes,
      settings,
      style,
      project: own.where.project
    }
  } catch (error) {
    // The step names the model that was tried. Why it failed is the run's error, which the panel
    // shows in its own language (a step's detail is not translated).
    step('model', 'failed', tried || undefined)
    if (error instanceof ChainError) {
      // Every model that was tried ran out of time: say what makes a run faster.
      const slow = error.attempts.length > 0 && error.attempts.every((attempt) => attempt.errorText?.code === 'error.model_timeout')
      throw hostError(slow ? msg('error.too_slow', { reason: error.text }) : error.text, error.code)
    }
    throw error
  }
}

/**
 * The files the panel attached, read only from the attachments folder (`loadFiles`), and their texts
 * as context items. An attached text is a context item like the others: unticked in the panel, its
 * text is left out (the file stays listed by its path); a long one is an excerpt, marked as trimmed.
 * A run and "Copy what will be sent" both read them here.
 */
async function readAttached(paths: readonly unknown[] | undefined, exclude: readonly string[] | undefined) {
  const files = await loadFiles((paths ?? []).filter((path): path is string => typeof path === 'string' && path.trim() !== '')).catch((error: unknown) => {
    if (error instanceof LlmError) throw hostError(error.text, error.code)
    throw error
  })
  const excluded = new Set(exclude ?? [])
  const texts = files.texts
    .map((file) => contextItem(attachmentItemId(file.path), 'file', raw(file.name), file.content, file.cut > 0 ? msg('why.trimmed') : undefined))
    .filter((entry) => !excluded.has(entry.id))
  return { files, texts }
}

const view = (items: ContextItem[]) => items.map(({ content: _content, ...rest }) => rest)

async function modelsView(orca: OrcaWorkerApi): Promise<ModelsView> {
  const config = await loadModels(orca)
  // Without an OS key store Orca cannot keep an API key: the Models tab says so before one is typed.
  const keys = orca.host.has('secrets.protection') ? await orca.host.call('secrets.protection', {}).catch(() => null) : null
  return {
    profiles: await viewProfiles(orca, config.profiles),
    hookProfileId: config.hookProfileId,
    selectorProfileId: config.selectorProfileId,
    fromEnv: config.fromEnv,
    presets: PRESETS,
    envKeys: await envKeyNames(orca),
    ...(keys?.status === 'unavailable' ? { keysUnavailable: true } : {})
  }
}

/** Stored profiles only; env-derived ones become real profiles once the person edits anything. */
async function editableModels(orca: OrcaWorkerApi): Promise<ModelsConfig> {
  const { fromEnv: _fromEnv, ...config } = await loadModels(orca)
  return config
}

/**
 * The models are read, changed and written back, as the history is (`withHistory`): two changes at once
 * would lose one. Every change of them runs after the previous one, and writes them with `save`, which
 * refuses once the change was given up (`modelChangesDone`): the key it stored for `id` goes then, too.
 */
let modelsQueue: Promise<unknown> = Promise.resolve()
/** Goes up each time the changes under way are given up. */
let modelsGivenUp = 0
function withModels<T>(orca: OrcaWorkerApi, change: (save: (config: ModelsConfig, id?: string) => Promise<void>) => Promise<T>): Promise<T> {
  const asked = modelsGivenUp
  const save = async (config: ModelsConfig, id?: string) => {
    if (asked === modelsGivenUp) return saveModels(orca, config)
    if (id) await orca.secrets.delete(secretName(id)).catch(() => undefined)
    throw hostError(msg('error.cancelled'), 'cancelled')
  }
  const next = modelsQueue.then(() => change(save))
  modelsQueue = next.catch(() => undefined)
  return next
}

/**
 * Waits for the changes of the models under way, `WIPE_LIMITS.modelsMs` at most. One that takes longer
 * (the system's key store does not answer) is given up with those behind it, and holds back no later one.
 */
async function modelChangesDone(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(true), WIPE_LIMITS.modelsMs)))
  if (await Promise.race([modelsQueue.then(() => false), late])) {
    modelsGivenUp += 1
    modelsQueue = Promise.resolve()
  }
  clearTimeout(timer)
}

/** Removes the key saved for a model, if there is one; throws when it is still there afterwards. */
async function removeSavedKey(orca: OrcaWorkerApi, id: string): Promise<void> {
  // A key that cannot be read may be there all the same.
  const key = await orca.secrets.get(secretName(id)).catch(() => 'unreadable')
  if (key === null) return
  try {
    await orca.secrets.delete(secretName(id))
  } catch (error) {
    orca.log(`models.save: the old key was not removed: ${(error as Error).message}`)
    throw hostError(msg('error.key_not_removed'), 'action_failed')
  }
}

/** Prompt-independent context for the hook: whatever the cache holds for the focused workspace. */
type HookPlace = { workspace: Workspace | null; label: string; where: RuleWhere }

/**
 * Where a prompt Orca is sending belongs: the workspace of the terminal it goes to, when Orca's
 * agent events said which one that is (context/terminals.ts); else the focused workspace, but only
 * when the terminal is one of its own. Null when neither holds: the project is not known then, and
 * nothing of one project is used in another. The hook used to take the focused workspace always,
 * so an agent in another project got the rules and the context of the project the person happened
 * to be looking at.
 */
export async function hookPlace(orca: OrcaWorkerApi, terminalId: string): Promise<HookPlace | null> {
  // The focus is read first: it is what a kept pairing of this terminal is checked against.
  const focused = await orca.host.call('workspace.readContext', {}).catch(() => null)
  const own = await workspaceOfTerminal(orca, terminalId, focused)
  if (own) {
    return {
      workspace: own,
      label: `${workspaceTitle(own.name, own.project)}${own.branch ? ` (branch ${own.branch})` : ''}`,
      where: { workspace: own.name, project: await projectNameOf(orca, null, own) }
    }
  }
  if (!focused || !focused.terminals.some((terminal) => terminal.id === terminalId)) return null
  const workspace = await findFocusedWorkspace(orca, focused)
  return {
    workspace,
    label: `${workspaceTitle(focused.displayName, workspace?.project)}${focused.branch ? ` (branch ${focused.branch})` : ''}`,
    where: { workspace: focused.displayName, project: await projectNameOf(orca, focused, workspace) }
  }
}

function hookContext(place: HookPlace | null, { privacy, excludePatterns, extraContextFiles }: Settings): ContextItem[] {
  if (!place) return []
  const items: ContextItem[] = [{ id: 'workspace', kind: 'workspace', label: 'Workspace', content: place.label, chars: place.label.length }]
  if (!privacy.allowProjectFiles) return items
  const cached = place.workspace && isLocalWorkspace(place.workspace) ? cachedStatic(place.workspace.path, excludePatterns, extraContextFiles) : null
  if (cached) items.push(...cached.items.filter((entry) => entry.kind !== 'tree'))
  return items
}

/** Orca's default shortcut for the right sidebar (`sidebar.right.toggle`, Mod+L). */
const SIDEBAR_KEY = process.platform === 'darwin' ? '⌘L' : 'Ctrl+L'

/**
 * The status bar item says whether auto-enhance is at work: "Enhance: On" or "Enhance: Off", the
 * same short words in every language, like the brand. Which kind is on (rules or AI) is in the
 * tooltip. Its icon is the plugin's own lightbulb, the one on the panel's tab. While on, the item
 * has the accent tone, which Orca draws bright; off, the neutral one, which it draws dimmed.
 *
 * All of this is set here, at run time. The manifest's entry stays exactly as it was approved:
 * Orca tells one status bar item from another by its whole declaration, so a new text or icon
 * there would make every user approve the update again (src/manifest.test.ts).
 */
export const statusBarText = (mode: AutoMode): string => `${BRAND_SHORT}: ${mode === 'off' ? 'Off' : 'On'}`

/**
 * What the worker itself says, per panel language: the status bar's tooltip, and the answers of
 * its commands, which Orca shows.
 */
const WORKER_WORDS: Record<string, { modes: Record<AutoMode, string>; tooltip: (state: string) => string; answer: (mode: string) => string; noModel: string; bar: { hidden: string; shown: string } }> = {
  en: {
    modes: { off: 'off', rules: 'on (rules)', ai: 'on (AI)' },
    tooltip: (state) =>
      `Click: open the right sidebar (${SIDEBAR_KEY}), then the lightbulb tab "${BRAND}".\n${state} Change it under the panel's gear icon or in the command palette.\nSettings and updates: Settings → Plugins → ${BRAND}.`,
    answer: (mode) => `Auto-enhance is ${mode}.`,
    noModel: 'Auto-enhance (AI) is on, but has no API model to use: add one in the Models tab, or use Rules.',
    bar: { hidden: 'Status bar item hidden.', shown: 'Status bar item shown.' }
  },
  es: {
    modes: { off: 'desactivada', rules: 'activada (reglas)', ai: 'activada (IA)' },
    tooltip: (state) =>
      `Clic: abre la barra lateral derecha (${SIDEBAR_KEY}), luego la pestaña de la bombilla «${BRAND}».\n${state} Cámbiala en el panel o en la paleta de comandos.\nAjustes y actualizaciones: Ajustes → Plugins → ${BRAND}.`,
    answer: (mode) => `La mejora automática está ${mode}.`,
    noModel: 'La mejora automática (IA) está activada, pero no tiene ningún modelo de API que usar: añade uno en Modelos, o usa Reglas.',
    bar: { hidden: 'Elemento de la barra de estado oculto.', shown: 'Elemento de la barra de estado visible.' }
  },
  vi: {
    modes: { off: 'tắt', rules: 'bật (quy tắc)', ai: 'bật (AI)' },
    tooltip: (state) =>
      `Bấm: mở thanh bên phải (${SIDEBAR_KEY}), rồi chọn tab bóng đèn "${BRAND}".\n${state} Đổi ở biểu tượng bánh răng của panel hoặc trong command palette.\nCài đặt và cập nhật: Settings → Plugins → ${BRAND}.`,
    answer: (mode) => `Tự cải thiện đang ${mode}.`,
    noModel: 'Tự cải thiện (AI) đang bật nhưng không có model API nào để dùng: thêm một model trong tab Model, hoặc dùng Luật.',
    bar: { hidden: 'Đã ẩn mục trên thanh trạng thái.', shown: 'Đã hiện mục trên thanh trạng thái.' }
  },
  zh: {
    modes: { off: '关', rules: '开（规则）', ai: '开（AI）' },
    tooltip: (state) => `点击：打开右侧边栏（${SIDEBAR_KEY}），再选灯泡标签 “${BRAND}”。\n${state}可在面板的齿轮图标下或命令面板中更改。\n设置与更新：Settings → Plugins → ${BRAND}。`,
    answer: (mode) => `自动优化：${mode}。`,
    noModel: '自动优化（AI）已开启，但没有可用的 API 模型：请在“模型”中添加一个，或改用规则。',
    bar: { hidden: '状态栏项目已隐藏。', shown: '状态栏项目已显示。' }
  },
  'zh-TW': {
    modes: { off: '關閉', rules: '開啟（規則）', ai: '開啟（AI）' },
    tooltip: (state) => `點選：開啟右側邊欄（${SIDEBAR_KEY}），再選燈泡標籤「${BRAND}」。\n${state}可在面板的齒輪圖示下或命令面板中更改。\n設定與更新：Settings → Plugins → ${BRAND}。`,
    answer: (mode) => `自動最佳化：${mode}。`,
    noModel: '自動最佳化（AI）已開啟，但沒有可用的 API 模型：請在「模型」中新增一個，或改用規則。',
    bar: { hidden: '狀態列項目已隱藏。', shown: '狀態列項目已顯示。' }
  }
}

/**
 * Orca's own language, as the panel last reported it (`ui.locale`): a worker cannot see it. Kept
 * in the plugin's storage, so the status bar is in the right language from Orca's start, before
 * any panel has opened.
 */
export const LOCALE_KEY = 'uiLocale'

/** The language the worker speaks: the panel's, and with "Auto" Orca's own once a panel has told it (English until then). */
async function workerLanguage(orca: OrcaWorkerApi, setting?: string): Promise<UiLanguage> {
  const chosen = setting ?? (await orca.settings.get()).uiLanguage
  const value = typeof chosen === 'string' ? chosen : 'auto'
  if (value === 'en' || value === 'vi' || value === 'zh' || value === 'zh-TW' || value === 'es') return value
  const locale = await orca.storage.get(LOCALE_KEY).catch(() => null)
  return resolveLanguage('auto', typeof locale === 'string' ? locale : 'en')
}

/** The words of that language. */
async function workerWords(orca: OrcaWorkerApi) {
  return WORKER_WORDS[await workerLanguage(orca)] ?? WORKER_WORDS.en
}

/**
 * The models the auto-enhance hook may ask. CLI models take seconds to start and the hook has under
 * 2 s, so API models only.
 */
function hookModels(config: ModelsConfig, settings: Settings): ModelProfile[] {
  return candidates(config.profiles, config.hookProfileId, settings.fallbackEnabled).filter((profile) => profile.enabled && profile.provider !== 'cli')
}

/**
 * What the worker says of the mode, in the panel's language: its plain sentence, or (`stuck`) that
 * "with AI" is on and the hook has no model to ask, so every prompt goes out unchanged. A command's
 * answer and the status bar's tooltip say the same.
 */
async function modeState(orca: OrcaWorkerApi, settings: Settings): Promise<{ sentence: string; stuck: boolean }> {
  const words = await workerWords(orca)
  const stuck = settings.autoEnhanceMode === 'ai' && hookModels(await loadModels(orca), settings).length === 0
  return { sentence: stuck ? words.noModel : words.answer(words.modes[settings.autoEnhanceMode]), stuck }
}

/** What a command that set the mode answers. */
async function modeAnswer(orca: OrcaWorkerApi, mode: AutoMode): Promise<string> {
  return (await modeState(orca, { ...(await readSettings(orca)), autoEnhanceMode: mode })).sentence
}

/**
 * What auto-enhance did with the last prompt, as the status bar's tooltip says it: the line of the
 * panel's Settings section (the same texts), with the time of day for "when", since a tooltip is not
 * redrawn while minutes pass.
 */
function lastHookLine(lang: UiLanguage, last: HookRecord): string {
  const say = (text: string, params?: Record<string, string>) => translate(lang, text, params)
  const at = new Date(last.at)
  const when = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  const agent = last.agent ?? say('an agent')
  if (last.outcome === 'rewritten') return say('Last prompt ({when}): rewritten for {agent} with {model}.', { when, agent, model: last.model ?? '?' })
  if (last.outcome === 'appended') return say('Last prompt ({when}): your text was added for {agent}.', { when, agent })
  return say('Last prompt ({when}): left unchanged for {agent}. {reason}', { when, agent, reason: last.reason ? render(last.reason, say) : '' }).trim()
}

/** What the shortcut for an agent's own input is doing (`working`), or what went wrong a moment ago. */
let draftNote: { working: boolean; text: Message } | null = null
let draftNoteTimer: ReturnType<typeof setTimeout> | null = null
/** How long the status bar item shows what went wrong. */
const DRAFT_NOTE_MS = 30_000

/** The longest tooltip Orca takes: with a longer one it refuses the whole update, and the item stands still. */
const TOOLTIP_MAX = 256
/**
 * The tooltip within that limit: what is new first, then the plugin's own lines (what a click does,
 * the state, where the settings are) as far as they fit. The state line stays before the others.
 */
export function fitTooltip(news: string, own: string): string {
  const [click, state, ...rest] = own.split('\n')
  let text = news
  for (const line of news ? [state, click, ...rest] : [click, state, ...rest]) {
    const next = text ? `${text}\n${line}` : line
    if (next.length <= TOOLTIP_MAX) text = next
  }
  if (!text) text = state
  return text.length <= TOOLTIP_MAX ? text : `${text.slice(0, TOOLTIP_MAX - 1).trimEnd()}…`
}

async function refreshStatusBar(orca: OrcaWorkerApi): Promise<void> {
  if (!orca.host.has('statusBar.update')) return
  const all = await orca.settings.get()
  const settings = await readSettings(orca)
  const { autoEnhanceMode } = settings
  const display = typeof all.statusBarItem === 'string' ? all.statusBarItem : 'full'
  const lang = await workerLanguage(orca)
  const words = WORKER_WORDS[lang] ?? WORKER_WORDS.en
  const state = await modeState(orca, settings)
  // While auto-enhance is at work, the item says what it did with the last prompt (read after the
  // waits above, so the newest one): a prompt AI mode let through unchanged marks the item as a
  // warning until the next prompt it enhances, unless it was left as typed because it may begin
  // with a command (no failure). Rules mode skips nothing, so an AI warning does not follow it
  // there. Only what `statusBar.update` may change is touched.
  const last = autoEnhanceMode === 'off' ? null : lastHook
  const missed = autoEnhanceMode === 'ai' && last?.outcome === 'skipped' && last.reason?.code !== 'hook.may_be_command'
  const draft = draftNote
  const news = draft ? render(draft.text, (text, params) => translate(lang, text, params)).trim() : last ? lastHookLine(lang, last) : ''
  await orca.host
    .call('statusBar.update', {
      id: 'auto-enhance',
      visible: display !== 'hidden',
      text: display === 'icon' ? '' : draft?.working ? `${BRAND_SHORT}…` : statusBarText(autoEnhanceMode),
      icon: 'lightbulb',
      tone: draft ? (draft.working ? 'accent' : 'warning') : autoEnhanceMode === 'off' ? 'neutral' : state.stuck || missed ? 'warning' : 'accent',
      tooltip: fitTooltip(news, words.tooltip(state.sentence))
    })
    .catch(() => undefined)
}

async function setMode(orca: OrcaWorkerApi, mode: AutoMode): Promise<string> {
  await orca.settings.set('autoEnhanceMode', mode)
  await refreshStatusBar(orca)
  return modeAnswer(orca, mode)
}

/**
 * Writes the pieces in order. If a piece is refused or fails after a bracketed paste has started,
 * the paste is closed, so the agent's input is not left waiting for the end of a paste.
 */
export async function sendPieces(orca: OrcaWorkerApi, terminalId: string, pieces: string[]): Promise<{ accepted: boolean }> {
  const pasting = pieces.length > 1 && pieces[0].startsWith(PASTE_START) && pieces[pieces.length - 1].endsWith(PASTE_END)
  let sent = 0
  try {
    for (const piece of pieces) {
      const result = await orca.host.call('terminal.sendText', { terminalId, text: piece })
      if (!result.accepted) break
      sent++
    }
  } finally {
    if (pasting && sent > 0 && sent < pieces.length) {
      await orca.host.call('terminal.sendText', { terminalId, text: PASTE_END }).catch(() => undefined)
    }
  }
  return { accepted: sent === pieces.length }
}

/** Fetches one model list from its source: the CLI itself, or the provider's API. */
async function fetchCatalog(
  orca: OrcaWorkerApi,
  source: { presetId: string; env: string; provider: string; baseUrl: string; command: string; profile?: ModelProfile; typedKey?: string }
): Promise<Catalog> {
  const { privacy } = await readSettings(orca)
  const online = privacy.allowOnlineModelLists
  if (source.presetId === 'claude-code') return claudeCatalog(source.command, online)
  if (source.presetId === 'codex') return codexCatalog(source.command, online)
  if (source.presetId === 'gemini-cli') return geminiCatalog(source.command, online)
  if (source.provider === 'cli') return { models: [], source: 'custom CLI', fetchedAt: Date.now() }
  if (!online) return { models: [], source: 'GET /models', fetchedAt: Date.now(), error: english(msg('error.lists_off')), errorText: msg('error.lists_off') }
  const provider = source.provider === 'anthropic' ? 'anthropic' : 'openai'
  // Privacy: an environment key is used only while "Use API keys from environment variables" is on, and
  // only where a run would send it (`resolveKey`): a server at home that needs no key is given none.
  const envKey = privacy.allowEnvKeys && source.env && asksForKey(provider, source.baseUrl) ? (process.env[source.env] ?? null) : null
  const savedKey = source.profile ? (await resolveKey(orca, source.profile)).key : null
  return apiCatalog(provider, source.baseUrl, source.typedKey || savedKey || envKey)
}

/** The latest progress of recent runs, by run id, for callers that cannot hear panel events (the web panel's dev server). */
type ProgressSnapshot = Parameters<Parameters<typeof createProgress>[2]>[0]
const latestProgress = new Map<string, ProgressSnapshot>()
const MAX_TRACKED_RUNS = 20

export function progressOf(runId: string): ProgressSnapshot | null {
  return latestProgress.get(runId) ?? null
}

type EnhanceInput = Parameters<typeof enhance>[1] & { runId?: string; resumable?: boolean; resume?: boolean }
type Outcome = { ok: true; result: Awaited<ReturnType<typeof enhance>> } | { ok: false; error: unknown }
/** What a request for a run answers: the enhanced prompt, or `pending` with every other field empty. */
type EnhanceAnswer = PluginRequests['prompt.enhance']['output']
/** A run that is going, or done and not fetched yet. `outcome` never rejects. */
type LiveRun = {
  id: string
  input: EnhanceInput
  started: number
  stop: AbortController
  outcome: Promise<Outcome>
  /** Requests waiting for it now. */
  waiting: number
  /** Stops the run when nobody has asked about it for RUN_LIMITS.orphanMs. */
  orphan: ReturnType<typeof setTimeout> | null
}
const liveRuns = new Map<string, LiveRun>()
let unnamedRuns = 0
/** How often "Delete everything" was pressed: an auto-enhance that began before the last time saves nothing. */
let wipes = 0

function startRun(orca: OrcaWorkerApi, input: EnhanceInput, panelId: string, budgetMs: number): LiveRun {
  const runId = typeof input.runId === 'string' ? input.runId.slice(0, 64) : ''
  // Progress goes only to the panel that asked, and only when it asked for it.
  const progress = runId
    ? (level: ContextLevel, allowProjectFiles: boolean, readsOtherAgents: boolean) =>
        createProgress(runId, planSteps(level, allowProjectFiles, readsOtherAgents), (snapshot) => {
          latestProgress.delete(runId)
          latestProgress.set(runId, snapshot)
          for (const old of [...latestProgress.keys()].slice(0, Math.max(0, latestProgress.size - MAX_TRACKED_RUNS))) latestProgress.delete(old)
          orca.panels.post('enhance.progress', snapshot, { panel: panelId })
        })
    : undefined
  const stop = new AbortController()
  const run: LiveRun = {
    id: runId || `unnamed-${++unnamedRuns}`,
    input,
    started: Date.now(),
    stop,
    waiting: 0,
    orphan: null,
    outcome: enhance(orca, input, stop.signal, progress, budgetMs).then(
      (result) => ({ ok: true as const, result }),
      (error: unknown) => ({ ok: false as const, error })
    )
  }
  // An id belongs to one run (the panel makes a new one for each): one still going under it stops.
  liveRuns.get(run.id)?.stop.abort()
  liveRuns.set(run.id, run)
  return run
}

function endRun(run: LiveRun): void {
  if (run.orphan) clearTimeout(run.orphan)
  run.orphan = null
  if (liveRuns.get(run.id) === run) liveRuns.delete(run.id)
}

/**
 * Waits for a run: until it ends, or (with `sliceMs`) at most that long, then answers null: it is
 * still going. The answer is handed out, and saved to history, only to a request that is still
 * waiting: when the panel has given up (cancelled, closed) the run is stopped and leaves no trace.
 */
async function waitForRun(orca: OrcaWorkerApi, run: LiveRun, signal: AbortSignal, sliceMs: number | null): Promise<EnhanceAnswer | null> {
  if (run.orphan) clearTimeout(run.orphan)
  run.orphan = null
  run.waiting += 1
  let slice: ReturnType<typeof setTimeout> | null = null
  let onAbort: (() => void) | null = null
  try {
    const first = await Promise.race<Outcome | 'pending' | 'gone'>([
      run.outcome,
      ...(sliceMs === null ? [] : [new Promise<'pending'>((resolve) => (slice = setTimeout(() => resolve('pending'), sliceMs)))]),
      new Promise<'gone'>((resolve) => {
        if (signal.aborted) resolve('gone')
        else signal.addEventListener('abort', (onAbort = () => resolve('gone')))
      })
    ])
    if (first === 'pending') return null
    // Stopped by someone else ("Delete everything"), a run that had its answer already is dropped as well.
    if (first === 'gone' || signal.aborted || run.stop.signal.aborted) {
      run.stop.abort()
      endRun(run)
      throw hostError(msg('error.cancelled'), 'cancelled')
    }
    endRun(run)
    if (!first.ok) {
      // A long run that failed is announced as one that ends well is. Not one that was stopped (the
      // panel started another under its id): that is no failure, and the person is at the panel.
      if ((first.error as { code?: unknown } | null)?.code !== 'cancelled') void notifyFailed(orca, Date.now() - run.started)
      throw first.error
    }
    const { result } = first
    const model = result.attempts.find((attempt) => attempt.ok)?.model ?? result.profile?.model ?? ''
    // No model was asked (a prompt that is only a command): nothing to announce or to keep.
    if (result.profile) {
      void notifyDone(orca, result.settings, model, Date.now() - run.started)
      await addHistory(orca, result.settings, {
        original: run.input.prompt.trim(),
        enhanced: result.enhanced,
        style: result.style,
        model,
        source: 'panel',
        ...(result.project ? { project: result.project } : {})
      }).catch((error) => orca.log(`history: ${(error as Error).message}`))
    }
    return {
      enhanced: result.enhanced,
      model,
      profileName: result.profile?.name ?? '',
      ms: Date.now() - run.started,
      attempts: result.attempts,
      context: view(result.items),
      notes: result.notes
    }
  } finally {
    if (slice) clearTimeout(slice)
    if (onAbort) signal.removeEventListener('abort', onAbort)
    run.waiting -= 1
    // Nobody waits for it now: the panel asks again at once, or it is gone and the run goes with it.
    if (run.waiting === 0 && liveRuns.get(run.id) === run) {
      run.orphan = setTimeout(() => {
        run.stop.abort()
        endRun(run)
      }, RUN_LIMITS.orphanMs)
    }
  }
}

/**
 * One Enhance from the panel is a run, and a run is not tied to one request: Orca ends a panel's
 * request after 120 s, and a slow model on a large context can take longer. A panel that says it
 * keeps waiting (`resumable`) is answered `pending` when the run outlasts a request, and asks again
 * (`resume`) until the run is done, RUN_LIMITS.totalMs at most. A caller that does not say so (an
 * older panel, the command line) gets its answer within one request (RUN_LIMITS.budgetMs).
 */
export async function enhanceRequest(orca: OrcaWorkerApi, input: EnhanceInput, signal: AbortSignal, panelId: string): Promise<EnhanceAnswer> {
  const id = typeof input.runId === 'string' ? input.runId.slice(0, 64) : ''
  const keepsWaiting = id !== '' && (input.resumable === true || input.resume === true)
  let run: LiveRun | undefined
  if (input.resume === true) {
    run = liveRuns.get(id)
    // The worker was restarted meanwhile, or the run was given up: there is nothing to wait for.
    if (!run) throw hostError(msg('error.run_gone'), 'unavailable')
  } else {
    run = startRun(orca, input, panelId, keepsWaiting ? RUN_LIMITS.totalMs : RUN_LIMITS.budgetMs)
  }
  const answer = await waitForRun(orca, run, signal, keepsWaiting ? RUN_LIMITS.sliceMs : null)
  // Still going: the same fields, empty, so a caller reads one shape.
  return answer ?? { pending: true, enhanced: '', model: '', profileName: '', ms: Date.now() - run.started, attempts: [], context: [], notes: [] }
}

/** Enhance, Preview context, Send, Copy and the list of terminals to send to. */
function registerRunHandlers(orca: OrcaWorkerApi): void {
  orca.panels.handle('prompt.enhance', async (input, { signal, panel }) => enhanceRequest(orca, input, signal, panel.id))
  orca.panels.handle('enhance.progress.get', async ({ runId }) => progressOf(runId))

  orca.panels.handle('context.preview', async ({ prompt, terminalId, level, exclude, workspaceId, files, text }, { signal }) => {
    const settings = await readSettings(orca)
    const requested: ContextLevel = isContextLevel(level) ? level : settings.contextLevel
    // Preview reads exactly what a run would: the same Privacy switches apply.
    const allowed = allowedLevel(requested, settings)
    const allowPersonalSkills = await personalSkillsEnabled(orca)
    const gathered = await gatherContext(orca, {
      level: allowed,
      prompt,
      terminalId: terminalId ?? null,
      terminalLines: settings.terminalLines,
      exclude: new Set(exclude ?? []),
      extraFiles: settings.extraContextFiles,
      excludePatterns: settings.excludePatterns,
      ...gatherPrivacy(settings),
      allowPersonalSkills,
      personalHomeDir: PERSONAL_HOME.dir,
      signal,
      workspaceId: workspaceId ?? null
    })
    const notes = [...gathered.notes]
    if (allowed !== requested) notes.push(PROJECT_FILES_OFF)
    if (allowed === 'max') notes.push(msg('note.preview_no_picker'))
    // The attached texts, read and put first as a run does (only when the panel names the files).
    const attached = files ? (await readAttached(files, exclude)).texts : []
    const items = [...attached, ...gathered.items]
    // "Copy what will be sent": this same list, as a run writes it for the model.
    const block = text === true ? contextBlock(items) : null
    if (block === '') throw hostError(msg('error.nothing_to_send'), 'invalid_params')
    return { context: view(items), notes, chars: items.reduce((sum, entry) => sum + entry.chars, 0), ...(block ? { text: block } : {}) }
  })

  orca.panels.handle('prompt.send', async ({ terminalId, text, enter, force }) => {
    const settings = await readSettings(orca)
    if (!settings.privacy.allowTerminalSend) throw hostError(msg('error.send_off'), 'not_permitted')
    const pieces = terminalChunks(text, settings.sendMode)
    if (pieces.length === 0) throw hostError(msg('error.nothing_to_send'), 'invalid_params')
    // An agent that is waiting for an answer (a permission, a question) takes what is typed as that
    // answer, and Enter could approve what it asked. So the person is told first, and when they
    // send anyway the text is typed without Enter.
    const { blocked, known, agent } = await agentState(orca, terminalId)
    if (blocked && force !== true) throw hostError(msg('error.agent_blocked', { name: blocked }), 'conflict')
    const wantsEnter = force !== true && (enter ?? settings.sendPressEnter)
    // `force` is the press of "Type it without Enter": no Enter then, whatever the agent's state is
    // by now (the person may have answered it in the meantime). Nor when Orca could not say what the
    // agent is doing: it may be asking something, so the text is typed and the person presses Enter.
    const pressEnter = wantsEnter && !blocked && known
    // A line feed is Enter to a shell and to many agents. Where Enter must not be pressed (a forced
    // send, a state Orca could not tell), "Raw text" would still submit the first line: the lines
    // are joined there, as the "single line" mode does.
    const careful = (force === true || !known) && settings.sendMode === 'raw'
    // OMP drops the line breaks inside a paste, so its lines go in one by one.
    const typed = careful ? terminalChunks(text, 'single-line') : agent === 'omp' && pieces[0].startsWith(PASTE_START) ? fillWrites(text, 'omp') : pieces
    // Long prompts go in pieces: Orca accepts at most 4096 characters per call, and keeps writes to
    // one terminal in order.
    const result = await sendPieces(orca, terminalId, typed)
    if (pressEnter && result.accepted) {
      // Give the agent's TUI a beat to take the paste before submitting it.
      await new Promise((resolve) => setTimeout(resolve, 150))
      await orca.host.call('terminal.sendText', { terminalId, text: '\r' })
    }
    return { accepted: result.accepted, ...(wantsEnter && !pressEnter ? { withoutEnter: true as const } : {}) }
  })

  orca.panels.handle('prompt.copy', async ({ text }) => copyToClipboard(text))

  // The web panel's pasted, dropped or picked files arrive in chunks (no path on disk in a frame).
  void cleanAttachments()
  orca.panels.handle('attachments.put', async (input) => {
    // A new file: the ones kept for more than a day go now (this worker may have started days ago).
    if (input.index === 0) void cleanAttachments()
    try {
      return await putChunk(input)
    } catch (error) {
      if (error instanceof LlmError) throw hostError(error.text, error.code)
      throw error
    }
  })

  orca.panels.handle('project.capabilities', async (input, { signal }) =>
    listedCapabilities(orca, await readSettings(orca), input && typeof input.workspaceId === 'string' ? input.workspaceId : null, signal)
  )

  orca.panels.handle('personalSkills.set', async ({ enabled }) => {
    const on = enabled === true
    await orca.storage.set(PERSONAL_SKILLS_KEY, on)
    if (!on) clearPersonalCache()
    return { enabled: on }
  })

  orca.panels.handle('targets.list', async (input) => {
    const targets: { terminalId: string; label: string; agent: string | null; title?: string; state?: string }[] = []
    const chats: { agent: string | null; state: string }[] = []
    const seen = new Set<string>()
    const agents = await orca.host.call('agents.list', {}).catch(() => null)
    for (const agent of agents?.agents ?? []) {
      // No terminal: an agent of Orca's chat view, which takes no text from a plugin.
      if (!agent.terminalId) chats.push({ agent: agent.agent, state: agent.state })
      else if (!seen.has(agent.terminalId)) {
        seen.add(agent.terminalId)
        const title = agent.title ?? agent.agent ?? 'Agent'
        targets.push({ terminalId: agent.terminalId, label: `${title} · ${agent.state}`, agent: agent.agent, title, state: agent.state })
      }
    }
    const context = await orca.host.call('workspace.readContext', {}).catch(() => null)
    for (const terminal of context?.terminals ?? []) {
      if (!seen.has(terminal.id)) {
        seen.add(terminal.id)
        targets.push({ terminalId: terminal.id, label: terminal.title ?? terminal.id, agent: null })
      }
    }
    // Which workspace this is: several can share a name and branch. Orca said which workspace each
    // agent's terminal is in (the worker keeps that, see terminals.ts); the panel adds what it noted
    // itself and the folder the person picked.
    const raw = (input ?? {}) as { known?: unknown }
    const known: Record<string, unknown> = raw.known && typeof raw.known === 'object' ? (raw.known as Record<string, unknown>) : {}
    const hints = [...new Set(targets.map((target) => known[target.terminalId]).filter((id): id is string => typeof id === 'string' && id.length > 0))]
    const workspace = context ? await findFocusedWorkspace(orca, context, hints) : null
    const choices = context && !workspace ? await focusedCandidates(orca, context) : []
    return {
      targets,
      chats,
      workspace: context?.displayName ?? null,
      // The name this project's rules are kept under; null while Orca cannot tell which project it is.
      project: context ? await projectNameOf(orca, context, workspace) : null,
      workspaceId: workspace?.id ?? null,
      // Its folder, so the panel can tell which project Orca removed (that event names it another way).
      ...(workspace ? { workspacePath: workspace.path } : {}),
      ...(choices.length > 0 ? { choices } : {})
    }
  })
}

/** Model profiles, their live model lists and the subscription CLIs found on this machine. */
function registerModelHandlers(orca: OrcaWorkerApi): void {
  const catalogsInFlight = new Map<string, Promise<Catalog>>()

  orca.panels.handle('models.get', async () => modelsView(orca))

  orca.panels.handle('models.save', (input) => withModels(orca, async (save) => {
    const config = await editableModels(orca)
    const existing = input.id ? config.profiles.findIndex((profile) => profile.id === input.id) : -1
    const id = existing >= 0 ? config.profiles[existing].id : newProfileId(input.name || input.preset)
    const profile = normalizeProfile({ ...input, id })
    if (!profile) throw hostError(msg('error.invalid_profile'), 'invalid_params')
    // The key first: where this machine has no OS key store Orca refuses it, and a model saved
    // without its key would look ready and fail on its first run. A key saved for another address
    // goes before the model moves, and a model whose key cannot be removed stays where it is.
    if (!input.apiKey?.trim() && existing >= 0 && !keepsSavedKey(effectiveBaseUrl(config.profiles[existing]), effectiveBaseUrl(profile))) {
      await removeSavedKey(orca, id)
    }
    if (input.apiKey?.trim()) {
      try {
        await orca.secrets.set(secretName(id), input.apiKey.trim())
      } catch (error) {
        orca.log(`models.save: the key was not stored: ${(error as Error).message}`)
        throw hostError(msg('error.key_not_saved'), 'action_failed')
      }
    }
    if (existing >= 0) config.profiles[existing] = profile
    else config.profiles.push(profile)
    await save(config, id)
    if (input.apiKey !== undefined && !input.apiKey.trim()) await orca.secrets.delete(secretName(id)).catch(() => undefined)
    return modelsView(orca)
  }))

  orca.panels.handle('models.delete', ({ id }) => withModels(orca, async (save) => {
    const config = await editableModels(orca)
    config.profiles = config.profiles.filter((profile) => profile.id !== id)
    if (config.hookProfileId === id) config.hookProfileId = null
    if (config.selectorProfileId === id) config.selectorProfileId = null
    await save(config)
    await orca.secrets.delete(secretName(id)).catch(() => undefined)
    return modelsView(orca)
  }))

  orca.panels.handle('models.move', ({ id, direction, to }) => withModels(orca, async (save) => {
    const config = await editableModels(orca)
    const index = config.profiles.findIndex((profile) => profile.id === id)
    const step = direction === 'up' ? -1 : 1
    const target = typeof to === 'number' ? Math.round(to) : index + step
    if (index >= 0 && target >= 0 && target < config.profiles.length) {
      const [moved] = config.profiles.splice(index, 1)
      config.profiles.splice(target, 0, moved)
      await save(config)
    }
    return modelsView(orca)
  }))

  orca.panels.handle('models.roles', ({ hookProfileId, selectorProfileId }) => withModels(orca, async (save) => {
    const config = await editableModels(orca)
    const valid = (id: string | null) => (id && config.profiles.some((profile) => profile.id === id) ? id : null)
    // The hook cannot use a CLI model (too slow for its 2 s), so it is never stored as the hook's.
    const hook = valid(hookProfileId)
    config.hookProfileId = hook && config.profiles.find((profile) => profile.id === hook)?.provider !== 'cli' ? hook : null
    config.selectorProfileId = valid(selectorProfileId)
    await save(config)
    return modelsView(orca)
  }))

  orca.panels.handle('models.test', async ({ id }, { signal }) => {
    const config = await loadModels(orca)
    const profile = config.profiles.find((entry) => entry.id === id)
    if (!profile) return { ok: false, message: english(msg('error.unknown_profile')), text: msg('error.unknown_profile'), ms: 0 }
    const settings = await readSettings(orca)
    const started = Date.now()
    try {
      const { attempts } = await runChain(
        orca,
        [profile],
        'Reply with exactly: OK',
        'ping',
        chainOptions(settings, signal, { timeoutMs: 30_000, fallback: false })
      )
      const keySource = (await resolveKey(orca, profile)).source
      const text = msg('result.test_ok', { name: profile.name, model: attempts[0]?.model || 'default', key: keySource })
      return { ok: true, message: english(text), text, ms: Date.now() - started }
    } catch (error) {
      const text = messageOf(error)
      return { ok: false, message: english(text), text, ms: Date.now() - started }
    }
  })

  orca.panels.handle('models.catalog', async (input) => {
    const wipesBefore = wipes
    const preset = presetById(input.preset)
    const config = await loadModels(orca)
    const saved = input.profileId ? config.profiles.find((entry) => entry.id === input.profileId) : undefined
    const baseUrl = (input.baseUrl ?? saved?.baseUrl ?? '').trim() || preset.baseUrl
    // A saved key belongs to the address it was saved for. The edit form asks for the list of
    // whatever address it holds (another provider picked, an address typed) before anything is
    // saved: for any other address the request is the form's alone, with the form's API style, the
    // key typed there, or the picked provider's environment key at that provider's own address.
    const profile = saved && sameEndpoint(baseUrl, effectiveBaseUrl(saved)) ? saved : undefined
    const provider = profile?.provider ?? (input.provider === 'anthropic' ? 'anthropic' : preset.provider)
    const env = !saved || profile || sameEndpoint(baseUrl, preset.baseUrl) ? preset.env : ''
    const command = (input.command ?? saved?.command ?? '').trim()
    // CLIs share one catalog per preset; APIs one per endpoint (keys differ per profile, lists rarely do).
    const cliKey = `catalog:v3:${preset.id}`
    // Claude Code's list belongs to its version: a new one (other size or date) is a new list. "ids":
    // lists kept by 3.0.0 and earlier held its aliases, and are not used again.
    let cacheKey = provider === 'cli' ? cliKey : `catalog:v3:${provider}:${baseUrl}`
    if (preset.id === 'claude-code') cacheKey = `${cliKey}:ids:${await claudeProgramSignature(command)}`
    if (!input.refresh) {
      const cached = parseCatalog(await orca.storage.get(cacheKey))
      if (cached && cached.models.length > 0 && Date.now() - cached.fetchedAt < CATALOG_TTL_MS) {
        return cached
      }
    }
    // Opening the panel asks for every profile's list at once; requests for the same list share one
    // fetch (Claude Code is started for its list). A key typed in the form is its own fetch.
    const flightKey = `${cacheKey}${input.apiKey?.trim() ? ':typed' : ''}`
    const running = catalogsInFlight.get(flightKey)
    if (running) return running
    const fetching = (async (): Promise<Catalog> => {
      const catalog = await fetchCatalog(orca, { presetId: preset.id, env, provider, baseUrl, command, profile, typedKey: input.apiKey?.trim() })
      // "Delete everything" was pressed meanwhile: the list is shown, not kept.
      if (catalog.models.length > 0 && !catalog.standIn && wipes === wipesBefore) {
        await orca.storage.set(cacheKey, { ...catalog, models: catalog.models.map((model) => ({ ...model })) })
        // Lists of earlier Claude Code versions are never read again.
        if (preset.id === 'claude-code') {
          for (const key of await orca.storage.keys()) {
            if ((key === cliKey || key.startsWith(`${cliKey}:`)) && key !== cacheKey) await orca.storage.delete(key)
          }
        }
      }
      return catalog
    })()
    catalogsInFlight.set(flightKey, fetching)
    try {
      return await fetching
    } finally {
      catalogsInFlight.delete(flightKey)
    }
  })

  orca.panels.handle('models.detect', async () => {
    const config = await loadModels(orca)
    const found = detectClis().map(({ kind, path }) => ({
      preset: kind,
      label: presetById(kind).label,
      path,
      added: config.profiles.some(
        (profile) => profile.preset === kind && (!profile.command || profile.command === path || profile.command === CLI_BINARIES[kind])
      )
    }))
    // Orca's other agents found here: offered as a Custom CLI with the program filled in, since
    // nothing here knows how to run them for one answer with their tools off.
    const samePath = (a: string, b: string) => {
      const key = (path: string) => (process.platform === 'win32' ? path.replace(/\\/g, '/').toLowerCase() : path)
      return key(a) === key(b)
    }
    const others = detectOtherClis().map(({ name, path }) => ({
      preset: 'custom-cli',
      label: name,
      path,
      added: config.profiles.some((profile) => profile.preset === 'custom-cli' && samePath(profile.command, path))
    }))
    return { found: [...found, ...others] }
  })
}

/** The panel's Settings section: what is stored, and wiping it. Also the Rules tab's rules and structures. */
function registerDataHandlers(orca: OrcaWorkerApi): void {
  // Saves land in the order they were asked for; the panel sends the whole list each time.
  let rulesQueue: Promise<unknown> = Promise.resolve()
  orca.panels.handle('rules.get', async () => parseRulesConfig(await orca.storage.get(RULES_KEY)))
  orca.panels.handle('rules.save', async ({ config }) => {
    const clean = parseRulesConfig(rulesToJson(config))
    const write = rulesQueue.then(() => orca.storage.set(RULES_KEY, rulesToJson(clean)))
    rulesQueue = write.catch(() => undefined)
    await write
    return clean
  })

  // History edits from the panel go through the same queue as new entries, so none is lost.
  orca.panels.handle('history.remove', async ({ id }) => {
    await withHistory(async () => {
      const list = parseHistory(await orca.storage.get(HISTORY_KEY))
      const gone = list.find((entry) => entry.id === id)
      if (!gone) return
      await orca.storage.set(HISTORY_KEY, list.filter((entry) => entry.id !== id).map(toJson))
      // Kept in memory for a while, so that Undo can bring it back (history.restore).
      removedEntries.set(id, { entry: gone, until: Date.now() + UNDO_MS })
      for (const [key, kept] of removedEntries) if (kept.until < Date.now() || removedEntries.size > UNDO_KEPT) removedEntries.delete(key)
    })
    return { ok: true as const }
  })

  // Undo of a removal: only an entry this worker removed a moment ago, by its id. The panel sends no
  // entry, so nothing but what was in the history can come back into it.
  orca.panels.handle('history.restore', async ({ id }) => {
    const kept = removedEntries.get(typeof id === 'string' ? id : '')
    removedEntries.delete(typeof id === 'string' ? id : '')
    const settings = await readSettings(orca)
    if (!kept || kept.until < Date.now() || settings.historyLimit <= 0 || !settings.privacy.saveHistory) return { restored: false }
    let restored = false
    await withHistory(async () => {
      const list = parseHistory(await orca.storage.get(HISTORY_KEY))
      if (list.some((entry) => entry.id === kept.entry.id)) {
        restored = true
        return
      }
      const next = capHistory([...list, kept.entry].sort((a, b) => b.at - a.at), settings.historyLimit)
      // A history that filled up meanwhile has no room for an older entry: say so, do not claim it is back.
      restored = next.some((entry) => entry.id === kept.entry.id)
      if (restored) await orca.storage.set(HISTORY_KEY, next.map(toJson))
    })
    return { restored }
  })

  orca.panels.handle('history.clear', async () => {
    removedEntries.clear()
    await withHistory(() => orca.storage.delete(HISTORY_KEY))
    return { ok: true as const }
  })

  orca.panels.handle('data.summary', async () => {
    const keys = await orca.storage.keys()
    const config = await loadModels(orca)
    const history = parseHistory(await orca.storage.get(HISTORY_KEY))
    let secretsStored = 0
    for (const profile of config.profiles) if (await orca.secrets.get(secretName(profile.id)).catch(() => null)) secretsStored++
    return {
      history: history.length,
      profiles: config.fromEnv ? 0 : config.profiles.length,
      keys: secretsStored,
      catalogs: keys.filter((key) => key.startsWith('catalog:')).length
    }
  })

  orca.panels.handle('data.clear', async ({ what }) => {
    if (what === 'all') {
      // Every run stops before anything is deleted, so none saves its request in the emptied history.
      // One that was saving it just now is ahead in the queue: what it wrote is deleted with the rest.
      wipes += 1
      for (const run of liveRuns.values()) run.stop.abort()
      forgetDrafts()
    }
    const keys = await orca.storage.keys()
    if (what === 'history' || what === 'all') {
      removedEntries.clear()
      await withHistory(() => orca.storage.delete(HISTORY_KEY))
    }
    if (what === 'catalogs' || what === 'all') {
      for (const key of keys.filter((entry) => entry.startsWith('catalog:'))) await orca.storage.delete(key)
    }
    if (what === 'all') {
      // After a change of the models that is being saved, or that one would put them back. One that
      // hangs is not waited for: it writes nothing any more.
      await modelChangesDone()
      await withModels(orca, async () => {
        const config = await loadModels(orca)
        for (const profile of config.profiles) await orca.secrets.delete(secretName(profile.id)).catch(() => undefined)
        await orca.storage.delete(MODELS_KEY)
      })
      await orca.storage.delete(RULES_KEY)
      // Confirmations go too: a switch that needs one asks again; what Orca reported is forgotten.
      await orca.storage.delete(CONSENTS_KEY)
      await orca.storage.delete(LOCALE_KEY)
      await orca.storage.delete(PERSONAL_SKILLS_KEY)
      clearPersonalCache()
      forgetActivity()
      launchedPrompts.clear()
      agentStates.clear()
      draftNote = null
      lastHook = null
      void refreshStatusBar(orca)
      await forgetTerminals(orca)
      // The copies of attached files (the panel forgets its list of them as well).
      await clearAttachments().catch((error) => orca.log(`attachments: ${(error as Error).message}`))
    }
    return { ok: true as const }
  })
}

/**
 * Prompts the panel itself started an agent with, for a short while: they are enhanced already, so
 * the auto-enhance hook lets them through (Orca may run it on a launch's prompt like on any other).
 */
const LAUNCH_MEMORY_MS = 120_000
const launchedPrompts = new Map<string, number>()
function wasLaunchedHere(prompt: string): boolean {
  const now = Date.now()
  for (const [text, until] of launchedPrompts) if (until < now) launchedPrompts.delete(text)
  return launchedPrompts.has(terminalSafe(prompt).trim())
}

/** Projects whose context the hook is reading for the next prompt that goes there, each with its read. */
const warming = new Map<string, Promise<void>>()

/**
 * What auto-enhance did last, for the Settings section and the status bar item: a prompt it let
 * through unchanged says why.
 */
let lastHook: HookRecord | null = null
function noteHook(orca: OrcaWorkerApi, record: Omit<HookRecord, 'at'>): void {
  lastHook = { at: Date.now(), ...record }
  if (record.outcome === 'skipped' && record.reason) orca.panels.post('hook.skipped', { agent: record.agent, reason: record.reason })
  // The item says it with the panel closed; the prompt does not wait for it.
  void refreshStatusBar(orca)
}

/** The agent.prompt.before hook, and keeping its project context warm. */
function registerAutoEnhance(orca: OrcaWorkerApi): void {
  // A worker that starts knows of no prompt yet.
  lastHook = null
  orca.panels.handle('hook.last', async () => lastHook)

  orca.hooks.on('agent.prompt.before', async (event, next) => {
    const started = Date.now()
    const wipesBefore = wipes
    const settings = await readSettings(orca)
    const prompt = event.prompt
    if (settings.autoEnhanceMode === 'off' || prompt.trim().length < settings.autoEnhanceMinLength) return
    if (wasLaunchedHere(prompt)) return
    // A prompt that is only a command (`/compact`) has no request to rewrite or to add to: it goes
    // out as it came. Text appended to it would be its arguments.
    if (isBareCommand(prompt)) return
    if (settings.autoEnhanceMode === 'rules') {
      const append = settings.autoEnhanceAppend.trim()
      if (!append || prompt.includes(append)) return
      orca.panels.post('hook.enhanced', { agent: event.agent, mode: 'rules' })
      noteHook(orca, { outcome: 'appended', agent: event.agent })
      return next({ ...event, prompt: `${prompt.trimEnd()}\n\n${append}` })
    }
    try {
      const config = await loadModels(orca)
      // The project the prompt goes to, which need not be the one in focus.
      const place = await hookPlace(orca, event.terminalId)
      // A project that is not in focus has not been read yet: read it now, for the next prompt that
      // goes there (this one has 2 s and goes with the workspace's name alone).
      if (settings.autoEnhanceContext && settings.privacy.allowProjectFiles && place?.workspace && isLocalWorkspace(place.workspace) && !cachedStatic(place.workspace.path, settings.excludePatterns, settings.extraContextFiles)) {
        const root = place.workspace.path
        // Once per project at a time: several tasks sent to one project start one read, not one each.
        let reading = warming.get(root)
        if (!reading) {
          reading = staticParts(root, settings.extraContextFiles, true, settings.privacy.allowGit, undefined, undefined, settings.excludePatterns)
            .then(() => undefined, () => undefined)
            .finally(() => warming.delete(root))
          warming.set(root, reading)
        }
        // Not so a prompt whose first word may be one of that project's commands: rewritten as a
        // sentence, the command would be gone. It waits for the read, a part of the hook's time at
        // most, and goes out as it came when the project is not read by then.
        if (MAY_BE_COMMAND.test(prompt) && !splitLeadCommand(prompt)) {
          await atMost(reading, HOOK_READ_WAIT_MS)
          if (!cachedStatic(root, settings.excludePatterns, settings.extraContextFiles)) {
            orca.log('auto-enhance skipped: the project was not read in time to tell whether the prompt begins with one of its commands')
            noteHook(orca, { outcome: 'skipped', agent: event.agent, reason: msg('hook.may_be_command') })
            return
          }
        }
      }
      const items = settings.autoEnhanceContext ? hookContext(place, settings) : []
      const rules = rulesFor(parseRulesConfig(await orca.storage.get(RULES_KEY).catch(() => null)), place?.where ?? { workspace: null, project: null })
      const cached = settings.autoEnhanceContext && settings.privacy.allowProjectFiles && place?.workspace && isLocalWorkspace(place.workspace) ? cachedStatic(place.workspace.path, settings.excludePatterns, settings.extraContextFiles) : null
      // Which first word is a command, the project's list says when it was read; with no list
      // only a name under a namespace is one (`splitLeadCommand`).
      const lead = splitLeadCommand(prompt, cached?.capabilities.map((cap) => cap.trigger), cached !== null)
      // Only a command as well, by a trigger the project's own list knows (`@agent`).
      if (lead && !lead.rest) return
      // A first word in a command's shape that is not one of these may still be a command: the
      // person's own, the agent's built-in one, one of a project that was not read. Rewritten as a
      // sentence it would be lost, and nobody reads the rewrite before the agent gets it, so the
      // prompt goes out as it came.
      if (!lead && MAY_BE_COMMAND.test(prompt)) {
        orca.log('auto-enhance skipped: the prompt begins with a word that may be a command')
        noteHook(orca, { outcome: 'skipped', agent: event.agent, reason: msg('hook.may_be_command') })
        return
      }
      const system = buildSystemPrompt({
        style: settings.defaultStyle,
        language: settings.outputLanguage,
        customInstructions: settings.customInstructions,
        agent: settings.adaptToAgent ? event.agent : null,
        rules,
        request: prompt,
        activeCommand: lead?.command ?? null,
        hasSkillsCatalog: items.some((entry) => entry.kind === 'skills')
      })
      const list = hookModels(config, settings)
      if (list.length === 0) {
        // The panel's Auto-enhance section warns about this; the prompt goes through unchanged.
        orca.log('auto-enhance skipped: no enabled API model (subscription CLIs are too slow for the hook)')
        noteHook(orca, { outcome: 'skipped', agent: event.agent, reason: msg('hook.no_model') })
        return
      }
      const result = await runChain(
        orca,
        list,
        system,
        buildUserMessage(lead?.rest || prompt, items),
        chainOptions(settings, undefined, { totalMs: HOOK_BUDGET_MS - (Date.now() - started) })
      )
      // Orca types the rewrite into the agent's terminal: no control characters from a model, and
      // never nothing in place of the prompt that was going out.
      const cleaned = cleanOutput(result.text)
      const restored = lead && cleaned ? restoreLeadCommand(lead.command, cleaned) : cleaned
      const enhanced = terminalSafe(restored).trim()
      if (!enhanced) {
        orca.log('auto-enhance skipped: the model returned no prompt')
        noteHook(orca, { outcome: 'skipped', agent: event.agent, reason: msg('hook.empty') })
        return
      }
      const model = result.attempts.find((attempt) => attempt.ok)?.model ?? result.profile.model
      // Orca's prompt goes out all the same after "Delete everything", but is not kept.
      if (wipes === wipesBefore) {
        void addHistory(orca, settings, {
          original: prompt,
          enhanced,
          style: settings.defaultStyle,
          model,
          source: 'hook',
          ...(place?.where.project ? { project: place.where.project } : {})
        }).catch(() => undefined)
      }
      orca.panels.post('hook.enhanced', { agent: event.agent, mode: 'ai', model })
      noteHook(orca, { outcome: 'rewritten', agent: event.agent, model })
      return next({ ...event, prompt: enhanced })
    } catch (error) {
      orca.log(`auto-enhance skipped: ${(error as Error).message}`)
      // Why, in the panel's language where the plugin knows the reason (a model that was too slow, a failed chain).
      const reason = error instanceof ChainError || error instanceof LlmError ? error.text : raw((error as Error).message)
      noteHook(orca, { outcome: 'skipped', agent: event.agent, reason })
      return
    }
  })

  // Keep the prompt-independent context warm, so the hook has it within its 2 s.
  let warmTimer: ReturnType<typeof setTimeout> | null = null
  orca.events.on('workspace.changed', ({ context }) => {
    if (!context) return
    if (warmTimer) clearTimeout(warmTimer)
    warmTimer = setTimeout(async () => {
      try {
        const settings = await readSettings(orca)
        const wantsHook = settings.autoEnhanceMode === 'ai' && settings.autoEnhanceContext
        if (!wantsHook && !atLeast(settings.contextLevel, 'standard')) return
        const workspace = await findFocusedWorkspace(orca, context)
        if (workspace && isLocalWorkspace(workspace) && settings.privacy.allowProjectFiles) {
          await staticParts(workspace.path, settings.extraContextFiles, true, settings.privacy.allowGit, undefined, undefined, settings.excludePatterns)
        }
      } catch (error) {
        orca.log(`context warm-up: ${(error as Error).message}`)
      }
    }, 1500)
  })
}

/**
 * Shows what the shortcut does. Orca shows no answer of a command that a key started, so the status
 * bar item says it, and something that went wrong is a notification as well. A failed run's reason is
 * in the tooltip only: a provider's message can quote the request.
 */
async function showDraft(orca: OrcaWorkerApi, note: typeof draftNote): Promise<void> {
  draftNote = note
  if (draftNoteTimer) clearTimeout(draftNoteTimer)
  draftNoteTimer = null
  if (note && !note.working) {
    draftNoteTimer = setTimeout(() => {
      draftNote = null
      void refreshStatusBar(orca)
    }, DRAFT_NOTE_MS)
    if (orca.host.has('notifications.show')) {
      const lang = await workerLanguage(orca)
      const text = note.text.code === 'draft.failed' ? msg('draft.see_status_bar') : note.text
      const body = render(text, (template, params) => translate(lang, template, params)).trim()
      await orca.host.call('notifications.show', { title: BRAND, body }).catch(() => undefined)
    }
  }
  await refreshStatusBar(orca)
}

/**
 * Orca for one run of the shortcut: the focus stays the workspace it was when the key was pressed
 * (`focused`). Reading the screen and asking a model take seconds, and the person may look at another
 * project by then. All a run reads of "the focused workspace" (its rules, its files, its commands, the
 * project of its entry in the history) stays that of the input. Orca's list of agents answers for the
 * focus as it is now: of it only the agents in that workspace's own terminals are taken.
 */
function withFocus(orca: OrcaWorkerApi, focused: { terminals: readonly { id: string }[] }): OrcaWorkerApi {
  const own = new Set<string | null>(focused.terminals.map((terminal) => terminal.id))
  const call = async (method: string, params: unknown, options: unknown): Promise<unknown> => {
    if (method === 'workspace.readContext') return focused
    if (method !== 'agents.list') return orca.host.call(method as never, params as never, options as never)
    const { agents } = await orca.host.call(method, params as never, options as never)
    return { agents: agents.filter((agent) => own.has(agent.terminalId)) }
  }
  const { api, commands, events, hooks, panels, storage, settings, secrets, grantedCapabilities } = orca
  return {
    ...{ api, commands, events, hooks, panels, storage, settings, secrets, grantedCapabilities },
    log: (message) => orca.log(message),
    host: { call: call as OrcaWorkerApi['host']['call'], has: (method) => orca.host.has(method) }
  }
}

/** The shortcut that enhances the text typed in an agent's own input, in place (src/draft.ts). */
function registerDraft(orca: OrcaWorkerApi): void {
  orca.commands.register('draft.enhance', async () => {
    const wipesBefore = wipes
    const { sendMode } = await readSettings(orca)
    const focused = await orca.host.call('workspace.readContext', {}).catch(() => null)
    const workspace = focused ? await findFocusedWorkspace(orca, focused) : null
    /** Announces a long run, once its prompt is in the input. */
    let announce = () => {}
    const answer = await pressDraft(orca, {
      refused: async () => {
        const { privacy } = await readSettings(orca)
        // "Delete everything" stops the runs there are (forgetDrafts); a press that still reads the screen is none yet.
        if (wipes !== wipesBefore) return msg('draft.stopped')
        return !privacy.allowTerminalRead ? msg('note.terminal_off') : !privacy.allowTerminalSend ? msg('error.send_off') : null
      },
      place: {
        workspaceId: workspace?.id ?? null,
        path: workspace && isLocalWorkspace(workspace) ? workspace.path : null,
        terminals: focused?.terminals.map((terminal) => terminal.id) ?? []
      },
      singleLine: sendMode === 'single-line',
      waiting: async (terminalId) => {
        const { blocked, known } = await agentState(orca, terminalId)
        const last = known ? undefined : agentStates.get(terminalId)
        const name = blocked ?? (last && needsPerson(last.state) ? last.name : null)
        return name ? msg('error.agent_blocked', { name }) : known || last ? null : msg('draft.unsure', { where: raw('') })
      },
      working: async (terminalId) => {
        // Orca's list, or for an agent outside the focused workspace what its last event said.
        await agentState(orca, terminalId)
        return agentStates.get(terminalId)?.state === 'working'
      },
      enhance: async (prompt, terminalId, signal) => {
        const started = Date.now()
        const here = focused ? withFocus(orca, focused) : orca
        // A command the lists do not know is one all the same in an agent's own input: it stays in
        // front like one picked in the panel. With an argument only there is nothing to rewrite, and a
        // model would make a request of it; a command of the lists goes on as in the panel.
        const own = commandInInput(prompt)
        if (own && !own.request) {
          const list = await listedCapabilities(here, await readSettings(orca), workspace?.id ?? null, signal).catch(() => null)
          if (!splitLeadCommand(prompt, list?.items.map((cap) => cap.trigger), true)) return { note: msg('draft.command_short') }
        }
        const result = await enhance(here, { prompt, terminalId, ...(own ? { picked: own.command } : {}), ...(workspace ? { workspaceId: workspace.id } : {}) }, signal, undefined, RUN_LIMITS.totalMs)
        // No model was asked: a prompt that is only a command stays as it is.
        if (!result.profile) return { note: result.notes[0] ?? msg('note.command_only') }
        if (signal.aborted) return { prompt: result.enhanced, kept: false }
        const model = result.attempts.find((attempt) => attempt.ok)?.model ?? result.profile.model
        announce = () => {
          // Stopped after the model had answered: nothing was typed.
          if (!signal.aborted) void notifyDone(orca, result.settings, model, Date.now() - started)
        }
        const { settings, style, project } = result
        const kept = await addHistory(orca, settings, { original: prompt, enhanced: result.enhanced, style, model, source: 'panel', ...(project ? { project } : {}) }).then(
          () => settings.historyLimit > 0 && settings.privacy.saveHistory,
          (error) => {
            orca.log(`history: ${(error as Error).message}`)
            return false
          }
        )
        return { prompt: result.enhanced, kept }
      },
      began: () => void showDraft(orca, { working: true, text: msg('draft.working') }),
      ended: (problem) => {
        void showDraft(orca, problem && { working: false, text: problem })
        if (!problem) announce()
      }
    })
    if (!DRAFT_AT_WORK.has(answer.code)) await showDraft(orca, { working: false, text: answer })
    const lang = await workerLanguage(orca)
    return render(answer, (template, params) => translate(lang, template, params)).trim()
  })
}
/** The answers that are no refusal: the run itself shows what it does. */
const DRAFT_AT_WORK: ReadonlySet<string> = new Set(['draft.working', 'draft.restoring', 'draft.stopped'])

/** Commands and the status bar item. */
function registerCommands(orca: OrcaWorkerApi): void {
  orca.commands.register('auto-enhance.cycle', async () => {
    const { autoEnhanceMode } = await readSettings(orca)
    const next = AUTO_MODES[(AUTO_MODES.indexOf(autoEnhanceMode) + 1) % AUTO_MODES.length]
    await orca.settings.set('autoEnhanceMode', next)
    await refreshStatusBar(orca)
    return modeAnswer(orca, next)
  })

  orca.commands.register('auto-enhance.off', async () => setMode(orca, 'off'))
  orca.commands.register('auto-enhance.rules', async () => setMode(orca, 'rules'))
  orca.commands.register('auto-enhance.ai', async () => setMode(orca, 'ai'))

  orca.commands.register('status-bar.toggle', async () => {
    const all = await orca.settings.get()
    const next = all.statusBarItem === 'hidden' ? 'full' : 'hidden'
    await orca.settings.set('statusBarItem', next)
    await refreshStatusBar(orca)
    return (await workerWords(orca)).bar[next === 'hidden' ? 'hidden' : 'shown']
  })

  orca.settings.onDidChange(({ key }) => {
    if (key === 'autoEnhanceMode' || key === 'statusBarItem' || key === 'uiLanguage' || key === 'fallbackEnabled' || key === 'allowEnvKeys') void refreshStatusBar(orca)
  })
  // The models decide whether "with AI" has anything to ask: the item follows the Models tab.
  orca.storage.onDidChange(({ key }) => {
    if (key === MODELS_KEY) void refreshStatusBar(orca)
  })
  // The panel says which language Orca runs in; the status bar follows when that is news.
  orca.panels.handle('ui.locale', async ({ locale }) => {
    const value = typeof locale === 'string' ? locale.trim().slice(0, 35) : ''
    if (value && (await orca.storage.get(LOCALE_KEY).catch(() => null)) !== value) {
      await orca.storage.set(LOCALE_KEY, value)
      await refreshStatusBar(orca)
    }
    return { ok: true as const }
  })
  void refreshStatusBar(orca)
}

// ---- Orca integrations: what agents do, files saved in the editor, new agents, opening files

/**
 * The switches as the worker may use them now, for the hooks and events that fire often (they must
 * not read settings each time). Refreshed when a setting or a confirmation changes.
 */
let live: Privacy = parsePrivacy({}, {})

async function refreshLive(orca: OrcaWorkerApi): Promise<void> {
  const before = live
  live = (await readSettings(orca).catch(() => null))?.privacy ?? live
  // A switch turned off forgets what it had kept.
  if (before.allowAgentActivity && !live.allowAgentActivity) forgetActivity('agents')
  if (before.allowEditorSaves && !live.allowEditorSaves) forgetActivity('saves')
}

/** The confirmations are read, changed and written back: one change at a time, so none is lost. */
let consentsQueue: Promise<unknown> = Promise.resolve()
function withConsents<T>(change: () => Promise<T>): Promise<T> {
  const next = consentsQueue.then(change, change)
  consentsQueue = next.catch(() => undefined)
  return next
}

/**
 * A confirmation goes with its switch: of the switches in `keys`, one that is off loses its
 * confirmation, so turned on again it asks again. The worker does this itself, since a switch can
 * be turned off in Orca's Settings, or while no panel is open. It looks only when the worker starts
 * and at a switch that has just changed, never while a confirmation is being given: the panel
 * confirms first and turns the switch on after.
 */
async function withdrawConsents(orca: OrcaWorkerApi, keys: Iterable<string>): Promise<void> {
  const asked = [...keys].filter((key): key is PrivacyKey => NEEDS_CONSENT.has(key as PrivacyKey))
  if (asked.length === 0) return
  await withConsents(async () => {
    const [all, stored] = await Promise.all([orca.settings.get(), orca.storage.get(CONSENTS_KEY)])
    const consents = parseConsents(stored)
    const gone = asked.filter((key) => consents[key] === true && all[key] !== true)
    if (gone.length === 0) return
    for (const key of gone) delete consents[key]
    await orca.storage.set(CONSENTS_KEY, consents as JsonValue)
  }).catch((error) => orca.log(`consents: ${(error as Error).message}`))
}

/** A relative path inside a workspace, or null (absolute, parent folders, a secret file). */
function workspacePath(path: unknown): string | null {
  if (typeof path !== 'string') return null
  const clean = path.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  if (!clean || clean.length > 500 || clean.startsWith('/') || /^[a-zA-Z]:/.test(clean) || clean.split('/').includes('..') || isSensitive(clean)) return null
  return clean
}

/** Orca's id of the focused workspace: the panel's, when it knows it, else matched by name and branch. */
async function focusedWorkspaceId(orca: OrcaWorkerApi, hint: unknown): Promise<string | null> {
  const focused = await orca.host.call('workspace.readContext', {}).catch(() => null)
  if (!focused) return null
  return (await findFocusedWorkspace(orca, focused, typeof hint === 'string' ? hint : null))?.id ?? null
}

/** The agent kinds a new agent can be started with: ids as Orca names them (letters, digits, - _). */
const AGENT_KIND = /^[a-z][a-z0-9_-]{0,31}$/
/** The longest prompt Orca's `agent.launch` takes. */
const LAUNCH_PROMPT_MAX = 4096

function registerIntegrations(orca: OrcaWorkerApi): void {
  void withdrawConsents(orca, NEEDS_CONSENT).then(() => refreshLive(orca))
  orca.settings.onDidChange(({ key }) => void withdrawConsents(orca, [key]).then(() => refreshLive(orca)))
  orca.storage.onDidChange(({ key }) => {
    if (key === CONSENTS_KEY) void refreshLive(orca)
  })

  // Observe only: Orca does not wait for agent.tool.after; editor.save.before passes at once.
  // Both say which workspace the agent's terminal is in. That pairing of two ids is always kept: it
  // is how the focused workspace is told from others of its name. What the agent did is kept only
  // while its Privacy switch is on.
  void loadTerminals(orca)
  orca.hooks.on('agent.tool.after', (event) => {
    learnTerminal(orca, event.terminalId, event.workspaceId)
    if (live.allowAgentActivity) recordTool(event)
  })
  orca.events.on('agent.status.changed', (event) => {
    learnTerminal(orca, event.terminalId, event.workspaceId)
    if (event.terminalId) noteAgentState(event.terminalId, event)
    if (live.allowAgentActivity) recordStatus(event)
  })
  orca.hooks.on('editor.save.before', (event) => {
    if (live.allowEditorSaves) recordSave(event)
  })

  /** Which confirmations were given, and which switches need one. */
  orca.panels.handle('consents.get', async () => {
    // After a withdrawal that is under way: the panel asks when it hears a switch change, as the worker does.
    const consents = await withConsents(async () => parseConsents(await orca.storage.get(CONSENTS_KEY).catch(() => null)))
    return { granted: [...NEEDS_CONSENT].filter((key) => consents[key] === true), needed: [...NEEDS_CONSENT] }
  })

  /** The person confirmed (or withdrew) a switch after reading what it allows, in the panel. */
  orca.panels.handle('consent.set', async ({ key, granted }) => {
    if (!NEEDS_CONSENT.has(key as PrivacyKey)) throw hostError(msg('error.invalid_request'), 'invalid_params')
    const consents = await withConsents(async () => {
      const kept = parseConsents(await orca.storage.get(CONSENTS_KEY).catch(() => null))
      if (granted) kept[key as PrivacyKey] = true
      else delete kept[key as PrivacyKey]
      await orca.storage.set(CONSENTS_KEY, kept as JsonValue)
      return kept
    })
    await refreshLive(orca)
    return { granted: [...NEEDS_CONSENT].filter((entry) => consents[entry] === true) }
  })

  /** Starts a new agent in the focused workspace with the enhanced prompt (Privacy, confirmed). */
  orca.panels.handle('agent.launch', async ({ agent, prompt, workspaceId }) => {
    const settings = await readSettings(orca)
    if (!settings.privacy.allowAgentLaunch) throw hostError(msg('error.launch_off'), 'not_permitted')
    if (!orca.host.has('agent.launch')) throw hostError(msg('error.unsupported'), 'unavailable')
    if (typeof agent !== 'string' || !AGENT_KIND.test(agent)) throw hostError(msg('error.invalid_request'), 'invalid_params')
    const text = terminalSafe(String(prompt ?? '')).trim()
    if (!text) throw hostError(msg('error.nothing_to_send'), 'invalid_params')
    // Orca refuses a longer launch prompt with its schema's own sentence, and a prompt cut to fit
    // would start the agent on half a task: said here in words, before Orca is asked.
    if (text.length > LAUNCH_PROMPT_MAX) throw hostError(msg('error.launch_too_long', { count: text.length, max: LAUNCH_PROMPT_MAX }), 'invalid_params')
    const id = await focusedWorkspaceId(orca, workspaceId)
    if (!id) throw hostError(msg('note.no_workspace'), 'invalid_params')
    // This prompt is already enhanced: if Orca runs the auto-enhance hook on it, it goes through as it is.
    launchedPrompts.set(text, Date.now() + LAUNCH_MEMORY_MS)
    const started = await orca.host.call('agent.launch', { workspaceId: id, agent, prompt: text })
    // The new terminal is in that workspace: known from now on, before Orca's first event about it.
    learnTerminal(orca, started.terminalId, id)
    return started
  })

  /** Opens a file of the focused workspace in Orca's editor (a context item the person clicked). */
  orca.panels.handle('editor.open', async ({ path, workspaceId }) => {
    const settings = await readSettings(orca)
    if (!settings.privacy.allowOpenFiles) throw hostError(msg('error.open_off'), 'not_permitted')
    if (!orca.host.has('editor.open')) throw hostError(msg('error.unsupported'), 'unavailable')
    const clean = workspacePath(path)
    if (!clean) throw hostError(msg('error.invalid_request'), 'invalid_params')
    const id = await focusedWorkspaceId(orca, workspaceId)
    if (!id) throw hostError(msg('note.no_workspace'), 'invalid_params')
    return orca.host.call('editor.open', { workspaceId: id, path: clean })
  })
}

/** After a long panel run: a desktop notification that names the model and time, never the prompt. */
async function notifyDone(orca: OrcaWorkerApi, settings: Settings, model: string, ms: number): Promise<void> {
  if (!settings.notifyWhenDone || ms < NOTIFY_AFTER_MS || !orca.host.has('notifications.show')) return
  const lang = await workerLanguage(orca, settings.uiLanguage)
  const body = translate(lang, 'Enhanced prompt ready ({model}, {seconds} s)', { model, seconds: (ms / 1000).toFixed(0) })
  await orca.host.call('notifications.show', { title: BRAND, body }).catch(() => undefined)
}

/**
 * A long panel run that ended in an error is announced too, under the same switch: the person
 * who looked away would wait for a note that never comes. It names the time and where the reason
 * is, never the prompt, and not the error either: a provider's message can quote the request.
 */
async function notifyFailed(orca: OrcaWorkerApi, ms: number): Promise<void> {
  if (ms < NOTIFY_AFTER_MS || !orca.host.has('notifications.show')) return
  // The run's own settings went with its error: they are read again.
  const settings = await readSettings(orca).catch(() => null)
  if (!settings?.notifyWhenDone) return
  const lang = await workerLanguage(orca, settings.uiLanguage)
  const body = translate(lang, 'Enhance failed after {seconds} s. Open the panel to see why.', { seconds: (ms / 1000).toFixed(0) })
  await orca.host.call('notifications.show', { title: BRAND, body }).catch(() => undefined)
}
/** Shorter runs end while the person is still looking at the panel. */
const NOTIFY_AFTER_MS = 8000

export default function activate(orca: OrcaWorkerApi): void {
  registerIntegrations(orca)
  registerRunHandlers(orca)
  registerModelHandlers(orca)
  registerDataHandlers(orca)
  registerAutoEnhance(orca)
  registerCommands(orca)
  registerDraft(orca)
}
