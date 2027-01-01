// Matching a path against a pattern with wildcards, for files.ts (the person's "Exclude patterns",
// the patterns of a project's rules) and gitignore.ts. Not by one regular expression: with many
// wildcards in it, that tries every way to share the path among them, and a project's own file could
// make it run for minutes. Here all the places the pattern can have got to are kept at once, so the
// time is at most the length of the pattern times that of the path.

/** From the places in the path reached so far, those a wildcard can reach. */
type Wildcard = (path: string, from: Set<number>) => Set<number>
/** A pattern piece by piece: a wildcard, or a text that stands there as it is (in its `sameForm`, like the path). */
export type Piece = string | Wildcard
/** `longest`: the longest text in it. A path without that one cannot match, which is soon seen. */
export type Glob = { pieces: readonly Piece[]; longest: string }

export function globOf(pieces: readonly Piece[]): Glob {
  return { pieces, longest: pieces.reduce<string>((longest, piece) => (typeof piece === 'string' && piece.length > longest.length ? piece : longest), '') }
}

/** The same name in one form: case does not count, nor whether an accent is a character of its own. */
export function sameForm(name: string): string {
  const composed = name.normalize('NFC')
  // (Letter by letter: one whose capital is two letters stays, so that `?` still stands for it.)
  return /^[\x20-\x7e]*$/.test(composed) ? composed.toUpperCase() : composed.replace(/./gsu, (char) => (char.toUpperCase().length === char.length ? char.toUpperCase() : char))
}

/** One character that `allowed` takes. */
export const character =
  (allowed: RegExp): Wildcard =>
  (path, from) => {
    const to = new Set<number>()
    for (const at of from) if (at < path.length && allowed.test(path[at])) to.add(at + 1)
    return to
  }

/** `*`: any characters of one name, or none. */
export const inName: Wildcard = (path, from) => {
  const to = new Set<number>()
  for (const start of from) {
    for (let at = start; !to.has(at); at++) {
      to.add(at)
      if (at === path.length || path[at] === '/') break
    }
  }
  return to
}

/** `**`: any characters, or none. */
export const across: Wildcard = (path, from) => {
  const to = new Set<number>()
  for (let at = Math.min(...from); at <= path.length; at++) to.add(at)
  return to
}

/** `**\/`: any folders, or none. */
export const folders: Wildcard = (path, from) => {
  const to = new Set(from)
  for (let at = Math.min(...from); at < path.length; at++) if (path[at] === '/') to.add(at + 1)
  return to
}

/** The places in `path` (in its `sameForm`) where the pattern, begun at its start, can end. */
export function ends(path: string, { pieces, longest }: Glob): Set<number> {
  let places = new Set<number>()
  if (!path.includes(longest)) return places
  places.add(0)
  for (const piece of pieces) {
    if (typeof piece === 'string') {
      const after = new Set<number>()
      for (const at of places) if (path.startsWith(piece, at)) after.add(at + piece.length)
      places = after
    } else {
      places = piece(path, places)
    }
    if (places.size === 0) break
  }
  return places
}
