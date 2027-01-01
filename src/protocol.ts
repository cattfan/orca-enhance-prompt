// The panel <-> worker contract, declared once: the panel (src/panel/, web/src) and src/worker.ts both read it.
import type { Message } from './messages.ts'
import type { RulesConfig } from './rules.ts'
import type { ContextItemView, ProfileView, Preset, Provider } from './presets.ts'

/** The longest a panel may wait for its worker (Orca caps `timeoutMs` at 120000). */
export const PANEL_REQUEST_LIMIT_MS = 120_000

/**
 * Whether an agent in this state (Orca's: working, blocked, waiting, done) needs the person. Orca
 * reports an agent that asks for a permission or an answer as `blocked` or as `waiting`, depending
 * on the agent (Claude Code and Codex: `waiting`), and the end of a turn as `done`. What is typed
 * into such an agent could be taken as its answer, so the worker and the panel both ask this.
 */
export const needsPerson = (state: string | null | undefined): boolean => state === 'blocked' || state === 'waiting'

export type AttemptView = { profileId: string; name: string; model: string; ok: boolean; error?: string; errorText?: Message; ms: number }
export type CapabilityKind = 'skill' | 'command' | 'agent'
/** A project-local skill, slash command or subagent discovered from `.claude/`, `.agents/`, `.codex/` or `.gemini/`. */
export type ProjectCapability = {
  id: string
  kind: CapabilityKind
  name: string
  /** What the person types to invoke it (e.g. `/speckit.plan`, `/tdd`, `@security-reviewer`). */
  trigger: string
  description: string
  /** Workspace-relative path (for project scope) or `~/`-relative path (for personal scope). */
  path: string
  /** Ecosystem folder it came from (`claude`, `agents`, `codex`, `gemini`). */
  source: string
  /** Whether this came from the current repo (`project`) or the user's home folder (`personal`). */
  scope?: 'project' | 'personal'
}
export type ProfileInput = {
  id?: string
  name: string
  preset: string
  provider: Provider
  baseUrl: string
  model: string
  maxTokens: number
  enabled: boolean
  /** CLI profiles: executable name or path. */
  command?: string
  /** Custom CLI: arguments. */
  args?: string
  /** New API key; undefined keeps the current one, '' removes it. */
  apiKey?: string
}
/** What auto-enhance last did with a prompt Orca was sending (kept in the worker's memory). */
export type HookRecord = { at: number; outcome: 'rewritten' | 'appended' | 'skipped'; agent: string | null; model?: string; reason?: Message }
export type ModelsView = {
  /** This machine has no OS key store: Orca cannot save an API key (`secrets.protection`). */
  keysUnavailable?: boolean
  /** Which of the presets' environment variables are set here, by name, never a value; none while environment keys are switched off. */
  envKeys?: string[]
  profiles: ProfileView[]
  hookProfileId: string | null
  selectorProfileId: string | null
  fromEnv: boolean
  presets: Preset[]
}

declare module 'orca' {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- declaration merging needs an interface
  interface PluginRequests {
    /** Rewrites `prompt` with the model chain (or one profile), with context at `level`. */
    'prompt.enhance': {
      input: {
        prompt: string
        style?: string
        terminalId?: string | null
        level?: string
        profileId?: string | null
        /** A model of that profile for this prompt only (from its live list). */
        model?: string
        /** Output language for this prompt (auto, en, vi, zh, ...); the setting when absent. */
        language?: string
        exclude?: string[]
        /** Set by the panel to receive `enhance.progress` for this run. */
        runId?: string
        /** A prompt structure (Rules tab) whose sections replace the style's shape. */
        structureId?: string
        /** Orca's id of the workspace the panel is in (several can share a name and branch). */
        workspaceId?: string
        /** Attached files of any kind, by the paths attachments.put answered (the worker reads no other path). */
        files?: string[]
        /**
         * The command the person picked in the panel (the "/" menu, the Skills list), while the prompt
         * still begins with it: it is kept in front also when the project's own list does not have it.
         */
        picked?: string
        /**
         * The panel keeps waiting (needs `runId`): Orca ends a request after 120 s, so a run that
         * takes longer answers `pending`, and the panel asks again with `resume`, as often as it takes.
         */
        resumable?: boolean
        /** Asks again for the run `runId` that answered `pending`; nothing else of the input is read. */
        resume?: boolean
      }
      output: {
        /** The run is still going: ask again with `resume`. Every other field is empty then. */
        pending?: boolean
        enhanced: string
        model: string
        profileName: string
        ms: number
        attempts: AttemptView[]
        context: ContextItemView[]
        notes: Message[]
      }
    }
    /**
     * What context would be sent, without calling a model (no AI file picking). With `files` (the
     * attached files, as a run gets them) their texts are in it, first, as in a run. With `text`
     * ("Copy what will be sent") the answer also carries the context as a run writes it for the
     * model, masked and cut, the unticked items left out; with nothing to send it is refused.
     */
    'context.preview': {
      input: { prompt: string; terminalId?: string | null; level?: string; exclude?: string[]; workspaceId?: string; files?: string[]; text?: boolean }
      output: { context: ContextItemView[]; notes: Message[]; chars: number; text?: string }
    }
    /** Types `text` into an agent terminal. */
    'prompt.send': {
      /** `force`: the person was told the agent is waiting for an answer from them (`needsPerson`) and sends anyway (Enter is never pressed then). */
      input: { terminalId: string; text: string; enter?: boolean; force?: boolean }
      /** `withoutEnter`: Enter was asked for and not pressed, because Orca could not say whether the agent waits for an answer. */
      output: { accepted: boolean; withoutEnter?: true }
    }
    /** Copies `text` to the OS clipboard of the Orca host. */
    'prompt.copy': { input: { text: string }; output: { copied: boolean; error?: string } }
    /** One chunk (base64, in order) of a file pasted, dropped or picked in the web panel; the last answers with its path. */
    'attachments.put': { input: { id: string; name: string; index: number; total: number; data: string; size?: number }; output: { path: string; bytes: number } | { received: number } }
    /** The latest progress of a run (what `enhance.progress` last posted), for a caller that cannot hear panel events. */
    'enhance.progress.get': { input: { runId: string }; output: PluginPanelEvents['enhance.progress'] | null }
    /** Which Privacy switches the person confirmed in the panel, and which need a confirmation. */
    'consents.get': { output: { granted: string[]; needed: string[] } }
    /** The person confirmed (or withdrew) a switch that needs it, after reading what it allows. */
    'consent.set': { input: { key: string; granted: boolean }; output: { granted: string[] } }
    /** Starts a new agent (`agent`: claude, codex…) in the focused workspace with this prompt. */
    'agent.launch': { input: { agent: string; prompt: string; workspaceId?: string }; output: { terminalId: string } }
    /** Opens a file of the focused workspace (a path relative to it) in Orca's editor. */
    'editor.open': { input: { path: string; workspaceId?: string }; output: { opened: true } }
    /** Agent terminals of the focused workspace, agents first. */
    'targets.list': {
      /** `known`: the workspace id of terminals the panel has seen (Orca's agent events, or the person's pick). */
      input: { known?: Record<string, string> }
      /** `choices`: the folders the focused workspace could be when several share its name and branch
       *  (`project`: its repository's name, where Orca gives one). */
      /** `workspace`: the focused workspace's name. `project`: the name its project's rules are kept
       *  under (the repository's name in Orca), null while it is not known which project this is. */
      /** `workspaceId`: Orca's id of the focused workspace (null when it cannot tell): the panel keeps each
       *  project's draft and result apart by it. `workspacePath`: its folder. */
      output: {
        /** `title` and `state` (an agent's: working, blocked, waiting, done) are what `label` is made of, for the panel's language. */
        targets: { terminalId: string; label: string; agent: string | null; title?: string; state?: string }[]
        /** Agents Orca runs in its chat view, which has no terminal: Orca gives a plugin no way to type
         *  into it (host API 1.9), so the panel offers to copy the prompt instead. */
        chats?: { agent: string | null; state: string }[]
        workspace?: string | null
        project?: string | null
        workspaceId?: string | null
        workspacePath?: string
        choices?: { id: string; path: string; project?: string }[]
      }
    }
    'models.get': { output: ModelsView }
    /** Adds or updates a profile (and its key). */
    'models.save': { input: ProfileInput; output: ModelsView }
    'models.delete': { input: { id: string }; output: ModelsView }
    /** Moves a profile one step, or straight to position `to` (0 = tried first). */
    'models.move': { input: { id: string; direction?: 'up' | 'down'; to?: number }; output: ModelsView }
    'models.roles': { input: { hookProfileId: string | null; selectorProfileId: string | null }; output: ModelsView }
    /** Sends a tiny request through one profile. */
    'models.test': { input: { id: string }; output: { ok: boolean; message: string; text?: Message; ms: number } }
    /**
     * The models a preset or saved profile can use, kept current from the CLI or the API itself.
     * Cached for a day; `refresh` fetches again. `apiKey` lets an unsaved form list API models.
     */
    'models.catalog': {
      input: {
        preset: string
        profileId?: string
        baseUrl?: string
        provider?: string
        command?: string
        apiKey?: string
        refresh?: boolean
      }
      output: {
        /** `alias`: the CLI's short name for the model ("haiku"), as a profile may have saved it. */
        models: { id: string; label: string; description?: string; isDefault?: boolean; alias?: string }[]
        source: string
        fetchedAt: number
        error?: string
        /** The same reason as a message, when it is the plugin's own (a switch that is off). */
        errorText?: Message
      }
    }
    /** Deletes one history entry (in order with new entries being saved). */
    'history.remove': { input: { id: string }; output: { ok: true } }
    /** Deletes the whole history (in order with new entries being saved). */
    'history.clear': { output: { ok: true } }
    /** Undo of history.remove: brings back the entry of that id, if this worker removed it a moment ago. */
    'history.restore': { input: { id: string }; output: { restored: boolean } }
    /**
     * Orca's own language (the panel sees it, the worker does not): what the worker itself says, the
     * status bar's tooltip and its commands' answers, follows it while the panel's language is Auto.
     */
    'ui.locale': { input: { locale: string }; output: { ok: true } }
    /** What auto-enhance did with the last prompt it saw, or null. */
    'hook.last': { output: HookRecord | null }
    /** Rules tab: your rules and prompt structures. */
    'rules.get': { output: RulesConfig }
    /** Replaces them (cleaned and capped); answers with what was saved. */
    'rules.save': { input: { config: RulesConfig }; output: RulesConfig }
    /** What the plugin keeps: history entries, saved models, saved keys, cached model lists. */
    'data.summary': { output: { history: number; profiles: number; keys: number; catalogs: number } }
    /** Deletes history, cached model lists, or everything (models and their keys too). */
    'data.clear': { input: { what: 'history' | 'catalogs' | 'all' }; output: { ok: true } }
    /** Agent CLIs found on this machine (usable with the person's subscription). */
    'models.detect': { output: { found: { preset: string; label: string; path: string; added: boolean }[] } }
    /**
     * Project-local (and opt-in personal) skills, slash commands, subagents and SDD toolkits.
     * `known`: the project's own list was read, so a first word it lacks is no command of the
     * project. False or absent ("Read project files" off, a workspace on another machine, one Orca
     * cannot tell): only a name under a namespace is then taken for a command.
     */
    'project.capabilities': {
      input: { workspaceId?: string }
      output: { items: ProjectCapability[]; toolkits: string[]; personalEnabled?: boolean; known?: boolean }
    }
    /** Turns opt-in personal skills (`~/.claude`, `~/.agents`, `~/.codex`, `~/.gemini`) on or off. */
    'personalSkills.set': {
      input: { enabled: boolean }
      output: { enabled: boolean }
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-definitions -- declaration merging needs an interface
  interface PluginPanelEvents {
    /** The auto-enhance hook rewrote a prompt Orca was sending. */
    'hook.enhanced': { agent: string | null; mode: string; model?: string }
    /** Auto-enhance (AI) let a prompt through unchanged, and why. */
    'hook.skipped': { agent: string | null; reason: Message }
    /** The steps of the panel's enhance run, a full snapshot on every change. */
    'enhance.progress': {
      runId: string
      startedAt: number
      /** `fraction`: the counted share of a running step, 0 to 1. `startedAt`: when the step started (ms). As `Step` in src/progress.ts. */
      steps: { key: string; status: 'pending' | 'running' | 'done' | 'skipped' | 'failed'; detail?: string; fraction?: number; startedAt?: number }[]
    }
  }
}
