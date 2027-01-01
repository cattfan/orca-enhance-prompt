// Model profiles in storage, their keys in secrets, and the fallback chain.
import type { OrcaWorkerApi } from 'orca/worker'
import { runCli, type CliKind } from './cli.ts'
import { asksForKey, complete, isTransient, LlmError, messageOf } from './llm.ts'
import { english, msg, type Message } from './messages.ts'
import { imageSupport, type ImageData } from './images.ts'
import {
  DEFAULT_MAX_TOKENS,
  MODELS_KEY,
  modelsToJson,
  parseModelsConfig,
  presetById,
  PRESETS,
  type ModelProfile,
  type ModelsConfig,
  type ProfileView
} from './presets.ts'

export const secretName = (profileId: string) => `apiKey.${profileId}`

/** Profiles synthesized from environment keys when the person has not added any. */
function envProfiles(): ModelProfile[] {
  const out: ModelProfile[] = []
  for (const preset of PRESETS) {
    if (preset.env && process.env[preset.env]) {
      out.push({
        id: `env-${preset.id}`,
        name: `${preset.label} (env)`,
        preset: preset.id,
        provider: preset.provider,
        baseUrl: preset.baseUrl,
        model: preset.model,
        maxTokens: DEFAULT_MAX_TOKENS,
        enabled: true,
        command: '',
        args: ''
      })
    }
  }
  return out
}

/** Privacy: may API keys come from environment variables? */
async function envKeysAllowed(orca: OrcaWorkerApi): Promise<boolean> {
  return (await orca.settings.get('allowEnvKeys').catch(() => true)) !== false
}

/** The presets' environment variables that are set, by name: none when the person keeps them out of it. */
export async function envKeyNames(orca: OrcaWorkerApi): Promise<string[]> {
  if (!(await envKeysAllowed(orca))) return []
  return PRESETS.map((preset) => preset.env).filter((env) => env && process.env[env])
}

export async function loadModels(orca: OrcaWorkerApi): Promise<ModelsConfig & { fromEnv: boolean }> {
  const config = parseModelsConfig(await orca.storage.get(MODELS_KEY))
  if (config.profiles.length > 0 || !(await envKeysAllowed(orca))) {
    return { ...config, fromEnv: false }
  }
  return { profiles: envProfiles(), hookProfileId: null, selectorProfileId: null, fromEnv: true }
}

export async function saveModels(orca: OrcaWorkerApi, config: ModelsConfig): Promise<void> {
  await orca.storage.set(MODELS_KEY, modelsToJson(config))
}

export function needsKey(profile: ModelProfile): boolean {
  return profile.provider !== 'cli' && asksForKey(profile.provider, effectiveBaseUrl(profile))
}

export function effectiveBaseUrl(profile: ModelProfile): string {
  return profile.baseUrl || presetById(profile.preset).baseUrl
}

/**
 * The model a run uses. An API needs one, so '' means the preset's model. A CLI does not: '' means
 * "CLI default" (no --model flag), even when its preset suggests one for new profiles.
 */
export function effectiveModel(profile: ModelProfile): string {
  if (profile.provider === 'cli') return profile.model
  return profile.model || presetById(profile.preset).model
}

export async function resolveKey(
  orca: OrcaWorkerApi,
  profile: ModelProfile
): Promise<{ key: string | null; source: ProfileView['keySource'] }> {
  if (profile.provider === 'cli') {
    return { key: null, source: 'subscription' }
  }
  if (!needsKey(profile)) {
    const stored = await orca.secrets.get(secretName(profile.id)).catch(() => null)
    return { key: stored, source: stored ? 'secret' : 'not-needed' }
  }
  const stored = await orca.secrets.get(secretName(profile.id)).catch(() => null)
  if (stored) {
    return { key: stored, source: 'secret' }
  }
  const env = presetById(profile.preset).env
  if (env && process.env[env] && (await envKeysAllowed(orca))) {
    return { key: process.env[env] ?? null, source: 'env' }
  }
  return { key: null, source: 'none' }
}

export async function viewProfiles(orca: OrcaWorkerApi, profiles: ModelProfile[]): Promise<ProfileView[]> {
  return Promise.all(
    profiles.map(async (profile) => ({
      ...profile,
      effectiveBaseUrl: effectiveBaseUrl(profile),
      effectiveModel: effectiveModel(profile),
      keySource: (await resolveKey(orca, profile)).source,
      envName: presetById(profile.preset).env
    }))
  )
}

/** `error` is English (logs, history); `errorText` the same as a Message for the panel. */
export type Attempt = { profileId: string; name: string; model: string; ok: boolean; error?: string; errorText?: Message; ms: number }

export type ChainOptions = {
  /** The person's cancel. */
  signal?: AbortSignal
  /** Per-model timeout. */
  timeoutMs: number
  /** Whole chain budget (the hook's 2 s); defaults to unlimited. */
  totalMs?: number
  fallback: boolean
  fallbackOn: 'any' | 'transient'
  /** Progress: called before each model is tried (1-based `attempt` of `total`). */
  onAttempt?: (profile: ModelProfile, model: string, attempt: number, total: number) => void
  /** Pictures attached to the prompt: each model gets them the way it can (see imageSupport). */
  images?: readonly ImageData[]
}

export class ChainError extends Error {
  code: string
  attempts: Attempt[]
  /** The message as a code and parameters, for the panel to show in its language. */
  text: Message
  constructor(text: Message, code: string, attempts: Attempt[]) {
    super(english(text))
    this.text = text
    this.code = code
    this.attempts = attempts
  }
}

/**
 * Orders the candidates: a chosen profile first, then (with fallback) the other enabled
 * profiles in their saved order. A profile that is switched off is never one of them, chosen or
 * not: the composer may still hold it as its pick, and a role (the file picker) may still name it.
 */
export function candidates(profiles: ModelProfile[], preferredId: string | null, fallback: boolean): ModelProfile[] {
  const enabled = profiles.filter((profile) => profile.enabled)
  const preferred = preferredId ? enabled.find((profile) => profile.id === preferredId) : undefined
  const ordered = preferred ? [preferred, ...enabled.filter((p) => p.id !== preferred.id)] : enabled
  return fallback ? ordered : ordered.slice(0, 1)
}

export async function runChain(
  orca: OrcaWorkerApi,
  list: ModelProfile[],
  system: string,
  user: string,
  options: ChainOptions
): Promise<{ text: string; profile: ModelProfile; attempts: Attempt[] }> {
  const attempts: Attempt[] = []
  if (list.length === 0) {
    throw new ChainError(msg('error.no_model'), 'invalid_params', attempts)
  }
  // The last model that can run. A profile that needs a key and has none is passed over in no
  // time, so it is no "model that comes next" to keep time for.
  let lastToRun: ModelProfile | undefined
  for (const profile of list) {
    if (!needsKey(profile) || (await resolveKey(orca, profile)).key) lastToRun = profile
  }
  const started = Date.now()
  let lastError: unknown = null
  for (const profile of list) {
    if (options.signal?.aborted) {
      break
    }
    const remaining = options.totalMs === undefined ? options.timeoutMs : options.totalMs - (Date.now() - started)
    if (remaining <= 50) {
      break
    }
    const attemptStart = Date.now()
    const model = effectiveModel(profile)
    options.onAttempt?.(profile, model, attempts.length + 1, list.length)
    const { key } = await resolveKey(orca, profile)
    if (!key && needsKey(profile)) {
      attempts.push({ profileId: profile.id, name: profile.name, model, ok: false, error: 'no API key', errorText: msg('error.no_key'), ms: 0 })
      lastError = new LlmError(msg('error.profile_no_key', { name: profile.name }), 'invalid_params')
      continue
    }
    const controller = new AbortController()
    // The per-model timeout keeps time for the model that comes next. The last one to try has no
    // next: within a run's own limit it may use all that is left, since stopping a slow answer
    // early would only turn it into an error.
    const last = profile === lastToRun
    const limit = last && options.totalMs !== undefined ? remaining : Math.min(options.timeoutMs, remaining)
    let ranOut = false
    const timer = setTimeout(() => {
      ranOut = true
      controller.abort()
    }, limit)
    const onAbort = () => controller.abort()
    options.signal?.addEventListener('abort', onAbort)
    try {
      const text =
        profile.provider === 'cli'
          ? await runCli(
              {
                kind: profile.preset as CliKind,
                command: profile.command,
                model,
                customArgs: profile.args,
                images: imageSupport(profile) === 'file' ? (options.images ?? []).map((image) => image.path) : []
              },
              system,
              user,
              controller.signal
            )
          : await complete(
        {
          provider: profile.provider,
          baseUrl: effectiveBaseUrl(profile),
          model,
          apiKey: key,
          envName: presetById(profile.preset).env,
          maxTokens: profile.maxTokens
        },
        system,
        user,
        controller.signal,
        imageSupport(profile) === 'data' ? (options.images ?? []).map((image) => ({ type: image.type, base64: image.base64 })) : []
      )
      attempts.push({ profileId: profile.id, name: profile.name, model, ok: true, ms: Date.now() - attemptStart })
      return { text, profile, attempts }
    } catch (caught) {
      // Stopped by the limit above, not by the person: say which model, and how long it had.
      const error =
        ranOut && !options.signal?.aborted ? new LlmError(msg('error.model_timeout', { model: model || profile.name, seconds: Math.max(1, Math.round(limit / 1000)) }), 'timeout') : caught
      lastError = error
      attempts.push({
        profileId: profile.id,
        name: profile.name,
        model,
        ok: false,
        error: (error as Error).message,
        errorText: messageOf(error),
        ms: Date.now() - attemptStart
      })
      if (options.signal?.aborted) {
        break
      }
      if (options.fallbackOn === 'transient' && !isTransient(error)) {
        break
      }
    } finally {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
    }
  }
  if (options.signal?.aborted) {
    throw new ChainError(msg('error.cancelled'), 'cancelled', attempts)
  }
  const tried: Message[] = attempts.map((a) => msg('error.attempt', { name: a.name, reason: a.errorText ?? a.error ?? 'skipped' }))
  const code = lastError instanceof LlmError ? lastError.code : 'action_failed'
  let text: Message = msg('error.out_of_time')
  if (attempts.length > 1) text = msg('error.all_failed', { list: tried })
  else if (lastError) text = messageOf(lastError)
  throw new ChainError(text, code, attempts)
}
