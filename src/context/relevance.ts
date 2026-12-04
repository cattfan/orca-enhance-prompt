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

/** Same, with weights: 5 paths/backticks/dotted names, 4 identifiers/file names, 2 long words, 1 short words. */
export function weightedKeywords(prompt: string, max = 12): { word: string; weight: number }[] {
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

/**
 * Content score per file from per-keyword grep counts, weighted like IDF: a keyword found in few
 * files says much more than one found everywhere; a keyword found in more than 20 files and more
 * than 5% of them is ignored.
 */
export function contentScores(
  perWord: Map<string, number>[],
  totalFiles: number,
  weights: number[] = []
): Map<string, number> {
  const scores = new Map<string, number>()
  perWord.forEach((counts, index) => {
    const df = counts.size
    if (df === 0 || df > Math.max(20, totalFiles * 0.05)) return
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
  promptMentionsTests: boolean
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
    if (changed.has(path)) score += score > 0 ? 4 : 1.5
    if (score <= 0) continue
    if (LOW_VALUE.test(path)) score *= 0.4
    if (TEST_FILE.test(path) && !promptMentionsTests) score *= 0.6
    out.push({ path, score, hits: [] })
  }
  return out.sort((a, b) => b.score - a.score || a.path.length - b.path.length)
}
