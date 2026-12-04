// Files attached to a prompt in the panel: pasted, dropped or picked there, they have no path on
// disk, so the panel sends their bytes in chunks and they are kept in a folder of their own under the
// system's temporary folder. A run reads only files of that folder: images are shown to models that
// read images (src/images.ts), text goes in the context, and every attachment is listed by its path
// so the agent can open it.
import { appendFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { MAX_ATTACHMENT_BYTES, MAX_CHUNK_BASE64, MAX_IMAGE_BYTES, MAX_IMAGES, sizeOver } from './image-limits.ts'
import { megabytes, sniffImage, type ImageData } from './images.ts'
import { redactFile, redactSecrets } from './context/secrets.ts'
import { LlmError } from './llm.ts'
import { msg } from './messages.ts'

/**
 * Where attachments are kept; removed after a day. Under the test runner (Node sets
 * NODE_TEST_CONTEXT in a test's process) it is a folder of that test file's own, so a test never
 * writes into, or deletes, the folder that holds what a person attached in the real panel.
 */
export const ATTACHMENTS_DIR = join(tmpdir(), `enhance-prompt-attachments${process.env.NODE_TEST_CONTEXT ? `-test-${process.pid}` : ''}`)
/** An attachment can be at most MAX_ATTACHMENT_BYTES. */
export { MAX_ATTACHMENT_BYTES }
/** How many characters of an attached text file go in the context (see `excerpt`). */
export const TEXT_MAX = 20_000
const DAY_MS = 24 * 3600_000

/** A file name safe on every system, its extension kept. */
export function safeName(name: string): string {
  const cleaned = basename(name).replace(/[^\p{L}\p{N}._ -]+/gu, '_').replace(/^\.+/, '').trim().slice(0, 120)
  return cleaned || 'file'
}

/**
 * Adds one chunk (base64) of an attachment. Chunks come in order; the last one answers with the file's
 * path. Refuses an id that is not ours or a file past MAX_ATTACHMENT_BYTES.
 */
export async function putChunk(input: { id: string; name: string; index: number; total: number; data: string; size?: number }): Promise<{ path: string; bytes: number } | { received: number }> {
  if (!/^[a-z0-9-]{6,40}$/.test(input.id)) throw new LlmError(msg('error.attachment_bad'), 'invalid_params')
  // One piece must fit in a panel request (64 KiB): the panel cuts files at ATTACHMENT_CHUNK_BYTES.
  if (typeof input.data !== 'string' || input.data.length > MAX_CHUNK_BASE64) throw new LlmError(msg('error.attachment_bad'), 'invalid_params')
  // The whole size, when the panel says it on the first piece: refused before anything is written.
  if (input.index === 0 && typeof input.size === 'number' && input.size > MAX_ATTACHMENT_BYTES) {
    throw new LlmError(msg('error.file_too_large', { name: safeName(input.name), size: sizeOver(input.size, MAX_ATTACHMENT_BYTES), max: megabytes(MAX_ATTACHMENT_BYTES) }), 'too_large')
  }
  if (!Number.isInteger(input.index) || !Number.isInteger(input.total) || input.index < 0 || input.index >= input.total) {
    throw new LlmError(msg('error.attachment_bad'), 'invalid_params')
  }
  const dir = join(ATTACHMENTS_DIR, input.id)
  const path = join(dir, safeName(input.name))
  if (input.index === 0) {
    await rm(dir, { recursive: true, force: true })
    await mkdir(dir, { recursive: true })
  }
  const bytes = Buffer.from(input.data, 'base64')
  const written = await stat(path).then((info) => info.size).catch(() => null)
  // A later piece whose first pieces are not there (never sent, or deleted meanwhile): start again.
  if (input.index > 0 && written === null) throw new LlmError(msg('error.attachment_bad'), 'invalid_params')
  const before = written ?? 0
  if (before + bytes.length > MAX_ATTACHMENT_BYTES) {
    await rm(dir, { recursive: true, force: true })
    throw new LlmError(msg('error.file_too_large', { name: safeName(input.name), size: sizeOver(before + bytes.length, MAX_ATTACHMENT_BYTES), max: megabytes(MAX_ATTACHMENT_BYTES) }), 'too_large')
  }
  await appendFile(path, bytes)
  if (input.index < input.total - 1) return { received: before + bytes.length }
  return { path, bytes: before + bytes.length }
}

/**
 * Removes attachments older than a day, and answers which folders those were (also one that could
 * not be removed, its file being open in another program). Called when the worker starts, whenever
 * a new file arrives and before every run (`loadFiles`): a worker can run for days, and "removed
 * after a day" must not wait for its next start, nor for the next attached file.
 */
export async function cleanAttachments(now = Date.now()): Promise<string[]> {
  const old: string[] = []
  const entries = await readdir(ATTACHMENTS_DIR).catch(() => [] as string[])
  for (const entry of entries) {
    const info = await stat(join(ATTACHMENTS_DIR, entry)).catch(() => null)
    if (!info || now - info.mtimeMs <= DAY_MS) continue
    old.push(entry.toLowerCase())
    await rm(join(ATTACHMENTS_DIR, entry), { recursive: true, force: true }).catch(() => undefined)
  }
  return old
}

/** Removes every attachment now ("Delete everything"). */
export async function clearAttachments(): Promise<void> {
  await rm(ATTACHMENTS_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
}

export type LoadedFiles = {
  /** Image files among them, for models that read images. */
  images: ImageData[]
  /** Text files: their content goes in the context, a long one as an excerpt (`cut` characters left out). */
  texts: { path: string; name: string; content: string; cut: number }[]
  /** Every attached file, by path, for the agent. */
  paths: string[]
}

/** Whether a path is a file inside the attachments folder. */
function isAttachment(path: string): boolean {
  const inside = relative(ATTACHMENTS_DIR, resolve(path))
  return inside !== '' && !inside.startsWith('..') && !isAbsolute(inside)
}

/**
 * A long text as its beginning and its end, with a line between them saying how much was left out:
 * a config's or a source file's shape is at its beginning, a log's cause at its end, and the agent
 * can open the whole file by its path. Cuts fall on a line break when one is near, and never inside
 * a surrogate pair. `cut` is how many characters were left out (0: the text is whole).
 */
export function excerpt(text: string, max = TEXT_MAX): { text: string; cut: number } {
  if (text.length <= max) return { text, cut: 0 }
  const headMax = Math.floor(max * 0.6)
  let head = text.slice(0, headMax)
  let tail = text.slice(text.length - (max - headMax))
  // On a line break, when there is one in the last fifth of the beginning (the first fifth of the end).
  const lineEnd = head.lastIndexOf('\n')
  if (lineEnd >= head.length * 0.8) head = head.slice(0, lineEnd)
  const lineStart = tail.indexOf('\n')
  if (lineStart !== -1 && lineStart < tail.length * 0.2) tail = tail.slice(lineStart + 1)
  if (/[\uD800-\uDBFF]$/.test(head)) head = head.slice(0, -1)
  if (/^[\uDC00-\uDFFF]/.test(tail)) tail = tail.slice(1)
  const cut = text.length - head.length - tail.length
  return { text: `${head}\n…(${cut.toLocaleString('en-US')} characters left out)…\n${tail}`, cut }
}

/**
 * Source code and markup, by the file's ending: masked like the project's own files (`redactFile`:
 * program code stays readable, a shell script is masked by the names of its values as well). Any
 * other text (a log, a configuration, a file with no ending) is masked like terminal output
 * (`redactSecrets`), which goes by the name and may cut too much.
 */
const CODE_FILE = /\.(?:[cm]?[jt]sx?|py|go|rs|java|kts?|swift|dart|scala|lua|c|h|cc|cpp|hpp|cs|rb|php|vue|svelte|astro|css|scss|less|html?|sql|sh|bash|zsh|ps1|mdx?)$/i

/** Reads attached files: images as images, text as text (masked, a long one as an excerpt), anything else by path only. */
export async function loadFiles(paths: readonly string[]): Promise<LoadedFiles> {
  const out: LoadedFiles = { images: [], texts: [], paths: [] }
  // Before every run, with attached files or without: what was kept for more than a day goes now,
  // and a file of it is not read even where it could not be removed.
  const old = await cleanAttachments()
  for (const path of paths) {
    // Only what the panel uploaded (attachments.put): a request cannot have another file of this
    // machine read and sent to a model.
    if (!isAttachment(path)) throw new LlmError(msg('error.attachment_bad'), 'invalid_params')
    const folder = relative(ATTACHMENTS_DIR, resolve(path)).split(sep)[0].toLowerCase()
    const info = old.includes(folder) ? null : await stat(path).catch(() => null)
    if (!info || !info.isFile()) throw new LlmError(msg('error.attachment_missing', { name: basename(path) }), 'invalid_params')
    if (info.size > MAX_ATTACHMENT_BYTES) {
      throw new LlmError(msg('error.file_too_large', { name: basename(path), size: sizeOver(info.size, MAX_ATTACHMENT_BYTES), max: megabytes(MAX_ATTACHMENT_BYTES) }), 'too_large')
    }
    const bytes = await readFile(path)
    out.paths.push(path)
    const type = sniffImage(bytes.subarray(0, 16))
    if (type && info.size <= MAX_IMAGE_BYTES && out.images.length < MAX_IMAGES) {
      out.images.push({ path, name: basename(path), bytes: info.size, type, base64: bytes.toString('base64') })
      continue
    }
    // Text: no image, and no NUL byte anywhere in it.
    if (type || bytes.includes(0)) continue
    // Masked before it is cut: a key that the cut would split is not recognised afterwards.
    const text = bytes.toString('utf8')
    const { text: content, cut } = excerpt(CODE_FILE.test(path) ? redactFile(path, text) : redactSecrets(text))
    out.texts.push({ path, name: basename(path), content, cut })
  }
  return out
}
