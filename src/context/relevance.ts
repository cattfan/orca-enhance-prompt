// Finds files relevant to a prompt: keywords from the prompt, path scoring, grep hits and
// recently changed files. Pure except for the grep the caller passes in.

const STOP = new Set(
  (
    'the a an and or for with from into onto this that these those then than when where what which who how why ' +
    'add fix make update change create remove delete use using please need want should could would can will ' +
    'not all any some more less new old get set put run test tests code file files function page bug issue ' +
    'have has had are was were been be is it its to of in on at by as do does done so if else also just like ' +
    'cho của và với các những một này kia đó khi thì là được không có để trong ngoài lên xuống sửa thêm xoá xóa ' +
    'làm giúp mình tôi bạn cái nào gì sao vậy nhé đi rồi lại cần muốn phải nên hãy vào ra trang lỗi chức năng ' +
    // "kiểm tra" (to check) is to a request in Vietnamese what "test" and "fix" are above, and "đang" is its "is …ing".
    'kiểm tra đang'
  ).split(/\s+/)
)

/**
 * `\w` and `\b` know ASCII alone, so they ended a word at every accented letter: "đang" gave the
 * keyword "ang", "quyền" gave "quy", and files were matched for those pieces. `NAME` is `\w` with
 * every Latin letter and its marks. `ACCENTED` is what it adds to `\w` (a Latin letter that is not
 * one of ASCII's, or a mark): a name of ASCII letters is taken as before, unless one of these is
 * its neighbour. Other scripts stay outside a word, as they were: Chinese is written without
 * spaces, and a name or a path inside a Chinese sentence must still be found by itself.
 */
const LETTERS = '\\p{Script=Latin}\\p{M}0-9_'
const NAME = `[${LETTERS}]`
const ACCENTED = '[^\\P{Script=Latin}A-Za-z]|\\p{M}'
const NO_LETTER_BEFORE = `(?<!${ACCENTED})`
const NO_LETTER_AFTER = `(?!${ACCENTED})`

/** Identifiers, paths and meaningful words from the prompt, most specific first. */
export function extractKeywords(prompt: string, max = 12): string[] {
  return weightedKeywords(prompt, max).map((entry) => entry.word)
}

export type Keyword = { word: string; weight: number }

/** Same, with weights: 5 paths/backticks/dotted names, 4 identifiers/file names, 2 long words, 1 short words. */
export function weightedKeywords(prompt: string, max = 12): Keyword[] {
  const found = new Map<string, number>()
  // One spelling for a letter, whether typed as itself or as a base letter and its marks.
  prompt = prompt.normalize('NFC')
  const add = (word: string, weight: number) => {
    const key = word.toLowerCase()
    if (key.length < 3 || STOP.has(key) || /^\d+$/.test(key)) return
    found.set(key, Math.max(found.get(key) ?? 0, weight))
  }
  for (const match of prompt.matchAll(/`([^`]{2,80})`/g)) add(match[1].trim(), 5)
  for (const match of prompt.matchAll(new RegExp(`[${LETTERS}@.-]*[/\\\\][${LETTERS}@./\\\\-]+`, 'gu'))) {
    add(match[0].replace(/\\/g, '/').replace(/^\.\//, ''), 5)
    add(match[0].split(/[/\\]/).pop() ?? '', 4)
  }
  // Dotted names such as `agent.prompt.before` or `user.profile.update`: exact strings to grep for.
  for (const match of prompt.matchAll(new RegExp(`${NO_LETTER_BEFORE}\\b[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*){1,4}\\b${NO_LETTER_AFTER}`, 'gu'))) {
    if (!/\.(ts|tsx|js|jsx|py|go|rs|java|kt|rb|php|cs|vue|svelte|css|scss|md|json|ya?ml|toml|sql)$/i.test(match[0])) add(match[0], 5)
  }
  for (const match of prompt.matchAll(new RegExp(`${NO_LETTER_BEFORE}\\b[A-Za-z_$][\\w$]*\\b${NO_LETTER_AFTER}`, 'gu'))) {
    const word = match[0]
    if (/[a-z][A-Z]|_|^[A-Z][a-z]+[A-Z]/.test(word)) {
      add(word, 4)
      for (const part of word.split(/(?=[A-Z])|_/)) add(part, 2)
    } else {
      add(word, word.length >= 6 ? 2 : 1)
    }
  }
  // A word with an accented letter is a word of the request's language, kept whole: it is found
  // only where that very word stands. (One that begins with a digit was never taken.)
  for (const match of prompt.matchAll(new RegExp(`${NAME}+`, 'gu'))) {
    const word = match[0]
    if (/\W/.test(word) && !/^\d/.test(word)) add(word, word.length >= 6 ? 2 : 1)
  }
  for (const match of prompt.matchAll(new RegExp(`(?<!${NAME})${NAME}+\\.(ts|tsx|js|jsx|py|go|rs|java|kt|rb|php|cs|vue|svelte|css|scss|md|json|yaml|yml|toml|sql)(?!${NAME})`, 'giu'))) {
    add(match[0], 5)
  }
  return [...found.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, max)
    .map(([word, weight]) => ({ word, weight }))
}

const LOW_VALUE = /(^|\/)(test-fixtures|fixtures|__snapshots__|snapshots|migrations|generated|locales?|i18n)\//i
const TEST_FILE = /(\.|_)(test|spec)\.|(^|\/)tests?\//i

export type Scored = { path: string; score: number; hits: number[] }

/** A keyword found in more files than this (20, or 5% of them) says nothing about which one is meant. */
export const commonAbove = (totalFiles: number) => Math.max(20, totalFiles * 0.05)

/**
 * Content score per file from per-keyword grep counts, weighted like IDF: a keyword found in few
 * files says much more than one found everywhere; one found in more than `commonAbove` is ignored.
 */
export function contentScores(
  perWord: Map<string, number>[],
  totalFiles: number,
  weights: number[] = []
): Map<string, number> {
  const scores = new Map<string, number>()
  perWord.forEach((counts, index) => {
    const df = counts.size
    if (df === 0 || df > commonAbove(totalFiles)) return
    const idf = Math.log((totalFiles + 1) / (df + 1))
    const k = keywordFactor(weights[index] ?? 4)
    for (const [file, count] of counts) {
      scores.set(file, (scores.get(file) ?? 0) + k * idf * (1 + Math.log(count)))
    }
  })
  return scores
}

/** How much a keyword of this weight counts: specific names fully, generic words much less. */
export const keywordFactor = (weight: number) => (weight >= 4 ? 1 : weight >= 2 ? 0.6 : 0.35)

export function scoreFiles(
  files: string[],
  keywordList: (string | { word: string; weight: number })[],
  content: Map<string, number>,
  changed: Set<string>,
  promptMentionsTests: boolean,
  /** Content scores of the lines that declare a name with a keyword in it (`gitSearch`). */
  declared: Map<string, number> = new Map()
): Scored[] {
  const keywords = keywordList.map((entry) => (typeof entry === 'string' ? { word: entry, weight: 4 } : entry))
  const out: Scored[] = []
  for (const path of files) {
    const lower = path.toLowerCase()
    const name = lower.split('/').pop() ?? lower
    const stem = name.replace(/\.[^.]+$/, '')
    let score = 0
    for (const { word, weight } of keywords) {
      // A generic word ("agent", "hook") in a path says little; a specific one says a lot.
      const k = keywordFactor(weight)
      if (word.includes('/') && lower.endsWith(word)) score += 12
      else if (name === word) score += 10 * k
      else if (stem === word) score += 8 * k
      else if (stem.includes(word)) score += 4 * k
      else if (lower.includes(`/${word}/`) || lower.startsWith(`${word}/`)) score += 3 * k
      else if (lower.includes(word)) score += 1 * k
    }
    score += Math.min(24, content.get(path) ?? 0)
    // The file that defines the thing says more than one that mentions it.
    score += Math.min(15, declared.get(path) ?? 0)
    if (changed.has(path)) score += score > 0 ? 4 : 1.5
    if (score <= 0) continue
    if (LOW_VALUE.test(path)) score *= 0.4
    if (TEST_FILE.test(path) && !promptMentionsTests) score *= 0.6
    out.push({ path, score, hits: [] })
  }
  return out.sort((a, b) => b.score - a.score || a.path.length - b.path.length)
}

// ---- the list of files the Max level's picker chooses from ----

/** How long that list may be, as it is written for the model (`byFolder`). */
export const PICKER_LIST_CHARS = 36_000
/** The best of the search come first; the rest of the list shows the picker what else there is. */
const PICKER_RANKED = 450
const NOT_CODE = /\.(json|ya?ml|svg|snap|css|html)$/i

const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1)
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/**
 * The paths for the picker: what the search ranked, then code files taken in turn from every folder,
 * so a large repository is not shown by the first folders of its alphabet alone, then all others.
 */
export function pickerList(ranked: readonly string[], files: readonly string[], maxChars = PICKER_LIST_CHARS): string[] {
  const parts = new Map<string, string[]>()
  const code = files.filter((file) => !LOW_VALUE.test(file) && !NOT_CODE.test(file))
  for (const file of code) {
    const part = file.split('/').slice(0, -1).slice(0, 3).join('/')
    const list = parts.get(part)
    if (list) list.push(file)
    else parts.set(part, [file])
  }
  // One at a time, only as many as fit: a huge project has far more files than the list has room for.
  function* candidates(): Generator<string> {
    yield* ranked.slice(0, PICKER_RANKED)
    let queues = [...parts.values()]
    for (let round = 0; queues.length > 0; round++) {
      for (const queue of queues) yield queue[round]
      queues = queues.filter((queue) => queue.length > round + 1)
    }
    yield* files
  }
  const out = new Set<string>()
  const folders = new Set<string>()
  let size = 0
  for (const path of candidates()) {
    if (out.has(path)) continue
    const folder = folderOf(path)
    const cost = fileName(path).length + 2 + (folders.has(folder) ? 0 : folder.length + 3)
    if (size + cost > maxChars) break
    size += cost
    folders.add(folder)
    out.add(path)
  }
  return [...out]
}

/** Paths written folder by folder, each folder once: a third shorter, so more of them fit. */
export function byFolder(paths: readonly string[]): string {
  const folders = new Map<string, string[]>()
  for (const path of paths) {
    const folder = folderOf(path) || './'
    const list = folders.get(folder)
    if (list) list.push(fileName(path))
    else folders.set(folder, [fileName(path)])
  }
  return [...folders].map(([folder, names]) => `${folder}\n${names.map((name) => ` ${name}`).join('\n')}`).join('\n')
}

/** Names many files of one project have: a test elsewhere with that name is another file's. */
const COMMON_NAME = /^(?:index|page|layout|route|main|app|mod|lib|utils?|helpers?|types?|constants?|config|common|store|styles?|client|server|service|model|schema|__init__)$/
/** `packages/ui` of `packages/ui/src/button.tsx`: a package's files are not tested in the one beside it. */
const packageFolder = (path: string) => /^(?:packages|apps|services|libs|crates|modules|plugins|projects|examples)\/[^/]+\//.exec(path)?.[0]

/** The tests of a file, by the names test files are given: `login.test.ts`, `test_login.py`, `login_test.go`, `LoginTest.java`. */
export function testsOf(path: string, files: readonly string[], max = 2): string[] {
  if (TEST_FILE.test(path)) return []
  const original = fileName(path).replace(/\.[^.]+$/, '')
  const stem = original.toLowerCase()
  if (stem.length < 3 || stem === 'index') return []
  const names = [`${stem}.test.`, `${stem}.spec.`, `test_${stem}.`, `${stem}_test.`, `${stem}_spec.`]
  const joined = [`${original}Test.`, `${original}Tests.`]
  const folder = folderOf(path)
  const own = path.split('/')
  const shared = (file: string) => file.split('/').findIndex((part, index) => part !== own[index])
  const found = files.filter((file) => {
    const name = fileName(file)
    const lower = name.toLowerCase()
    if (lower.endsWith('.snap') || !(names.some((start) => lower.startsWith(start)) || joined.some((start) => name.startsWith(start)))) return false
    const [mine, its] = [packageFolder(path), packageFolder(file)]
    return !mine || !its || mine === its
  })
  const beside = found.filter((file) => file.startsWith(folder) && /^(?:(?:__tests__|tests?)\/)?[^/]+$/.test(file.slice(folder.length)))
  // The one beside the file is its test, also when others have its name; without one, the nearest.
  return (beside.length > 0 || COMMON_NAME.test(stem) ? beside : found).sort((a, b) => shared(b) - shared(a) || a.length - b.length).slice(0, max)
}
