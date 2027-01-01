// state.ts: what the panel knows (its atoms), with no UI in it. The web panel (web/src) draws it and
// the tests read it; actions.ts changes it, view.ts turns it into labels and options, setup.ts wires
// Orca's events to it.
import { atom, derived, read, set, type Atom, type JsonValue } from 'orca'
import { HISTORY_KEY, parseHistory } from '../history.ts'
import { attachmentItemId } from '../image-limits.ts'
import type { RulesConfig } from '../rules.ts'
import { messageIn, plainText, render, type Message } from '../messages.ts'
import { type ContextItemView } from '../presets.ts'
import { t } from '../i18n.ts'
import { type Step } from '../progress.ts'
import { type AttemptView, type HookRecord, type ModelsView, type ProfileInput, type ProjectCapability } from '../protocol.ts'

/** `title` and `state` are an agent's own (working, blocked, waiting, done): view.ts words the label from them. */
export type Target = { terminalId: string; label: string; agent: string | null; title?: string; state?: string }
/** What a notice's button does, as plain data: actions.ts runs it (`runNoticeAction`), the web UI only draws the button. */
export type NoticeAction =
  | { kind: 'history.restore'; id: string }
  | { kind: 'composer.restore'; id: string }
  | { kind: 'send.anyway'; terminalId: string; text: string }
  | { kind: 'send.again'; terminalId: string; text: string }
export type Notice = { tone: 'success' | 'danger' | 'warning' | 'neutral'; text: string; action?: { label: string; run: NoticeAction } } | null
export type Defaults = {
  style: string
  level: string
  pressEnter: boolean
  fallbackEnabled: boolean
  fallbackOn: string
  outputLanguage: string
  autoEnhanceMode: string
  notifyWhenDone: boolean
  /** Read other agents' sessions: how many agents, how many lines each. */
  otherAgents: { agents: number; lines: number }
}
export type Form = Omit<ProfileInput, 'apiKey'> & { apiKey: string }

// Keyed atoms survive hot reloads; `persist: 'plugin'` ones survive panel runs.
export const tab = atom('tab', 'enhance', { persist: 'plugin' })
export const draft = atom('')
export const result = atom('')
export const style = atom<string | null>('style', null, { persist: 'plugin' })
export const level = atom<string | null>('level', null, { persist: 'plugin' })
export const profileChoice = atom('profileChoice', 'auto', { persist: 'plugin' })
/** The model picked for that profile in the composer; '' = the profile's own model. */
export const modelChoice = atom('modelChoice', '', { persist: 'plugin' })
/** Per-prompt output language: 'default' uses the setting. */
export const outputChoice = atom('outputChoice', 'default', { persist: 'plugin' })
/** The context items unticked in the list: left out of the next enhance. Kept with the list (KEPT). */
export const excluded = atom<string[]>([])
export const target = atom<string | null>('target', null)
export const pressEnter = atom<boolean | null>('pressEnter', null)
export const historyRaw = atom<JsonValue>(HISTORY_KEY, [], { persist: 'storage' })
/**
 * Rules tab: rules and structures as the worker last saved them, and its two forms. Saved through the
 * worker (not a storage atom): quick edits in a row could otherwise be undone by a late echo.
 */
export const rulesState = atom<RulesConfig>({ rules: [], structures: [] })
export const ruleDraft = atom('')
export const ruleScope = atom('all')
/** The rule being reworded in its own row (its pencil): its id and what its box holds. Null: none. */
export const ruleEdit = atom<{ id: string; text: string } | null>(null)
export const structureDraft = atom({ name: '', sections: '' })
/** The rule or structure whose Delete was pressed once (`rule:<id>`, `structure:<id>`): its row asks for the second press. */
export const confirmDelete = atom<string | null>(null)
/** The structure picked in the composer's options; '' = the style's own shape. */
export const structureChoice = atom('structureChoice', '', { persist: 'plugin' })
/**
 * Which workspace a terminal belongs to, by Orca's id: learnt from Orca's agent events and from the
 * person's pick, since several workspaces can share a name and branch (all "main", say).
 */
export const terminalWorkspaces = atom<Record<string, string>>('terminalWorkspaces', {}, { persist: 'plugin' })
/** The folders the focused workspace could be, when Orca cannot tell (the person picks one). */
export const workspaceChoices = atom<{ id: string; path: string; project?: string }[]>([])
/** The focused workspace's name as Orca gives it; several projects can share it ("main"). */
export const workspaceName = atom<string | null>(null)
/**
 * The focused project's own name (its repository's name in Orca): what its rules are kept under,
 * and what the panel calls it. Null while it is not known which of several same-named projects this is.
 */
export const projectName = atom<string | null>(null)
export const historyFilter = atom('historyFilter', '')
/** History entries drawn at once; "Show more" adds a page. */
export const HISTORY_PAGE = 50
export const historyShown = atom(HISTORY_PAGE)
/**
 * Which "Clear history" button was pressed once and asks for the second press: the History tab's,
 * or the trash beside the count under "Stored on this machine".
 */
export const confirmClearHistory = atom<'history' | 'settings' | null>(null)
export const form = atom<Form | null>('form', null)
export const detected = atom<{ preset: string; label: string; path: string; added: boolean }[]>([])
export type Catalog = { models: { id: string; label: string; description?: string; isDefault?: boolean; alias?: string }[]; source: string; fetchedAt: number; error?: string; errorText?: Message }
/** Model lists by profile id, or 'form' for the add/edit form. */
export const catalogs = atom<Record<string, Catalog>>({})
export const catalogLoading = atom<Record<string, boolean>>({})
export const CUSTOM_MODEL = '__custom__'
/** Select values cannot be empty: this stands for "the CLI's own default model" (stored as ''). */
export const CLI_DEFAULT = '__cli_default__'
export const toModel = (value: string) => (value === CLI_DEFAULT ? '' : value)
/** The form's model picker is on "Other (type the id)". */
export const customModel = atom(false)
/** The current enhance run: its real steps from the worker, and how it ended. */
export type Run = {
  runId: string
  startedAt: number
  /** The project the run was started in (its key and name): its answer belongs there. */
  workspace?: { key: string | null; name: string | null }
  /** A one-step run ("Send right after enhancing"): the agent its answer is typed into unread, by name. */
  sendTo?: string
  steps: Step[]
  status: 'running' | 'done' | 'error' | 'cancelled'
  error?: string
  finishedAt?: number
  /** The run's share when it ended (failed or cancelled): the bar stops there instead of jumping. */
  endPercent?: number
}
/** The clock the run card reads, moved every half second while a run goes (model estimates grow). */
export const tick = atom(Date.now())
export const run = atom<Run | null>(null)

/** What the Settings tab shows: stored data counts and the switches. */
export const dataSummary = atom<{ history: number; profiles: number; keys: number; catalogs: number } | null>(null)
export const privacy = atom<Record<string, boolean>>({})
/** "Delete everything" asks for a second press. */
export const confirmWipe = atom(false)
/** The Privacy switches the person confirmed in the panel (the worker keeps them); see NEEDS_CONSENT. */
export const consents = atom<string[]>([])
/** The composer's options (style, context, output, Enter) are shown. */
export const optionsOpen = atom('optionsOpen', false, { persist: 'plugin' })
/** The composer's skills & commands drawer is shown (closed by default). */
export const capabilitiesOpen = atom('capabilitiesOpen', false)

/** The composer is in use: a run, a context preview or a send, one at a time. Cancel is drawn while it is `enhance`. */
export const busy = atom<'enhance' | 'preview' | 'send' | null>(null)
/**
 * The Models tab is in use: a test or a save. Its own flag, not `busy`: a test that ends while a
 * prompt is being enhanced must not tell the composer that nothing runs.
 */
export const modelsBusy = atom<'test' | 'save' | null>(null)
export const notice = atom<Notice>(null)
/**
 * What became of the result on screen: typed into which terminal, or why a one-step run held it
 * back. A notice says it for a few seconds; this stays, and the result card shows it for as long as
 * its box holds the text it is about (`of`): view.ts, sendLine.
 */
export type SendNote = { tone: 'success' | 'warning'; text: string; at: number; of: string }
export const sendNote = atom<SendNote | null>(null)
/** `notes`: what the run said it could not do or read (Messages), for the result's card: view.ts, resultNotes. */
export type LastRun = { model: string; profileName: string; ms: number; attempts: AttemptView[]; notes?: (Message | string)[] } | null
export const lastRun = atom<LastRun>(null)
/** Every context item seen for the current draft, so excluded ones stay listed (unchecked). */
export const contextShown = atom<ContextItemView[]>([])
/** Notes are Messages; an older version saved plain strings. */
export const contextNotes = atom<(Message | string)[]>([])
/**
 * The note that asks for ideas and feedback, under a result now and then (view.ts says when): how
 * many prompts were enhanced before it first showed, and when it last showed. Kept by the panel on
 * this machine; nothing about it is sent anywhere.
 */
export type FeedbackAsk = { runs: number; shownAt: number }
export const feedbackAsk = atom<FeedbackAsk>('feedbackAsk', { runs: 0, shownAt: 0 }, { persist: 'plugin' })
/**
 * The person turned the note off ("Don't ask again" in the note, or the switch under Feedback). Kept
 * here and not as a setting in the manifest: Orca counts a new setting as more access and asks every
 * user to approve the update again, and until they do, they get no update at all.
 */
export const feedbackOff = atom('feedbackOff', false, { persist: 'plugin' })
/** The note is on screen: until it is closed, used or turned off, or the next prompt is enhanced. */
export const feedbackShown = atom(false)
/**
 * Files attached in the panel (pasted, dropped or picked): the worker keeps a copy on disk and
 * answers with its path. Images among them are shown to models that read images.
 */
/**
 * `chars`: only on a text file, its length as the panel measured it when it was attached (view.ts,
 * attachedTextChars). A run puts such a file's text in the context; a picture goes by its path.
 */
export type AttachedFile = { path: string; name: string; bytes: number; type: string; chars?: number }
export const files = atom<AttachedFile[]>([])
/**
 * The project something was asked for in. Its key moves with that project's composer (actions.ts:
 * switchWorkspace), so what comes later, a run's answer or an attached file, still finds its project.
 */
export type Home = { key: string | null; name: string | null }
/**
 * Files on their way to the worker, shown with a spinner in the project they were attached in.
 * `undo`: the prompt they were attached to was put away for a history entry (actions.ts: reuse), and
 * they come back with it.
 */
export type Upload = { id: string; name: string; home: Home; undo?: string }
export const uploads = atom<Upload[]>([])
/** The files still on their way to the composer of the project with this key. */
export const uploadsTo = (key: string | null): Upload[] => read(uploads).filter((entry) => entry.undo === undefined && entry.home.key === key)
/** The project of a run that was asked for while a file of its prompt was on its way: it starts once the file is there. Null: none waits. */
export const runWaits = atom<Home | null>(null)

/**
 * Which project (workspace) the composer below belongs to: its key (Orca's workspace id, or
 * `name:<the workspace's name>` when Orca cannot tell the id) and name. The draft, the result and what
 * the last run used belong to that project; switching projects parks them under its key and brings
 * back the new one's.
 */
export const workspaceKey = atom<string | null>(null)
/**
 * The terminals the composer's project was last listed with. Projects Orca cannot tell apart share
 * one `name:` key; a terminal is in one project only, so these tell such projects from each other.
 */
export const composerTerminals = atom<string[]>([])
/** What a project left in the composer, kept while you work in another one. */
export type Slot = {
  name: string | null
  draft: string
  result: string
  lastRun: LastRun
  contextShown: ContextItemView[]
  contextNotes: (Message | string)[]
  excluded: string[]
  files?: AttachedFile[]
  at: number
}
/** Parked composers by project key; the oldest go past MAX_PARKED. */
export const parked = atom<Record<string, Slot>>({})
export const MAX_PARKED = 20

/**
 * The draft, the last result and what the last run used are kept across panel runs (Orca writes
 * `persist: 'plugin'` atoms to panel-state.json in the plugin's data folder) only while "Save history"
 * is on. The panel works on the in-memory atoms above; `put` mirrors them into these saved copies,
 * or empties the copies when saving is off. Same keys as before, so earlier saved values still load.
 */
export const KEPT: [Atom<never>, Atom<never>, unknown][] = [
  [draft, atom('draft', '', { persist: 'plugin' }), ''],
  [result, atom('result', '', { persist: 'plugin' }), ''],
  [lastRun, atom<LastRun>('lastRun', null, { persist: 'plugin' }), null],
  [contextShown, atom<ContextItemView[]>('contextShown', [], { persist: 'plugin' }), []],
  [contextNotes, atom<(Message | string)[]>('contextNotes', [], { persist: 'plugin' }), []],
  // With the list: a list that came back with every box ticked would send what the person left out.
  [excluded, atom<string[]>('excluded', [], { persist: 'plugin' }), []],
  [files, atom<AttachedFile[]>('files', [], { persist: 'plugin' }), []],
  [workspaceKey, atom<string | null>('workspaceKey', null, { persist: 'plugin' }), null],
  [parked, atom<Record<string, Slot>>('parked', {}, { persist: 'plugin' }), {}]
] as never

export const mayKeep = () => read(privacy).saveHistory !== false

/** Sets an atom of KEPT, and its saved copy when saving is allowed. */
export function put<T>(target: Atom<T>, value: T): void {
  set(target, value)
  const pair = KEPT.find(([now]) => (now as unknown) === target)
  if (pair) set(pair[1], (mayKeep() ? value : pair[2]) as never)
}

/** Empties every saved copy (saving turned off, or Delete everything). */
export function forgetSaved(): void {
  for (const [, saved, empty] of KEPT) set(saved, empty as never)
}

/** Rows, named by their ids, for the unticked items that have none: neither one of the list, nor an attached text's own (view.ts: listedContext). */
function missingRows(slot: Pick<Slot, 'excluded' | 'contextShown' | 'files'>): ContextItemView[] {
  const attached = (slot.files ?? []).filter((entry) => typeof entry.chars === 'number').map((entry) => attachmentItemId(entry.path))
  const rows = new Set([...(slot.contextShown ?? []).map((item) => item.id), ...attached])
  return (slot.excluded ?? []).filter((id) => !rows.has(id)).map((id) => ({ id, kind: id.startsWith('attach:') ? 'file' : id.split(':')[0], label: id, chars: 0 }))
}

/**
 * On open: the saved copies become the working values. An unticked item whose row is gone (3.0.1
 * left such ones when a history entry was opened) gets one, still unticked: what the person held
 * back is not sent again without their own tick, and they can see it to tick it.
 */
export function restoreSaved(): void {
  for (const [now, saved] of KEPT) set(now, read(saved))
  const missing = missingRows({ excluded: read(excluded), contextShown: read(contextShown), files: read(files) })
  if (missing.length > 0) put(contextShown, [...read(contextShown), ...missing])
  const slots = Object.entries(read(parked))
  if (slots.some(([, slot]) => missingRows(slot).length > 0)) {
    put(parked, Object.fromEntries(slots.map(([key, slot]) => [key, { ...slot, contextShown: [...(slot.contextShown ?? []), ...missingRows(slot)] }])))
  }
}
export const targets = atom<Target[]>([])
/** Agents of Orca's chat view in the focused workspace: no terminal, so nothing can be typed into them. */
export const chats = atom<{ agent: string | null; state: string }[]>([])
/** Project-local (and opt-in personal) skills, slash commands and subagents. */
export const capabilities = atom<ProjectCapability[]>([])
/**
 * Whether the worker read the project's own list. Only then is a first word the list lacks no
 * command of the project; with no list, a name under a namespace still counts (view.ts: activeLead).
 */
export const capabilitiesKnown = atom(false)
/**
 * The command the person last picked from the "/" menu, the Skills list or the Rules tab. While the
 * composer begins with it, it is a command also when the project's list does not have it (the menu
 * offers starters to a project with none of its own), and a run is told so. In memory.
 */
export const pickedTrigger = atom<string | null>(null)
/** SDD / agent toolkits detected in the focused workspace (spec-kit, openspec, bmad, ecc, claude, skills). */
export const toolkits = atom<string[]>([])
/** Whether opt-in personal skills (`~/.claude`, `~/.agents`, `~/.codex`, `~/.gemini`) are enabled in the worker. */
export const personalSkillsEnabled = atom('personalSkillsEnabled', false)
/**
 * Orca's chat is where the prompt goes, so Send copies it for the person to paste there: an agent
 * runs in the chat view and no listed terminal is picked. Either none is open, or only terminals
 * that run no agent, which are not picked by themselves beside a chat agent (actions.ts:
 * refreshTargets) and can still be chosen in the menu.
 */
export const chatOnly = () => read(chats).length > 0 && !read(targets).some((item) => item.terminalId === read(target))
/** The draft the shown result was made from: while the composer still holds it, Ctrl+Enter sends the result. */
export const resultFor = atom<string | null>(null)
/**
 * "Send right after enhancing": Ctrl+Enter (or the button next to Enhance) enhances and types the
 * result into the agent with no read in between (actions.ts: enhanceAndSend). Off until the person
 * has read what it does and turned it on in Settings. A preference of the panel, not a setting in
 * the manifest: Orca counts a new setting as more access and asks every user to approve again.
 */
export const sendAfterEnhance = atom('sendAfterEnhance', false, { persist: 'plugin' })
/** What auto-enhance did with the last prompt it saw (the worker keeps it in memory), for the Settings section. */
export const hookLast = atom<HookRecord | null>(null)
export const models = atom<ModelsView | null>(null)
export const defaults = atom<Defaults>({
  style: 'balanced',
  level: 'standard',
  pressEnter: false,
  fallbackEnabled: true,
  fallbackOn: 'any',
  outputLanguage: 'auto',
  autoEnhanceMode: 'off',
  notifyWhenDone: false,
  otherAgents: { agents: 4, lines: 80 }
})

export const history = derived(() => parseHistory(read(historyRaw)))
/** The History tab shows every project's entries, or only those written in the project in focus. */
export const historyScope = atom<'all' | 'project'>('historyScope', 'all', { persist: 'plugin' })
/** The entry whose enhanced prompt is shown in place. */
export const historyOpen = atom<string | null>(null)
/** Whether "this project only" can be offered: the project is known and some entry carries one. */
export const historyByProject = derived(() => read(projectName) !== null && read(history).some((entry) => entry.project))
export const filteredHistory = derived(() => {
  const query = read(historyFilter).trim().toLowerCase()
  const here = read(historyScope) === 'project' && read(historyByProject) ? read(projectName) : null
  const list = here === null ? read(history) : read(history).filter((entry) => entry.project === here)
  return query
    ? list.filter((entry) => entry.original.toLowerCase().includes(query) || entry.enhanced.toLowerCase().includes(query))
    : list
})
export const effectiveStyle = derived(() => read(style) ?? read(defaults).style)
export const effectiveLevel = derived(() => read(level) ?? read(defaults).level)
export const effectiveEnter = derived(() => read(pressEnter) ?? read(defaults).pressEnter)
export const enabledProfiles = derived(() => (read(models)?.profiles ?? []).filter((profile) => profile.enabled))

/** A worker Message in the panel's language; a plain string (saved by an older version) as is. */
export function say(text: Message | string): string {
  return typeof text === 'string' ? text : render(text, (template, params) => t(template, params))
}

/**
 * An error in the panel's language. The worker's message comes inside the error's text (Orca passes
 * on a thrown error's code and text only; see messages.ts); without one, the text is shown as it is.
 */
export const message = (error: unknown) => {
  const carried = errorMessage(error)
  if (carried) return say(carried)
  return error instanceof Error ? plainText(error.message) : String(error)
}

/** The worker's message an error carries inside its text (the one place Orca lets it travel), or null. */
export function errorMessage(error: unknown): Message | null {
  return error instanceof Error ? messageIn(error.message) : null
}
