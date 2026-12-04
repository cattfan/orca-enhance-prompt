// A small reader of .gitignore files, for the walk that lists a project when git may not run or the
// folder is no repository (`walkFiles` in files.ts): what the project keeps out of git stays out of
// the file list there too. It knows what these files usually hold: comments and blank lines; `!` to
// bring a path back, the last matching line winning; a trailing `/` for folders only; a `/` at the
// start or inside, which ties the pattern to the folder of its file; `*`, `?`, `[...]` and `**`. A
// line it cannot read is skipped. Letters match whatever their case, as git does on Windows and
// macOS. Not read: `.git/info/exclude`, the person's global ignore file and a .gitignore above the
// project's folder (docs/privacy.md says so).

type IgnoreRule = { negated: boolean; folderOnly: boolean; match: RegExp }
/** The lines of one .gitignore; `base` is its folder from the project's root: `''` or `'packages/app/'`. */
export type IgnoreFile = { base: string; rules: IgnoreRule[] }

const literal = (char: string) => char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A pattern as the source of a regular expression; null when it cannot be read. */
function globSource(glob: string): string | null {
  let out = ''
  for (let at = 0; at < glob.length; at++) {
    const char = glob[at]
    if (char === '\\') {
      // The next character stands for itself; a pattern that ends in a backslash says nothing.
      if (++at >= glob.length) return null
      out += literal(glob[at])
    } else if (char === '*') {
      const from = at
      while (glob[at + 1] === '*') at++
      const alone = at > from && (from === 0 || glob[from - 1] === '/') && (at + 1 === glob.length || glob[at + 1] === '/')
      if (!alone) {
        out += '[^/]*'
      } else if (at + 1 === glob.length) {
        // `a/**`: everything inside.
        out += '.*'
      } else {
        // `**/` and `/**/`: any folders, or none.
        out += '(?:.*/)?'
        at++
      }
    } else if (char === '?') {
      out += '[^/]'
    } else if (char === '[') {
      const negated = glob[at + 1] === '!' || glob[at + 1] === '^'
      const first = at + (negated ? 2 : 1)
      // A `]` right after the opening is one of the characters.
      const end = glob.indexOf(']', first + 1)
      if (end < 0 || glob.slice(first, end).includes('[:')) return null
      out += `(?!/)[${negated ? '^' : ''}${glob.slice(first, end).replace(/[\\\]^]/g, '\\$&')}]`
      at = end
    } else {
      out += literal(char)
    }
  }
  return out
}

/** The rules of one .gitignore file, which lies in the folder `base`. */
export function parseIgnore(text: string, base = ''): IgnoreFile {
  const rules: IgnoreRule[] = []
  for (const written of text.replace(/^﻿/, '').split(/\r?\n/)) {
    // Spaces at the end do not count, unless a backslash keeps one.
    let line = written.replace(/(\\\s)?\s*$/, '$1')
    if (!line || line.startsWith('#')) continue
    const negated = line.startsWith('!')
    if (negated) line = line.slice(1)
    const folderOnly = line.endsWith('/')
    if (folderOnly) line = line.slice(0, -1)
    // With a slash at its start or inside, the pattern is a path from the folder of its file;
    // without one, a name at any depth below it.
    const anchored = line.includes('/')
    const source = globSource(line.replace(/^\//, ''))
    if (!source) continue
    try {
      rules.push({ negated, folderOnly, match: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${source}$`, 'i') })
    } catch {
      // not a pattern this reader knows: skipped
    }
  }
  return { base, rules }
}

/**
 * Whether these files ignore the entry itself. `files` go from the project's root down: the deepest
 * one with a matching line decides, by its last matching line. The walk asks this for each entry
 * and does not go into an ignored folder.
 */
export function ignoresEntry(files: readonly IgnoreFile[], path: string, folder: boolean): boolean {
  for (let f = files.length - 1; f >= 0; f--) {
    const { base, rules } = files[f]
    if (!path.startsWith(base)) continue
    const inside = path.slice(base.length)
    for (let r = rules.length - 1; r >= 0; r--) {
      if ((folder || !rules[r].folderOnly) && rules[r].match.test(inside)) return !rules[r].negated
    }
  }
  return false
}

/**
 * Whether a path is ignored: by a line that matches it, or because a folder above it is. As in git,
 * nothing inside an ignored folder is brought back by a `!` line.
 */
export function isIgnored(files: readonly IgnoreFile[], path: string, folder = false): boolean {
  const parts = path.split('/')
  return parts.some((_, index) => ignoresEntry(files, parts.slice(0, index + 1).join('/'), folder || index < parts.length - 1))
}
