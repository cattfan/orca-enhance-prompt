import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { compileExcludes, compilePatterns, isExcluded, isSensitive, readText, treeSummary, walkFiles } from './files.ts'
import { GIT_LIMITS } from './git.ts'
import { isIgnored, parseIgnore } from './gitignore.ts'
import { cachedStatic, fitBudget, staticParts, type ContextItem } from './index.ts'
import { readmeDigest } from './instructions.ts'
import { contentScores, extractKeywords, scoreFiles, weightedKeywords } from './relevance.ts'
import { detectStack } from './stack.ts'

// A busy machine can need longer for one git command than a run waits for it. What a run does when the time is over has tests of its own.
GIT_LIMITS.ms = 60_000

test('extractKeywords keeps identifiers and paths, drops stop words (EN + VI)', () => {
  const words = extractKeywords('sửa lỗi validateSession trong `src/auth/session.ts` khi token rỗng, please fix the login page')
  assert.ok(words.includes('validatesession'), words.join(','))
  assert.ok(words.includes('src/auth/session.ts'))
  assert.ok(words.includes('session.ts'))
  assert.ok(words.includes('login'))
  assert.ok(!words.includes('the') && !words.includes('trong') && !words.includes('fix'))
})

test('a request in Vietnamese is read by its words: no keyword is the ASCII piece between two accented letters', async () => {
  const requests = [
    'kiểm tra lại trang thanh toán giúp mình, đang bị lỗi hiển thị',
    'tìm chỗ hiển thị thông báo hết hạn phiên đăng nhập',
    'quyền truy cập của tài khoản quản trị'
  ]
  for (const request of requests) {
    const said = request.split(/[\s,]+/)
    // "đang" gave "ang", "chuyển khoản" gave "chuy" and "kho", "quyền" gave "quy", "phiên" gave "phi".
    assert.deepEqual(extractKeywords(request).filter((word) => !said.includes(word)), [], request)
    // The same letters typed as a base letter and its marks (decomposed) are the same words.
    assert.deepEqual(extractKeywords(request.normalize('NFD')), extractKeywords(request), request)
  }
  // Words kept whole; the stop words are dropped, those with accents too ("kiểm tra", "lại", "giúp", "mình", "đang", "lỗi").
  assert.deepEqual(extractKeywords(requests[0]), ['thanh', 'toán', 'hiển', 'thị'])
  assert.deepEqual(extractKeywords('không được xoá của tôi'), [])
  // So no file is a "keyword match" for a piece ("ang" stood in range.ts and language.ts, "tra" in the
  // other two), and the page the request is about is found by the words of its comment, as they were typed.
  const project: Record<string, string> = {
    'src/checkout/payment.ts': '// trang thanh toán\nexport function renderPayment() {\n  return 1\n}\n',
    'src/range.ts': 'export const range = 1\n',
    'src/language.ts': 'export const language = 1\n',
    'src/strategy.ts': 'export const strategy = 1\n',
    'src/translate.ts': 'export const translate = 1\n'
  }
  const files = Object.keys(project)
  const weighted = weightedKeywords(requests[0])
  assert.deepEqual(scoreFiles(files, weighted, new Map(), new Set(), false), [])
  const { execFileSync } = await import('node:child_process')
  const { gitSearch } = await import('./git.ts')
  const root = mkdtempSync(join(tmpdir(), 'vi-words-'))
  const run = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
  try {
    for (const [path, text] of Object.entries(project)) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), text)
    }
    run('init', '-q')
    run('add', '-A')
    run('commit', '-q', '-m', 'init')
    assert.deepEqual([...(await gitSearch(root, ['toán'], 20)).counts[0].keys()], ['src/checkout/payment.ts'])
    // As the gather does it: the words of four letters or more are searched in the content, then the files are scored.
    const searched = weighted.filter((entry) => entry.word.length >= 4)
    const perWord = (await gitSearch(root, searched.map((entry) => entry.word), 20)).counts
    const content = contentScores(perWord, files.length, searched.map((entry) => entry.weight))
    assert.deepEqual(scoreFiles(files, weighted, content, new Set(), false).map((entry) => entry.path), ['src/checkout/payment.ts'])
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
  // A name next to an accented word is still found whole, and a path between such words too.
  const mixed = extractKeywords('lỗi ở validateSession, xem src/auth/session.ts và đăng_nhập.ts')
  for (const word of ['validatesession', 'src/auth/session.ts', 'session.ts', 'đăng_nhập.ts']) assert.ok(mixed.includes(word), `${word}: ${mixed.join(',')}`)
  assert.ok(!mixed.includes('p.ts') && !mixed.includes('ng_nh'), mixed.join(','))
  // Chinese is written without spaces: a name or a path inside a sentence is found by itself, as before.
  const chinese = extractKeywords('修复validateSession函数,看看src/auth/session.ts的问题')
  assert.deepEqual([...chinese].sort(), ['auth', 'session', 'session.ts', 'src', 'src/auth/session.ts', 'validate', 'validatesession'])
})

test('scoreFiles ranks name matches, grep hits and changed files', () => {
  const files = ['src/auth/session.ts', 'src/auth/session.test.ts', 'src/ui/button.tsx', 'docs/session-notes.md', 'test-fixtures/session.ts']
  const grep = new Map([['src/ui/button.tsx', 3]])
  const ranked = scoreFiles(files, ['session'], grep, new Set(['docs/session-notes.md']), false)
  assert.equal(ranked[0].path, 'src/auth/session.ts')
  assert.ok(ranked.findIndex((r) => r.path === 'test-fixtures/session.ts') > ranked.findIndex((r) => r.path === 'src/auth/session.ts'))
  assert.ok(ranked.some((r) => r.path === 'src/ui/button.tsx'))
})

test('sensitive files and exclude patterns', () => {
  for (const path of ['.env', 'config/.env.local', 'certs/server.pem', 'aws-credentials.json', 'id_rsa']) assert.ok(isSensitive(path), path)
  assert.ok(!isSensitive('src/environment.ts'))
  const patterns = compilePatterns('dist/\n*.lock\nsrc/**/*.gen.ts\n# comment')
  assert.ok(isExcluded('dist/app.js', patterns))
  assert.ok(isExcluded('packages/a/dist/x.js', patterns))
  assert.ok(isExcluded('yarn.lock', patterns))
  assert.ok(isExcluded('src/api/types.gen.ts', patterns))
  assert.ok(!isExcluded('src/distance.ts', patterns))
})

test('an exclude pattern written the way a .gitignore or Windows writes it holds the files back: a slash at the start, "./", backslashes, braces', () => {
  const held = (pattern: string) => ['internal/notes.md', 'packages/a/internal/notes.md', 'internal.md', 'src/app.ts'].filter((path) => isExcluded(path, compileExcludes(pattern)))
  const anywhere = ['internal/notes.md', 'packages/a/internal/notes.md']
  const atRoot = ['internal/notes.md']
  // A slash at the start says "from the project's root".
  assert.deepEqual(held('/internal/'), atRoot)
  assert.deepEqual(held('/internal'), atRoot)
  assert.deepEqual(held('/internal/notes.md'), atRoot)
  assert.deepEqual(held('\\internal\\'), atRoot)
  // "./" is dropped, and a backslash is a slash.
  for (const pattern of ['./internal/', '.\\internal\\', 'internal\\']) assert.deepEqual(held(pattern), anywhere, pattern)
  for (const pattern of ['internal\\notes.md', './internal/notes.md', 'internal\\*.md']) assert.deepEqual(held(pattern), atRoot, pattern)
  assert.deepEqual(held('{internal,private}/'), anywhere)
  assert.deepEqual(held('*.{md,txt}'), ['internal/notes.md', 'packages/a/internal/notes.md', 'internal.md'])
  // What worked before means what it did; a line with nothing but slashes and dots names nothing.
  assert.deepEqual(held('internal/'), anywhere)
  assert.deepEqual(held('internal/notes.md'), atRoot)
  assert.deepEqual(held('notes.md'), anywhere)
  for (const pattern of ['/', './', '\\', '.\\', '//']) assert.deepEqual(held(pattern), [], pattern)
  // The default's folder names still stop at the agent folders, and with a slash in front they are the root's own.
  assert.ok(!isExcluded('.claude/skills/build/SKILL.md', compileExcludes('build\\')) && isExcluded('apps/web/build/index.js', compileExcludes('build\\')))
  assert.ok(isExcluded('build/index.js', compileExcludes('/build/')) && !isExcluded('apps/web/build/index.js', compileExcludes('/build/')))
})

test('braces in a pattern stand for each of their alternatives; a name that only holds braces is that name, and a pattern of endless alternatives costs nothing', () => {
  const matches = (pattern: string, paths: string[]) => paths.filter((path) => isExcluded(path, compilePatterns(pattern)))
  const files = ['src/a.ts', 'src/ui/b.tsx', 'src/c.css', 'web/d.ts', 'lib/e.ts']
  assert.deepEqual(matches('src/**/*.{ts,tsx}', files), ['src/a.ts', 'src/ui/b.tsx'])
  assert.deepEqual(matches('{src,web}/**/*.ts', files), ['src/a.ts', 'web/d.ts'])
  assert.deepEqual(matches('{src/{ui,api},lib}/**', files), ['src/ui/b.tsx', 'lib/e.ts'])
  // One alternative is no choice: the braces are part of the name, and so is one that never closes.
  assert.deepEqual(matches('app/{id}/page.ts', ['app/{id}/page.ts', 'app/id/page.ts']), ['app/{id}/page.ts'])
  assert.deepEqual(matches('a{b,c.ts', ['a{b,c.ts', 'ab']), ['a{b,c.ts'])
  assert.deepEqual(matches('{a,b}.ts', ['{a,b}.ts', 'a.ts']), ['{a,b}.ts', 'a.ts'])
  assert.ok(compilePatterns('{a,b}'.repeat(40)).length < 1000)
})

test('a pattern of many wildcards is matched in no time, one of a .gitignore too', () => {
  const path = `${'a/'.repeat(60)}${'a'.repeat(80)}`
  const patterns = ['**/'.repeat(30) + 'b', '**/a/'.repeat(20) + 'b', '*a'.repeat(20) + 'b', '**a'.repeat(20) + 'b', `${'**/'.repeat(30)}a*a`]
  const started = Date.now()
  assert.deepEqual(patterns.map((pattern) => isExcluded(path, compilePatterns(pattern))), [false, false, false, false, true])
  assert.deepEqual(patterns.map((pattern) => isIgnored([parseIgnore(pattern)], path)), [false, false, false, false, true])
  assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`)
})

test('a name is the same name for a pattern whether its accents are written in one character or two', () => {
  for (const [form, other] of [['NFC', 'NFD'], ['NFD', 'NFC']]) {
    const path = 'Bí mật/kế hoạch.md'.normalize(form)
    for (const pattern of ['Bí mật/', 'kế hoạch.md', '/bí mật/*.md']) assert.ok(isExcluded(path, compileExcludes(pattern.normalize(other))), `${pattern} ${form}`)
  }
})

test('files that hold credentials by convention are never read or searched: every spelling of .env, SSH keys, the sign-in files of tools', async () => {
  const { execFileSync } = await import('node:child_process')
  const { gitDiff, gitSearch } = await import('./git.ts')
  const secret = [
    // What docs/privacy.md promises: ".env*" and SSH keys.
    '.env', '.envrc', '.env-production', '.env_local', 'apps/api/.ENV.Local', 'id_rsa', 'id_dsa', 'id_ecdsa.pub', 'deploy/.ssh/config',
    // Files that hold credentials by convention.
    'prod.env', '.npmrc', '.netrc', '.pgpass', '.htpasswd', '.pypirc', 'kubeconfig', 'terraform.tfvars', 'infra/terraform.tfstate', 'secrets/prod.yaml',
    'serviceAccountKey.json', 'AuthKey_AB12CD34EF.p8', 'deploy.ppk', 'keystore.properties', 'release.jks', 'passwords.txt', 'aws-credentials.json', 'client_secret.json'
  ]
  // Ordinary files whose names only come near: they stay readable.
  const ordinary = ['src/environment.ts', 'src/env.ts', 'docs/environment.md', 'src/password-reset.ts', 'src/keyboard.ts', 'src/secretary.ts', 'src/services/account.ts', 'src/idle_rsa.ts', 'package.json']
  assert.deepEqual(secret.filter((path) => !isSensitive(path)), [])
  assert.deepEqual(ordinary.filter((path) => isSensitive(path)), [])

  const root = mkdtempSync(join(tmpdir(), 'secret-names-'))
  try {
    for (const path of [...secret, ...ordinary]) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), `the word findmehere stands in every file${secret.includes(path) ? ', KEPT-OUT in the secret ones' : ''}\n`)
    }
    for (const path of secret) assert.equal(await readText(root, path), null, path)
    for (const path of ordinary) assert.match((await readText(root, path)) ?? '', /findmehere/, path)
    // git is told the same names: its content search (which ranks the files to quote) leaves them out.
    const run = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
    run('init', '-q')
    const found = [...(await gitSearch(root, ['findmehere'], 20)).counts[0].keys()].sort()
    assert.deepEqual(found, [...ordinary].sort())
    // A secret file under a new, ordinary name is still that file: the diff shows neither side.
    run('add', '-A')
    run('commit', '-q', '-m', 'init')
    run('mv', '.env', 'settings.txt')
    run('mv', 'id_dsa', 'notes.txt')
    run('mv', 'prod.env', 'src/values.ts')
    writeFileSync(join(root, 'src/env.ts'), 'export const changed = true\n')
    const diff = await gitDiff(root, 20_000)
    const shown = `${diff?.stat}\n${diff?.diff}`
    assert.match(shown, /export const changed = true/)
    assert.ok(!/KEPT-OUT|settings\.txt|notes\.txt|values\.ts/.test(shown), shown)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('readmeDigest keeps intro and setup/test sections', () => {
  const readme = '# App\nA tool.\n## Screenshots\nimg\n## Installation\nnpm i\n## License\nMIT\n## Running tests\nnpm test'
  const digest = readmeDigest(readme, 2000)
  assert.match(digest, /A tool/)
  assert.match(digest, /npm i/)
  assert.match(digest, /npm test/)
  assert.ok(!/MIT|Screenshots/.test(digest))
})

test('the reader of .gitignore files knows comments, negation (the last matching line wins), folder-only and anchored patterns, the wildcards and nested files, and brings nothing back from an ignored folder', async () => {
  const atRoot = [
    '# a comment, then a blank line',
    '',
    '*.log',
    '!keep.log',
    'exports/',
    '/TODO',
    'docs/drafts',
    'tmp?.txt',
    'data[0-9].csv',
    'cache-[!a]/',
    '**/generated',
    'assets/**/raw',
    'logs/**',
    'vendor/*',
    '!vendor/ours',
    'private/',
    '!private/open.txt',
    '\\#hash.txt',
    '\\!bang.txt',
    'broken[',
    'spaced.txt   ',
    'node_modules'
  ].join('\r\n')
  // A .gitignore in a folder speaks for that folder, and after the one above it.
  const inFolder = '*.tmp\n/local.json\n!important.log\n'
  const files = [parseIgnore(atRoot), parseIgnore(inFolder, 'packages/app/')]
  const table: [path: string, ignored: boolean, folder?: true][] = [
    // A name without a slash is ignored at any depth; a later line brings one back.
    ['debug.log', true], ['src/deep/trace.log', true], ['keep.log', false], ['src/keep.log', false],
    // A trailing slash names folders only, and everything in them.
    ['exports', true, true], ['exports', false], ['exports/billing.ts', true], ['src/exports/billing.ts', true],
    // A slash at the start or inside ties the pattern to the folder of its file.
    ['TODO', true], ['docs/TODO', false], ['docs/drafts/a.md', true], ['other/docs/drafts/a.md', false],
    // ?, [...] and [!...] stand for one character of a name.
    ['tmp1.txt', true], ['tmp12.txt', false], ['data7.csv', true], ['dataX.csv', false], ['cache-b', true, true], ['cache-a', false, true],
    // ** stands for any folders, or none.
    ['generated', true], ['a/b/generated/client.ts', true], ['assets/raw', true], ['assets/img/big/raw/a.txt', true], ['assets/rawish', false],
    ['logs/today/a.txt', true],
    // A folder brought back is listed again; a file inside an ignored folder is not, as in git.
    ['vendor/theirs/lib.js', true], ['vendor/ours/lib.js', false], ['private/open.txt', true],
    // An escaped first character is part of the name; spaces at the end of a line are not; a line that cannot be read is skipped.
    ['#hash.txt', true], ['!bang.txt', true], ['spaced.txt', true], ['broken[', false], ['src/broken.ts', false],
    ['node_modules/pkg/index.js', true], ['src/app.ts', false],
    // The nested file: its own folder only, and its lines win over those above.
    ['packages/app/build.tmp', true], ['packages/app/src/x.tmp', true], ['other/build.tmp', false],
    ['packages/app/local.json', true], ['packages/app/src/local.json', false], ['local.json', false],
    ['packages/app/important.log', false], ['packages/important.log', true]
  ]
  const wrong = table.filter(([path, ignored, folder]) => isIgnored(files, path, folder === true) !== ignored).map(([path, ignored, folder]) => `${path}${folder ? '/' : ''} should ${ignored ? '' : 'not '}be ignored`)
  assert.deepEqual(wrong, [])

  // The walk that lists a project without git reads these files itself, each for its own folder.
  const root = mkdtempSync(join(tmpdir(), 'walk-ignore-'))
  try {
    const project: Record<string, string> = {
      '.gitignore': 'exports/\n*.log\n!keep.log\n/TODO\n',
      'TODO': 'mine',
      'keep.log': 'kept',
      'debug.log': 'noise',
      'exports/customers.csv': 'name',
      'src/app.ts': 'export const app = 1\n',
      'src/TODO': 'part of the project',
      'src/exports/customers.csv': 'name',
      'packages/app/.gitignore': 'generated/\n!debug.log\n',
      'packages/app/generated/client.ts': 'export const client = 1\n',
      'packages/app/debug.log': 'kept here',
      'packages/app/src/form.ts': 'export const form = 1\n'
    }
    for (const [path, text] of Object.entries(project)) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), text)
    }
    assert.deepEqual((await walkFiles(root)).sort(), ['.gitignore', 'keep.log', 'packages/app/.gitignore', 'packages/app/debug.log', 'packages/app/src/form.ts', 'src/TODO', 'src/app.ts'])
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('treeSummary and fitBudget', () => {
  const tree = treeSummary(['README.md', 'src/a.ts', 'src/lib/b.ts', 'src/lib/c.ts'])
  assert.match(tree, /src\/ \(3\)/)
  assert.match(tree, / {2}src\/lib\/ \(2\)/)
  const mk = (id: string, kind: string, size: number): ContextItem => ({ id, kind, label: id, content: 'x'.repeat(size), chars: size })
  const fitted = fitBudget([mk('tree', 'tree', 500), mk('rules', 'rules', 800), mk('file', 'file', 900)], 2150)
  assert.deepEqual(fitted.map((i) => i.id), ['rules', 'file', 'tree'])
  assert.equal(fitted[2].note, 'trimmed')
})

test('terminal output that crosses the budget keeps its newest lines, where the failure is; other items keep their start', () => {
  const lines = Array.from({ length: 99 }, (_, index) => `line ${String(index + 1).padStart(3, '0')} ${'.'.repeat(70)}`)
  lines.push('FAIL src/auth/session.test.ts > rejects an empty token: expected 401, got 200')
  const printed = lines.join('\n')
  const mk = (id: string, kind: string, content: string): ContextItem => ({ id, kind, label: id, content, chars: content.length })
  for (const kind of ['terminal', 'session']) {
    // 3,000 of the 8,000 characters the terminal printed still fit.
    const [, cut] = fitBudget([mk('rules', 'rules', 'x'.repeat(2000)), mk(kind, kind, printed)], 5000)
    assert.equal(cut.note, 'trimmed', kind)
    assert.equal(cut.chars, cut.content.length, kind)
    assert.ok(cut.chars <= 3000 + '…(trimmed to fit)\n'.length, kind)
    // The mark stands where the older lines were, then whole lines up to the last one printed.
    const kept = cut.content.split('\n')
    assert.equal(kept[0], '…(trimmed to fit)', kind)
    assert.match(kept[1], /^line \d{3} \.{70}$/, kind)
    assert.equal(kept.at(-1), lines.at(-1), kind)
    assert.ok(kept.length > 30, kind)
  }
  // A file, a diff or a rule file reads from its start: cut at its end, as before.
  const [, file] = fitBudget([mk('rules', 'rules', 'x'.repeat(2000)), mk('file:src/a.ts', 'file', printed)], 5000)
  assert.ok(file.content.startsWith('line 001 '))
  assert.ok(file.content.endsWith('\n…(trimmed to fit)'))
})

test("at Max the terminal's last lines have room of their own before files and git: a full context no longer drops what the agent just printed", () => {
  const mk = (id: string, kind: string, content: string): ContextItem => ({ id, kind, label: id, content, chars: content.length })
  const failure = 'FAIL src/auth/session.test.ts > rejects an empty token'
  const printed = [...Array.from({ length: 200 }, (_, index) => `line ${index} ${'.'.repeat(60)}`), failure].join('\n')
  const project = [mk('rules', 'rules', 'r'.repeat(9000)), ...Array.from({ length: 18 }, (_, index) => mk(`file:src/${index}.ts`, 'file', 'f'.repeat(1800))), mk('git:diff', 'git', 'g'.repeat(9000))]
  const sizeOf = (items: ContextItem[]) => items.reduce((sum, item) => sum + item.chars, 0)
  const fitted = fitBudget([...project, mk('terminal', 'terminal', printed)], 45_000)
  const terminal = fitted.find((item) => item.id === 'terminal')
  assert.ok(terminal && terminal.content.endsWith(failure), fitted.map((item) => item.id).join(', '))
  assert.ok(terminal.chars > 3800 && terminal.chars <= 4020, String(terminal.chars))
  // Within the same total: the diff and the end of the last file give the room.
  assert.ok(sizeOf(fitted) <= 45_000 && sizeOf(fitted) > 44_800, String(sizeOf(fitted)))
  assert.equal(fitted.filter((item) => item.kind === 'file' && !item.note).length, 17)
  // A short output takes what it has, and with none the files and git have it all.
  const short = fitBudget([...project, mk('terminal', 'terminal', failure)], 45_000)
  assert.equal(short.find((item) => item.id === 'terminal')?.content, failure)
  assert.ok(sizeOf(short) > 44_900)
  assert.deepEqual(fitBudget(project, 45_000).map((item) => item.chars).slice(0, 19), project.map((item) => item.chars).slice(0, 19))
  // Rules and the stack still come before it, and where files leave room the terminal has more than that.
  assert.ok(!fitBudget([mk('rules', 'rules', 'r'.repeat(45_000)), mk('terminal', 'terminal', printed)], 45_000).some((item) => item.id === 'terminal'))
  assert.equal(fitBudget([project[0], mk('terminal', 'terminal', printed)], 45_000)[1].content, printed)
})

test('in a merge conflict each file is listed once, not once for each side', async () => {
  const { gitFiles } = await import('./git.ts')
  const { root, run, put, done } = await diffRepo('conflict-', { 'src/cart.ts': 'one\n', 'src/other.ts': 'one\n' })
  const save = (text: string) => {
    put('src/cart.ts', text)
    run('commit', '-q', '-a', '-m', text.trim())
  }
  try {
    run('checkout', '-q', '-b', 'side')
    save('two\n')
    run('checkout', '-q', '-')
    save('three\n')
    assert.throws(() => run('merge', '-q', 'side'))
    assert.deepEqual(await gitFiles(root), ['src/cart.ts', 'src/other.ts'])
  } finally {
    done()
  }
})

test('without git a big folder does not hide the rest of the project: what is near the root comes first, and folders side by side take turns', async () => {
  const root = mkdtempSync(join(tmpdir(), 'walk-levels-'))
  const put = (path: string) => {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), 'x\n')
  }
  const near = ['README.md', 'package.json', 'src/app.ts', 'src/login.ts']
  try {
    for (const path of near) put(path)
    for (let index = 0; index < 120; index++) put(`images/${index % 6}/p${index}.svg`)
    const nested = await walkFiles(root, 40)
    assert.equal(nested.length, 40)
    assert.deepEqual(near.filter((path) => !nested.includes(path)), [])
    // The same with the files right in the big folder, beside src/.
    for (let index = 0; index < 120; index++) put(`assets/p${index}.svg`)
    const flat = await walkFiles(root, 40)
    assert.equal(flat.length, 40)
    assert.deepEqual(near.filter((path) => !flat.includes(path)), [])
    assert.equal((await walkFiles(root)).length, near.length + 240)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('a file newly listed under "Always include files" is in the very next read, and one taken off the list is gone from it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extra-files-'))
  const labels = (parts: { items: ContextItem[] } | null) => parts?.items.map((item) => item.label) ?? []
  try {
    mkdirSync(join(root, 'docs'))
    writeFileSync(join(root, 'docs/plan.md'), 'The plan.\n')
    assert.ok(!labels(await staticParts(root, [], false, false)).includes('docs/plan.md'))
    assert.deepEqual(labels(await staticParts(root, ['docs/plan.md'], false, false)).filter((label) => label === 'docs/plan.md'), ['docs/plan.md'])
    assert.ok(!labels(await staticParts(root, [], false, false)).includes('docs/plan.md'))
    // What auto-enhance takes is that last read, not one made with the list as it was.
    assert.ok(!labels(cachedStatic(root)).includes('docs/plan.md'))
    // And it asks for the list as it is now: a read made with another one is no answer.
    assert.notEqual(cachedStatic(root, '', []), null)
    assert.equal(cachedStatic(root, '', ['docs/plan.md']), null)
    // With nothing changed, the project is not read again.
    const parts = await staticParts(root, [], false, false)
    assert.equal(await staticParts(root, [], false, false), parts)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('a path under "Always include files" is held back by a pattern however it is written', async () => {
  const root = mkdtempSync(join(tmpdir(), 'extra-excluded-'))
  try {
    mkdirSync(join(root, 'docs'))
    writeFileSync(join(root, 'docs/plan.md'), 'The plan.\n')
    for (const path of ['docs/plan.md', './docs/plan.md', 'docs\\plan.md', 'docs//plan.md', 'docs/./plan.md', '.\\docs\\.\\plan.md']) {
      for (const pattern of ['/docs/', 'docs/plan.md']) {
        const parts = await staticParts(root, [path], true, false, undefined, undefined, pattern)
        assert.ok(!parts.items.some((item) => item.content.includes('The plan.')), `${path} ${pattern}`)
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('git diff leaves out secret files, renames of them and excluded paths', async () => {
  const { execFileSync } = await import('node:child_process')
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync, unlinkSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { gitDiff, parseNameStatus, statusLinePaths } = await import('./git.ts')
  const root = mkdtempSync(join(tmpdir(), 'diff-secrets-'))
  const run = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
  try {
    run('init', '-q')
    mkdirSync(join(root, 'config'))
    mkdirSync(join(root, 'src'))
    mkdirSync(join(root, 'dist'))
    const files: Record<string, string> = {
      'config/credentials.yml': 'token: OLD-CRED\n',
      'secrets.json': '{"key":"OLD-SECRET"}\n',
      'id_rsa': 'OLD-PRIVATE-KEY\n',
      'certs.p12': 'OLD-P12\n',
      'src/app.ts': 'export const a = 1\n',
      'dist/bundle.js': 'old bundle\n'
    }
    for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text)
    run('add', '-A')
    run('commit', '-q', '-m', 'init')
    writeFileSync(join(root, 'config/credentials.yml'), 'token: NEW-CRED\n')
    writeFileSync(join(root, 'certs.p12'), 'NEW-P12\n')
    // A key pasted into an ordinary source file (a fake one, put together here).
    const pasted = ['ghp', 'abcdefghijklmnopqrstuvwxyz0123'].join('_')
    writeFileSync(join(root, 'src/app.ts'), `export const a = 2 // VISIBLE\nexport const token = "${pasted}"\nexport const next = readToken()\n`)
    writeFileSync(join(root, 'dist/bundle.js'), 'new bundle EXCLUDED\n')
    run('mv', 'secrets.json', 'data.json')
    unlinkSync(join(root, 'id_rsa'))
    run('add', '-A')

    const result = await gitDiff(root, 20_000, (path) => !path.startsWith('dist/'))
    assert.ok(result)
    const all = `${result.stat}\n${result.diff}`
    assert.match(all, /VISIBLE/)
    // The key in the shown file is masked; the lines around it are the code they were.
    assert.ok(!all.includes(pasted), `a key in a source file leaked:\n${all}`)
    assert.match(all, /\+export const token = "\[redacted\]"/)
    assert.match(all, /\+export const next = readToken\(\)/)
    for (const secret of ['CRED', 'SECRET', 'PRIVATE-KEY', 'P12', 'EXCLUDED', 'data.json', 'credentials.yml', 'id_rsa']) {
      assert.ok(!all.includes(secret), `${secret} leaked:\n${all}`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  assert.deepEqual(parseNameStatus('M\0src/a.ts\0R100\0secrets.json\0data.json\0D\0id_rsa\0'), [['src/a.ts'], ['secrets.json', 'data.json'], ['id_rsa']])
  assert.deepEqual(statusLinePaths('R  secrets.json -> "data file.json"'), ['secrets.json', 'data file.json'])
})

/** A repository in a temporary folder, for the tests of the diff; `done` removes it. */
async function diffRepo(name: string, files: Record<string, string>) {
  const { execFileSync } = await import('node:child_process')
  const root = mkdtempSync(join(tmpdir(), name))
  const run = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'protocol.file.allow=always', ...args], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 })
  const put = (path: string, text: string) => {
    mkdirSync(join(root, path, '..'), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  run('init', '-q')
  for (const [path, text] of Object.entries(files)) put(path, text)
  run('add', '-A')
  run('commit', '-q', '-m', 'init')
  return { root, run, put, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) }
}

test("no setting of the person's own git opens the diff: its prefixes, its colours, a program that shows files, the rename limit, the files of a submodule", async () => {
  const { gitDiff } = await import('./git.ts')
  const plain = ['plain', 'diff', 'pw', '2026'].join('-')
  const { root, run, put, done } = await diffRepo('diff-settings-', {
    '.gitattributes': '*.enc diff=open\n',
    'docker-compose.yml': 'services:\n  db:\n    image: postgres\n',
    'values.enc': 'LOCKED one\n'
  })
  const library = await diffRepo('diff-submodule-', { 'secrets.json': '{"key":"OLD-LIBRARY"}\n' })
  try {
    run('submodule', '--quiet', 'add', library.root, 'vendor/library')
    run('commit', '-q', '-m', 'library')
    put('docker-compose.yml', `services:\n  db:\n    image: postgres\n    environment:\n      POSTGRES_PASSWORD: ${plain}\n`)
    put('values.enc', 'LOCKED two\n')
    put('vendor/library/secrets.json', '{"key":"NEW-LIBRARY"}\n')
    const settings: string[][] = [
      [],
      ['diff.mnemonicPrefix=true'],
      ['diff.noprefix=true'],
      ['diff.srcPrefix=old/', 'diff.dstPrefix=new/'],
      ['color.diff=always'],
      ['color.ui=always'],
      ['diff.external=echo'],
      ['diff.open.textconv=sed s/LOCKED/OPENED/'],
      ['diff.submodule=diff'],
      ['diff.relative=true']
    ]
    for (const list of settings) {
      const pairs = list.map((setting) => setting.split(/=(.*)/s))
      for (const [key, value] of pairs) run('config', key, value)
      const result = await gitDiff(root, 20_000)
      for (const [key] of pairs) run('config', '--unset', key)
      const all = `${result?.stat}\n${result?.diff}`
      const named = list.join(', ')
      assert.ok(all.includes('diff --git a/docker-compose.yml b/docker-compose.yml') && all.includes('+      POSTGRES_PASSWORD: [redacted]'), `${named}\n${all}`)
      assert.ok(all.includes('+LOCKED two'), `${named}\n${all}`)
      for (const kept of [plain, 'OPENED', 'LIBRARY', '\u001b']) assert.ok(!all.includes(kept), `${named}: ${kept}\n${all}`)
    }
  } finally {
    done()
    library.done()
  }

  // Past the limit git looks for no renames: the new name of a secret file would be a new file like any other.
  const lines = (word: string) => Array.from({ length: 30 }, (_, index) => `${word} ${index}\n`).join('')
  const renamed = await diffRepo('diff-rename-limit-', { 'secrets.json': lines('SECRET'), 'notes.txt': lines('note') })
  try {
    renamed.run('config', 'diff.renameLimit', '1')
    renamed.run('mv', 'secrets.json', 'data.json')
    renamed.run('mv', 'notes.txt', 'diary.txt')
    renamed.put('data.json', `${lines('SECRET')}one more\n`)
    renamed.put('diary.txt', `${lines('note')}one more\n`)
    const result = await gitDiff(renamed.root, 20_000)
    assert.match(String(result?.stat), /notes\.txt => diary\.txt/)
    assert.ok(!/SECRET|data\.json/.test(`${result?.stat}\n${result?.diff}`), result?.diff)
  } finally {
    renamed.done()
  }
})

test('a diff finds the name of a file that git writes in quotes', async () => {
  const { redactDiff } = await import('./git.ts')
  const plain = ['plain', 'quoted', 'pw', '2026'].join('-')
  const diff = `diff --git "a/de\\tploy.yml" "b/de\\tploy.yml"\n--- "a/de\\tploy.yml"\n+++ "b/de\\tploy.yml"\n@@ -1 +1 @@\n+DB_PASSWORD: ${plain}\n`
  assert.match(redactDiff(diff), /^\+DB_PASSWORD: \[redacted\]$/m)
})

test('hundreds of changed files that a pattern holds back do not end the run or take the diff with them, and none of them slips into it', async () => {
  const { git, gitDiff } = await import('./git.ts')
  // Long names: together they are more than one command line takes on Windows (32,767 characters).
  const name = (folder: string, index: number) => `${folder}/${String(index).padStart(4, '0')}-${'x'.repeat(110)}.ts`
  const held = Array.from({ length: 330 }, (_, index) => name('internal', index))
  const open = Array.from({ length: 330 }, (_, index) => name('src', index))
  const { root, put, done } = await diffRepo('diff-many-', Object.fromEntries([...held, ...open, 'zebra.ts'].map((path) => [path, 'one\n'])))
  try {
    const allow = (path: string) => !path.startsWith('internal/')
    for (const count of [290, 330]) {
      for (const path of held.slice(0, count)) put(path, 'HELD-BACK\n')
      put('zebra.ts', 'VISIBLE\n')
      const result = await gitDiff(root, 20_000, allow)
      assert.match(String(result?.diff), /^\+VISIBLE$/m)
      assert.match(String(result?.stat), / 1 file changed/)
      assert.ok(!/HELD-BACK|internal/.test(`${result?.stat}\n${result?.diff}`), `${count} files`)
    }
    // As many that may be shown: the first of them are, and how many more there are is said.
    for (const path of open) put(path, 'VISIBLE\n')
    const result = await gitDiff(root, 20_000, allow)
    const shown = Number(/ (\d+) files changed/.exec(result?.stat ?? '')?.[1])
    assert.ok(shown > 100 && shown < 331, String(result?.stat).slice(-300))
    assert.ok(result?.stat.endsWith(`\n…(${331 - shown} more changed files)`), String(result?.stat).slice(-300))
    assert.ok(!/HELD-BACK|internal/.test(`${result?.stat}\n${result?.diff}`))
    // With nothing to show there is no diff, not the diff of everything.
    assert.equal(await gitDiff(root, 20_000, () => false), null)
    // Whatever else git is asked with a line too long for the system is a read that failed, not an end of the run.
    assert.equal(await git(root, ['status', 'x'.repeat(200_000)]), null)
  } finally {
    done()
  }
})

test('a list git did not finish names no half of a path, and shows nothing of a file that is held back', async () => {
  const { changedPaths, git, gitDiff, gitFiles, gitStatus } = await import('./git.ts')
  const { root, run, put, done } = await diffRepo('diff-cut-', { notes: 'one\n', 'src/app.ts': 'one\n', 'src/internal/keys.ts': 'one\n', 'src/z.ts': 'one\n' })
  const limits = { ...GIT_LIMITS }
  try {
    rmSync(join(root, 'notes'))
    for (const path of ['notes/internal.md', 'src/internal/keys.ts']) put(path, 'HELD-BACK\n')
    const key = ['sk', 'live', 'abcdefghijklmnop5678'].join('_')
    put('src/app.ts', `VISIBLE\nconst key = "${key}"\n`)
    run('add', '-A')
    run('mv', 'src/z.ts', 'src/y.ts')
    const allow = (path: string) => !/internal/.test(path)
    const list = run('diff', 'HEAD', '--name-status', '-z').length
    // Cut at the end of each name, in the folder a name begins with, and nowhere.
    for (const bytes of [8, 30, 34, 44, 48, 60, list - 1, list]) {
      GIT_LIMITS.list = bytes
      const result = await gitDiff(root, 20_000, allow)
      assert.ok(!/HELD-BACK|internal/.test(`${result?.stat}\n${result?.diff}`), `${bytes} bytes: ${result?.diff}`)
      assert.equal(result?.diff.includes('+VISIBLE') ?? false, bytes === list, `${bytes} bytes`)
    }
    // The list of the project's files and the status: what is there of them is true.
    GIT_LIMITS.list = limits.list
    const files = (await gitFiles(root)) ?? []
    const changed = changedPaths((await gitStatus(root))?.changed ?? [])
    assert.deepEqual([files.length, changed.length], [4, 5])
    for (let bytes = 1; bytes < 130; bytes += 7) {
      GIT_LIMITS.list = bytes
      assert.deepEqual(((await gitFiles(root)) ?? []).filter((path) => !files.includes(path)), [], `${bytes} bytes`)
      assert.deepEqual(changedPaths((await gitStatus(root))?.changed ?? []).filter((path) => !changed.includes(path)), [], `${bytes} bytes`)
    }
    // The changed lines cut inside the key.
    const at = String((await git(root, ['diff', 'HEAD', '--', 'src/app.ts']))).indexOf(key)
    for (const more of [2, 10, 24]) {
      GIT_LIMITS.diff = at + more
      const result = await gitDiff(root, 20_000, (path) => path === 'src/app.ts')
      assert.ok(result?.diff.includes('+VISIBLE') && !result.diff.includes('const key'), result?.diff)
    }
  } finally {
    Object.assign(GIT_LIMITS, limits)
    done()
  }
})

test('the diff holds a path back in a workspace that is a folder of a larger repository too, and where a file gave its name to a folder', async () => {
  const { gitDiff } = await import('./git.ts')
  const { root, run, put, done } = await diffRepo('diff-folder-', { 'app/internal/pricing.ts': 'one\n', 'app/src/cart.ts': 'one\n', 'app/notes': 'one\n', 'other/b.ts': 'one\n' })
  try {
    for (const path of ['app/internal/pricing.ts', 'other/b.ts']) put(path, 'HELD-BACK\n')
    put('app/src/cart.ts', 'VISIBLE\n')
    rmSync(join(root, 'app/notes'))
    put('app/notes/internal.md', 'HELD-BACK\n')
    run('add', '-A')
    const patterns = compileExcludes('/internal/\ninternal.md')
    const result = await gitDiff(join(root, 'app'), 20_000, (path) => !isExcluded(path, patterns))
    assert.match(result?.diff ?? '', /^diff --git a\/src\/cart\.ts b\/src\/cart\.ts$/m)
    assert.ok(!/HELD-BACK|internal|other/.test(`${result?.stat}\n${result?.diff}`), result?.diff)
  } finally {
    done()
  }
})

test('in a workspace that is a folder of a larger repository the git status names that folder\'s files alone, each by its path in it', async () => {
  const { changedPaths, gitStatus } = await import('./git.ts')
  const { root, run, put, done } = await diffRepo('status-folder-', { 'my app/docs/internal/merger.md': 'one\n', 'my app/src/cart.ts': 'one\n', 'my app/src/old name.ts': 'a text to follow\n', 'my app/gone.ts': 'one\n', 'other/payroll.ts': 'one\n' })
  const folder = join(root, 'my app')
  try {
    for (const path of ['my app/docs/internal/merger.md', 'my app/src/cart.ts', 'other/payroll.ts', 'my app/src/a new one.ts', 'other/new.ts']) put(path, 'two\n')
    run('mv', 'my app/src/old name.ts', 'my app/src/name.ts')
    rmSync(join(folder, 'gone.ts'))
    const status = await gitStatus(folder)
    assert.deepEqual([...(status?.changed ?? [])].sort(), [' D gone.ts', ' M docs/internal/merger.md', ' M src/cart.ts', '?? src/a new one.ts', 'R  src/old name.ts -> src/name.ts'])
    assert.deepEqual(changedPaths(status?.changed ?? []).sort(), ['docs/internal/merger.md', 'gone.ts', 'src/a new one.ts', 'src/cart.ts', 'src/name.ts'])
    // At the repository's root nothing is different.
    assert.ok((await gitStatus(root))?.changed.includes(' M other/payroll.ts'))
    // A folder git knows nothing of yet.
    put('fresh/a.ts', 'one\n')
    assert.deepEqual((await gitStatus(join(root, 'fresh')))?.changed, ['?? ./'])
  } finally {
    done()
  }
})

test('a file in a merge conflict is in the git status by its path in the workspace too', async () => {
  const { changedPaths, gitStatus } = await import('./git.ts')
  const { root, run, put, done } = await diffRepo('status-conflict-', { 'app/src/cart.ts': 'one\n' })
  try {
    run('checkout', '-q', '-b', 'side')
    put('app/src/cart.ts', 'side\n')
    run('commit', '-qam', 'side')
    run('checkout', '-q', '-')
    put('app/src/cart.ts', 'main\n')
    run('commit', '-qam', 'main')
    assert.throws(() => run('merge', '-q', 'side'))
    const status = await gitStatus(join(root, 'app'))
    assert.deepEqual(status?.changed, ['UU src/cart.ts'])
    assert.deepEqual(changedPaths(status?.changed ?? []), ['src/cart.ts'])
  } finally {
    done()
  }
})

test('git diff leaves out the changed lines of an MCP configuration or an agent tool\'s settings, also when git tracks the file', async () => {
  const { execFileSync } = await import('node:child_process')
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { gitDiff } = await import('./git.ts')
  const root = mkdtempSync(join(tmpdir(), 'diff-agent-config-'))
  const run = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
  try {
    run('init', '-q')
    for (const folder of ['.claude', '.cursor', 'src']) mkdirSync(join(root, folder))
    // Crafted values, in the places these files keep a token: a header, an env entry, an allowed command.
    const files: Record<string, [string, string]> = {
      '.mcp.json': ['{"mcpServers":{"db":{"headers":{"X-Api":"OLD-MCP"}}}}\n', '{"mcpServers":{"db":{"headers":{"X-Api":"NEW-MCP-HEADER"}}}}\n'],
      '.cursor/mcp.json': ['{"mcpServers":{}}\n', '{"mcpServers":{"x":{"env":{"PGPASS":"NEW-CURSOR-ENV"}}}}\n'],
      '.claude/settings.json': ['{"permissions":{}}\n', '{"permissions":{"allow":["Bash(curl -u admin:NEW-CLAUDE-ALLOW *)"]}}\n'],
      '.claude/settings.local.json': ['{}\n', '{"env":{"TOKEN":"NEW-LOCAL-ENV"}}\n'],
      'src/app.ts': ['export const a = 1\n', 'export const a = 2 // VISIBLE\n']
    }
    for (const [path, [before]] of Object.entries(files)) writeFileSync(join(root, path), before)
    run('add', '-A', '-f')
    run('commit', '-q', '-m', 'init')
    for (const [path, [, after]] of Object.entries(files)) writeFileSync(join(root, path), after)

    const result = await gitDiff(root, 20_000)
    assert.ok(result)
    const all = `${result.stat}\n${result.diff}`
    assert.match(all, /VISIBLE/)
    for (const kept of ['NEW-MCP-HEADER', 'NEW-CURSOR-ENV', 'NEW-CLAUDE-ALLOW', 'NEW-LOCAL-ENV', 'OLD-MCP', 'mcp.json', 'settings.json', 'settings.local.json']) {
      assert.ok(!all.includes(kept), `${kept} is in the diff:\n${all}`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a changed file whose name only holds the letters "lock" is in the diff and in the content search; lockfiles are in neither', async () => {
  const { execFileSync } = await import('node:child_process')
  const { gitDiff, gitSearch } = await import('./git.ts')
  const source = ['src/clock.ts', 'src/blocklist.ts', 'src/unlock.ts', 'src/blocks/hero.ts', 'docs/locking.md']
  const lockfiles = [
    ...['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'Cargo.lock', 'go.sum'],
    ...['apps/api/poetry.lock', 'packages.lock.json', '.terraform.lock.hcl', 'gradle.lockfile']
  ]
  const root = mkdtempSync(join(tmpdir(), 'lock-names-'))
  const run = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
  const writeAll = (version: string) => {
    for (const path of [...source, ...lockfiles]) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), `tickClock ${version}\n`)
    }
  }
  try {
    writeAll('one')
    run('init', '-q')
    run('add', '-A')
    run('commit', '-q', '-m', 'init')
    writeAll('two')
    const diff = await gitDiff(root, 20_000)
    const found = (await gitSearch(root, ['tickclock'], 20)).counts[0]
    const inDiff = (path: string) => (diff?.stat ?? '').includes(path) && (diff?.diff ?? '').includes(`+++ b/${path}`)
    assert.deepEqual(source.filter((path) => !inDiff(path) || !found.has(path)), [], diff?.stat)
    assert.deepEqual(lockfiles.filter((path) => (diff?.stat ?? '').includes(path) || found.has(path)), [], diff?.stat)
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('the stack item is masked before it is cut: a token in a package.json script, a sign-in part in a requirements, pyproject, go.mod or Cargo line', async () => {
  // Crafted values, put together here so that none of them sits in the source as one string.
  const plain = ['Sup3r', 'S3cret', 'Pw12abc'].join('')
  const npm = ['npm', 'abcdefghijklmnopqrstuvwxyz0123456789'].join('_')
  const gitlab = ['glpat', 'abcdefghij0123456789'].join('-')
  const github = ['ghp', 'abcdefghijklmnopqrstuvwxyz0123456789'].join('_')
  const node = mkdtempSync(join(tmpdir(), 'stack-masked-'))
  const python = mkdtempSync(join(tmpdir(), 'stack-masked-py-'))
  try {
    const scripts = {
      test: 'vitest run',
      deploy: `vercel deploy --prod --token=${plain}`,
      release: `NPM_TOKEN=${npm} npm publish`,
      // The token lies across the place where a long script is cut.
      notify: `echo ${'x'.repeat(100)} ${github}`
    }
    writeFileSync(join(node, 'package.json'), JSON.stringify({ name: 'shop', scripts }))
    writeFileSync(join(node, 'requirements.txt'), `requests==2.32.0\ngit+https://oauth2:${gitlab}@gitlab.example.com/acme/internal.git#egg=internal\n`)
    writeFileSync(join(node, 'go.mod'), `module example.com/acme/shop // fetched with ${github}\n\ngo 1.22\n`)
    writeFileSync(join(node, 'Cargo.toml'), `[package]\nname = "shop"\n\n[dependencies]\nserde = "1.0"\ninternal = { git = "https://deploy:${github}@github.com/acme/internal" }\n`)
    const stack = (await detectStack(node, ['package.json', 'requirements.txt', 'go.mod', 'Cargo.toml'])) ?? ''
    for (const value of [plain, npm, gitlab, github]) assert.ok(!stack.includes(value), stack)
    for (let length = 8; length <= github.length; length++) assert.ok(!stack.includes(github.slice(0, length)), `the first ${length} characters of a token are shown:\n${stack}`)
    // What holds no secret reads as before.
    assert.match(stack, /^ {2}test: vitest run$/m)
    assert.match(stack, /^ {2}deploy: vercel deploy --prod --token=\[redacted\]$/m)
    assert.match(stack, /^ {2}release: NPM_TOKEN=\[redacted\] npm publish$/m)
    assert.match(stack, /Python requirements: requests, git\+https:\/\/oauth2:\[redacted\]@gitlab\.example\.com/)
    assert.match(stack, /Go module: module example\.com\/acme\/shop/)
    assert.match(stack, /^ {2}serde = "1\.0"$/m)

    writeFileSync(join(python, 'pyproject.toml'), `[project]\nname = "shop"\ndependencies = [\n  "internal @ git+https://oauth2:${gitlab}@gitlab.example.com/acme/internal.git",\n]\n`)
    const pyproject = (await detectStack(python, ['pyproject.toml'])) ?? ''
    assert.match(pyproject, /name = "shop"/)
    assert.ok(!pyproject.includes(gitlab), pyproject)
  } finally {
    rmSync(node, { recursive: true, force: true })
    rmSync(python, { recursive: true, force: true })
  }
})

test('a file of the project is read through readText alone: no other module under src/context reads file content itself', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const folder = new URL('./', import.meta.url)
  const sources = readdirSync(folder).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
  const source = (name: string) => readFileSync(new URL(name, folder), 'utf8')
  /** Where a source calls one of the named functions, as "<the function the call is in>: <the name>". */
  const calls = (text: string, names: string) => {
    const lines = text.split(/\r?\n/)
    const declared = /^(?:export )?(?:async )?function (\w+)/
    return lines.flatMap((line, index) => {
      const call = new RegExp(`\\b(${names})\\s*\\(`).exec(line)
      if (!call || declared.test(line) || /^\s*(?:\/\/|\*)/.test(line)) return []
      const inside = lines.slice(0, index).reverse().map((above) => declared.exec(above)?.[1]).find(Boolean)
      return [`${inside ?? '(top level)'}: ${call[1]}`]
    })
  }
  /** The calls that read a file's content themselves. */
  const reads = (text: string) => calls(text, 'readFile(?:Sync)?|createReadStream|readSync|openSync|openAsBlob')
  const found = Object.fromEntries(sources.map((name) => [name, reads(source(name))] as const).filter(([, list]) => list.length > 0))
  // Two readers and no third: the one every project read goes through (it refuses secret files,
  // agent configurations and links that lead outside), and the one for the person's own skills folders.
  assert.deepEqual(found, { 'ecosystem.ts': ['readPersonalText: readFile'], 'files.ts': ['readConfined: readFile'] })
  // This check sees a read that goes around readText: the stack files read directly.
  const stack = source('stack.ts')
  const direct = stack.replace('readText(root, name, 300_000)', "readFile(join(root, name), 'utf8')")
  assert.notEqual(direct, stack)
  assert.deepEqual(reads(direct), ['detectStack: readFile'])
  // An agent tool's configuration is read by one caller, for the names of its MCP servers alone.
  const configReads = sources.flatMap((name) => calls(source(name), 'readAgentConfig').map((call) => `${name} ${call}`))
  assert.deepEqual(configReads, ['ecosystem.ts discoverMcpServers: readAgentConfig'])
})

test('a link is read as the file it leads to: never out of the workspace, never to a secret file', async () => {
  const base = mkdtempSync(join(tmpdir(), 'links-'))
  try {
    const root = join(base, 'repo')
    const outside = join(base, 'elsewhere')
    mkdirSync(join(root, 'docs'), { recursive: true })
    mkdirSync(outside)
    writeFileSync(join(root, 'docs', 'guide.md'), 'inside the workspace')
    writeFileSync(join(root, '.env'), 'TOKEN=abc')
    writeFileSync(join(outside, 'notes.md'), 'outside the workspace')
    // Folder links (junctions on Windows, which anyone may make).
    symlinkSync(join(root, 'docs'), join(root, 'handbook'), 'junction')
    symlinkSync(outside, join(root, 'shared'), 'junction')
    assert.equal(await readText(root, 'docs/guide.md'), 'inside the workspace')
    assert.equal(await readText(root, 'handbook/guide.md'), 'inside the workspace')
    assert.equal(await readText(root, 'shared/notes.md'), null)
    // File links need a right Windows does not give by default: checked where they can be made.
    let fileLinks = true
    try {
      symlinkSync(join(root, '.env'), join(root, 'README.md'), 'file')
      symlinkSync(join(outside, 'notes.md'), join(root, 'AGENTS.md'), 'file')
      symlinkSync(join(root, 'docs', 'guide.md'), join(root, 'CLAUDE.md'), 'file')
    } catch {
      fileLinks = false
    }
    if (fileLinks) {
      assert.equal(await readText(root, 'README.md'), null)
      assert.equal(await readText(root, 'AGENTS.md'), null)
      assert.equal(await readText(root, 'CLAUDE.md'), 'inside the workspace')
    }
    console.log(`file links ${fileLinks ? 'checked' : 'not checked (this system refuses to make them)'}`)
  } finally {
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('the project context kept for auto-enhance is the one read last: an older read made with "Run git" on does not hide the read made after it was turned off', async () => {
  const root = mkdtempSync(join(tmpdir(), 'static-cache-'))
  const realNow = Date.now
  try {
    writeFileSync(join(root, 'AGENTS.md'), 'Use pnpm.\n')
    const withGit = await staticParts(root, [], true, true)
    assert.equal(cachedStatic(root), withGit)
    // A minute later "Run git" is off: both reads are in time, and the newer one is the one kept.
    Date.now = () => realNow() + 60_000
    const withoutGit = await staticParts(root, [], true, false)
    assert.notEqual(withoutGit, withGit)
    assert.equal(cachedStatic(root), withoutGit)
    // Seven minutes on (a read is kept for six) the project is read again, still without git: the
    // read made with git is out of time by now, and must not stand in front of this one.
    Date.now = () => realNow() + 8 * 60_000
    assert.equal(cachedStatic(root), null)
    const later = await staticParts(root, [], true, false)
    assert.equal(cachedStatic(root), later)
    assert.ok(later.items.some((entry) => entry.id === 'rules:AGENTS.md'))
  } finally {
    Date.now = realNow
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})
