// Model catalogs that keep themselves current:
//   Claude Code  its own answer to `initialize`, the list its /model menu shows; with online model
//                lists off, what its program file names. Restricted by your `availableModels`.
//   Codex CLI    `codex debug models`: the catalog Codex itself shows (visibility "list"); with
//                online model lists off, `--bundled`: the one shipped with the program.
//   Gemini CLI   `gemini models list --output-format json` (Gemini CLI 0.67 and later), else known
//                models; plus the one in ~/.gemini/settings.json.
//   APIs         GET /models (OpenAI-compatible) or /v1/models (Anthropic) with the profile's key.
import { open, readFile, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { CLI_BINARIES, isModelToken, readCommand, resolveBinary } from './cli.ts'
import { endpointUrl, fetchWithin, LlmError } from './llm.ts'
import { english, msg, type Message } from './messages.ts'
import type { Provider } from './presets.ts'

/** `alias`: the CLI's short name for this model ("haiku"), which a profile may have saved in place of the id. */
export type CatalogModel = { id: string; label: string; description?: string; isDefault?: boolean; alias?: string }
/**
 * `errorText`: the same as `error` as a message, when the reason is the plugin's own (the panel shows it in its language).
 * `standIn`: the CLI gave no list and this is what could be read without it, so it is not kept for the day.
 */
export type Catalog = { models: CatalogModel[]; source: string; fetchedAt: number; error?: string; errorText?: Message; standIn?: boolean }

/** A cached catalog from storage, or null when it is missing or malformed. */
export function parseCatalog(value: unknown): Catalog | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.fetchedAt !== 'number' || !Array.isArray(raw.models)) return null
  const models: CatalogModel[] = []
  for (const item of raw.models) {
    if (!item || typeof item !== 'object') continue
    const model = item as Record<string, unknown>
    if (typeof model.id !== 'string') continue
    models.push({
      id: model.id,
      label: typeof model.label === 'string' ? model.label : model.id,
      ...(typeof model.description === 'string' ? { description: model.description } : {}),
      ...(model.isDefault === true ? { isDefault: true } : {}),
      ...(typeof model.alias === 'string' ? { alias: model.alias } : {})
    })
  }
  return { models, source: typeof raw.source === 'string' ? raw.source : 'cache', fetchedAt: raw.fetchedAt }
}

async function readJson(path: string): Promise<Record<string, unknown> | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

async function fetchJson(url: string, init: RequestInit, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchWithin(new URL(url), { ...init, signal: controller.signal })
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

/**
 * The model table built into the installed Claude Code: entries such as
 * {id:"claude-fable-5-1",name:"Fable 5.1",short_name:"Fable",description:"…",section:"main"}, the same
 * list its /model menu shows. Read straight from the program file (a native binary or cli.js), in
 * chunks. "main" models first, then older ("overflow"). Used only when Claude Code itself is not
 * asked (`parseClaudeModels`): a compiled one (seen with 2.1.358) holds no such table.
 */
export function parseClaudeModelTable(text: string): ClaudeModel[] {
  const found = new Map<string, ClaudeModel>()
  const pattern = /\{id:"(claude-[a-z0-9-]{3,60})",name:"([^"]{2,40})",short_name:"[^"]{1,30}"(?:,description:"([^"]{0,120})")?,section:"(main|overflow)"/g
  for (const match of text.matchAll(pattern)) {
    const [, id, name, description, section] = match
    const entry: ClaudeModel = { id, name, main: section === 'main' }
    if (description) entry.description = description
    mergeModel(found, entry)
  }
  return [...found.values()].sort((a, b) => Number(b.main) - Number(a.main))
}

type ClaudeModel = { id: string; name: string; description?: string; main: boolean }

/**
 * Claude Code knows a new model before its /model menu table lists it: the provider id table
 * (`anthropic.claude-fable-5-2`, `us.anthropic.claude-fable-5-2`…) gets it first. These ids, one
 * family and version each (no dated or `-v1` ids, no restricted Mythos), named like the menu. A
 * compiled program has its texts one after the other with nothing between them, so a letter may follow.
 */
const PROVIDER_ID = /anthropic\.(claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d))?)(?![0-9@-])/g
export function parseProviderIds(text: string): { id: string; family: string; version: number; name: string }[] {
  const found = new Map<string, { id: string; family: string; version: number; name: string }>()
  for (const match of text.matchAll(PROVIDER_ID)) {
    const [, id, family, major, minor] = match
    if (Number(major) > 20) continue
    const version = Number(major) + (minor ? Number(minor) / 10 : 0)
    found.set(id, { id, family, version, name: `${family[0].toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}` })
  }
  return [...found.values()]
}

/** The menu table's version of a model id (claude-fable-5-1 is 5.1, with a date after it or not), for comparing with provider ids. */
const menuVersion = (id: string) => {
  const match = /^claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d))?(?:-\d{8})?$/.exec(id)
  return match ? { family: match[1], version: Number(match[2]) + (match[3] ? Number(match[3]) / 10 : 0) } : null
}

/**
 * Models newer than every model of their family in the menu table: Claude Code accepts them already
 * (the `fable` alias points at Fable 5.2 while the menu still ends at 5.1), so they come first.
 * With no menu table to compare with, all of them.
 */
export function newerThanMenu(menu: readonly ClaudeModel[], provider: ReturnType<typeof parseProviderIds>): ClaudeModel[] {
  const best = new Map<string, number>()
  for (const model of menu) {
    const parsed = menuVersion(model.id)
    if (parsed) best.set(parsed.family, Math.max(best.get(parsed.family) ?? 0, parsed.version))
  }
  return provider
    .filter((entry) => menu.length === 0 || (best.has(entry.family) && entry.version > (best.get(entry.family) ?? 0)))
    .sort((a, b) => b.version - a.version)
    .map((entry) => ({ id: entry.id, name: entry.name, main: true }))
}

/** Keeps the richest entry per id: a description beats none, "main" beats "overflow". */
function mergeModel(entries: Map<string, ClaudeModel>, entry: ClaudeModel): void {
  const previous = entries.get(entry.id)
  if (!previous) {
    entries.set(entry.id, { ...entry })
    return
  }
  if (entry.description && !previous.description) previous.description = entry.description
  previous.main = previous.main || entry.main
}

const TABLE_MARKER = Buffer.from('short_name:"', 'latin1')
const PROVIDER_MARKER = Buffer.from('anthropic.claude-', 'latin1')
/** Bytes kept around each marker: enough for the id and name before it, the rest after. */
const BEFORE = 160
const AFTER = 320

/**
 * Scans the program file for the model table. The file is hundreds of megabytes, so it is searched
 * as bytes (Buffer.indexOf, native) and only a few hundred bytes around each marker are decoded and
 * parsed; chunks overlap so an entry on a chunk boundary is still seen whole.
 */
/** The last table read, by the file's path, size and modification time: unchanged file, no rescan. */
let tableMemo: { signature: string; models: ClaudeModel[] } | null = null

async function claudeModelTable(binary: string): Promise<ClaudeModel[]> {
  try {
    const info = await stat(binary)
    if (!info.isFile() || info.size > 800 * 1024 * 1024) return []
    const signature = `${binary}:${info.size}:${info.mtimeMs}`
    if (tableMemo?.signature === signature) return tableMemo.models.map((model) => ({ ...model }))
    const models = await scanModelTable(binary, info.size)
    tableMemo = { signature, models }
    return models.map((model) => ({ ...model }))
  } catch {
    return []
  }
}

async function scanModelTable(binary: string, fileSize: number): Promise<ClaudeModel[]> {
  const handle = await open(binary, 'r')
  try {
    const size = 8 * 1024 * 1024
    const overlap = BEFORE + AFTER
    const buffer = Buffer.alloc(size)
    const entries = new Map<string, ClaudeModel>()
    const provider = new Map<string, ReturnType<typeof parseProviderIds>[number]>()
    for (let position = 0; position < fileSize; position += size - overlap) {
      const { bytesRead } = await handle.read(buffer, 0, size, position)
      if (bytesRead === 0) break
      const view = buffer.subarray(0, bytesRead)
      for (let hit = view.indexOf(TABLE_MARKER); hit !== -1; hit = view.indexOf(TABLE_MARKER, hit + TABLE_MARKER.length)) {
        const window = view.toString('latin1', Math.max(0, hit - BEFORE), Math.min(bytesRead, hit + AFTER))
        for (const entry of parseClaudeModelTable(window)) mergeModel(entries, entry)
      }
      for (let hit = view.indexOf(PROVIDER_MARKER); hit !== -1; hit = view.indexOf(PROVIDER_MARKER, hit + PROVIDER_MARKER.length)) {
        for (const entry of parseProviderIds(view.toString('latin1', hit, Math.min(bytesRead, hit + 48)))) provider.set(entry.id, entry)
      }
      if (position + bytesRead >= fileSize) break
    }
    const menu = [...entries.values()].sort((a, b) => Number(b.main) - Number(a.main))
    return [...newerThanMenu(menu, [...provider.values()]), ...menu]
  } finally {
    await handle.close()
  }
}

/**
 * How Claude Code is asked for its models: the `initialize` request of its stream-json input, the
 * one behind `supportedModels()` in Anthropic's Agent SDK. No message follows it, so no model is
 * called and the run ends with its stdin. Started as a run is (`cliArgs`: tools off, none of the
 * person's settings, hooks or MCP servers, no session saved).
 */
const CLAUDE_LIST_ARGS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--no-session-persistence', '--setting-sources', '', '--strict-mcp-config']
const CLAUDE_LIST_REQUEST = `${JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } })}\n`

/**
 * The models in Claude Code's answer to `initialize`, each by the id of the version it runs: the
 * menu's `opus` row is "Opus 5.6", claude-opus-5-6, with `opus` as its alias. "Default" is another
 * row's model as a rule; where it is not, it is listed by its own name. Only `models` is read: the
 * answer also names the signed-in account. Null when there is no such list (an older Claude Code
 * answers without ids). Exported for tests.
 */
export function parseClaudeModels(out: string): CatalogModel[] | null {
  for (const line of out.split('\n')) {
    if (!line.includes('"control_response"')) continue
    let rows: unknown
    try {
      rows = (JSON.parse(line) as { response?: { response?: { models?: unknown } } }).response?.response?.models
    } catch {
      continue
    }
    if (!Array.isArray(rows)) continue
    const models: CatalogModel[] = []
    let fallback: CatalogModel | null = null
    for (const row of rows as ({ value?: unknown; resolvedModel?: unknown; displayName?: unknown; description?: unknown } | null)[]) {
      const id = row?.resolvedModel
      if (!row || typeof id !== 'string' || !isModelToken(id)) continue
      const description = typeof row.description === 'string' ? row.description : ''
      if (row.value === 'default') {
        // "Default (recommended)" is described as "Opus 5.6 · For complex work".
        const [name, ...rest] = description.split(' · ')
        fallback = { id, label: rest.length > 0 ? name : id, ...(rest.length > 0 ? { description: rest.join(' · ') } : {}) }
        continue
      }
      if (models.some((model) => model.id === id)) continue
      models.push({
        id,
        label: typeof row.displayName === 'string' && row.displayName ? row.displayName : id,
        ...(description ? { description } : {}),
        ...(typeof row.value === 'string' && row.value !== id ? { alias: row.value } : {})
      })
    }
    const own = fallback
    if (own && !models.some((model) => model.id === own.id)) models.unshift(own)
    if (models.length > 0) return models
  }
  return null
}

/** The list read from the program file. A family's short name ("haiku") is its newest model there, as in Claude Code. */
function fromProgramFile(table: readonly ClaudeModel[]): CatalogModel[] {
  const newest = new Map<string, { id: string; version: number }>()
  for (const { id } of table) {
    const parsed = menuVersion(id)
    if (parsed && parsed.version > (newest.get(parsed.family)?.version ?? 0)) newest.set(parsed.family, { id, version: parsed.version })
  }
  return table.map(({ id, name, description }) => {
    const family = menuVersion(id)?.family
    return { id, label: name, ...(description ? { description } : {}), ...(family && newest.get(family)?.id === id ? { alias: family } : {}) }
  })
}

/** Does an entry of `availableModels` allow this model? It is a family ("opus"), the start of an id ("claude-opus-5") or an id. */
const allows = (entry: string, id: string) => [entry, `claude-${entry}`].some((start) => id === start || id.startsWith(`${start}-`))

/**
 * Which Claude Code program a cached list came from: its size and modification time. Part of the
 * cache key, so updating Claude Code fetches its new list instead of waiting out the day.
 */
export async function claudeProgramSignature(command: string): Promise<string> {
  const binary = resolveBinary(command || CLI_BINARIES['claude-code'])
  const info = binary ? await stat(binary).catch(() => null) : null
  return info ? `${info.size}-${Math.round(info.mtimeMs)}` : 'none'
}

/**
 * What is offered when Claude Code gives no list and its program file names none: on Windows, npm
 * installs a small `claude.cmd` that only starts the program. Claude Code knows these names itself.
 */
const CLAUDE_SHORT_NAMES = ['opus', 'sonnet', 'haiku', 'fable']

/**
 * Claude Code's models, every one by its name and version. Claude Code is asked itself, and may
 * refresh its list online, so that is done only while online model lists are allowed in Privacy.
 * Otherwise, and when it does not answer, the list is what its program file names, or else the
 * short names.
 */
export async function claudeCatalog(command: string, online = true): Promise<Catalog> {
  const binary = resolveBinary(command || CLI_BINARIES['claude-code'])
  if (!binary) {
    const missing = msg('error.list_cli_missing', { name: 'Claude Code' })
    return { models: [], source: 'claude', fetchedAt: Date.now(), error: english(missing), errorText: missing }
  }
  const out = online ? await readCommand(binary, CLAUDE_LIST_ARGS, 20_000, tmpdir(), CLAUDE_LIST_REQUEST) : null
  const answered = out ? parseClaudeModels(out) : null
  let models = answered ?? fromProgramFile(await claudeModelTable(binary))
  const unread = models.length === 0
  if (unread) models = CLAUDE_SHORT_NAMES.map((id) => ({ id, label: id }))
  const source = answered ? 'Claude Code' : unread ? 'built-in' : 'Claude Code program file'
  const reason = unread && online ? msg('error.list_unreadable', { name: 'Claude Code' }) : null

  const settings = await readJson(join(homedir(), '.claude', 'settings.json'))
  const allowed = Array.isArray(settings?.availableModels) ? settings.availableModels.filter((entry): entry is string => typeof entry === 'string') : []
  if (allowed.length > 0) models = models.filter((model) => allowed.some((entry) => allows(entry, model.id)))
  // The person's own model, and those their settings name by an id of their own (a gateway's).
  const current = typeof settings?.model === 'string' ? settings.model.replace(/\[1m\]$/, '') : ''
  const env = (settings?.env ?? {}) as Record<string, unknown>
  const named = ['ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL'].map((key) => env[key])
  for (const id of [current, ...named]) {
    if (typeof id !== 'string' || id === 'default' || !isModelToken(id)) continue
    if (!models.some((model) => model.id === id || model.alias === id)) models.push({ id, label: id })
  }
  return {
    models: models.map((model) => (current && (model.id === current || model.alias === current) ? { ...model, isDefault: true } : model)),
    source,
    fetchedAt: Date.now(),
    ...(reason ? { error: english(reason), errorText: reason } : {}),
    ...((online && !answered) || unread ? { standIn: true } : {})
  }
}

/**
 * Codex's models. `codex debug models` refreshes its catalog online before it prints it, so it is
 * run like that only while online model lists are allowed in Privacy. Otherwise `--bundled` asks
 * for the catalog shipped with the program, which asks nobody. A Codex that does not know the flag
 * (it refuses it, or answers with something that is no catalog) is never asked again without it:
 * the list is then what the plugin knows by itself, the model named in ~/.codex/config.toml, next
 * to "CLI default", which the panel always offers.
 */
export async function codexCatalog(command: string, online = true): Promise<Catalog> {
  const binary = resolveBinary(command || CLI_BINARIES.codex)
  if (!binary) return { models: [], source: 'codex', fetchedAt: Date.now(), error: 'codex not found' }
  const out = await readCommand(binary, online ? ['debug', 'models'] : ['debug', 'models', '--bundled'], 20_000)
  const config = await readFile(join(homedir(), '.codex', 'config.toml'), 'utf8').catch(() => '')
  const current = /^\s*model\s*=\s*"([^"]+)"/m.exec(config)?.[1] ?? null
  let models: CatalogModel[] = []
  try {
    const parsed = JSON.parse(out ?? '') as {
      models?: { slug?: string; display_name?: string; description?: string; visibility?: string; priority?: number }[]
    }
    models = (parsed.models ?? [])
      .filter((model) => model.visibility === 'list')
      .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
      .flatMap((model) => {
        if (!model.slug) return []
        const entry: CatalogModel = { id: model.slug, label: model.display_name ?? model.slug }
        if (model.description) entry.description = model.description
        if (model.slug === current) entry.isDefault = true
        return [entry]
      })
  } catch {
    if (!online) return { models: current ? [{ id: current, label: current, isDefault: true }] : [], source: 'built-in + ~/.codex/config.toml', fetchedAt: Date.now() }
    return { models: [], source: 'codex debug models', fetchedAt: Date.now(), error: 'could not read the Codex model catalog' }
  }
  if (current && !models.some((model) => model.id === current)) models.unshift({ id: current, label: current, isDefault: true })
  return { models, source: online ? 'codex debug models' : 'codex debug models --bundled', fetchedAt: Date.now() }
}

/** Models from `gemini models list --output-format json`; null when the CLI cannot list them. Exported for tests. */
export function parseGeminiModels(out: string | null): CatalogModel[] | null {
  if (!out) return null
  // The CLI may print a line or two before the JSON.
  const start = out.indexOf('[')
  if (start < 0) return null
  try {
    const list = JSON.parse(out.slice(start)) as { modelId?: string; id?: string; name?: string; displayName?: string; description?: string }[]
    if (!Array.isArray(list)) return null
    const models: CatalogModel[] = []
    for (const entry of list) {
      const id = entry.modelId ?? entry.id
      if (typeof id !== 'string' || !id) continue
      const name = entry.displayName ?? entry.name
      const model: CatalogModel = { id, label: name && name !== id ? `${name} (${id})` : id }
      if (entry.description) model.description = entry.description
      models.push(model)
    }
    return models.length > 0 ? models : null
  } catch {
    return null
  }
}

/** Used when the CLI cannot list its models (not installed, older than 0.67, or lists offline). */
const GEMINI_KNOWN = ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite']

/**
 * Gemini CLI's models. Listing may sign in and fetch the account's model settings, so it runs only
 * while online model lists are allowed in Privacy; otherwise the known models are shown.
 */
export async function geminiCatalog(command = '', online = true): Promise<Catalog> {
  const settings = await readJson(join(homedir(), '.gemini', 'settings.json'))
  const configured = (settings?.model as { name?: string } | undefined)?.name
  const binary = online ? resolveBinary(command || CLI_BINARIES['gemini-cli']) : null
  const listed = binary ? parseGeminiModels(await readCommand(binary, ['models', 'list', '--output-format', 'json'], 20_000)) : null
  const models: CatalogModel[] = listed ?? GEMINI_KNOWN.map((id) => ({ id, label: id }))
  if (configured && !models.some((model) => model.id === configured)) models.unshift({ id: configured, label: configured })
  for (const model of models) if (model.id === configured) model.isDefault = true
  return {
    models,
    source: listed ? 'gemini models list + ~/.gemini/settings.json' : 'built-in + ~/.gemini/settings.json',
    fetchedAt: Date.now()
  }
}

/** Models an API endpoint lists, newest-looking first. */
export async function apiCatalog(provider: Provider, baseUrl: string, apiKey: string | null): Promise<Catalog> {
  try {
    if (provider === 'anthropic') {
      const data = (await fetchJson(endpointUrl(baseUrl, '/v1/messages').href.replace(/\/v1\/messages$/, '/v1/models?limit=100'), {
        headers: { 'x-api-key': apiKey ?? '', 'anthropic-version': '2023-06-01' }
      })) as { data?: { id: string; display_name?: string }[] }
      return {
        models: (data.data ?? []).map((model) => ({ id: model.id, label: model.display_name ? `${model.display_name} (${model.id})` : model.id })),
        source: 'GET /v1/models',
        fetchedAt: Date.now()
      }
    }
    const url = endpointUrl(baseUrl, '/chat/completions').href.replace(/\/chat\/completions$/, '/models')
    const data = (await fetchJson(url, { headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {} })) as {
      data?: { id: string; name?: string; created?: number }[]
    }
    const models = (data.data ?? [])
      .filter((model) => typeof model.id === 'string')
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.localeCompare(b.id))
      .slice(0, 400)
      .map((model) => ({ id: model.id, label: model.name && model.name !== model.id ? `${model.name} (${model.id})` : model.id }))
    return { models, source: 'GET /models', fetchedAt: Date.now() }
  } catch (error) {
    return { models: [], source: 'GET /models', fetchedAt: Date.now(), error: (error as Error).message, ...(error instanceof LlmError ? { errorText: error.text } : {}) }
  }
}
