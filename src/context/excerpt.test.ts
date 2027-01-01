// What of a project's code reaches the prompt: which lines of a file are quoted, which files are found
// by what they declare, which paths the Max level's picker sees, a package's own commands, and tests.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after } from 'node:test'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from '../worker.ts'
import { pickerAnswer } from '../worker.ts'
import { excerpt } from './excerpt.ts'
import { gitSearch, SEARCH_LIMITS } from './git.ts'
import { byFolder, contentScores, pickerList, scoreFiles, testsOf, weightedKeywords } from './relevance.ts'
import { packagesOf, packageStack } from './stack.ts'

const root = mkdtempSync(join(tmpdir(), 'excerpt-'))
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
const filler = (count: number, name = 'step') => Array.from({ length: count }, (_, index) => `  ${name}(${index})`)

test('a file that fits is quoted whole; of a longer one, the lines the request is about under the function they are in, and an outline of the rest', () => {
  assert.equal(excerpt('one\ntwo\n', [], 200), '1: one\n2: two')
  const text = [
    "import { validateSession } from './session'",
    '',
    'export function openPage() {',
    ...filler(60),
    '}',
    '',
    'export async function refreshLogin(user: string) {',
    ...filler(40, 'prepare'),
    '  const session = await validateSession(user)',
    '  return session',
    '}',
    '',
    'export class Footer {',
    ...filler(60, 'draw'),
    '}'
  ].join('\n')
  const out = excerpt(text, weightedKeywords('validateSession fails after login'), 700)
  assert.ok(out.length <= 760, String(out.length))
  assert.match(out, /\d+:   const session = await validateSession\(user\)/)
  // The function around it, far above, and the names of the others.
  assert.match(out, /66: export async function refreshLogin/)
  assert.match(out, /3: export function openPage/)
  assert.match(out, /export class Footer/)
  assert.match(out, /\n…\n/)
  // Numbers rise: the lines are in the file's order.
  const numbers = [...out.matchAll(/^(\d+): /gm)].map((match) => Number(match[1]))
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b))
  for (const [, number, line] of out.matchAll(/^(\d+): (.*)$/gm)) assert.equal(text.split('\n')[Number(number) - 1].trimEnd(), line.trimEnd())
})

test('with no word of the request in it, a file shows its beginning and its outline; one with no declarations, its first lines', () => {
  const code = ['// A module.', ...filler(80), 'def load_user(name):', ...filler(80), 'func (s *Server) Close() error {', ...filler(20)].join('\n')
  const out = excerpt(code, weightedKeywords('unrelated words entirely'), 500)
  assert.match(out, /^1: \/\/ A module\./)
  assert.match(out, /def load_user/)
  assert.match(out, /Close\(\) error/)
  const data = Array.from({ length: 200 }, (_, index) => `key${index}: value`).join('\n')
  assert.match(excerpt(data, [], 2000), /^1: key0: value\n[^]*\n40: key39: value\n…$/)
  // A line of minified code is cut, and does not hang the patterns.
  const started = Date.now()
  assert.ok(excerpt(`${'a(b){c('.repeat(60_000)}\nlogin`, weightedKeywords('login'), 600).length < 700)
  assert.ok(Date.now() - started < 2000)
})

test('the very name asked for is quoted before declarations that hold a common word of the request', () => {
  const agents = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Eta', 'Zeta', 'Iota', 'Kappa'].flatMap((name) => [`export function agent${name}() {`, ...filler(12), '}'])
  const text = [...agents, ...filler(12), 'const settings = {', '  timeout: 5000', '}', ...filler(12)].join('\n')
  assert.match(excerpt(text, weightedKeywords('The agent gives up too early: raise `timeout` to 30 s'), 1400), /timeout: 5000/)
})

function project(files: Record<string, string>): string {
  const at = mkdtempSync(join(root, 'p-'))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(at, path)), { recursive: true })
    writeFileSync(join(at, path), text)
  }
  execFileSync('git', ['init', '-q'], { cwd: at })
  return at.replace(/\\/g, '/')
}

test('the file that declares a name ranks above those that only mention it', async () => {
  const mention = 'checkout()\ncheckout()\ncheckout()\n'
  const at = project({ 'a/uses.ts': mention, 'b/more.ts': mention, 'c/flow.ts': 'export async function startCheckout() {}\r\n', 'd/server.go': 'func (s *Server) Checkout() {}\n', 'e/other.ts': 'x\n' })
  const [counts, none] = (await gitSearch(at, ['checkout', 'a.b'], 20)).declared
  assert.deepEqual([...counts].sort(), [['c/flow.ts', 1], ['d/server.go', 1]])
  assert.equal(none.size, 0)
  // A name after two such words, or after `mut`.
  const more = project({ 'a.kt': 'enum class LoginState { A }\n', 'b.ts': 'export const enum LoginKind { A }\n', 'c.rs': 'pub const fn login_limit() {}\n', 'd.rs': 'let mut login_count = 0;\n', 'e.cs': 'record struct LoginInfo;\n', 'f.ts': 'login()\n' })
  const [logins] = (await gitSearch(more, ['login'], 20)).declared
  assert.deepEqual([...logins.keys()].sort(), ['a.kt', 'b.ts', 'c.rs', 'd.rs', 'e.cs'])
  const files = ['a/uses.ts', 'b/more.ts', 'c/flow.ts', 'e/other.ts']
  const content = new Map([['a/uses.ts', 3], ['b/more.ts', 3], ['c/flow.ts', 1.5]])
  assert.equal(scoreFiles(files, weightedKeywords('checkout'), content, new Set(), false)[0].path, 'a/uses.ts')
  assert.equal(scoreFiles(files, weightedKeywords('checkout'), content, new Set(), false, new Map([['c/flow.ts', 4]]))[0].path, 'c/flow.ts')
})

test('a search that runs out of time says so: in its answer, and in a note beside the context', async () => {
  const at = project({ 'src/refund.ts': 'export function refundLedger() {}\n' })
  const ask = { prompt: 'refundLedger returns the wrong total', level: 'deep' }
  const on = await worker(at)
  const read = async () => (await on.request('context.preview', ask)) as { context: { id: string }[]; notes: { code: string }[] }
  const limits = { ...SEARCH_LIMITS }
  try {
    assert.equal((await gitSearch(at, ['refundledger'], 20)).cut, false)
    const whole = await read()
    assert.ok(whole.context.some((entry) => entry.id === 'file:src/refund.ts'))
    assert.ok(!whole.notes.some((note) => note.code === 'note.search_cut'))
    SEARCH_LIMITS.ms = 1
    assert.equal((await gitSearch(at, ['refundledger'], 20)).cut, true)
    assert.equal((await read()).notes.filter((note) => note.code === 'note.search_cut').length, 1)
  } finally {
    Object.assign(SEARCH_LIMITS, limits)
    await on.deactivate()
  }
})

test('a word that is in every file is searched no further once its lines are too many, and the ranking stays what it was', async () => {
  const files: Record<string, string> = {
    'src/refund.ts': 'export function refundLedger(input) {\n  return input\n}\n',
    'src/session.ts': 'export class Session {}\n',
    'src/uses.ts': 'refundLedger(input)\nrefundLedger(input)\n'
  }
  // "session" is in every file and declared in one; "input" is declared in every file as well.
  for (let index = 0; index < 60; index++) files[`src/part${index}.ts`] = 'const input = session(1)\n'.repeat(5)
  const at = project(files)
  const words = ['refundledger', 'session', 'input']
  const score = ({ counts, declared }: Awaited<ReturnType<typeof gitSearch>>) => [contentScores(counts, 63), contentScores(declared, 63)].map((scores) => [...scores].sort())
  const limits = { ...SEARCH_LIMITS }
  try {
    const whole = await gitSearch(at, words, 20)
    assert.deepEqual([whole.counts[1].size, whole.declared[1].size, whole.declared[2].size], [61, 1, 60])
    SEARCH_LIMITS.chars = 3000
    const bounded = await gitSearch(at, words, 20)
    // Fewer of its lines were read...
    assert.ok(bounded.counts[1].size > 20 && bounded.counts[1].size < 61, String(bounded.counts[1].size))
    assert.ok(bounded.declared[2].size > 20 && bounded.declared[2].size < 60, String(bounded.declared[2].size))
    // ...and what the ranking goes by is the same: all of the rare word, and who declares the common one.
    assert.deepEqual([bounded.cut, [...bounded.counts[0]].sort(), [...bounded.declared[1]]], [false, [['src/refund.ts', 1], ['src/uses.ts', 2]], [['src/session.ts', 1]]])
    assert.deepEqual(score(bounded), score(whole))
  } finally {
    Object.assign(SEARCH_LIMITS, limits)
  }
})

test("the search reads git's answer whatever the person's settings make of it, and a text of several lines by its lines", async () => {
  const at = project({ 'app/src/cart.ts': 'addToCart(item)\nclearCart()\n', 'app/a.b+c.ts': 'x = a.b+c\nx = aXbc\n' })
  for (const [key, value] of [['color.grep', 'always'], ['color.ui', 'always'], ['grep.lineNumber', 'true'], ['grep.column', 'true'], ['grep.fullName', 'true'], ['grep.patternType', 'perl'], ['submodule.recurse', 'true']]) execFileSync('git', ['config', key, value], { cwd: at })
  const { counts } = await gitSearch(join(at, 'app'), ['addtocart', 'addtocart(item)\nclearcart()', 'a.b+c'], 20)
  assert.deepEqual(counts.map((entry) => [...entry]), [[['src/cart.ts', 1]], [['src/cart.ts', 2]], [['a.b+c.ts', 1]]])
  // A word too long for a command line (a pasted blob) takes no other word with it.
  const long = await gitSearch(at, ['addtocart', 'a/'.repeat(20_000)], 20)
  assert.deepEqual(long.counts.map((entry) => entry.size), [1, 0])
})

test('the picker sees every part of a large project, the search\'s best first, within its size', () => {
  const files = ['alpha', 'beta', 'zeta'].flatMap((part) => Array.from({ length: 3000 }, (_, index) => `apps/${part}/src/module${index}.ts`))
  const list = pickerList(['apps/zeta/src/module2999.ts'], files)
  assert.equal(list[0], 'apps/zeta/src/module2999.ts')
  assert.ok(byFolder(list).length <= 36_000)
  assert.ok(list.length > 1500, String(list.length))
  for (const part of ['alpha', 'beta', 'zeta']) assert.ok(list.filter((path) => path.includes(part)).length > 400, part)
  assert.equal(new Set(list).size, list.length)
  assert.equal(byFolder(['src/a.ts', 'README.md', 'src/b.ts']), 'src/\n a.ts\n b.ts\n./\n README.md')
  // A huge project with one very full folder does not hold the worker up.
  const huge = [...Array.from({ length: 40_000 }, (_, index) => `gen/f${index}.ts`), ...Array.from({ length: 10_000 }, (_, index) => `src/m${index}/x/y.ts`)]
  const started = Date.now()
  assert.ok(pickerList([], huge).length > 500)
  assert.ok(Date.now() - started < 2000, `${Date.now() - started} ms`)
  // Everything is on the list of a small one, also what is no code.
  assert.deepEqual(pickerList([], ['a.css', 'src/b.ts']).sort(), ['a.css', 'src/b.ts'])
})

test('the picker\'s answer: files and names to search for, or an array of paths alone; anything else picks nothing', () => {
  assert.deepEqual(pickerAnswer('Here: {"files": ["./src/a.ts", 3], "terms": ["login", "x".repeat]}'), { paths: [], terms: [] })
  assert.deepEqual(pickerAnswer('```json\n{"files": ["./src/a.ts", 3], "terms": ["login", null]}\n```'), { paths: ['src/a.ts'], terms: ['login'] })
  assert.deepEqual(pickerAnswer('["src/a.ts"]'), { paths: ['src/a.ts'], terms: [] })
  assert.deepEqual(pickerAnswer('{"files": "src/a.ts"}'), { paths: [], terms: [] })
  assert.deepEqual(pickerAnswer('none of them'), { paths: [], terms: [] })
})

test('the tests and the package of a file are found by their names and places', () => {
  const files = ['src/login.ts', 'src/login.test.ts', 'e2e/login.spec.ts', 'old/login.test.ts', 'src/login.test.ts.snap', 'tests/test_auth.py', 'app/auth.py', 'pkg/run_test.go', 'src/index.ts', 'src/index.test.ts']
  assert.deepEqual(testsOf('src/login.ts', files), ['src/login.test.ts'])
  assert.deepEqual(testsOf('lib/login.ts', files), ['src/login.test.ts', 'e2e/login.spec.ts'])
  assert.deepEqual(testsOf('app/auth.py', files), ['tests/test_auth.py'])
  assert.deepEqual(testsOf('pkg/run.go', files), ['pkg/run_test.go'])
  assert.deepEqual(testsOf('src/login.test.ts', files), [])
  assert.deepEqual(testsOf('src/index.ts', files), [])
  // Another file's test is not named for this one: a common name, another package, a word that ends alike.
  assert.deepEqual(testsOf('app/login/page.tsx', ['app/cart/page.test.tsx', 'app/admin/page.test.tsx']), [])
  assert.deepEqual(testsOf('app/cart/page.tsx', ['app/cart/page.test.tsx', 'app/admin/page.test.tsx']), ['app/cart/page.test.tsx'])
  assert.deepEqual(testsOf('main.go', ['main_test.go', 'cmd/main_test.go']), ['main_test.go'])
  assert.deepEqual(testsOf('packages/a/src/money.ts', ['packages/a/test/money.test.ts', 'packages/b/test/money.test.ts']), ['packages/a/test/money.test.ts'])
  assert.deepEqual(testsOf('src/con.ts', ['src/contest.ts', 'src/contest.tsx']), [])
  assert.deepEqual(testsOf('main/java/Login.java', ['test/java/LoginTest.java', 'test/java/LoginTests.java']), ['test/java/LoginTest.java', 'test/java/LoginTests.java'])
  const mono = ['package.json', 'packages/ui/package.json', 'packages/ui/src/button.tsx', 'services/api/go.mod', 'services/api/cmd/main.go', 'scripts/run.js']
  assert.deepEqual(packagesOf(['packages/ui/src/button.tsx', 'packages/ui/src/x/y.tsx', 'services/api/cmd/main.go', 'scripts/run.js'], mono), ['packages/ui', 'services/api'])
})

test('a package\'s manager is the one of the nearest lock file', async () => {
  const at = project({ 'yarn.lock': '', 'legacy/package.json': '{"name":"legacy"}', 'frontend/packages/ui/package.json': '{"name":"ui"}', 'tools/package.json': '{"name":"tools"}' })
  const files = ['legacy/package.json', 'frontend/packages/ui/package.json', 'tools/package.json']
  const locks = ['yarn.lock', 'legacy/package-lock.json', 'frontend/pnpm-lock.yaml', 'tools/uv.lock']
  assert.match(String(await packageStack(at, 'legacy', files, locks)), /package manager: npm/)
  assert.match(String(await packageStack(at, 'frontend/packages/ui', files, locks)), /package manager: pnpm/)
  assert.match(String(await packageStack(at, 'tools', files, locks)), /package manager: yarn/)
})

const profile = { id: 'oa', name: 'OpenAI', preset: 'openai', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', maxTokens: 2000, enabled: true, command: '', args: '' }
function worker(at: string, settings: Record<string, string | boolean> = {}) {
  return mountWorker(main, {
    host: mockHost({
      settings,
      storage: { models: { profiles: [profile] } },
      secrets: { 'apiKey.oa': 'k' },
      results: {
        'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [{ id: 'w', kind: 'worktree', name: 'demo', project: 'demo', path: at, branch: 'main', hostId: 'local' }], truncated: false },
        'agents.list': { agents: [] },
        'statusBar.update': { ok: true }
      }
    })
  })
}

test('Deep adds the commands of the package a relevant file is in and names its tests; the exclude patterns and an unticked item hold them back', async () => {
  const at = project({
    'package.json': '{"name":"root","scripts":{"build":"turbo build"}}',
    'pnpm-lock.yaml': '',
    'packages/cart/package.json': '{"name":"cart","scripts":{"test":"vitest run"}}',
    'packages/cart/src/discount.ts': 'export function applyDiscount() {}\n',
    'packages/cart/src/discount.test.ts': 'applyDiscount()\n'
  })
  const ask = { prompt: 'applyDiscount rounds wrongly in discount.ts', level: 'deep', text: true }
  const on = await worker(at)
  const { context, text } = (await on.request('context.preview', ask)) as { context: { id: string; label: string }[]; text?: string }
  assert.equal(context.find((entry) => entry.id === 'stack:packages/cart')?.label, 'Stack & commands of packages/cart')
  assert.match(String(text), /Node project "cart", package manager: pnpm/)
  assert.match(String(text), /test: vitest run/)
  assert.match(String(text), /\(tests: packages\/cart\/src\/discount\.test\.ts\)\n1: export function applyDiscount/)
  const without = (await on.request('context.preview', { ...ask, exclude: ['stack:packages/cart'] })) as { context: { id: string }[] }
  assert.ok(!without.context.some((entry) => entry.id === 'stack:packages/cart'))
  await on.deactivate()

  const held = await worker(at, { excludePatterns: 'packages/cart/package.json\n*.test.ts' })
  const kept = String(((await held.request('context.preview', ask)) as { text?: string }).text)
  assert.match(kept, /applyDiscount/)
  assert.ok(!/vitest|discount\.test/.test(kept), kept)
  await held.deactivate()
})

test('in a workspace that is a folder of a larger repository, no file outside it and none a pattern holds back is named; a changed file ranks higher and brings its rules', async () => {
  const at = project({
    'app/docs/internal/merger-with-acme.md': 'one\n',
    'app/src/login-a.ts': 'export const a = 1\n',
    'app/src/login-b.ts': 'export const b = 1\n',
    'app/.claude/rules/b.md': '---\npaths: src/login-b.ts\n---\nRule for b.\n',
    'other/payroll-2027.ts': 'one\n'
  })
  for (const args of [['add', '-A'], ['commit', '-q', '-m', 'init']]) execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: at, stdio: 'ignore' })
  for (const path of ['app/docs/internal/merger-with-acme.md', 'other/payroll-2027.ts']) writeFileSync(join(at, path), 'two\n')
  writeFileSync(join(at, 'app/src/login-b.ts'), 'export const b = 2\n')
  const on = await worker(join(at, 'app'), { excludePatterns: 'docs/internal/' })
  try {
    const preview = (await on.request('context.preview', { prompt: 'fix the login', level: 'deep', text: true })) as { context: { id: string }[]; text?: string }
    assert.match(String(preview.text), /^ M src\/login-b\.ts$/m)
    assert.ok(!/merger|payroll/.test(String(preview.text)), preview.text)
    const ids = preview.context.map((entry) => entry.id)
    assert.deepEqual(ids.filter((id) => id.startsWith('file:')), ['file:src/login-b.ts', 'file:src/login-a.ts'])
    assert.ok(ids.includes('rules:.claude/rules/b.md'), ids.join(', '))
  } finally {
    await on.deactivate()
  }
})

test('at Max the files the model chose come before those the search found', async () => {
  const at = project({ 'src/a/login.ts': 'export function login() {}\n', 'src/b/session.ts': 'export const ttl = 1\n' })
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) =>
    new Response(JSON.stringify({ choices: [{ message: { content: String(init?.body).includes('"terms') || String(init?.body).includes('You pick source files') ? '{"files": ["src/b/session.ts", "src/nowhere.ts", "src/a/login.ts"], "terms": []}' : 'Done.' } }] }), { status: 200 })) as typeof fetch
  try {
    const on = await worker(at)
    const { context } = (await on.request('prompt.enhance', { prompt: 'login expires too soon', level: 'max' })) as { context: { id: string; note?: string }[] }
    assert.deepEqual(context.filter((entry) => entry.id.startsWith('file:')).map((entry) => [entry.id, entry.note]), [['file:src/b/session.ts', 'picked by AI'], ['file:src/a/login.ts', 'keyword match']])
    await on.deactivate()
  } finally {
    globalThis.fetch = realFetch
  }
})

test('at Max the names the picker answers are searched too: a request in Vietnamese finds the file by its English code', async () => {
  const files: Record<string, string> = { 'src/zz/pay.ts': 'export function computeInvoiceTotal() {\n  return 0\n}\n' }
  for (let index = 0; index < 14; index++) files[`src/part${index}/file${index}.ts`] = `export const value${index} = ${index}\n`
  const at = project(files)
  const realFetch = globalThis.fetch
  const asked: string[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    asked.push(String(init?.body))
    const content = asked.length === 1 ? '{"files": [], "terms": ["invoice"]}' : 'Done.'
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  }) as typeof fetch
  try {
    const on = await worker(at)
    const answer = (await on.request('prompt.enhance', { prompt: 'tổng tiền hoá đơn bị sai', level: 'max' })) as { context: { id: string; note?: string }[] }
    assert.match(asked[0], /src\/zz\/\\n pay\.ts/)
    assert.equal(answer.context.find((entry) => entry.id === 'file:src/zz/pay.ts')?.note, 'keyword match')
    assert.match(asked[1], /computeInvoiceTotal/)
    await on.deactivate()
  } finally {
    globalThis.fetch = realFetch
  }
})
