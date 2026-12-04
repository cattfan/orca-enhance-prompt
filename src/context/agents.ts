// The other agent sessions Orca runs in the focused workspace (Max level, Privacy "Read other agents'
// sessions"). Orca offers no API for an agent's chat history: what it does offer is the list of
// agents with their kind, title and state (`agents.list`), and each terminal's newest output
// (`terminal.read`), which for an agent CLI is its conversation as shown on screen. Both are read
// here, for the agents other than the one the prompt goes to, with obvious secrets masked.
import type { OrcaWorkerApi } from 'orca/worker'
import { redactSecrets } from './secrets.ts'

// Kept here too: this module is where the masking began, and others import it from here.
export { redactSecrets }

/** The defaults (Privacy can change them, see OTHER_AGENTS_LIMITS): agents read, lines per terminal. */
export const MAX_SESSIONS = 4
export const SESSION_LINES = 80
/** Characters kept per session: 2,500 up to 80 lines, then about 32 a line, at most 8,000. */
export const SESSION_CHARS = 2500
export const sessionChars = (lines: number) => (lines <= SESSION_LINES ? SESSION_CHARS : Math.min(8000, lines * 32))

export type AgentSummary = { terminalId: string; agent: string | null; title: string | null; state: string; stateStartedAt: number }

/** How long ago, for the summary line: "3 min", "2 h". */
function since(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`
}

/**
 * The workspace a run began in: Orca's id of it when one is known, the terminals Orca listed in it
 * then, and whether it is still the workspace in focus.
 */
export type RunWorkspace = { id?: string | null; terminals: readonly string[]; inFocus: () => Promise<boolean> }

/**
 * The agents other than `except`, busiest first; [] when Orca cannot list them. Without `own` they
 * are those of the focused workspace. With it they are those of the run's own workspace, whatever
 * is in focus by now: a gather takes seconds, and the person may have opened another project.
 */
export async function otherAgents(orca: OrcaWorkerApi, except: string | null | undefined, signal?: AbortSignal, own?: RunWorkspace): Promise<AgentSummary[]> {
  if (!orca.host.has('agents.list')) return []
  const ask = (params: { workspaceId?: string }) => orca.host.call('agents.list', params, signal ? { signal } : undefined).catch(() => null)
  // The workspace is named where Orca takes that (host API 1.10). An older Orca refuses the id, and
  // is then asked for the focus, or does not look at the id and answers for the focus.
  const listed = (own?.id ? await ask({ workspaceId: own.id }) : null) ?? (await ask({}))
  // So the answer can be the focused workspace's. Unless that one is still the run's own, only the
  // terminals Orca listed in the run's workspace are kept.
  const ownTerminals = !own || (await own.inFocus()) ? null : new Set(own.terminals)
  const order: Record<string, number> = { working: 0, blocked: 1, waiting: 2, done: 3 }
  return (listed?.agents ?? [])
    .filter((entry): entry is typeof entry & { terminalId: string } => Boolean(entry.terminalId) && entry.terminalId !== except)
    .filter((entry) => !ownTerminals || ownTerminals.has(entry.terminalId))
    .sort((a, b) => (order[a.state] ?? 9) - (order[b.state] ?? 9) || b.stateStartedAt - a.stateStartedAt)
    .map((entry) => ({ terminalId: entry.terminalId, agent: entry.agent, title: entry.title, state: entry.state, stateStartedAt: entry.stateStartedAt }))
}

/** One line per agent: kind, title, state and for how long. */
export function agentsSummary(agents: readonly AgentSummary[], now = Date.now()): string {
  return agents.map((entry) => `- ${entry.agent ?? 'agent'} · ${entry.title ?? entry.terminalId} · ${entry.state} for ${since(entry.stateStartedAt, now)}`).join('\n')
}

/** The newest output of one agent's terminal, secrets masked, the end kept; '' when unreadable. */
export async function readSession(orca: OrcaWorkerApi, terminalId: string, signal?: AbortSignal, lines = SESSION_LINES): Promise<string> {
  if (!orca.host.has('terminal.read')) return ''
  const read = await orca.host.call('terminal.read', { terminalId, maxLines: lines }, signal ? { signal } : undefined).catch(() => null)
  // Orca may return more lines than asked (an older version): keep the last `lines`. Masked before
  // that cut, which could fall inside a private key block (a masked value keeps its line breaks).
  const text = redactSecrets((read?.lines ?? []).map((line) => line.trimEnd()).filter(Boolean).join('\n')).split('\n').slice(-lines).join('\n')
  const chars = sessionChars(lines)
  return text.length > chars ? `…\n${text.slice(-chars)}` : text
}
