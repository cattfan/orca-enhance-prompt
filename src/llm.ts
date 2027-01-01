// Minimal clients for OpenAI-compatible /chat/completions and Anthropic /v1/messages.
// Uses the worker's global fetch; the prompt goes only to the endpoint the person configured.

import { isOwnNetworkUrl } from './addresses.ts'
import { english, msg, raw, type Message } from './messages.ts'
import type { Provider } from './presets.ts'

export type { Provider }

export type LlmConfig = {
  provider: Provider
  baseUrl: string
  model: string
  apiKey: string | null
  /** Environment variable named in the missing-key message. */
  envName?: string
  maxTokens: number
}

/**
 * OpenAI's own API names the answer's token limit `max_completion_tokens`: `max_tokens` is
 * deprecated there and its o-series models refuse it. Other OpenAI-compatible servers (Groq, Ollama,
 * LM Studio, OpenRouter…) know `max_tokens`, and not all of them know the new name.
 */
export function tokenLimitField(baseUrl: string): 'max_completion_tokens' | 'max_tokens' {
  try {
    return new URL(baseUrl).hostname === 'api.openai.com' ? 'max_completion_tokens' : 'max_tokens'
  } catch {
    return 'max_tokens'
  }
}

export class LlmError extends Error {
  code: string
  /** HTTP status when the endpoint answered with an error. */
  status?: number
  /** The message as a code and parameters, for the panel to show in its language. */
  text: Message
  constructor(message: Message | string, code = 'action_failed', status?: number) {
    const text = typeof message === 'string' ? raw(message) : message
    super(english(text))
    this.text = text
    this.code = code
    this.status = status
  }
}

/** An error's message as a Message: its own when it has one, else its text as is. */
export function messageOf(error: unknown): Message {
  if (error && typeof error === 'object' && 'text' in error && (error as { text: unknown }).text) {
    const text = (error as { text: Message }).text
    if (typeof text === 'object' && typeof text.code === 'string') return text
  }
  return raw(error instanceof Error ? error.message : String(error))
}

/** Errors worth retrying on another model: network, timeout, rate limit, server side. */
export function isTransient(error: unknown): boolean {
  if (!(error instanceof LlmError)) {
    return false
  }
  if (error.code === 'timeout' || error.code === 'unavailable' || error.code === 'rate_limited') {
    return true
  }
  return error.status !== undefined && (error.status >= 500 || error.status === 408)
}

/**
 * Whether a base URL points at this machine or at one on the person's own network (`isOwnNetworkUrl`),
 * where a server usually needs no key (Ollama, LM Studio) and plain http is allowed.
 */
export function isLocalUrl(url: string): boolean {
  return isOwnNetworkUrl(url)
}

/** Whether an API at this address is asked with a key: one in OpenAI's format on the person's own network needs none. */
export function asksForKey(provider: Provider, baseUrl: string): boolean {
  return !(provider === 'openai' && isLocalUrl(baseUrl))
}

/**
 * Validates the person's configured base URL and returns the endpoint URL. Only https is allowed,
 * or plain http to this machine or the person's own network (Ollama, LM Studio on a home server);
 * credentials in the URL are refused.
 */
export function endpointUrl(base: string, path: '/chat/completions' | '/v1/messages'): URL {
  let url: URL
  try {
    url = new URL(base)
  } catch {
    throw new LlmError(msg('error.bad_url', { url: base }), 'invalid_params')
  }
  const local = isLocalUrl(base)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new LlmError(msg('error.https_only'), 'invalid_params')
  }
  if (url.username || url.password) {
    throw new LlmError(msg('error.key_in_url'), 'invalid_params')
  }
  url.search = ''
  url.hash = ''
  url.pathname = `${url.pathname.replace(/\/+$/, '')}${path}`
  return url
}

/** Whether two base addresses name the same endpoint (as `endpointUrl` reads them); false when either is not one. */
export function sameEndpoint(a: string, b: string): boolean {
  try {
    return endpointUrl(a, '/chat/completions').href === endpointUrl(b, '/chat/completions').href
  } catch {
    return false
  }
}

/**
 * Whether a model moved from the address `before` to `now` may keep the key saved for it: a saved
 * key goes only to the address it was saved for. The worker goes by this on save, and the form says it.
 */
export function keepsSavedKey(before: string, now: string): boolean {
  return before === now || sameEndpoint(before, now)
}

/** Redirects followed for one request. */
const MAX_REDIRECTS = 5

/**
 * `fetch` for an address the person configured. A redirect to another origin is refused: followed, it
 * would hand the prompt, and a key in `x-api-key`, to a host nobody set up here. Within the origin it is
 * followed with the same request, and so is a server's own step from http to https: that host got the
 * request in the clear already. Refused as "unavailable", as an answer that is no JSON is: a proxy's
 * sign-in page often comes this way, and the next model may still answer.
 */
export async function fetchWithin(url: URL, init: RequestInit): Promise<Response> {
  let at = url
  let request: RequestInit = { ...init, redirect: 'manual' }
  for (let followed = 0; ; followed++) {
    const response = await fetch(at, request)
    const location = [301, 302, 303, 307, 308].includes(response.status) ? response.headers.get('location') : null
    if (location === null) return response
    await response.body?.cancel()
    if (followed === MAX_REDIRECTS) throw new Error('redirected too many times')
    const next = new URL(location, at)
    const upgraded = at.protocol === 'http:' && next.protocol === 'https:' && next.hostname === at.hostname
    if (next.origin !== at.origin && !upgraded) throw new LlmError(msg('error.redirected', { url: at.origin, to: next.origin }), 'unavailable')
    // "See other" asks for a plain GET; every other redirect means this request, elsewhere.
    if (response.status === 303) request = { ...request, method: 'GET', body: undefined }
    at = next
  }
}

async function readError(response: Response): Promise<string> {
  const body = await response.text().catch(() => '')
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string; message?: string }
    const message =
      typeof parsed.error === 'string' ? parsed.error : (parsed.error?.message ?? parsed.message)
    if (message) {
      return message
    }
  } catch {
    // not JSON
  }
  return body.slice(0, 300) || response.statusText
}

/**
 * The answer's JSON. A proxy, captive portal or broken gateway can answer 200 with an HTML page or
 * nothing at all: that is reported as the endpoint being unavailable (so fallback moves on, also
 * with "transient only"), naming what came back instead of a bare "Unexpected token <".
 */
async function readJson(response: Response, baseUrl: string, signal?: AbortSignal): Promise<unknown> {
  let body: string
  try {
    body = await response.text()
  } catch (error) {
    if (signal?.aborted) throw new LlmError(msg('error.timeout'), 'timeout')
    throw new LlmError(msg('error.stopped', { url: baseUrl, detail: (error as Error).message }), 'unavailable')
  }
  try {
    return JSON.parse(body) as unknown
  } catch {
    const type = response.headers.get('content-type')?.split(';')[0] || 'no content type'
    const text = body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
    const what = body.trim() ? raw(`${type}: "${text}"`) : msg('error.empty_body')
    throw new LlmError(msg('error.not_json', { url: baseUrl, what }), 'unavailable')
  }
}

const OPEN = '<think>'
const CLOSE = '</think>'
/** A line that opens or closes a code block. */
const FENCE = /^[ \t]*(?:```|~~~)/gm

/**
 * Where the first `tag` stands that marks reasoning, or -1. A prompt may be about these tags, so one
 * that is written about does not count: in a code block, in code or quotes, or inside a sentence. One
 * in use begins its line; a closing one may also follow the last word of the reasoning at once, or its
 * full stop and a space at the end of a line. A closing tag `alone`, with no opening one in front, must
 * also end its line: "turn plan</think>answer into answer" is a request. An opening one after other text
 * ("Sure: <think>…") looks the same as an example in a request, and stays: reasoning that is left in can
 * be seen, a request that was cut cannot.
 */
function tagInUse(text: string, tag: string, alone = false): number {
  for (let at = text.indexOf(tag); at >= 0; at = text.indexOf(tag, at + tag.length)) {
    const before = text.slice(0, at)
    const after = text.slice(at + tag.length)
    const line = before.slice(before.lastIndexOf('\n') + 1)
    const rest = after.split('\n', 1)[0]
    const fences = (part: string) => part.match(FENCE)?.length ?? 0
    if (fences(before) % 2 === 1 && fences(after) > 0) continue
    if (['`', '"'].some((mark) => line.split(mark).length % 2 === 0 && rest.includes(mark))) continue
    if (alone && rest.trim()) continue
    if (!line.trim()) return at
    if (tag === OPEN || line.includes(OPEN)) continue
    if (/['“‘«([{*_]$/.test(line) && /^['”’»)\]}*_]/.test(rest)) continue
    if (/\S$/.test(line) || (/[.!?…。！？]\s+$/.test(line) && !rest.trim())) return at
  }
  return -1
}

/**
 * An answer without the reasoning some models put in front of it: `<think>…</think>`, or a closing
 * tag alone where the server's template had opened it already. Only the first tag can be such a lone
 * one: after reasoning that was taken out, the rest is the answer.
 */
export function withoutReasoning(text: string): string {
  let kept = ''
  let rest = text
  for (let first = true; ; first = false) {
    const open = tagInUse(rest, OPEN)
    const close = tagInUse(rest, CLOSE, true)
    if (open >= 0 && (close < 0 || open < close)) {
      const inside = rest.slice(open + OPEN.length)
      const end = tagInUse(inside, CLOSE)
      const at = end >= 0 ? end : inside.indexOf(CLOSE)
      if (at < 0) break
      kept += rest.slice(0, open)
      rest = inside.slice(at + CLOSE.length)
    } else if (close >= 0 && first) {
      rest = rest.slice(close + CLOSE.length)
    } else break
  }
  return (kept + rest).trim()
}

/** A picture for a model that reads images: its type and bytes in base64. */
export type LlmImage = { type: string; base64: string }

export async function complete(
  config: LlmConfig,
  system: string,
  user: string,
  signal?: AbortSignal,
  images: readonly LlmImage[] = []
): Promise<string> {
  if (!config.apiKey && asksForKey(config.provider, config.baseUrl)) {
    throw new LlmError(
      config.envName ? msg('error.no_key_env', { env: config.envName }) : msg('error.no_key'),
      'invalid_params'
    )
  }
  let response: Response
  try {
    // endpointUrl throws LlmError for a bad URL; let it through unchanged below.
    response =
      config.provider === 'anthropic'
        ? await fetchWithin(endpointUrl(config.baseUrl, '/v1/messages'), {
            method: 'POST',
            signal,
            headers: {
              'content-type': 'application/json',
              'x-api-key': config.apiKey ?? '',
              'anthropic-version': '2023-06-01'
            },
            // No sampling parameters (temperature, top_p): current Claude models refuse a request
            // that sets them, and the prompt says how to write.
            body: JSON.stringify({
              model: config.model,
              max_tokens: config.maxTokens,
              system,
              messages: [
                {
                  role: 'user',
                  content:
                    images.length === 0
                      ? user
                      : [
                          ...images.map((image) => ({ type: 'image', source: { type: 'base64', media_type: image.type, data: image.base64 } })),
                          { type: 'text', text: user }
                        ]
                }
              ]
            })
          })
        : await fetchWithin(endpointUrl(config.baseUrl, '/chat/completions'), {
            method: 'POST',
            signal,
            headers: {
              'content-type': 'application/json',
              ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {})
            },
            body: JSON.stringify({
              model: config.model,
              [tokenLimitField(config.baseUrl)]: config.maxTokens,
              messages: [
                { role: 'system', content: system },
                {
                  role: 'user',
                  content:
                    images.length === 0
                      ? user
                      : [
                          { type: 'text', text: user },
                          ...images.map((image) => ({ type: 'image_url', image_url: { url: `data:${image.type};base64,${image.base64}` } }))
                        ]
                }
              ]
            })
          })
  } catch (error) {
    if (error instanceof LlmError) {
      throw error
    }
    if (signal?.aborted) {
      throw new LlmError(msg('error.timeout'), 'timeout')
    }
    throw new LlmError(msg('error.unreachable', { url: config.baseUrl, detail: (error as Error).message }), 'unavailable')
  }
  if (!response.ok) {
    const code = response.status === 429 ? 'rate_limited' : 'action_failed'
    throw new LlmError(msg('error.http', { status: response.status, detail: await readError(response) }), code, response.status)
  }
  const data = (await readJson(response, config.baseUrl, signal)) as {
    content?: { type: string; text?: string }[]
    stop_reason?: string
    stop_details?: { category?: string }
    choices?: { finish_reason?: string; message?: { content?: string | { type: string; text?: string }[] } }[]
  }
  // Newer Claude models (Fable 5.2) can decline a request: say so, with the category, instead of
  // "empty answer". Not transient, so "fall back on any error" moves on to the next model.
  if (config.provider === 'anthropic' && data.stop_reason === 'refusal') {
    const category = typeof data.stop_details?.category === 'string' ? data.stop_details.category.slice(0, 40) : 'refusal'
    throw new LlmError(msg('error.refused', { model: config.model, category }))
  }
  // The answer stopped at the token limit: a prompt cut off in the middle (or, from a model that
  // thinks first, no prompt at all) is not handed on as if it were whole.
  const cutOff = config.provider === 'anthropic' ? data.stop_reason === 'max_tokens' : data.choices?.[0]?.finish_reason === 'length'
  if (cutOff) {
    throw new LlmError(msg('error.cut_off', { model: config.model, max: config.maxTokens }))
  }
  let text = ''
  if (config.provider === 'anthropic') {
    text = (data.content ?? []).map((part) => (part.type === 'text' ? (part.text ?? '') : '')).join('')
  } else {
    const content = data.choices?.[0]?.message?.content
    text = Array.isArray(content) ? content.map((part) => part.text ?? '').join('') : (content ?? '')
  }
  // Reasoning models served through compatible APIs sometimes inline their thinking.
  text = withoutReasoning(text)
  if (!text) {
    throw new LlmError(msg('error.empty_answer'))
  }
  return text
}
