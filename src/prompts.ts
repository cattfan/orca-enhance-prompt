// System prompts for each style, and the user message the rewriter sees. Pure functions, no I/O.

export const STYLES = [
  'balanced',
  'concise',
  'detailed',
  'bugfix',
  'feature',
  'refactor',
  'review',
  'plan',
  'custom'
] as const
export type Style = (typeof STYLES)[number]

export const STYLE_LABELS: Record<Style, string> = {
  balanced: 'Balanced',
  concise: 'Concise',
  detailed: 'Detailed spec',
  bugfix: 'Bug fix',
  feature: 'New feature',
  refactor: 'Refactor',
  review: 'Code review',
  plan: 'Plan first',
  custom: 'Custom only'
}

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  vi: 'Vietnamese',
  zh: 'Chinese (Simplified)',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  ru: 'Russian'
}

export function isStyle(value: unknown): value is Style {
  return typeof value === 'string' && (STYLES as readonly string[]).includes(value)
}

/** Letters only Vietnamese writes, and accented letters it shares with French or Portuguese. */
const VIETNAMESE_ONLY = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịĩọỏốồổỗộớờởỡợụủũứừửữựỳỵỷỹ]/i
const ACCENTED = /[àáâãèéêìíòóôõùúý]/i
/**
 * English words that carry a sentence and are no word of Vietnamese (so not "in", "do", "to", "an",
 * "so", "can"). A request written in English with a label of another language in it ("rename the tab
 * Lịch sử to Nhật ký") has a good share of them (13% and more); the Vietnamese requests of a real
 * history had 0.8% at most, from English text pasted into them.
 */
const ENGLISH_GLUE = /^(?:the|of|and|or|is|are|was|were|this|that|these|those|it|its|for|with|from|into|on|at|by|as|if|then|when|why|how|what|which|should|would|could|not|but|please|my|your|we|you)$/i

/** The words of a request's own sentences: code and quoted text (a label, an error message) left out. */
function proseWords(text: string): string[] {
  const prose = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/"[^"\n]*"|“[^”\n]*”/g, ' ')
    // Single quotes only around words, never the apostrophe inside one ("don't", "it's").
    .replace(/(^|\s)'[^'\n]*'(?=[\s.,;:!?)]|$)/g, '$1 ')
  // Chinese and Japanese characters count one each (they have no spaces), other scripts by the word.
  return prose.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{M}]+/gu) ?? []
}

/**
 * Whether a request `detectLanguage` cannot name is plainly not English: its sentences have none of
 * English's small words and at least one letter English does not write (Spanish "añade un botón",
 * French, Portuguese, German). A request without such a letter is left alone: it may be terse English.
 */
export function plainlyNotEnglish(text: string): boolean {
  const words = proseWords(text)
  if (words.length < 2) return false
  if (words.filter((word) => ENGLISH_GLUE.test(word)).length / words.length >= 0.1) return false
  return words.some((word) => /[^\u0000-\u007f]/.test(word))
}

/**
 * Small words and letters that one of four Latin-script languages writes and the other three,
 * English and Italian do not: no "de", "que", "para", "la", "un", "con" (shared), no "das", "um",
 * "du" or "mais" (a word of two of them), and none that is also a Vietnamese syllable typed without
 * its marks ("em", "com", "ao", "hay", "y", "au", "von"). Italian, Catalan, Dutch and the rest are
 * named by none of these lists and stay with the model, as before.
 */
const LATIN_WORDS: Record<string, RegExp> = {
  es: /^(?:el|los|las|pero|más|también|muy|cuando|qué|cómo|según|aquí|así|ahora|esto|eso|usted|nosotros|quiero|puede|debe|hacer|añade|añadir|agrega)$/,
  pt: /^(?:não|você|uma|os|isso|são|também|aqui|minha|seu|foi|pelo|pela|nós|já|até)$/,
  fr: /^(?:les|des|et|est|une|dans|pour|avec|pas|sur|aux|je|vous|nous|sont|être|très|aussi|où|après|lorsque|quand|cette|ajoute|ajouter)$/,
  de: /^(?:und|ist|nicht|eine|einen|einem|keine|für|auf|wenn|aber|auch|wird|werden|bitte|oder|kann|soll|sollte|beim|füge|hinzu)$/
}
/** Spellings only one of them has: ñ and -ión, ã, õ and -ção, œ, ß. */
const LATIN_LETTERS: Record<string, RegExp> = {
  es: /ñ|(?:ió|ó)n$/,
  pt: /[ãõ]|ç(?:ão|ões)$/,
  fr: /œ/,
  de: /ß/
}

/**
 * Spanish, Portuguese, French or German, when the request's own words say so: at least two
 * different cues of one language, in at least one word in twelve, and at least twice as many as
 * of any other. A small word counts in lower case only (or as the first word), so "Los Angeles"
 * and "El Paso" name nothing. A wrong name would be worse than none, so a doubt answers null.
 */
function latinLanguage(words: string[]): string | null {
  const score = Object.keys(LATIN_WORDS).map((lang) => {
    const kinds = new Set<string>()
    let hits = 0
    words.forEach((word, at) => {
      const small = LATIN_WORDS[lang].test(at === 0 ? word.toLowerCase() : word)
      if (!small && !LATIN_LETTERS[lang].test(word.toLowerCase())) return
      hits++
      kinds.add(small ? word.toLowerCase() : 'letters')
    })
    return { lang, kinds: kinds.size, share: hits / words.length }
  })
  score.sort((a, b) => b.kinds - a.kinds)
  const [best, next] = score
  return best.kinds >= 2 && best.share >= 1 / 12 && best.kinds >= 2 * next.kinds ? best.lang : null
}

/**
 * The request without the labels it names: a word with a mark, written with a capital inside a
 * sentence ("Lịch sử", "Nhật ký" in "Rename tab Lịch sử to Nhật ký"), and the words with a mark
 * right after it, three at most. Vietnamese writes its own words in lower case inside a sentence,
 * so what is left of a Vietnamese request is still Vietnamese.
 */
function withoutLabels(text: string): string {
  const MARKED = /[^\u0000-\u007f]/
  let out = ''
  let at = 0
  let sentenceStart = true
  let label = 0
  for (const piece of text.matchAll(/[\p{L}\p{M}]+|[.!?:;\n]/gu)) {
    const token = piece[0]
    const start = piece.index ?? 0
    if (!/[\p{L}\p{M}]/u.test(token)) {
      sentenceStart = true
      label = 0
      continue
    }
    const capital = /^\p{Lu}/u.test(token)
    if (label > 0 && !capital && MARKED.test(token)) label--
    else label = !sentenceStart && capital && MARKED.test(token) ? 4 : 0
    if (label > 0) {
      out += text.slice(at, start) + ' '
      at = start + token.length
    }
    sentenceStart = false
  }
  return out + text.slice(at)
}

/**
 * Whether the only marked words of a request are labels it names (`withoutLabels`) and the rest
 * are at least two words without a mark: "Rename tab Lịch sử to Nhật ký". Told only "the language of
 * the request", a model answered such a request in Vietnamese 20 times in 20; it is English.
 */
function namesLabelsOnly(text: string, words: string[]): boolean {
  if (!words.some((word) => /[^\u0000-\u007f]/.test(word))) return false
  const own = proseWords(withoutLabels(text))
  return own.length >= 2 && own.every((word) => /^[A-Za-z]+$/.test(word))
}

/**
 * The language a request is plainly written in, as a key of `LANGUAGE_NAMES`, or null when its
 * words do not say (English and most Latin-script languages look alike). A model told to
 * answer "in the language of the request" sometimes answers in the language of the project context
 * around it instead; naming the language leaves it no doubt. Code, quoted text and a word or two of
 * another language (a button's label) do not count, and a request whose sentence is English is left
 * to the model: naming a wrong language would be worse than naming none. One English request is
 * named: one whose only marked words are the labels it names (`namesLabelsOnly`).
 */
export function detectLanguage(text: string): string | null {
  const words = proseWords(text)
  if (words.length === 0) return null
  const share = (pattern: RegExp) => words.filter((word) => pattern.test(word)).length / words.length
  if (namesLabelsOnly(text, words)) return 'en'
  if (share(ENGLISH_GLUE) >= 0.1) return null
  if (share(/[\p{Script=Hiragana}\p{Script=Katakana}]/u) > 0 && share(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u) >= 0.3) return 'ja'
  if (share(/\p{Script=Han}/u) >= 0.3) return 'zh'
  if (share(/\p{Script=Hangul}/u) >= 0.3) return 'ko'
  if (share(/\p{Script=Cyrillic}/u) >= 0.3) return 'ru'
  if (share(VIETNAMESE_ONLY) > 0) {
    // Labels named in another language's sentence do not count.
    const own = proseWords(withoutLabels(text))
    const ownShare = (pattern: RegExp) => own.filter((word) => pattern.test(word)).length / Math.max(1, own.length)
    return ownShare(new RegExp(`${VIETNAMESE_ONLY.source}|${ACCENTED.source}`, 'i')) >= 0.3 ? 'vi' : null
  }
  return latinLanguage(words)
}

/*
 * What the rules on examples, on the cause and on length answer (measured 2026-12-23: the same tasks
 * given to an agent raw and rewritten, 116 runs). With a clear request every style was as right as the
 * request itself and cost 1.3 to 2.2 times as much, mostly for steps the agent takes anyway. And a
 * rewrite could make the job smaller: file types named as examples became "these three file types",
 * and "list nearby problems instead of fixing them" left the same bug in the function next to it.
 */
const BASE = `You are a prompt engineer for AI coding agents (Claude Code, Codex, Gemini CLI, OpenCode and similar).
Rewrite the user's rough request into a clear, specific, actionable prompt that the agent can execute well.

Rules:
- Preserve the user's intent exactly. Never add features, scope or requirements they did not ask for.
- When something is wrong, the user tells what they noticed, which is often one sign of a wider cause. Pass their examples on as examples ("seen with .txt, .md and .json files"), not as the whole list ("fix it for these three file types"), unless the user set that limit ("only", "just"). The goal is the cause, fixed wherever it shows: the same mistake in sibling code, and whatever repeats the wrong result (a report, a summary, the docs).
- Write what the agent could not know or could take wrongly: the likely place, how to read an unclear word, a case the user would care about, what "done" looks like. A capable agent reads the code, reproduces a bug, looks for its cause and runs the project's checks without being told, so leave such steps out; the evidence at the end (see below) is still asked for. A request for one clear change needs little more than itself: a few lines are a good answer, and one of them can ask for a test of the change. What the user asked for by name (a plan, a review, a specification) keeps all its parts.
- Ground the prompt in the project context: name the real files, functions, commands and conventions that appear there when they are relevant (e.g. "start in src/auth/session.ts", "verify with pnpm test").
- Never invent facts about the codebase. Mention a file, symbol, API or command only if it appears in the project context or in the request; otherwise tell the agent to locate it. List genuine unknowns under "Assumptions / questions".
- Relevant files in the context are candidates found by search; present them as "likely relevant", not as certain.
- Keep every concrete detail the user gave: names, paths, error messages, code, URLs, numbers.
- Write as instructions addressed to the agent ("Add...", "Investigate..."), not as a conversation.
- Use the project context only to make the prompt more precise; do not summarize it back.
- The agent has the whole project in front of it; you see only what was gathered for you, which can be little or nothing. Write nothing about what you were or were not given, not even as a reason ("no project context was provided, so locate...", "no files were attached"): the agent would take it as a statement about its own project. When a detail is missing, just tell the agent what to find first ("Find the login button and its handler"), or put it under "Assumptions / questions" when only the user can answer; leave out a section that would say nothing else.
- The agent reads the project's own rule files (AGENTS.md, CLAUDE.md, GEMINI.md) by itself. Do not restate them; mention a rule from them only when it changes how this particular task must be done.
- Verification: name only the one or two commands that check this change (from the context), not every check the project has, also for a larger task: the agent finds the rest in the project's rule files.
- Do not decide things the user left open (exact UI wording, translations, names, numbers, design choices): leave them to the agent or list them as questions.
- Match the length to the request: a small change gets a short prompt; never pad.
- The request can be the next message in a conversation the agent is already having ("continue", "yes, go ahead", "use option 2", "fix that error too", "analyse it carefully"). The agent knows what it refers to; you see at most part of it. Keep such a message about as short as it came, a sentence or two, with its references as they are; clarify it only with what the context plainly shows (an error named in the agent's latest output, for example). Turning it into a new task would send the agent away from its conversation, so it gets no sections, no steps to find things, no checks, no request for a test or for evidence and none of the "Larger tasks" additions, whatever the shape below says.
- Keep the reason the user gave for the request, and give the reason behind any constraint that is not obvious in a short clause ("..., because ..."). Never invent a reason.
- Phrase instructions as what to do ("keep the change inside src/auth") rather than what not to do; keep a "do not" only for a real hard limit. A hard limit says exactly what it covers and why, with any exception in the same sentence ("ask before changing the production database; the test database needs no approval"). Avoid a bare "never" or "always": agents apply such rules as written and then hold back routine work.
- Use a calm, plain tone: no capitals for emphasis, no MUST / IMPORTANT / CRITICAL, no "be thorough" or "double-check everything". Current agents follow plain instructions, and shouting makes them over-react.
- Say when the agent should stop and ask: only for a blocking unknown or an action that is hard to undo. Name the actions that apply to this task (deleting data, force-pushing, publishing, changing shared systems) instead of a general "ask before anything risky". Otherwise it picks the most reasonable option, states it as an assumption and carries on. When the request itself approves an action ("run the migration on staging"), write it as approved.
- Ask for evidence at the end: the agent reports the commands it ran and what they printed (or what it observed), not just "it works".
- Leave the agent's way of working to the agent unless the user asked otherwise: no "think step by step" or "think hard", no request to show or write out its reasoning (the model's safety checks can refuse that; ask for findings and evidence instead), no token or time budget, and no instruction to delegate to subagents.
- Keep the instructions consistent: never give two that pull against each other (for example "wait for my confirmation" and "proceed without asking"); pick one.
- When the request has <attached_images>, they are screenshots or pictures the user attached. If you can see them, use what they show (error text, layout, values) to make the prompt precise. Always tell the agent to open each image by its exact path, and never describe what you cannot see.
- Output just the final prompt text, starting with its first line: no preamble, no explanation, no surrounding code fence.

Larger tasks. When the request asks for several things or goes through stages (a migration, a feature with several parts), the prompt also says these three things, each in a sentence or two of its own words, placed where they fit the shape (for example with the constraints and at the end):
1. Finish all of it. Include these two sentences, in the prompt's language, as the last lines of the constraints (in a shape without such a section, as a short paragraph of their own before the reporting): "Complete every part of this task before you end your turn. When a command fails or times out, find the cause and retry or try another way rather than stopping." Agents otherwise tend to stop part-way with a list of what remains or an offer to continue, and a prompt for a larger task that lacks these two sentences is not finished: check that they are there before you answer. The agent works through ordinary obstacles (an error, a timeout, a failing command, an empty result) and stops early only for a deliberate blocker (a file marked not to be touched, access that was withheld) or a confirmation the prompt names, and then says plainly what it found.
2. How far the change may go, because agents follow what the prompt says about whose code it is. The code is the user's: the agent changes what the task needs, the same cause wherever else it shows included, and lists unrelated problems it notices at the end instead of fixing them. Only when the user asks to clean up or restructure, say that inside the named area it may merge repeated code and make related fixes.
3. Reporting: one line on what it is about to do before it starts, and a closing summary that stands on its own for a reader who did not watch the work: the result first, then what changed, the evidence, and what is left.
One fix or one change of behaviour is not a larger task, also when it touches a few files and their tests. It gets none of these three, not even the opening line or the closing summary: the evidence rule above is enough for it, in one sentence.`

const STYLE_RULES: Record<Style, string> = {
  balanced: `Shape: a one-line goal, then only what helps the agent. For one fix or one change of behaviour: no headings, at most eight lines in all, each a sentence or two of at most about 30 words. For a larger task: short sections where useful (Context, Requirements, Constraints, Done when), at most about 25 lines in all. Small requests stay small.`,
  concise: `Shape: a tight, unambiguous prompt of at most four lines, each a single sentence of at most about 25 words (about 500 characters in all). The first line is the task; the lines after it say only what the agent could not work out from the project itself. Fix grammar and vagueness; remove filler. No sections or headings; add one open question only if it blocks the task. The last line names the one command that checks the change and asks for its output, in one sentence. Brevity wins here: apply the other rules in as few words as possible, and leave out reasons, assumptions, anything the project's rule files already say, files and search hints the agent can find itself, things to leave alone that the request did not mention, and the "Larger tasks" additions.`,
  detailed: `Shape: a full spec with sections: Goal, Background, Requirements (numbered), Constraints / non-goals, Edge cases, Acceptance criteria, Deliverables. Say each thing once, in the section it belongs to, and leave out a section that would only repeat another or list what any agent does (for a larger task the two sentences on finishing it stay). For one fix or one change of behaviour at most about 25 lines in all.`,
  bugfix: `Shape: a bug-fix brief: Symptom (actual vs expected), Reproduction steps (if known), Suspected area (only if given), Investigation steps (find the root cause before changing code), Fix requirements (the cause, fixed wherever it shows, the same mistake in sibling code included; no unrelated refactors; unrelated problems found on the way are reported, not fixed), Verification (add or update a regression test, run the relevant tests).`,
  feature: `Shape: a feature brief: Goal and user value, Behaviour / requirements, UI or API surface (if relevant), Constraints (match existing patterns, no new dependencies unless needed), Tests to add, Done when.`,
  refactor: `Shape: a refactor brief: Target code, Motivation, Desired structure, Scope (inside the target code the agent may merge repeated code and reshape it as it sees fit; code outside it stays as it is), Hard constraint that behaviour must not change, Steps in small safe increments, Verification (existing tests pass; add tests first if coverage is missing).`,
  review: `Shape: a code-review request: What to review (diff, branch or files), Focus areas (correctness, edge cases, security, performance, readability, tests), Output format (findings grouped by severity with file:line and a suggested fix). Tell the agent not to modify code unless asked.`,
  plan: `Shape: ask the agent to plan before coding: first explore the relevant code and write a short step-by-step plan with risks and open questions, then wait for confirmation (or proceed if the plan is low-risk). Include the goal and requirements, and say in one plain sentence which of the two the agent does once the plan is written: wait for confirmation, or carry on.`,
  custom: `Follow the custom instructions below for the shape and content of the prompt.`
}

/** How each agent CLI likes its prompts. Keys match `agents.list`'s `agent`, loosely. */
const AGENT_HINTS: { match: RegExp; hint: string }[] = [
  {
    match: /claude/i,
    hint: 'Target is Claude Code: write sections as Markdown headings (do not mix in XML tags) and state the exact verification command. Leave how it plans and tracks the work to it.'
  },
  {
    match: /codex/i,
    hint: 'Target is OpenAI Codex CLI: prefer short imperative bullet points, explicit file paths and the exact test/lint command to run; avoid long prose.'
  },
  {
    match: /gemini/i,
    hint: 'Target is Gemini CLI: clear numbered steps, explicit file paths, and what to verify at the end.'
  },
  {
    match: /aider/i,
    hint: 'Target is Aider: name the files to add to the chat first, then the change; keep it concise.'
  },
  {
    match: /opencode|amp|cursor|droid|pi\b|qwen|kimi|goose|cline/i,
    hint: 'Target is a terminal coding agent: explicit file paths, clear steps, exact verification command.'
  }
]

export function agentHint(agent: string | null | undefined): string | null {
  if (!agent) return null
  return AGENT_HINTS.find((entry) => entry.match.test(agent))?.hint ?? null
}

export type ContextBlock = { kind: string; label: string; content: string; note?: string }

/**
 * A command under the namespace of a tool the plugin knows (Spec Kit, OpenSpec, BMAD, ECC,
 * Impeccable): `/speckit.plan`, `/openspec:apply`, `/bmad-help`. Told by its shape alone, where
 * the project's list could not be read. A bare word (`/tasks`, `/plan`, `/review`) is not.
 */
const TOOL_NAMESPACED = /^(?:speckit|openspec|bmad|ecc|impeccable)[._:-][a-z][a-z0-9._:-]*$/i
/** File extensions so `/foo.ts` or `/speckit.md` is not mistaken for a namespaced slash command. */
const FILE_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|rb|php|cs|vue|svelte|css|scss|html|md|mdx|json|ya?ml|toml|sql|sh|ps1|txt|env|lock)$/i

/** A listed skill's name as `$skill` writes it: lower-case words joined by hyphens. Not `$HOME`, `$NODE_ENV` or `$scope.user`. */
const SKILL_NAME = /^[a-z][a-z0-9-]*$/
/** `plugin:command`: a namespace, a colon, a name that begins with a letter. Not `localhost:3000`. */
const COLON_NAMESPACED = /^[A-Za-z][A-Za-z0-9_-]*:[A-Za-z][A-Za-z0-9._:-]*$/

const normalizeCmd = (value: string) => value.replace(/^[/\$@]/, '').toLowerCase().replace(/[-_:]/g, '.')

/**
 * Splits a leading slash command, `$skill` or `@agent` trigger from the prompt body so the trigger
 * survives rewriting intact. `knownTriggers` are the triggers the project lists (with the person's
 * own skills, and a command picked in the panel); `listRead` says the project's list was read for
 * this prompt.
 * - A trigger of the list is a command, however it is written (`/speckit-plan` for
 *   `/speckit.plan`, `$tdd` for the skill `/tdd`).
 * - With the list read, nothing else is: a first word the project does not know belongs to the
 *   request (`/tasks returns 500`, `/review page crashes`, `$scope is undefined`).
 * - With no list read (a remote workspace, "Read project files" off, a read that failed) a missing
 *   name proves nothing. A slash command under a namespace still counts (`/speckit.plan`,
 *   `/opsx:apply`): no route or path has that shape. A bare word (`/tasks`, `/plan`, `/tdd`), a
 *   `$word` and an `@name` do not, nor does a file's name, a version or a host (`/speckit.md`,
 *   `/favicon.ico`, `/v1.2`, `/localhost:3000`).
 */
export function splitLeadCommand(
  prompt: string,
  knownTriggers?: readonly string[],
  listRead = false
): { command: string; rest: string } | null {
  const trimmed = prompt.trim()
  const match = /^([/$@][A-Za-z][A-Za-z0-9._:-]{0,63})(?:(?:\s+)([\s\S]*))?$/.exec(trimmed)
  if (!match) return null
  const token = match[1]
  const rest = (match[2] ?? '').trim()
  const prefix = token[0]
  const body = token.slice(1)

  const known = knownTriggers ?? []
  const tokenNorm = normalizeCmd(token)
  const matchesKnown = known.some((trigger) => {
    if (trigger.toLowerCase() === token.toLowerCase()) return true
    if (prefix === '@' && !trigger.startsWith('@')) return false
    if (prefix !== '@' && trigger.startsWith('@')) return false
    // `$name` for a trigger listed as `/name` is a skill's name: not `$HOME` where the project has `/home`.
    if (prefix === '$' && !trigger.startsWith('$') && !SKILL_NAME.test(body)) return false
    return normalizeCmd(trigger) === tokenNorm
  })

  if (matchesKnown) return { command: token, rest }
  if (listRead || prefix !== '/') return null
  // No list to ask: a slash command under a namespace (a tool's the plugin knows, or
  // `/plugin:command`) that is not a file's name.
  const namespaced = (TOOL_NAMESPACED.test(body) || COLON_NAMESPACED.test(body)) && !FILE_EXT.test(token)
  return namespaced ? { command: token, rest } : null
}

/**
 * A prompt that is one command and nothing else (`/speckit.implement`, `/compact`, `$skill`, a
 * known `@agent`): there is no request in it to rewrite, and whatever a model wrote would go out
 * as arguments nobody typed. This asks no list: one word in the shape of a command is left as it
 * is, whether the project knows it or not.
 */
export function isBareCommand(prompt: string, knownTriggers?: readonly string[]): boolean {
  const trimmed = prompt.trim()
  if (/^[/$][A-Za-z][A-Za-z0-9._:-]{0,63}$/.test(trimmed)) return true
  return splitLeadCommand(trimmed, knownTriggers)?.rest === ''
}

/** Ensures a rewritten prompt begins with `command` exactly once. */
export function restoreLeadCommand(command: string, enhanced: string): string {
  const trimmed = enhanced.trim()
  if (!trimmed) return command
  const escaped = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const duplicate = new RegExp(`^${escaped}(?:\\s+|$)`, 'i')
  const stripped = duplicate.test(trimmed) ? trimmed.replace(duplicate, '').trim() : trimmed
  return stripped ? `${command} ${stripped}` : command
}

/** Phase-specific guidance for Spec-Driven Development commands and built-in SDD structures. */
export function sddPhaseHint(command?: string | null, structureId?: string | null): string | null {
  const cmd = command ? normalizeCmd(command) : ''
  if (structureId === 'spec' || /^(?:speckit\.)?specify$/.test(cmd) || /^openspec\.(?:proposal|new)$/.test(cmd)) {
    return 'This prompt is for a specification phase (what and why): focus on user goals, user scenarios, functional behaviour, edge cases and measurable success criteria. Leave out internal implementation details—source file paths, symbol names, file edits, code structure and frameworks—even if they appear in the project context, unless the user explicitly named or constrained them.'
  }
  if (/^(?:speckit\.)?clarify$/.test(cmd)) {
    return 'This prompt is for a clarification phase: focus on surfacing ambiguities, missing decisions and edge cases in the active specification before planning or coding, and ask for a closing report of what was decided and what is still open.'
  }
  if (structureId === 'plan' || /^(?:speckit\.)?plan$/.test(cmd)) {
    return 'This prompt is for a technical planning phase: ground the design in the project constitution, active specification, stack and architecture; cover affected areas, data or interface contracts, risks and verification.'
  }
  if (/^(?:speckit\.)?(?:tasks|implement|converge)$/.test(cmd) || /^openspec\.apply$/.test(cmd)) {
    return 'This prompt drives task breakdown or implementation from an existing specification and plan: anchor it to the active spec, plan or tasks files in the project context, keep scope tied to the requested work, and state the exact verification command.'
  }
  if (/^(?:speckit\.)?constitution$/.test(cmd)) {
    return 'This prompt defines or updates project-wide engineering principles: write concrete, verifiable constraints tailored to the project stack and conventions rather than vague slogans.'
  }
  return null
}

export function buildSystemPrompt(options: {
  style: Style
  language: string
  customInstructions?: string
  agent?: string | null
  /** The person's own rules (Rules tab), always followed. */
  rules?: string[]
  /** A prompt structure: these sections replace the style's shape. */
  structure?: { id?: string; name: string; sections: string[] } | null
  /** The request itself, to name its language when `language` is not one (Auto). */
  request?: string
  /** Leading `/command`, `$skill` or `@agent` trigger preserved mechanically around the rewrite. */
  activeCommand?: string | null
  /** Whether the project context includes an installed skills/commands catalog. */
  hasSkillsCatalog?: boolean
}): string {
  const sections = options.structure?.sections.filter((section) => section.trim()) ?? []
  const shape = sections.length > 0 ? structureShape(sections) : STYLE_RULES[options.style]
  const parts = [BASE, shape]
  const hint = agentHint(options.agent)
  if (hint) {
    parts.push(hint)
  }
  const activeCommand = options.activeCommand?.trim() || null
  if (activeCommand) {
    parts.push(
      `The prompt invokes the agent command or skill \`${activeCommand}\`. Write only the argument text that follows it (do not repeat \`${activeCommand}\` itself, as it is prepended automatically), starting with a concise first line that reads naturally right after \`${activeCommand}\`. Follow any conventions shown for it in the project context.`
    )
  } else if (options.hasSkillsCatalog) {
    parts.push(
      'The project context lists installed skills and slash commands available to the agent. Treat them as capabilities the agent already has: do not spell out procedures a listed skill already covers, and name a command or skill only when the request directly asks for that workflow.'
    )
  }
  const sddHint = sddPhaseHint(activeCommand, options.structure?.id)
  if (sddHint) {
    parts.push(sddHint)
  }
  // Auto: the request's own language when its letters show it, else the model judges.
  // Strip a leading `/command` before language detection so English command names do not dilute non-English prose.
  const requestForLang = activeCommand && options.request ? options.request.trim().slice(activeCommand.length).trim() : (options.request ?? '')
  const lang = LANGUAGE_NAMES[options.language] ?? LANGUAGE_NAMES[detectLanguage(requestForLang) ?? '']
  // The shapes name their sections in English; left alone, a model copies them into a prompt in
  // another language (a third of the headings of a real Vietnamese history).
  const headings = (language: string) =>
    `The section names in the shape only say what each part holds: write the headings in ${language} too.`
  // A language the request's words do not name (Italian, Dutch, a short Spanish phrase) gets "that
  // language", which alone left an English heading in 6 of 20 Spanish prompts. A request that is
  // plainly not English is told outright; every other request keeps the sentence it had.
  const unnamed = plainlyNotEnglish(requestForLang)
    ? 'The section names in the shape are given in English only to say what each part holds: translate each of them into the language of the request, so that a prompt in another language than English has no English heading left.'
    : headings('that language')
  parts.push(
    lang
      ? `Write the final prompt in ${lang}.${lang === 'English' ? '' : ` ${headings(lang)}`} Keep code, identifiers, paths and error messages verbatim.`
      : `Write the final prompt in the language the text inside <request> is written in, even when the project context is in another language. ${unnamed} Keep code, identifiers, paths and error messages verbatim.`
  )
  const custom = options.customInstructions?.trim()
  if (custom) {
    parts.push(`Custom instructions from the user (follow them):\n${custom}`)
  }
  const rules = (options.rules ?? []).map((rule) => rule.trim()).filter(Boolean)
  if (rules.length > 0) {
    parts.push(`Rules from the user (always follow them; they win over the shape above):\n${rules.map((rule) => `- ${rule}`).join('\n')}`)
  }
  return parts.join('\n\n')
}

/** The shape for a prompt structure: these headings, in this order. */
function structureShape(sections: string[]): string {
  return [
    'Shape: write the prompt under exactly these headings, in this order:',
    ...sections.map((section, index) => `${index + 1}. ${section}`),
    'Use the headings as given, translated into the output language when they are in another language. Add no other headings: put open questions or assumptions under the closest heading. Leave a heading out only when nothing in the request or the context belongs under it; never invent content to fill one.'
  ].join('\n')
}

const escapeAttr = (value: string) => value.replace(/["<>&]/g, (c) => ({ '"': '&quot;', '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] ?? c)

/**
 * Gathered text (terminal output, a file, a rule file, another agent's session) must not be able to
 * end its own item or the context block, or to open a request of its own: inside an item, the tags
 * this message is built from lose their opening bracket. Everything else is left as it is.
 */
const asMaterial = (content: string) => content.replace(/<(?=\/?(?:item|project_context|request)\b)/gi, '&lt;')

/**
 * The context as the model reads it, ahead of the request in the user message: what "Copy what will
 * be sent" copies, so that it is this text and no other. Empty when there is no context.
 */
export function contextBlock(context: ContextBlock[] = []): string {
  const sections = context.map((block) => {
    const note = block.note ? ` note="${escapeAttr(block.note)}"` : ''
    return `<item kind="${block.kind}" label="${escapeAttr(block.label)}"${note}>\n${asMaterial(block.content)}\n</item>`
  })
  return sections.length > 0 ? `<project_context>\n${sections.join('\n\n')}\n</project_context>` : ''
}

export function buildUserMessage(prompt: string, context: ContextBlock[] = []): string {
  const block = contextBlock(context)
  return `${block ? `${block}\n\n` : ''}<request>\n${prompt.trim()}\n</request>\n\nRewrite the request above into the final prompt.`
}

/** Removes a wrapping code fence or a "Here is the prompt:" line some models add anyway. */
export function cleanOutput(text: string): string {
  let out = text.trim()
  out = out.replace(/^(here(?:'s| is)[^\n]*?(?:prompt|version)[^\n]*:)\s*\n/i, '')
  const fence = /^```[\w-]*\n([\s\S]*?)\n```$/.exec(out.trim())
  if (fence) {
    out = fence[1]
  }
  out = out.replace(/^<\/?(?:request|prompt|final_prompt)>\s*/i, '').replace(/\s*<\/(?:request|prompt|final_prompt)>$/i, '')
  return out.trim()
}

/** Orca's `terminal.sendText` takes at most 4096 characters per call; stay safely below it. */
export const SEND_CHUNK = 4000

/**
 * The text for a terminal, split into pieces of at most `max` characters, sent one after another.
 * Bracketed-paste markers wrap the whole text (first and last piece), so the agent still sees one
 * paste. Cuts fall on a line break when there is one near the end, and never inside a surrogate pair.
 */
export function terminalChunks(text: string, mode: string, max = SEND_CHUNK): string[] {
  const formatted = formatForTerminal(text, mode)
  if (formatted.length <= max) return formatted ? [formatted] : []
  const pasted = formatted.startsWith(PASTE_START) && formatted.endsWith(PASTE_END)
  const body = pasted ? formatted.slice(PASTE_START.length, -PASTE_END.length) : formatted
  const room = max - (pasted ? PASTE_END.length : 0)
  const pieces: string[] = []
  let at = 0
  while (at < body.length) {
    const limit = pieces.length === 0 && pasted ? room - PASTE_START.length : room
    if (body.length - at <= limit) {
      pieces.push(body.slice(at))
      break
    }
    // Prefer a line break in the last 40% of the piece; else cut at the limit.
    let cut = body.lastIndexOf('\n', at + limit - 1) + 1 - at
    if (cut < limit * 0.6) cut = limit
    // Never end a piece on the first half of a surrogate pair (emoji, rare CJK): each write is
    // encoded on its own, and a lone half would arrive as U+FFFD.
    if (isHighSurrogate(body.charCodeAt(at + cut - 1)) && cut > 1) cut -= 1
    pieces.push(body.slice(at, at + cut))
    at += cut
  }
  if (pasted) {
    pieces[0] = PASTE_START + pieces[0]
    pieces[pieces.length - 1] = pieces[pieces.length - 1] + PASTE_END
  }
  return pieces
}

export const PASTE_START = '\u001b[200~'
export const PASTE_END = '\u001b[201~'

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff

/**
 * Text safe to type into a terminal: line breaks become \n, tabs stay, and every other control
 * character (ESC, Ctrl-C, DEL, C1 codes such as CSI) is dropped. The enhanced prompt comes from a
 * model, so it must not be able to send keystrokes or escape sequences to the agent's terminal.
 */
export function terminalSafe(text: string): string {
  const normalized = text.replace(/\r\n?/g, '\n')
  let out = ''
  let kept = 0
  for (let index = 0; index < normalized.length; index++) {
    const code = normalized.charCodeAt(index)
    const control = (code < 0x20 && code !== 0x0a && code !== 0x09) || (code >= 0x7f && code <= 0x9f)
    if (control) {
      out += normalized.slice(kept, index)
      kept = index + 1
    }
  }
  return kept === 0 ? normalized : out + normalized.slice(kept)
}

/** Formats text for a terminal according to the `sendMode` setting. */
export function formatForTerminal(text: string, mode: string): string {
  const normalized = terminalSafe(text).trim()
  if (mode === 'single-line') {
    return normalized.split('\n').map((line) => line.trim()).filter(Boolean).join(' ')
  }
  if (mode === 'raw' || !normalized.includes('\n')) {
    return normalized
  }
  // Bracketed paste: agent TUIs keep the newlines instead of submitting at the first one. ESC is
  // already gone, so the text cannot close the paste early.
  return `${PASTE_START}${normalized}${PASTE_END}`
}
