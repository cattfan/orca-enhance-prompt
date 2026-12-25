// What of a file is quoted for the model: the lines that say most about the request, each under the
// function or class it stands in, and with the room that is left an outline of the rest. By line
// patterns alone, no parser: a line that is taken wrongly for a declaration costs a line, no more.
import { keywordFactor, type Keyword } from './relevance.ts'

const MODIFIERS =
  '(?:(?:export|default|declare|pub(?:\\([^)]*\\))?|public|private|protected|internal|static|final|abstract|async|override|open|data|sealed|partial|unsafe|inline|suspend)\\s+)*'
const NAMED = new RegExp(`^\\s*${MODIFIERS}(?:function\\*?|class|interface|type|enum|def|fn|func|fun|struct|trait|impl|module|namespace|object|record|protocol|extension)\\s+[(\\w$]`)
/** `const load = async (…`, `const form = createForm(…`: at the left edge only, not a local variable. */
const ASSIGNED = /^(?:export\s+)?(?:const|let|var)\s+[\w$]+\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\(|function|[\w$.]+\s*(?:=>|\(|<))/
/** A method, with or without a return type in front: `async save(…) {`, `public int total(…) {`. */
const METHOD = new RegExp(`^\\s+${MODIFIERS}(?!(?:if|for|while|switch|catch|return|else|do|await|function|new|throw|case|yield|using|lock|with)\\b)(?:[\\w$.]+(?:<[^>]*>)?(?:\\[\\])?\\s+)?[\\w$#]+\\s*(?:<[^>]*>)?\\([^;]*\\{\\s*$`)
const IMPORT = /^\s*(?:import\b|from\s+\S+\s+import|use\s|using\s|#include|require\(|const .*= require\()/
/** Longer lines are not written by hand (minified code, data): they declare nothing worth showing. */
const LINE_MAX = 300

const isDeclaration = (line: string) => line.length <= LINE_MAX && (NAMED.test(line) || ASSIGNED.test(line) || METHOD.test(line))
const indent = (line: string) => (/^\s*/.exec(line)?.[0] ?? '').replace(/\t/g, '  ').length

/** How many places of a file are shown with the lines around them, and how far apart they are. */
const PLACES = 6
const APART = 6
/** The part of the space that is kept for the outline. */
const OUTLINE_SHARE = 0.3

/**
 * The lines of `text` to quote, numbered, in at most `maxChars` characters: all of a file that fits,
 * else the best places for `words` (the request's keywords) and the outline. '…' stands where lines
 * between two shown places are left out.
 */
export function excerpt(text: string, words: readonly Keyword[], maxChars: number): string {
  const lines = text.split(/\r?\n/)
  while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop()
  const shown = new Map<number, string>()
  let size = 0
  const add = (index: number, limit: number, width = 240, outline = false): boolean => {
    if (shown.has(index)) return true
    const line = `${index + 1}: ${outline ? lines[index].trimEnd().slice(0, width) : lines[index].slice(0, width)}`
    if (size + line.length + 1 > limit) return false
    shown.set(index, line)
    size += line.length + 1
    return true
  }

  if (text.length + lines.length * 6 <= maxChars) {
    lines.forEach((_, index) => add(index, Infinity))
    return [...shown.values()].join('\n')
  }

  const wanted = words.filter((entry) => entry.word.length >= 3)
  const found = lines.map((line) => {
    const lower = line.toLowerCase()
    return wanted.reduce((sum, entry) => (lower.includes(entry.word) ? sum + keywordFactor(entry.weight) : sum), 0)
  })
  const declarations = lines.flatMap((line, index) => (isDeclaration(line) ? [index] : []))
  const declares = new Set(declarations)
  // A line with more of the request's words says more; one that declares something twice as much (but a
  // common word there no more than the very name asked for elsewhere), and an import only that the name
  // is used here.
  const places: number[] = []
  const ranked = found
    .flatMap((score, index) => (score > 0 ? [{ index, score: score * (IMPORT.test(lines[index]) ? 0.2 : declares.has(index) ? 2 : 1) }] : []))
    .sort((a, b) => b.score - a.score || a.index - b.index)
  for (const { index } of ranked) {
    if (places.length >= PLACES) break
    if (places.every((place) => Math.abs(place - index) > APART)) places.push(index)
  }

  const bodyMax = declarations.length > 0 ? maxChars * (1 - OUTLINE_SHARE) : maxChars
  if (places.length === 0) for (let index = 0; index < Math.min(declarations.length > 0 ? 12 : 40, lines.length); index++) if (!add(index, bodyMax)) break
  for (const place of places) {
    const around = declarations.filter((at) => at < place && indent(lines[at]) < Math.max(1, indent(lines[place]))).pop()
    if (!declares.has(place) && around !== undefined) add(around, bodyMax)
    // The line itself first: a long neighbour must not take its room.
    if (!add(place, bodyMax)) continue
    for (let index = Math.max(0, place - 2); index <= Math.min(lines.length - 1, place + 3); index++) if (!add(index, bodyMax)) break
  }
  const quoted = new Set(shown.keys())
  // The outline: declarations that name one of the request's words, then the others from the top.
  for (const at of declarations.filter((index) => !shown.has(index)).sort((a, b) => Number(found[b] > 0) - Number(found[a] > 0) || a - b)) {
    if (!add(at, maxChars, 90, true)) break
  }

  const out: string[] = []
  let last = -1
  for (const index of [...shown.keys()].sort((a, b) => a - b)) {
    // Between outline lines the numbers say enough.
    if (out.length > 0 && index !== last + 1 && (quoted.has(index) || quoted.has(last))) out.push('…')
    out.push(shown.get(index) as string)
    last = index
  }
  if (last < lines.length - 1) out.push('…')
  return out.join('\n')
}
