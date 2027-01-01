// Builds the rewriter's project context at a chosen level, within a character budget.
//   off       nothing
//   basic     workspace name/branch, target agent
//   standard  + agent rule files, README digest, stack & commands, repo tree
//   deep      + git status/log/diff, files relevant to the prompt (paths, grep, excerpts), the
//             commands of the packages they are in
//   max       + AI-picked files from the tree, recent output of the agent terminal, and (Privacy
//             "Read other agents' sessions", off by default) the other agents and their sessions
import { posix } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { LlmError, messageOf } from '../llm.ts'
import { english, msg, raw, type Message } from '../messages.ts'
import type { ContextItemView, ContextLevel } from '../presets.ts'
import type { StepReporter } from '../progress.ts'
import type { ProjectCapability } from '../protocol.ts'
import {
  detectToolkits,
  discoverCapabilities,
  discoverPersonalCapabilities,
  findBranchSpecs,
  findInvokedCapability,
  formatCapabilitiesCatalog,
  matchScopedRules,
  mergeCapabilities,
  readCapabilityBody,
  type ScopedRule
} from './ecosystem.ts'
import { compileExcludes, isAgentConfig, isBinaryPath, isExcluded, isPersonalNotes, isSensitive, readText, treeSummary, walkAgentDirs, walkFiles } from './files.ts'
import { changedPaths, gitDiff, gitFiles, gitLog, gitSearch, gitStatus, isGitRepo, statusLinePaths } from './git.ts'
import { readProjectRules } from './instructions.ts'
import { excerpt } from './excerpt.ts'
import { commonAbove, contentScores, pickerList, scoreFiles, testsOf, weightedKeywords, type Keyword } from './relevance.ts'
import { detectStack, isPackageLock, packagesOf, packageStack } from './stack.ts'
import { agentsSummary, MAX_SESSIONS, otherAgents, readSession, SESSION_LINES, type RunWorkspace } from './agents.ts'
import { redactCode, redactFile, redactSecrets } from './secrets.ts'
import { agentActivity, savedFiles } from './activity.ts'
import { forgetTerminal, learnTerminal, loadTerminals, workspacesOfTerminals } from './terminals.ts'
import { namesWorkspace, pathInWorkspaceId, workspaceTitle } from '../workspaces.ts'

export type ContextItem = ContextItemView & { content: string }

const LEVEL_RANK: Record<ContextLevel, number> = { off: 0, basic: 1, standard: 2, deep: 3, max: 4 }
const BUDGET: Record<ContextLevel, number> = { off: 0, basic: 1000, standard: 12_000, deep: 28_000, max: 45_000 }
const RELEVANT_FILES: Record<ContextLevel, number> = { off: 0, basic: 0, standard: 0, deep: 6, max: 10 }

export const atLeast = (level: ContextLevel, min: ContextLevel) => LEVEL_RANK[level] >= LEVEL_RANK[min]

/** A workspace as workspace.list answers it; `project` is its repository's name (host API 1.5). */
export type Workspace = { id: string; name: string; project?: string | null; path: string; branch: string | null; hostId: string | null }
/**
 * What workspace.readContext answers: a name, a branch and the terminals, and no path. The Orcas
 * this was written on give no id either; a newer one does (`workspaceId`, host API 1.9 documents it).
 */
export type Focused = { displayName: string; branch: string; terminals?: readonly { id: string }[]; workspaceId?: string }

/**
 * Whether a workspace's files are on this machine. Orca names this machine's host `local` (older
 * versions left it null); any other host is SSH or WSL, whose files the plugin cannot read.
 */
export const isLocalWorkspace = (workspace: { hostId: string | null }) => workspace.hostId === null || workspace.hostId === 'local'

export type GatherOptions = {
  level: ContextLevel
  prompt: string
  terminalId?: string | null
  terminalLines: number
  exclude: Set<string>
  extraFiles: string[]
  excludePatterns: string
  /**
   * Max level: asks a model to pick files from the list. `terms` are names it would search the code
   * for (the search runs again with them), `by` names the model that answered, for the step's line.
   */
  pickFiles?: (tree: string[], prompt: string) => Promise<string[] | { paths: string[]; terms?: string[]; by?: string }>
  /** Privacy switches: no git commands, no terminal output. */
  allowGit?: boolean
  allowTerminal?: boolean
  /** Max level: the other agents of the workspace and their recent sessions. Off unless true. */
  allowOtherAgents?: boolean
  /** How many other agents, and how many lines of each terminal (defaults: 4 and 80). */
  otherAgentsLimits?: { agents: number; lines: number }
  /** Deep and Max: what the agents did lately (tools and targets, how sessions ended). Off unless true. */
  allowAgentActivity?: boolean
  /** Deep and Max: the files saved lately in Orca's editor (ranked first in the code search). Off unless true. */
  allowEditorSaves?: boolean
  /** Opt-in: personal skills/commands from ~/.claude, ~/.agents, ~/.codex, ~/.gemini. Off unless true. */
  allowPersonalSkills?: boolean
  /** Optional home directory override for tests. */
  personalHomeDir?: string
  /** Progress: called when a step starts, finishes or is skipped. */
  onStep?: StepReporter
  /** Cancel: running git commands are stopped and the gather ends with a cancelled error. */
  signal?: AbortSignal
  /** Orca's id of the focused workspace, when the panel knows it (several may share a name). */
  workspaceId?: string | null
}

/** Ends a gather that was cancelled (between steps, and after any step a cancel cut short). */
function stopIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new LlmError(msg('error.cancelled'), 'cancelled')
}

export type GatherResult = {
  items: ContextItem[]
  notes: Message[]
  root: string | null
  capabilities: ProjectCapability[]
  invokedCapability: ProjectCapability | null
}

/** A context item made outside the gather (the text of an attached file); `why` says why it is as it is (trimmed). */
export function contextItem(id: string, kind: string, label: Message, content: string, why?: Message): ContextItem {
  return item(id, kind, label, content, why)
}

/** `label` is a Message for the panel; the model reads its English text. A file's label is its path. */
const item = (id: string, kind: string, label: Message, content: string, why?: Message): ContextItem => ({
  id,
  kind,
  label: english(label),
  content,
  chars: content.length,
  ...(label.code === 'raw' ? {} : { title: label }),
  ...(why ? { note: english(why), why } : {})
})

/**
 * The workspaces the focused one could be when several share its name and branch (several checkouts
 * on "main", say): the person picks one. Empty when it is clear.
 */
export async function focusedCandidates(orca: OrcaWorkerApi, focused: Focused): Promise<{ id: string; path: string; project?: string }[]> {
  if (!orca.host.has('workspace.list')) return []
  const list = await orca.host.call('workspace.list', {}).catch(() => null)
  const exact: Workspace[] = (list?.workspaces ?? []).filter((ws) => ws.name === focused.displayName && (ws.branch ?? '') === focused.branch && isLocalWorkspace(ws))
  return exact.length > 1 ? exact.map((ws) => ({ id: ws.id, path: ws.path, ...(ws.project ? { project: ws.project } : {}) })) : []
}

/**
 * The one listed workspace an id names that still fits the focus (its name or its branch), or null.
 * An id from an event names a workspace by its path, and a path can exist on two hosts: then the
 * one that fits both name and branch, and nothing when that is still more than one.
 */
function fittingWorkspace(workspaces: readonly Workspace[], id: string, focused: Focused): Workspace | null {
  const named = workspaces.filter((ws) => namesWorkspace(id, ws) && (ws.name === focused.displayName || (ws.branch ?? '') === focused.branch))
  if (named.length === 1) return named[0]
  const both = named.filter((ws) => ws.name === focused.displayName && (ws.branch ?? '') === focused.branch)
  return both.length === 1 ? both[0] : null
}

/**
 * Whether Orca named the focused workspace by an id of its own, in one of the two shapes its
 * workspace ids have (`identity:…`, `…::<path>`): a listed workspace answers to such an id or does
 * not (`namesWorkspace`). An id of any other shape says nothing either way.
 */
function namedByOrca(focused: Focused): boolean {
  const id = typeof focused.workspaceId === 'string' ? focused.workspaceId : ''
  return id.startsWith('identity:') || pathInWorkspaceId(id) !== null
}

/**
 * The focused workspace's entry in workspace.list. Orca gives the focus only a name and a branch,
 * so it is found by its terminals first: Orca said which workspace each agent's terminal is in
 * (terminals.ts). Then by what the panel knows, then by name and branch when only one fits, which
 * only a whole list can show.
 */
export async function findFocusedWorkspace(
  orca: OrcaWorkerApi,
  focused: Focused,
  /** What the panel knows this workspace as: ids it noted from Orca's events, or the folder the person picked. */
  hint?: string | readonly string[] | null
): Promise<Workspace | null> {
  if (!orca.host.has('workspace.list')) return null
  try {
    const list = await orca.host.call('workspace.list', {})
    const workspaces: Workspace[] = list.workspaces
    const terminals = (focused.terminals ?? []).map((terminal) => terminal.id)
    // What an earlier run of the worker kept is read once; a lookup right after a start waits for it.
    await loadTerminals(orca)
    // A newer Orca names the focused workspace itself: then there is nothing to work out. It must
    // still be a listed workspace that fits the focus, like every other id.
    if (typeof focused.workspaceId === 'string' && focused.workspaceId) {
      const named = fittingWorkspace(workspaces, focused.workspaceId, focused)
      if (named) {
        for (const terminal of terminals) learnTerminal(orca, terminal, focused.workspaceId)
        return named
      }
    }
    for (const id of workspacesOfTerminals(terminals)) {
      const said = fittingWorkspace(workspaces, id, focused)
      if (said) {
        // A terminal is in one workspace only: the others of this workspace are in it too.
        for (const terminal of terminals) learnTerminal(orca, terminal, id)
        return said
      }
    }
    // The panel's notes also hold the person's pick, which can be wrong: after what Orca said.
    for (const id of typeof hint === 'string' ? [hint] : (hint ?? [])) {
      const hinted = fittingWorkspace(workspaces, id, focused)
      if (hinted) return hinted
    }
    // Nothing said which workspace this is; what is left is its name and its branch. A list Orca
    // cut short need not hold the focused workspace, and when Orca named the focus by an id that
    // led to none of the listed ones it is not among them: the only one called the same is then
    // another project, and is not taken for it.
    if (list.truncated || namedByOrca(focused)) return null
    const exact = workspaces.filter((ws) => ws.name === focused.displayName && (ws.branch ?? '') === focused.branch)
    if (exact.length === 1) return exact[0]
    const byBranch = focused.branch ? workspaces.filter((ws) => ws.branch === focused.branch) : []
    if (byBranch.length === 1) return byBranch[0]
    const byName = workspaces.filter((ws) => ws.name === focused.displayName)
    return byName.length === 1 ? byName[0] : null
  } catch {
    return null
  }
}

/**
 * The workspace a terminal is in, when Orca said so (terminals.ts) and exactly one listed workspace
 * carries that id; null otherwise. For a prompt that goes to one terminal, which need not be in the
 * focused workspace.
 *
 * What was kept is what Orca said at some time, and it stays in storage across restarts. `focused`
 * (Orca's focus as it is now) is the one check there is: a terminal Orca lists in the focused
 * workspace is in that workspace, so a pairing that does not fit the focus is an old one (the id
 * went to a new terminal). It is dropped, and the answer is null: the caller takes the focus.
 */
export async function workspaceOfTerminal(orca: OrcaWorkerApi, terminalId: string, focused?: Focused | null): Promise<Workspace | null> {
  if (!terminalId || !orca.host.has('workspace.list')) return null
  await loadTerminals(orca)
  const ids = workspacesOfTerminals([terminalId])
  if (ids.length === 0) return null
  const list = await orca.host.call('workspace.list', {}).catch(() => null)
  const workspaces: Workspace[] = list?.workspaces ?? []
  const inFocus = focused?.terminals?.some((terminal) => terminal.id === terminalId) ?? false
  for (const id of ids) {
    if (focused && inFocus) {
      const fits = inFocusedWorkspace(workspaces, id, focused)
      // Dropped only on what a whole list said: a list that failed or was cut short proves nothing.
      if (!fits && list && !list.truncated) forgetTerminal(orca, terminalId)
      return fits
    }
    const named = workspaces.filter((ws) => namesWorkspace(id, ws))
    if (named.length === 1) return named[0]
  }
  return null
}

/**
 * The listed workspace an id names when that workspace can be the focused one: the very workspace
 * a newer Orca names as the focus, else one with the focus's name and its branch (both, unlike
 * `fittingWorkspace`: this decides whether a kept pairing is still true). Several projects can
 * share both ("main" on "main"); among those a pairing cannot be checked, and is taken as it is.
 */
function inFocusedWorkspace(workspaces: readonly Workspace[], id: string, focused: Focused): Workspace | null {
  const named = workspaces.filter((ws) => namesWorkspace(id, ws))
  const fits =
    typeof focused.workspaceId === 'string' && focused.workspaceId
      ? named.filter((ws) => namesWorkspace(focused.workspaceId!, ws))
      : named.filter((ws) => ws.name === focused.displayName && (ws.branch ?? '') === focused.branch)
  return fits.length === 1 ? fits[0] : null
}

/**
 * The name a project's rules are kept under (rules.ts): its repository's name in Orca, since the
 * workspace's own name is "main" for every project's first checkout. `workspace` is the listed
 * workspace when it is known which one it is, `focused` Orca's focus when the question is about
 * the focused one.
 *
 * Where Orca gives the workspace no project name, its own name stands for the project only while
 * no other listed workspace is called the same. Null (the project is unknown: no project's rule
 * is followed, nothing is kept under a name) when another one is, when it is not known which of
 * several workspaces of that name is open, and when the list could not be read or was cut short,
 * which shows nothing about who else has the name. Where Orca has no list of workspaces at all
 * (an older Orca), the workspace's name is all there is.
 */
export async function projectNameOf(orca: OrcaWorkerApi, focused: Focused | null, workspace: Workspace | null): Promise<string | null> {
  const given = workspace?.project?.trim()
  if (given) return given
  const name = workspace?.name ?? focused?.displayName
  if (!name) return null
  if (!orca.host.has('workspace.list')) return name
  const list = await orca.host.call('workspace.list', {}).catch(() => null)
  if (!list || list.truncated) return null
  // As in findFocusedWorkspace: when Orca named the focus by an id that led to no listed
  // workspace, it is none of the listed ones, and their names say nothing about it.
  if (!workspace && focused && namedByOrca(focused)) return null
  return list.workspaces.filter((ws) => ws.name === name).length > 1 ? null : name
}

/** Where a run's rules apply: the focused workspace's name, and its project's. */
export async function focusedProject(orca: OrcaWorkerApi, hint?: string | readonly string[] | null): Promise<{ workspace: string | null; project: string | null }> {
  const focused = await orca.host.call('workspace.readContext', {}).catch(() => null)
  if (!focused) return { workspace: null, project: null }
  return { workspace: focused.displayName, project: await projectNameOf(orca, focused, await findFocusedWorkspace(orca, focused, hint)) }
}

// ---- prompt-independent parts, cached per workspace root (also what the hook uses) ----

export type StaticParts = {
  at: number
  /** How it was read: whether git might run, the "Exclude patterns", which no path in it matches, and the files the person always includes. */
  readWith: { git: boolean; patterns: string; always: string }
  files: string[]
  /** Lock files, also those the patterns hold back: only asked whether they are there (`detectStack`). */
  locks: string[]
  isGit: boolean
  items: ContextItem[]
  capabilities: ProjectCapability[]
  toolkits: string[]
  scopedRules: ScopedRule[]
}
/** By the project's folder: one entry for each way it was read (`readWith`). */
const staticCache = new Map<string, StaticParts[]>()
const STATIC_TTL_MS = 90_000

/**
 * What was last read of a project, for the hook. A project has an entry for each way it was read
 * ("Run git" on or off, the "Exclude patterns" of the read): the one read last is the answer, so an
 * old read from before a switch was turned never stands in front of the one made since. With
 * `excludePatterns` given, only a read made with those very patterns is an answer: what they name
 * now is in nothing that is handed out. So it is with `extraFiles` ("Always include files"): a
 * file taken off the list is in no answer.
 */
export function cachedStatic(root: string, excludePatterns?: string, extraFiles?: readonly string[]): StaticParts | null {
  let hit: StaticParts | null = null
  for (const entry of staticCache.get(root) ?? []) {
    if (excludePatterns !== undefined && entry.readWith.patterns !== excludePatterns) continue
    if (extraFiles !== undefined && entry.readWith.always !== extraFiles.join('\n')) continue
    if (!hit || entry.at > hit.at) hit = entry
  }
  return hit && Date.now() - hit.at < STATIC_TTL_MS * 4 ? hit : null
}

export async function staticParts(
  root: string,
  extraFiles: string[],
  fresh = false,
  allowGit = true,
  signal?: AbortSignal,
  /** How far the read has got, 0-1 (progress bar). */
  onProgress: (fraction: number) => void = () => undefined,
  /** The person's "Exclude patterns": a path one of them matches is not read, listed or counted. */
  excludePatterns = ''
): Promise<StaticParts> {
  const sameRead = (entry: StaticParts) => entry.readWith.git === allowGit && entry.readWith.patterns === excludePatterns
  const hit = staticCache.get(root)?.find(sameRead)
  // A read made with another "Always include files" list is no answer. It is replaced, not kept
  // beside the new one: what was taken off the list must not come back with it.
  const always = extraFiles.join('\n')
  if (hit && hit.readWith.always === always && !fresh && Date.now() - hit.at < STATIC_TTL_MS) return hit
  const patterns = compileExcludes(excludePatterns)
  const allowed = (file: string) => !isExcluded(file, patterns)
  const isGit = allowGit && (await isGitRepo(root, signal))
  onProgress(0.15)
  // Rule files, skills, commands and the names of MCP servers are also looked for in the agent
  // folders, which git often ignores (a local `.claude/`, `.mcp.json`). What that walk finds
  // serves this discovery only: it is not added to the project's file list, which feeds the tree,
  // the relevance pick and the quoted files, so a file git ignores is never listed or quoted.
  // Without git the list comes from a walk that keeps out what the project's .gitignore files
  // name, so the same holds there.
  const [gitListed, agentListed] = await Promise.all([isGit ? gitFiles(root, signal) : null, walkAgentDirs(root, signal)])
  const listed = gitListed ?? (await walkFiles(root, undefined, undefined, signal))
  // A cancelled read is incomplete: never cache it.
  stopIfCancelled(signal)
  onProgress(0.5)
  const files = listed.filter((file) => !isSensitive(file) && !isAgentConfig(file) && !isPersonalNotes(file) && allowed(file))
  const known = [...new Set([...listed, ...agentListed])].filter((file) => !isSensitive(file) && allowed(file))
  // A file the person lists under "Always include files" is held back by a pattern like any other,
  // however its path is written (`docs//plan.md`, `.\docs\plan.md`).
  const [rulesResult, capabilities, stack] = await Promise.all([
    readProjectRules(root, known, extraFiles.filter((file) => allowed(posix.normalize(file.replace(/\\/g, '/')))), 9000),
    discoverCapabilities(root, known),
    detectStack(root, known, listed)
  ])
  const items: ContextItem[] = []
  for (const rule of rulesResult.items) {
    items.push(item(`${rule.kind}:${rule.name}`, rule.kind, raw(rule.name), rule.content))
  }
  onProgress(0.8)
  if (capabilities.length > 0) {
    const catalog = formatCapabilitiesCatalog(capabilities)
    if (catalog) items.push(item('skills', 'skills', msg('label.skills', { count: capabilities.length }), catalog))
  }
  if (stack) items.push(item('stack', 'stack', msg('label.stack'), stack))
  if (files.length > 0) items.push(item('tree', 'tree', msg('label.tree', { count: files.length }), treeSummary(files)))
  stopIfCancelled(signal)
  const parts: StaticParts = {
    at: Date.now(),
    readWith: { git: allowGit, patterns: excludePatterns, always },
    files,
    locks: listed.filter(isPackageLock),
    isGit,
    items,
    capabilities,
    toolkits: detectToolkits(known),
    scopedRules: rulesResult.scoped
  }
  // In place of the entry read the same way; one too old to be an answer goes as well.
  const others = (staticCache.get(root) ?? []).filter((entry) => !sameRead(entry) && parts.at - entry.at < STATIC_TTL_MS * 4)
  staticCache.set(root, [...others, parts])
  return parts
}

// ---- the full gather ----

export async function gatherContext(orca: OrcaWorkerApi, options: GatherOptions): Promise<GatherResult> {
  const { level } = options
  const step: StepReporter = options.onStep ?? (() => undefined)
  const items: ContextItem[] = []
  const notes: Message[] = []
  if (level === 'off') return { items, notes, root: null, capabilities: [], invokedCapability: null }

  const { signal } = options
  stopIfCancelled(signal)
  step('workspace', 'running')
  const focused = await orca.host.call('workspace.readContext', {}).catch(() => null)
  // Which of Orca's workspaces this is: its project's name for the label, its folder from Standard on.
  const workspace = focused ? await findFocusedWorkspace(orca, focused, options.workspaceId) : null
  const title = focused ? workspaceTitle(focused.displayName, workspace?.project) : undefined
  if (focused) {
    items.push(item('workspace', 'workspace', msg('label.workspace'), `${title}${focused.branch ? ` (branch ${focused.branch})` : ''}`))
  } else {
    notes.push(msg('note.no_workspace'))
  }
  if (options.terminalId) {
    const agents = await orca.host.call('agents.list', {}).catch(() => null)
    const agent = agents?.agents.find((entry) => entry.terminalId === options.terminalId)
    if (agent?.agent) items.push(item('agent', 'agent', msg('label.agent'), `${agent.agent} (${agent.state})`))
  }
  step('workspace', 'done', title)

  let root: string | null = null
  let projectCapabilities: ProjectCapability[] = []
  let invokedCapability: ProjectCapability | null = null
  if (atLeast(level, 'standard')) step('project', 'running')
  if (focused && atLeast(level, 'standard')) {
    if (!workspace) {
      notes.push(msg('note.workspace_unknown'))
    } else if (!isLocalWorkspace(workspace)) {
      notes.push(msg('note.remote'))
    } else {
      root = workspace.path
    }
  }
  // Files saved lately in Orca's editor (paths inside this workspace, made relative to it), without
  // those the person's "Exclude patterns" hold back.
  const excludes = compileExcludes(options.excludePatterns)
  const saved =
    root && workspace && options.allowEditorSaves === true && atLeast(level, 'deep')
      ? savedFiles(workspace)
          .map((path) => relativeTo(root as string, path))
          .filter((path): path is string => path !== null && !isSensitive(path) && !isExcluded(path, excludes))
      : []

  const personalCapabilities = options.allowPersonalSkills === true ? await discoverPersonalCapabilities(options.personalHomeDir, signal) : []

  if (root) {
    stopIfCancelled(signal)
    const parts = await staticParts(root, options.extraFiles, false, options.allowGit !== false, signal, (fraction) => step('project', 'running', undefined, fraction), options.excludePatterns)
    items.push(...parts.items)
    projectCapabilities = parts.capabilities
    step('project', 'done', String(parts.files.length))
    if (atLeast(level, 'deep')) {
      items.push(...(await dynamicParts(root, parts, options, notes, saved, focused?.branch ?? workspace?.branch)))
      if (saved.length > 0 && !options.exclude.has('saved')) items.push(item('saved', 'saved', msg('label.saved'), saved.map((path) => `- ${path}`).join('\n')))
      const activity = workspace && options.allowAgentActivity === true && !options.exclude.has('activity') ? agentActivity(workspace) : ''
      if (activity) items.push(item('activity', 'activity', msg('label.activity'), activity))
    }
  } else if (atLeast(level, 'standard')) {
    step('project', 'skipped')
    if (atLeast(level, 'deep')) {
      step('git', 'skipped')
      step('search', 'skipped')
    }
    if (level === 'max') step('pick', 'skipped')
  }

  // Progressive disclosure: only load the full body of a project or personal skill/command when the prompt invokes it.
  const capabilities = mergeCapabilities(projectCapabilities, personalCapabilities)
  invokedCapability = findInvokedCapability(options.prompt, capabilities)
  if (invokedCapability && !options.exclude.has(`skill:${invokedCapability.path}`)) {
    const body = await readCapabilityBody(root, invokedCapability, 2500, options.personalHomeDir)
    if (body) items.push(item(`skill:${invokedCapability.path}`, 'skill', raw(invokedCapability.path), body, msg('why.invoked')))
  }

  if (level === 'max' && options.allowTerminal === false) notes.push(msg('note.terminal_off'))
  // An unticked item is not read at all (not just left out afterwards).
  const readTerminal =
    level === 'max' && options.allowTerminal !== false && Boolean(options.terminalId) && options.terminalLines > 0 && !options.exclude.has('terminal')
  if (level === 'max' && !readTerminal) step('terminal', 'skipped')
  if (readTerminal && options.terminalId) {
    step('terminal', 'running')
    stopIfCancelled(signal)
    const read = await orca.host
      .call('terminal.read', { terminalId: options.terminalId, maxLines: options.terminalLines }, signal ? { signal } : undefined)
      .catch(() => null)
    stopIfCancelled(signal)
    const lines = (read?.lines ?? []).map((line) => line.trimEnd()).filter(Boolean)
    if (lines.length > 0) {
      const title = focused?.terminals.find((t) => t.id === options.terminalId)?.title ?? 'agent terminal'
      // What a terminal printed can hold a key or a password: masked like the other agents' sessions.
      items.push(item('terminal', 'terminal', msg('label.terminal', { name: title }), redactSecrets(lines.join('\n'))))
    }
    step('terminal', 'done', String(lines.length))
  }

  if (level === 'max' && options.allowOtherAgents === true) {
    items.push(...(await otherAgentItems(orca, options, step, focused, workspace)))
  }

  stopIfCancelled(signal)
  return {
    items: fitBudget(items.filter((entry) => !options.exclude.has(entry.id)), BUDGET[level]),
    notes,
    root,
    capabilities,
    invokedCapability
  }
}

/** A path inside `root`, relative to it with forward slashes; null for a path outside it. */
export function relativeTo(root: string, path: string): string | null {
  const norm = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '')
  const base = norm(root)
  const full = norm(path)
  if (!/^([a-zA-Z]:)?\//.test(full)) return full.includes('..') ? null : full.replace(/^\.\//, '')
  const same = process.platform === 'win32' ? full.toLowerCase().startsWith(`${base.toLowerCase()}/`) : full.startsWith(`${base}/`)
  return same ? full.slice(base.length + 1) : null
}

const SPEC_OR_DOC = /^(?:docs|specs|openspec|\.openspec|\.specify\/memory|_bmad-output)\//i

async function dynamicParts(
  root: string,
  parts: StaticParts,
  options: GatherOptions,
  notes: Message[],
  /** Files the person saved lately: ranked like changed files. */
  saved: string[] = [],
  branch?: string | null
): Promise<ContextItem[]> {
  const out: ContextItem[] = []
  const patterns = compileExcludes(options.excludePatterns)
  const alreadyIncluded = new Set(parts.items.filter((entry) => entry.kind === 'rules' || entry.kind === 'spec' || entry.kind === 'skill').map((entry) => entry.label))

  // Branch-matched Spec Kit (`specs/<branch>/*`) or OpenSpec (`openspec/changes/<branch>/*`) files.
  const branchSpecs = findBranchSpecs(parts.files, branch)
  if (branchSpecs.length > 0) {
    const specReads = await Promise.all(
      branchSpecs
        .filter((path) => !options.exclude.has(`spec:${path}`) && !alreadyIncluded.has(path))
        .map(async (path) => ({ path, text: await readText(root, path) }))
    )
    for (const { path, text } of specReads) {
      if (!text?.trim()) continue
      const masked = redactCode(text.trim())
      const content = masked.length > 1800 ? `${masked.slice(0, 1800)}\n…(truncated)` : masked
      out.push(item(`spec:${path}`, 'spec', raw(path), content, msg('why.branch_spec')))
      alreadyIncluded.add(path)
    }
  }

  // Prose files compete with code when they live under docs/ or SDD spec folders; rule/spec files already read are skipped.
  const isProse = (file: string) => /\.(md|mdx|rst|txt)$/i.test(file)
  const files = parts.files.filter((file) => {
    if (isExcluded(file, patterns) || isBinaryPath(file) || alreadyIncluded.has(file)) return false
    return !isProse(file) || SPEC_OR_DOC.test(file)
  })
  let changed = new Set<string>()
  const step: StepReporter = options.onStep ?? (() => undefined)

  const { signal } = options
  stopIfCancelled(signal)
  if (parts.isGit) {
    step('git', 'running')
    const skip = (id: string) => options.exclude.has(id)
    // Status, log and diff are independent reads: run them side by side (a large repository spends
    // most of this step waiting on git). Status also ranks changed files, so it is read even unticked.
    const diffChars = options.level === 'max' ? 9000 : 5000
    // Each of the three reads that finishes is a third of the step.
    let finished = 0
    const counted = <T>(read: Promise<T> | T): Promise<T> =>
      Promise.resolve(read).then((value) => {
        finished++
        if (finished < 3) step('git', 'running', undefined, finished / 3)
        return value
      })
    const [status, log, diff] = await Promise.all([
      counted(gitStatus(root, signal)),
      counted(skip('git:log') ? null : gitLog(root, 6, signal)),
      counted(skip('git:diff') ? null : gitDiff(root, diffChars, (path) => !isExcluded(path, patterns) && !isPersonalNotes(path), signal))
    ])
    stopIfCancelled(signal)
    if (status && !skip('git:status') && (status.changed.length > 0 || status.branchLine)) {
      const shown = status.changed.filter((line) => !statusLinePaths(line).some((path) => isSensitive(path) || isPersonalNotes(path) || isExcluded(path, patterns)))
      out.push(
        item(
          'git:status',
          'git',
          msg('label.status', { count: shown.length }),
          [status.branchLine && `## ${status.branchLine}`, ...shown.slice(0, 60)].filter(Boolean).join('\n')
        )
      )
    }
    if (status) changed = new Set([...changedPaths(status.changed), ...saved])
    if (log?.trim()) out.push(item('git:log', 'git', msg('label.log'), log.trim()))
    if (diff) out.push(item('git:diff', 'git', msg('label.diff'), `${diff.stat}\n\n${diff.diff}`))
    step('git', 'done', String(changed.size))
  } else {
    notes.push(msg('note.not_git'))
    step('git', 'skipped')
    changed = new Set(saved)
  }

  stopIfCancelled(signal)
  step('search', 'running')
  let words: Keyword[] = weightedKeywords(options.prompt)
  /** Each word searched for so far: the files it is in, and those that declare a name with it. */
  const searched: { weight: number; counts: Map<string, number>; declared: Map<string, number> }[] = []
  const search = async (targets: Keyword[]) => {
    if (!parts.isGit || targets.length === 0) return
    const { counts, declared, cut } = await gitSearch(root, targets.map((entry) => entry.word), commonAbove(files.length), signal)
    targets.forEach((entry, index) => searched.push({ weight: entry.weight, counts: counts[index], declared: declared[index] }))
    if (cut && !signal?.aborted && !notes.some((note) => note.code === 'note.search_cut')) notes.push(msg('note.search_cut'))
  }
  const mentionsTests = /\btest|spec|kiểm thử/i.test(options.prompt)
  const rank = () => {
    const weights = searched.map((entry) => entry.weight)
    const content = contentScores(searched.map((entry) => entry.counts), files.length, weights)
    const declared = contentScores(searched.map((entry) => entry.declared), files.length, weights)
    return scoreFiles(files, words, content, changed, mentionsTests, declared)
  }
  type Picked = { path: string; why: Message }
  const best = (list: { path: string }[]): Picked[] => list.slice(0, RELEVANT_FILES[options.level]).map(({ path }) => ({ path, why: msg('why.keyword') }))
  await search(words.filter((entry) => entry.word.length >= 4).slice(0, 8))
  stopIfCancelled(signal)
  const scored = rank()
  let picked = best(scored)

  step('search', 'done', String(picked.length))
  // The picker reads the names of the project's files, which is what the tree item shows. With
  // that item unticked no model gets them: the files are those the ranking found, and the step
  // is marked as skipped.
  const pickFiles = options.exclude.has('tree') ? undefined : options.pickFiles
  if (options.level === 'max' && !pickFiles) {
    // The person's own untick skipped a picker this run had: say so, it is no failure.
    if (options.pickFiles) notes.push(msg('note.picker_tree_unticked'))
    step('pick', 'skipped')
  }
  if (options.level === 'max' && pickFiles) {
    step('pick', 'running')
    try {
      const answer = await pickFiles(pickerList(scored.map((entry) => entry.path), files), options.prompt)
      const chosen = Array.isArray(answer) ? answer : answer.paths
      // The names the model would look for are searched too: a request in the person's own language
      // shares few words with the code. The files the search found are ranked again with them.
      const known = new Set(words.map((entry) => entry.word))
      const terms = weightedKeywords((Array.isArray(answer) ? [] : (answer.terms ?? [])).join('\n'), 6).filter((entry) => entry.word.length >= 4 && !known.has(entry.word))
      if (terms.length > 0) {
        await search(terms)
        stopIfCancelled(signal)
        words = [...words, ...terms]
        picked = best(rank())
      }
      // The model's choice comes first: measured on past commits, it holds more of the right files than
      // the search's best, and the end of the list is what a full context cuts off.
      const first = [...new Set(chosen)].filter((path) => files.includes(path)).slice(0, 8)
      picked = [...first.map((path) => picked.find((entry) => entry.path === path) ?? { path, why: msg('why.ai') }), ...picked.filter((entry) => !first.includes(entry.path))]
      // The step's line names the model that got the prompt and the file list, when the caller
      // says which it was (`by`); else how many files are chosen now.
      step('pick', 'done', (Array.isArray(answer) ? undefined : answer.by) || String(picked.length))
    } catch (error) {
      stopIfCancelled(signal)
      notes.push(msg('note.picker_skipped', { reason: messageOf(error) }))
      step('pick', 'skipped')
    }
  }

  // In a monorepo the commands that check a change are those of the package it is in, not the root's.
  stopIfCancelled(signal)
  for (const folder of packagesOf(picked.slice(0, 3).map((entry) => entry.path), parts.files).slice(0, 2)) {
    if (options.exclude.has(`stack:${folder}`)) continue
    const stack = await packageStack(root, folder, parts.files, parts.locks)
    if (stack) out.push(item(`stack:${folder}`, 'stack', msg('label.package', { path: folder }), stack.length > 1500 ? `${stack.slice(0, stack.lastIndexOf('\n', 1500))}\n…` : stack))
  }

  const perFile = options.level === 'max' ? 1800 : 1400
  for (const entry of picked) {
    if (options.exclude.has(`file:${entry.path}`)) continue
    const text = await readText(root, entry.path)
    if (!text) continue
    // A key that sits in a source file is masked where it is certainly one; the code around it
    // stays. A file that is not program code (a configuration, a shell script) is masked by the
    // names of its values as well. Before the lines are picked and cut to width: a key the cut
    // would split is not recognised (a masked value keeps its line breaks, so the line numbers
    // still hold).
    const quoted = excerpt(redactFile(entry.path, text), words, perFile)
    const tests = testsOf(entry.path, parts.files)
    out.push(item(`file:${entry.path}`, 'file', raw(entry.path), tests.length > 0 ? `(tests: ${tests.join(', ')})\n${quoted}` : quoted, entry.why))
  }
  // Path-scoped modular rules (`.claude/rules/`, `.cursor/rules/`, `.github/instructions/`) matching active files.
  const activeFiles = [...new Set([...picked.map((entry) => entry.path), ...changed])]
  for (const rule of matchScopedRules(parts.scopedRules, activeFiles)) {
    if (options.exclude.has(`rules:${rule.path}`)) continue
    out.push(item(`rules:${rule.path}`, 'rules', raw(rule.path), rule.content, msg('why.scoped_rule')))
  }
  if (words.length > 0 && picked.length === 0) {
    notes.push(msg('note.no_files'))
  }
  return out
}

/**
 * Whether the workspace in focus now is the one a run began in: by Orca's id of it when the focus
 * carries one, else by its name, its branch and a terminal the two answers share (several projects
 * can have one name and one branch).
 */
function stillFocused(began: Focused | null, now: Focused | null, workspace: Workspace | null): boolean {
  if (!began || !now) return false
  if (workspace && typeof now.workspaceId === 'string' && now.workspaceId) return namesWorkspace(now.workspaceId, workspace)
  if (now.displayName !== began.displayName || now.branch !== began.branch) return false
  const terminals = new Set((began.terminals ?? []).map((terminal) => terminal.id))
  return (now.terminals ?? []).some((terminal) => terminals.has(terminal.id))
}

/**
 * The other agents of the workspace the run began in (not the one the prompt goes to): one summary item, then
 * the newest output of each, as many as the person set (OTHER_AGENTS_LIMITS). An unticked item is not read; no other agent, or an
 * Orca without these calls, adds nothing and says nothing.
 */
async function otherAgentItems(
  orca: OrcaWorkerApi,
  options: GatherOptions,
  step: StepReporter,
  /** What Orca had in focus when the run began, and that workspace's entry in workspace.list. */
  focused: Focused | null,
  workspace: Workspace | null
): Promise<ContextItem[]> {
  const { signal } = options
  if (options.exclude.has('agents')) {
    step('agents', 'skipped')
    return []
  }
  step('agents', 'running')
  stopIfCancelled(signal)
  const limits = options.otherAgentsLimits ?? { agents: MAX_SESSIONS, lines: SESSION_LINES }
  // This step comes last, seconds after the run began: the agents asked for are those of the run's
  // own workspace, not of the one the person is looking at by now.
  const own: RunWorkspace = {
    id: focused?.workspaceId || workspace?.id,
    terminals: (focused?.terminals ?? []).map((terminal) => terminal.id),
    inFocus: async () => stillFocused(focused, await orca.host.call('workspace.readContext', {}).catch(() => null), workspace)
  }
  const agents = (await otherAgents(orca, options.terminalId, signal, own)).slice(0, limits.agents)
  stopIfCancelled(signal)
  if (agents.length === 0) {
    step('agents', 'done', '0')
    return []
  }
  const out: ContextItem[] = [item('agents', 'agents', msg('label.agents'), agentsSummary(agents))]
  for (const [index, agent] of agents.entries()) {
    const id = `session:${agent.terminalId}`
    if (options.exclude.has(id)) continue
    const text = await readSession(orca, agent.terminalId, signal, limits.lines)
    stopIfCancelled(signal)
    step('agents', 'running', undefined, (index + 1) / agents.length)
    if (text) out.push(item(id, 'session', msg('label.session', { name: agent.title ?? agent.agent ?? agent.terminalId }), text))
  }
  step('agents', 'done', String(agents.length))
  return out
}

/** Files and git leave this much to the last lines of the target agent's terminal: they can fill a Max context by themselves. */
const TERMINAL_ROOM = 4000

/**
 * Keeps items in priority order until the budget; trims the one that crosses it. A file, a diff or
 * a rule file is cut at its end, and files and git stop short of the terminal's last lines
 * (`TERMINAL_ROOM`). What a terminal printed runs from old to new and is read for its
 * end (the failure an agent just printed), so there the older lines go, and whole lines stay.
 */
export function fitBudget(items: ContextItem[], budget: number): ContextItem[] {
  // Other agents come after everything else, so they never push out what a run used before them.
  const priority: Record<string, number> = {
    workspace: 0,
    agent: 0,
    skill: 1,
    rules: 1,
    spec: 2,
    stack: 2,
    skills: 3,
    file: 3,
    git: 4,
    terminal: 5,
    tree: 6,
    activity: 7,
    saved: 7,
    agents: 8,
    session: 9
  }
  const sorted = [...items].sort((a, b) => (priority[a.kind] ?? 9) - (priority[b.kind] ?? 9))
  const kept = Math.min(TERMINAL_ROOM, items.find((entry) => entry.kind === 'terminal')?.chars ?? 0)
  const out: ContextItem[] = []
  let used = 0
  for (const entry of sorted) {
    const room = budget - used - (entry.kind === 'file' || entry.kind === 'git' ? kept : 0)
    if (entry.chars <= room) {
      out.push(entry)
      used += entry.chars
    } else if (room > 400) {
      const mark = '…(trimmed to fit)'
      const length = room - mark.length - 1
      const newest = entry.content.slice(-length)
      const content =
        entry.kind === 'terminal' || entry.kind === 'session'
          ? `${mark}\n${newest.slice(newest.indexOf('\n') + 1)}`
          : `${entry.content.slice(0, length)}\n${mark}`
      out.push({ ...entry, content, chars: content.length, note: english(msg('why.trimmed')), why: msg('why.trimmed') })
      used += content.length
    }
  }
  return out
}
