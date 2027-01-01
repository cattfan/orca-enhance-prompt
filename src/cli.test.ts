// The CLI provider with a stand-in CLI: a small Node script that reads stdin like `claude -p` does.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { after } from 'node:test'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import type { LlmError } from './llm.ts'
import { AGY_SETTINGS_FILE, agyResult, CLI_BINARIES, cliArgs, cliInput, NOT_THE_PROJECT, OTHER_AGENT_CLIS, runCli } from './cli.ts'
import * as main from './worker.ts'

// A test that stubs fetch never leaks it into the next one.
const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

// Every temporary folder a test makes is removed when the file's tests are done.
const tempDirs: string[] = []
after(() => {
  for (const folder of tempDirs) {
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    } catch {
      // still in use (Windows): the OS temp cleaner gets it
    }
  }
})
function tempDir(prefix: string): string {
  const folder = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(folder)
  return folder
}

const dir = tempDir('fake-cli-')
const script = join(dir, 'fake.mjs').replace(/\\/g, '/')
writeFileSync(
  script,
  `let input = ''
process.stdin.on('data', (c) => (input += c))
process.stdin.on('end', () => {
  if (process.argv.includes('fail')) { console.error('Please log in first'); process.exit(1) }
  const request = /<request>\\n([\\s\\S]*?)\\n<\\/request>/.exec(input)?.[1] ?? '?'
  process.stdout.write('Rewritten: ' + request + (input.includes('<instructions>') ? ' [with instructions]' : ''))
})`
)
const node = process.execPath

test('runCli passes the prompt on stdin and reads stdout', async () => {
  const out = await runCli({ kind: 'custom-cli', command: node, model: '', customArgs: script }, 'SYSTEM', '<request>\nfix login\n</request>')
  assert.equal(out, 'Rewritten: fix login [with instructions]')
})

test('a CLI is told that the folder it runs in is not the project (its model knows that folder, not the project)', async () => {
  // A stand-in that answers with everything it was given.
  const echo = join(dir, 'echo.mjs').replace(/\\/g, '/')
  writeFileSync(echo, `let input = ''\nprocess.stdin.on('data', (c) => (input += c))\nprocess.stdin.on('end', () => process.stdout.write(input))`)
  const out = await runCli({ kind: 'custom-cli', command: node, model: '', customArgs: echo }, 'SYSTEM', '<request>\nfix login\n</request>')
  // Inside the instructions, after the rewriter's own; the request follows as it was.
  assert.equal(out, `<instructions>\nSYSTEM\n\n${NOT_THE_PROJECT}\n</instructions>\n\n<request>\nfix login\n</request>`)
  assert.match(NOT_THE_PROJECT, /temporary folder that is not the user's project/)
  assert.match(NOT_THE_PROJECT, /working directory.*git repository.*never mention it and never rely on it/)
  // ...and it does not end on how little the rewriter knows ("all you know about the project is the
  // input"): measured live, that sentence made one prompt in four say "no project files were provided".
  assert.match(NOT_THE_PROJECT, /The agent that receives your prompt works inside the user's project and can read all of it\.$/)
  assert.ok(!/all you know/i.test(NOT_THE_PROJECT))
})

test("a CLI model is started in an empty temporary folder of its own, not in the folder the worker runs in", async () => {
  // A stand-in that answers with the folder it runs in and what that folder holds.
  const where = join(dir, 'where.mjs').replace(/\\/g, '/')
  writeFileSync(where, "import { readdirSync } from 'node:fs'\nprocess.stdin.resume()\nprocess.stdin.on('end', () => process.stdout.write(JSON.stringify({ cwd: process.cwd(), files: readdirSync(process.cwd()) })))\n")
  const answer = JSON.parse(await runCli({ kind: 'custom-cli', command: node, model: '', customArgs: where }, 's', 'u')) as { cwd: string; files: string[] }
  assert.match(basename(answer.cwd), /^enhance-prompt-/)
  const key = (path: string) => path.replace(/\\/g, '/').toLowerCase()
  assert.ok(!key(answer.cwd).startsWith(key(process.cwd())), answer.cwd + ' is inside the folder the tests run in')
  assert.deepEqual(answer.files, [])
  // The run is over: its folder is gone.
  assert.ok(!existsSync(answer.cwd), answer.cwd + ' is still there')
})

test('the reasoning a CLI prints in front of its answer is left out, also when only its closing tag came', async () => {
  const thinks = join(dir, 'thinks.mjs').replace(/\\/g, '/')
  writeFileSync(thinks, "process.stdin.resume()\nprocess.stdin.on('end', () => process.stdout.write('They want a login fix.\\n</think>\\n\\nFix the login page.'))\n")
  assert.equal(await runCli({ kind: 'custom-cli', command: node, model: '', customArgs: thinks }, 's', 'u'), 'Fix the login page.')
})

test("Codex prints the whole prompt before its error: the error is what is told, and a usage limit moves on to the next model", async () => {
  // As `codex exec` does: the prompt it was given on stderr, then what went wrong.
  const codex = standIn('codex-limit', [
    "let input = ''",
    "process.stdin.on('data', (c) => (input += c))",
    "process.stdin.on('end', () => {",
    "  const said = process.argv.includes('gpt-down') ? 'ERROR: stream disconnected before completion' : \"ERROR: You've hit your usage limit. Try again in 3 hours.\"",
    "  process.stderr.write('OpenAI Codex\\n--------\\nuser\\n' + input + '\\n' + said + '\\n', () => process.exit(1))",
    '})'
  ])
  // Longer than what is kept of stderr, with words of a sign-in and of a limit in its last lines.
  const user = `${'src/context/file.ts\n'.repeat(8000)}src/auth/login.ts\nsrc/rate-limit.ts`
  const failure = (model: string) => runCli({ kind: 'codex', command: codex, model, customArgs: '' }, 'SYSTEM', user).then(() => assert.fail('it answered'), (error: LlmError) => error)
  const limit = await failure('')
  assert.equal(limit.message, "codex exited with 1: ERROR: You've hit your usage limit. Try again in 3 hours.")
  assert.equal(limit.code, 'rate_limited')
  // What the prompt says is no reason of Codex's: neither a sign-in nor a limit.
  const down = await failure('gpt-down')
  assert.equal(down.message, 'codex exited with 1: ERROR: stream disconnected before completion')
  assert.equal(down.code, 'action_failed')

  // The next model answers, also when only a limit or a network error may fall back.
  const model = (id: string, extra: Record<string, unknown>) => ({ id, name: id, provider: 'cli', baseUrl: '', model: '', maxTokens: 2000, enabled: true, args: '', ...extra })
  const host = mockHost({
    storage: { models: { profiles: [model('codex', { preset: 'codex', command: codex }), model('next', { preset: 'custom-cli', command: node, args: script })] } },
    settings: { fallbackOn: 'transient' },
    results: { 'workspace.readContext': null, 'agents.list': { agents: [] } }
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('prompt.enhance', { prompt: `${'a long request '.repeat(8000)}end`, level: 'off' })
  assert.equal(answer.profileName, 'next')
  await worker.deactivate()
})

test('runCli reports a sign-in failure and a missing binary', async () => {
  await assert.rejects(
    runCli({ kind: 'custom-cli', command: node, model: '', customArgs: `${script} fail` }, 's', 'u'),
    /exited with 1: Please log in first \(run it once in a terminal to sign in\)/
  )
  await assert.rejects(runCli({ kind: 'claude-code', command: 'C:/nope/claude.exe', model: '', customArgs: '' }, 's', 'u'), /was not found/)
})

test('cliArgs: fixed flags, model validated, custom tokens filtered', () => {
  const claude = cliArgs('claude-code', 'haiku', '/tmp/o', '')
  assert.deepEqual(claude.slice(0, 3), ['-p', '--output-format', 'text'])
  assert.ok(claude.includes('--tools') && claude.at(-1) === 'haiku')
  assert.ok(!cliArgs('claude-code', 'x; rm -rf /', '/tmp/o', '').includes('--model'))
  const codex = cliArgs('codex', 'gpt-5', '/tmp/o', '')
  assert.deepEqual(codex.slice(0, 2), ['exec', '--skip-git-repo-check'])
  assert.ok(codex.includes('read-only') && codex.at(-1) === '-')
  assert.deepEqual(cliArgs('custom-cli', '', '', 'run --quiet $(evil) "x"'), ['run', '--quiet'])
})

test('a CLI profile works in the chain, needs no key, and is skipped by the hook', async () => {
  const cli = { id: 'sub', name: 'Sub', preset: 'custom-cli', provider: 'cli', baseUrl: '', model: '', maxTokens: 2000, enabled: true, command: node, args: script }
  const host = mockHost({
    storage: { models: { profiles: [cli] } },
    settings: { autoEnhanceMode: 'ai' },
    results: { 'workspace.readContext': null, 'agents.list': { agents: [] } }
  })
  const worker = await mountWorker(main, { host })
  const view = await worker.request('models.get')
  assert.equal(view.profiles[0].keySource, 'subscription')
  const answer = await worker.request('prompt.enhance', { prompt: 'add dark mode', level: 'off' })
  assert.equal(answer.enhanced, 'Rewritten: add dark mode [with instructions]')
  const event = { agent: 'claude', terminalId: 't1', prompt: 'add a login page', inputKind: 'launch' as const }
  assert.deepEqual(await worker.hooks.fire('agent.prompt.before', event), { kind: 'continue', event })
  await worker.deactivate()
})

test('"CLI default" (model \'\') passes no model flag for every CLI preset; an API profile falls back to its preset', async () => {
  const { effectiveModel } = await import('./models.ts')
  const { PRESETS } = await import('./presets.ts')
  for (const preset of PRESETS.filter((entry) => entry.provider === 'cli')) {
    const profile = { id: 'p', name: 'p', preset: preset.id, provider: 'cli' as const, baseUrl: '', model: '', maxTokens: 2000, enabled: true, command: '', args: '' }
    assert.equal(effectiveModel(profile), '', preset.id)
    const args = cliArgs(preset.id as 'claude-code', effectiveModel(profile), '/tmp/o', '')
    assert.ok(!args.includes('--model') && !args.includes('-m'), `${preset.id}: ${args.join(' ')}`)
    assert.equal(effectiveModel({ ...profile, model: 'sonnet' }), 'sonnet')
  }
  const api = { id: 'a', name: 'a', preset: 'openai', provider: 'openai' as const, baseUrl: '', model: '', maxTokens: 2000, enabled: true, command: '', args: '' }
  assert.equal(effectiveModel(api), 'gpt-4.1-mini')
})

test('a Claude Code profile on "CLI default" runs claude without --model', async () => {
  const fake = join(dir, process.platform === 'win32' ? 'claude.cmd' : 'claude')
  writeFileSync(fake, process.platform === 'win32' ? '@echo off\r\necho ARGS %*\r\n' : '#!/bin/sh\necho ARGS "$@"\n', { mode: 0o755 })
  const profile = { id: 'cc', name: 'Claude Code', preset: 'claude-code', provider: 'cli', baseUrl: '', model: '', maxTokens: 2000, enabled: true, command: fake, args: '' }
  const host = mockHost({ storage: { models: { profiles: [profile] } }, results: { 'workspace.readContext': null, 'agents.list': { agents: [] } } })
  const worker = await mountWorker(main, { host })
  const view = await worker.request('models.get')
  assert.equal(view.profiles[0].model, '')
  assert.equal(view.profiles[0].effectiveModel, '')
  const answer = await worker.request('prompt.enhance', { prompt: 'add dark mode', level: 'off' })
  assert.match(answer.enhanced, /^ARGS -p/)
  assert.ok(!/--model/.test(answer.enhanced), answer.enhanced)
  await worker.deactivate()
})

/**
 * A CLI that starts a grandchild node (like an npm .cmd shim does) and runs for 8 s. As it starts
 * it writes down the folder it runs in (`<pid file>.cwd`) and its pid; if nothing stops it, it
 * leaves `<pid file>.done` at its end.
 */
function slowCli(): { command: string; customArgs: string; pidFile: string } {
  const pidFile = join(dir, `pid-${Math.random().toString(36).slice(2)}.txt`).replace(/\\/g, '/')
  const slow = join(dir, 'slow.mjs').replace(/\\/g, '/')
  writeFileSync(
    slow,
    "import { writeFileSync } from 'node:fs'\nwriteFileSync(process.argv[2] + '.cwd', process.cwd())\nwriteFileSync(process.argv[2], String(process.pid))\nsetTimeout(() => {\n  writeFileSync(process.argv[2] + '.done', '')\n  process.stdout.write('done')\n}, 8000)\n"
  )
  if (process.platform === 'win32') {
    const shim = join(dir, 'slow.cmd')
    writeFileSync(shim, `@"${node}" "${slow}" %*\r\n`)
    return { command: shim, customArgs: pidFile, pidFile }
  }
  const shim = join(dir, 'slow.sh')
  writeFileSync(shim, `#!/bin/sh\n"${node}" "${slow}" "$@"\n`, { mode: 0o755 })
  return { command: shim, customArgs: pidFile, pidFile }
}
/** Whether the stand-in runs: its pid is written down. */
const running = (pidFile: string) => existsSync(pidFile) && readFileSync(pidFile, 'utf8').length > 0
/** Whether the stand-in got to its own end, 8 s after it started: a run that was stopped never does. */
const ranToItsEnd = (pidFile: string) => existsSync(pidFile + '.done')
/**
 * A cancel that comes once the stand-in runs, however long this machine takes to start it (a fixed
 * wait is too short on a busy one), and after 20 s whatever happened.
 */
function cancelOnceRunning(pidFile: string): AbortSignal {
  const controller = new AbortController()
  void (async () => {
    for (let i = 0; i < 800 && !running(pidFile); i++) await new Promise((resolve) => setTimeout(resolve, 25))
    controller.abort()
  })()
  return controller.signal
}
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
async function gone(pid: number): Promise<boolean> {
  for (let i = 0; i < 80 && alive(pid); i++) await new Promise((resolve) => setTimeout(resolve, 100))
  return !alive(pid)
}
async function pidFrom(file: string): Promise<number> {
  for (let i = 0; i < 50 && !running(file); i++) await new Promise((resolve) => setTimeout(resolve, 50))
  return Number(readFileSync(file, 'utf8'))
}

/** The stand-in was stopped: its process is gone, and not because it got to its own end. */
async function stopped(pidFile: string): Promise<boolean> {
  return (await gone(await pidFrom(pidFile))) && !ranToItsEnd(pidFile)
}
const answeredLate = 'the run was answered only when the CLI had ended by itself'

test('cancelling runCli stops the whole CLI tree at once (shim .cmd/.sh launching node)', async () => {
  const cli = slowCli()
  await assert.rejects(runCli({ kind: 'custom-cli', model: '', ...cli }, 's', 'u', cancelOnceRunning(cli.pidFile)), /cancelled or timed out/)
  // "At once": the answer does not wait for the CLI's own end, however quick or slow the machine is.
  assert.ok(!ranToItsEnd(cli.pidFile), answeredLate)
  assert.ok(await stopped(cli.pidFile), 'the grandchild node is still running, or ran to its end')
})

test('cancelling runCli of an .exe (node itself) stops it too; a cancel before start starts nothing', async () => {
  const slow = join(dir, 'slow.mjs').replace(/\\/g, '/')
  slowCli()
  const pidFile = join(dir, 'exe-pid.txt').replace(/\\/g, '/')
  await assert.rejects(runCli({ kind: 'custom-cli', command: node, model: '', customArgs: `${slow} ${pidFile}` }, 's', 'u', cancelOnceRunning(pidFile)))
  assert.ok(!ranToItsEnd(pidFile), answeredLate)
  assert.ok(await stopped(pidFile))

  const never = join(dir, 'never-pid.txt').replace(/\\/g, '/')
  await assert.rejects(runCli({ kind: 'custom-cli', command: node, model: '', customArgs: `${slow} ${never}` }, 's', 'u', AbortSignal.abort()), /cancelled/)
  // Nothing to wait for here: the check is that nothing comes.
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.ok(!existsSync(never), 'a process was started after the cancel')
})

test('a cancel after the CLI already finished changes nothing; readCommand times out a shim tree', async () => {
  const controller = new AbortController()
  const out = await runCli({ kind: 'custom-cli', command: node, model: '', customArgs: script }, 'S', '<request>\nok\n</request>', controller.signal)
  controller.abort()
  assert.match(out, /^Rewritten: ok/)

  const { readCommand } = await import('./cli.ts')
  const cli = slowCli()
  // 2 s: time for the stand-in to start on a busy machine, and well before its own end.
  assert.equal(await readCommand(cli.command, [cli.pidFile], 2000), null)
  assert.ok(!ranToItsEnd(cli.pidFile), answeredLate)
  assert.ok(await stopped(cli.pidFile))
})

test('a cancelled CLI run leaves no working folder behind', async () => {
  const cli = slowCli()
  await assert.rejects(runCli({ kind: 'custom-cli', model: '', ...cli }, 's', 'u', cancelOnceRunning(cli.pidFile)))
  // The stand-in wrote down the folder it ran in: this run's own, whatever other runs on this
  // machine (another test file, a second suite, the installed plugin) are making beside it.
  const folder = readFileSync(cli.pidFile + '.cwd', 'utf8')
  assert.match(basename(folder), /^enhance-prompt-/)
  for (let i = 0; i < 200 && existsSync(folder); i++) await new Promise((resolve) => setTimeout(resolve, 100))
  assert.ok(!existsSync(folder), folder + ' is still there')
})


/** A stand-in started by a program's name, as the real CLI is: a shim that runs a Node script with its arguments. */
function standIn(name: string, lines: string[]): string {
  const js = join(dir, name + '.mjs').replace(/\\/g, '/')
  writeFileSync(js, lines.join('\n'))
  if (process.platform === 'win32') {
    const shim = join(dir, name + '.cmd')
    writeFileSync(shim, '@"' + node + '" "' + js + '" %*\r\n')
    return shim
  }
  const shim = join(dir, name)
  writeFileSync(shim, '#!/bin/sh\n"' + node + '" "' + js + '" "$@"\n', { mode: 0o755 })
  return shim
}

/**
 * Antigravity CLI as its print mode answers (agy 1.6): stream-json in on stdin, events out on stdout,
 * the answer in the last `result` event. It says what it was given: one message, its settings.
 */
const AGY = [
  "import { readFileSync } from 'node:fs'",
  "let input = ''",
  "process.stdin.on('data', (c) => (input += c))",
  "process.stdin.on('end', () => {",
  '  const args = process.argv.slice(2)',
  '  const at = (flag) => args[args.indexOf(flag) + 1]',
  "  const settings = JSON.parse(readFileSync(at('--settings'), 'utf8'))",
  "  const lines = input.split('\\n').filter(Boolean)",
  '  const message = JSON.parse(lines[0])',
  "  const say = (event) => process.stdout.write(JSON.stringify(event) + '\\n')",
  "  say({ event: 'init', conversation_id: 'c1', init: { cwd: process.cwd() } })",
  "  if (at('--model') === 'signed-out') {",
  "    say({ event: 'result', result: { status: 'ERROR', response: '', error: 'Please sign in again' } })",
  "    process.exit(1)",
  '  }',
  "  if (at('--model') === 'quiet-error') return say({ event: 'result', result: { status: 'ERROR', response: '', error: 'quota exhausted' } })",
  "  const request = /<request>\\n([\\s\\S]*?)\\n<\\/request>/.exec(message.message.content)?.[1] ?? '?'",
  "  const denied = ['command(*)', 'unsandboxed(*)', 'read_file(*)', 'write_file(*)', 'read_url(*)', 'execute_url(*)', 'download_url(*)', 'mcp(*)']",
  '  const facts = [',
  "    lines.length === 1 && message.event === 'user' ? 'one message' : 'not one message',",
  "    at('--input-format') === 'stream-json' && at('--output-format') === 'stream-json' ? 'stream-json' : 'text',",
  "    settings.disableSlashCommands === true ? 'no slash commands' : 'slash commands',",
  "    denied.every((rule) => settings.permissions.deny.includes(rule)) && settings.permissions.allow.length === 0 && settings.permissions.ask.length === 0 && settings.toolPermission === 'strict' && settings.allowNonWorkspaceAccess === false ? 'every tool denied' : 'a tool allowed',",
  "    message.message.content.includes('<instructions>') ? 'with instructions' : 'no instructions'",
  '  ]',
  "  say({ event: 'step_update', step_update: { step_type: 'agent_response', text_delta: 'Rewr' } })",
  "  say({ event: 'result', result: { status: 'SUCCESS', response: 'Rewritten: ' + request + ' [' + facts.join(', ') + ']\\n' } })",
  '})'
]

test('Antigravity CLI gets the prompt as one stream-json message, with every tool denied, and answers with its result', async () => {
  const agy = standIn('agy', AGY)
  const out = await runCli({ kind: 'antigravity', command: agy, model: '', customArgs: '' }, 'SYSTEM', '<request>\nfix login\n</request>')
  assert.equal(out, 'Rewritten: fix login [one message, stream-json, no slash commands, every tool denied, with instructions]')
  // The error is the one its result names, not the JSON it printed; a sign-in says how to fix it.
  await assert.rejects(
    runCli({ kind: 'antigravity', command: agy, model: 'signed-out', customArgs: '' }, 's', '<request>\nx\n</request>'),
    /antigravity exited with 1: Please sign in again \(run it once in a terminal to sign in\)$/
  )
  // An error result with no answer is an error, not "an empty answer".
  await assert.rejects(runCli({ kind: 'antigravity', command: agy, model: 'quiet-error', customArgs: '' }, 's', '<request>\nx\n</request>'), /quota exhausted/)
})

test('agyResult reads the last result event and skips what is not an event', () => {
  const said = ['{"event":"init"}', 'Warning: not JSON', '{"event":"result","result":{"response":"one"}}', '{broken', '{"event":"result","result":{"response":"","error":"two"}}'].join('\n')
  assert.deepEqual(agyResult(said), { response: '', error: 'two' })
  assert.equal(agyResult('no events at all'), null)
})

test('cliArgs: Antigravity and OMP run with their tools off, and pass a model only when one is chosen', () => {
  const out = join(tmpdir(), 'run', 'last-message.txt')
  const agy = cliArgs('antigravity', 'gemini-3-pro', out, '')
  assert.deepEqual(agy.slice(0, 4), ['--input-format', 'stream-json', '--output-format', 'stream-json'])
  assert.ok(agy.includes('--disable-slash-commands'))
  // Its settings lie beside the other files of the run, in the run's own folder.
  assert.equal(agy[agy.indexOf('--settings') + 1], join(tmpdir(), 'run', AGY_SETTINGS_FILE))
  assert.deepEqual(agy.slice(-2), ['--model', 'gemini-3-pro'])
  // Its -p takes the prompt from the command line, which is too short for one with context.
  assert.ok(!agy.includes('-p') && !agy.includes('--print'))
  const omp = cliArgs('omp', 'opus', out, '')
  assert.equal(omp[0], '-p')
  for (const flag of ['--no-session', '--no-tools', '--tools=', '--no-skills', '--no-rules', '--no-context-files', '--no-extensions']) assert.ok(omp.includes(flag), flag)
  assert.deepEqual(omp.slice(-2), ['--model', 'opus'])
  assert.equal(cliInput('omp', 'a "b"'), 'a "b"')
  const line = cliInput('antigravity', 'a\n"b"')
  assert.ok(line.endsWith('}\n') && line.split('\n').length === 2, 'one line')
  assert.deepEqual(JSON.parse(line), { event: 'user', message: { content: 'a\n"b"' } })
})

test("Orca's other agents: each program is named once, and none of them is one that runs one-shot here", () => {
  const programs = OTHER_AGENT_CLIS.flatMap((cli) => cli.programs)
  assert.equal(new Set(programs).size, programs.length)
  for (const program of Object.values(CLI_BINARIES)) assert.ok(!programs.includes(program), program)
})

test("models.detect offers Antigravity and OMP in one press, and Orca's other agents to set up as a Custom CLI", async () => {
  const bin = tempDir('agents-bin-')
  const ext = process.platform === 'win32' ? '.cmd' : ''
  for (const name of ['agy', 'omp', 'kimi-code', 'cursor-agent', 'opencode']) {
    writeFileSync(join(bin, name + ext), process.platform === 'win32' ? '@echo off\r\n' : '#!/bin/sh\n', { mode: 0o755 })
  }
  const path = (name: string) => join(bin, name + ext)
  // Cursor was set up before, its program written with the other kind of slash.
  const cursor = { id: 'cur', name: 'Cursor CLI', preset: 'custom-cli', provider: 'cli', baseUrl: '', model: '', maxTokens: 2000, enabled: true, command: process.platform === 'win32' ? path('cursor-agent').replace(/\\/g, '/') : path('cursor-agent'), args: '-p' }
  const savedPath = process.env.PATH
  process.env.PATH = bin
  try {
    const worker = await mountWorker(main, { host: mockHost({ storage: { models: { profiles: [cursor] } } }) })
    const { found } = await worker.request('models.detect')
    const at = (name: string) => found.find((entry) => entry.path === path(name))
    assert.deepEqual(at('agy'), { preset: 'antigravity', label: 'Antigravity CLI (Google account)', path: path('agy'), added: false })
    assert.equal(at('omp')?.preset, 'omp')
    // Kimi Code by its second program; each agent once, by the first program found.
    assert.deepEqual(at('kimi-code'), { preset: 'custom-cli', label: 'Kimi Code', path: path('kimi-code'), added: false })
    assert.equal(found.filter((entry) => entry.label === 'Kimi Code').length, 1)
    assert.equal(at('cursor-agent')?.added, true)
    assert.equal(at('opencode')?.preset, 'custom-cli')
    await worker.deactivate()
  } finally {
    process.env.PATH = savedPath
  }
})
