// Runs an installed agent CLI in one-shot mode, so the rewrite uses the person's own subscription
// (Claude Pro/Max via Claude Code, ChatGPT via Codex, Google via Gemini CLI or Antigravity CLI) instead
// of an API key. Arguments are fixed tokens (plus a validated model name); the prompt always goes over
// stdin, and every CLI runs with its tools off: it writes the prompt, it never acts on it.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { LlmError } from './llm.ts'
import { msg, raw, type Message } from './messages.ts'

export type CliKind = 'claude-code' | 'codex' | 'gemini-cli' | 'antigravity' | 'omp' | 'custom-cli'

/** The program of each CLI with a one-shot mode of its own here, by the name Orca finds it by. */
export const CLI_BINARIES: Record<Exclude<CliKind, 'custom-cli'>, string> = {
  'claude-code': 'claude',
  codex: 'codex',
  'gemini-cli': 'gemini',
  antigravity: 'agy',
  omp: 'omp'
}

/**
 * The other agent CLIs Orca starts, by the programs it looks for (Orca's `tui-agent-config.ts`:
 * `detectCmd` and its aliases) and the names their makers give them. Found on this machine, each
 * is offered as a Custom CLI with its program filled in: nothing here knows how to run it for one
 * answer with its tools off, so the person gives its arguments. One moves up to `CLI_BINARIES`
 * only once its one-shot mode is tried, with a check that it cannot write a file.
 * OpenCode is here too: its `run` goes through a background service that keeps its own
 * configuration, so the tools stayed on whatever the run asked (tried with OpenCode 1.x).
 */
export const OTHER_AGENT_CLIS: readonly { name: string; programs: readonly string[] }[] = [
  { name: 'OpenCode', programs: ['opencode'] },
  { name: 'OpenCode 2', programs: ['opencode2'] },
  { name: 'Qwen Code', programs: ['qwen'] },
  { name: 'Cursor CLI', programs: ['cursor-agent'] },
  { name: 'GitHub Copilot CLI', programs: ['copilot'] },
  { name: 'Kimi Code', programs: ['kimi', 'kimi-code'] },
  { name: 'Grok Build', programs: ['grok'] },
  { name: 'Droid', programs: ['droid'] },
  { name: 'Hermes Agent', programs: ['hermes'] },
  { name: 'CodeBuddy Code', programs: ['codebuddy', 'cbc'] },
  { name: 'Qoder CLI', programs: ['qodercli', 'qoder'] },
  { name: 'Qoder CLI China', programs: ['qoderclicn', 'qodercn'] },
  { name: 'Kiro', programs: ['kiro-cli'] },
  { name: 'Auggie', programs: ['auggie'] },
  { name: 'Amp', programs: ['amp'] },
  { name: 'Goose CLI', programs: ['goose'] },
  { name: 'Kilo CLI', programs: ['kilo'] },
  { name: 'Crush', programs: ['crush'] },
  { name: 'Cline', programs: ['cline'] },
  { name: 'Continue', programs: ['cn'] },
  { name: 'Aider', programs: ['aider'] },
  { name: 'Devin CLI', programs: ['devin'] },
  { name: 'MiMo Code', programs: ['mimo'] },
  { name: 'MiniMax Code', programs: ['mcode'] },
  { name: 'Pi', programs: ['pi'] },
  { name: 'Prime Agent', programs: ['prime-agent'] },
  { name: 'OpenClaude', programs: ['openclaude'] },
  { name: 'Autohand Code', programs: ['autohand'] },
  { name: 'Ante', programs: ['ante'] },
  { name: 'Trae', programs: ['traecli'] },
  { name: 'Codebuff', programs: ['codebuff'] },
  { name: 'Freebuff', programs: ['freebuff'] },
  { name: 'Command Code', programs: ['command-code'] },
  { name: 'Mistral Vibe', programs: ['vibe', 'mistral-vibe'] },
  { name: 'Rovo Dev', programs: ['acli'] },
  { name: 'OpenClaw', programs: ['openclaw'] },
  { name: 'Muse', programs: ['muse'] },
  { name: 'ZCode', programs: ['zcode'] },
  { name: 'DeepSeek Harness', programs: ['dsh'] },
  { name: 'Jcode', programs: ['jcode'] },
  { name: 'Reasonix', programs: ['reasonix'] }
]

const SAFE_TOKEN = /^[\w.:/=@+,-]{1,200}$/

/** Can a CLI be given this model name? `cliArgs` leaves out one that is no plain token ("claude-opus-4-8[1m]"). */
export const isModelToken = (model: string): boolean => SAFE_TOKEN.test(model)

/** Directories GUI apps often miss from PATH. */
function extraDirs(): string[] {
  const home = homedir()
  const dirs = [
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),
    join(home, '.npm-global', 'bin'),
    join(home, '.bun', 'bin'),
    join(home, '.volta', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin'
  ]
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
    const roaming = process.env.APPDATA ?? join(home, 'AppData', 'Roaming')
    dirs.push(
      join(roaming, 'npm'),
      join(local, 'Programs', 'OpenAI', 'Codex', 'bin'),
      join(local, 'pnpm'),
      // Where the installers of Antigravity CLI, OMP and Hermes Agent put their programs.
      join(local, 'agy', 'bin'),
      join(local, 'omp'),
      join(local, 'hermes', 'bin')
    )
  }
  return dirs
}

/** The folders a program is looked for in, PATH first. */
function searchDirs(): string[] {
  return [...(process.env.PATH ?? '').split(delimiter).filter(Boolean), ...extraDirs()]
}

const EXTENSIONS = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : ['']

/** Finds an executable by name (or checks an explicit path), PATH first. */
export function resolveBinary(nameOrPath: string): string | null {
  if (/[/\\]/.test(nameOrPath)) {
    return existsSync(nameOrPath) ? nameOrPath : null
  }
  for (const dir of searchDirs()) {
    for (const ext of EXTENSIONS) {
      const full = join(dir, nameOrPath + ext)
      if (existsSync(full)) return full
    }
  }
  return null
}

/**
 * Finds many programs at once, as `resolveBinary` would find each (the same folders, in the same
 * order): every folder is listed once instead of asked about every name, so looking for all of
 * Orca's agents costs a few folder listings.
 */
export function findPrograms(names: readonly string[]): Map<string, string> {
  const fold = (name: string) => (process.platform === 'win32' ? name.toLowerCase() : name)
  const found = new Map<string, string>()
  const wanted = new Set(names)
  for (const dir of searchDirs()) {
    if (found.size === wanted.size) break
    let entries: Map<string, string>
    try {
      entries = new Map(readdirSync(dir).map((entry) => [fold(entry), entry]))
    } catch {
      continue
    }
    for (const name of wanted) {
      if (found.has(name)) continue
      for (const ext of EXTENSIONS) {
        const entry = entries.get(fold(name + ext))
        if (entry) {
          found.set(name, join(dir, entry))
          break
        }
      }
    }
  }
  return found
}

export function detectClis(): { kind: Exclude<CliKind, 'custom-cli'>; path: string }[] {
  const out: { kind: Exclude<CliKind, 'custom-cli'>; path: string }[] = []
  for (const [kind, name] of Object.entries(CLI_BINARIES) as [Exclude<CliKind, 'custom-cli'>, string][]) {
    const path = resolveBinary(name)
    if (path) out.push({ kind, path })
  }
  return out
}

/** Orca's other agent CLIs found on this machine: each one once, by the first of its programs found. */
export function detectOtherClis(): { name: string; path: string }[] {
  const found = findPrograms(OTHER_AGENT_CLIS.flatMap((cli) => cli.programs))
  return OTHER_AGENT_CLIS.flatMap((cli) => {
    const path = cli.programs.map((program) => found.get(program)).find(Boolean)
    return path ? [{ name: cli.name, path }] : []
  })
}

const INSTRUCTION = 'Follow the instructions in the input exactly and output only the final prompt.'

/**
 * An agent CLI tells its model about the folder it runs in: here an empty temporary one (`cwd` in
 * runCli), "not a git repository", on this platform. None of that is the person's project, and a
 * rewriter that takes it for the project writes it into the prompt ("the directory is not a git
 * repository, so first confirm which files make up the app"). The instructions of every CLI end
 * with this. Its last sentence is about the agent, not about how little the rewriter knows: ending
 * on "all you know about the project is the input below" made one prompt in four tell the agent
 * that "no project files were provided" (measured on Claude Code with no project context).
 */
export const NOT_THE_PROJECT =
  "You are running in an empty temporary folder that is not the user's project. What you know about your own working directory, whether it is a git repository, your platform, your shell or your tools says nothing about that project: never mention it and never rely on it. The agent that receives your prompt works inside the user's project and can read all of it."

/**
 * Antigravity CLI's settings for one run (`--settings`, never saved to its own): every action its
 * tools take is denied (commands, files, the web, MCP), and a request that starts with "/" is not
 * taken for one of its commands. Tried with agy 1.6: asked to write a file, it could not. Google's
 * Antigravity terms permit this ("using the Antigravity CLI in headless mode", unmodified, through
 * its supported interfaces); what they forbid is its sign-in used outside agy, or agy turned into a
 * model proxy for another agent loop.
 */
export const AGY_SETTINGS = {
  // As Orca runs agy for a commit message with no tools (its source-control-antigravity-policy.ts):
  // strict tool permission, nothing outside the folder, none of the person's own allow or ask rules.
  toolPermission: 'strict',
  allowNonWorkspaceAccess: false,
  disableSlashCommands: true,
  permissions: {
    allow: [],
    ask: [],
    deny: ['command(*)', 'unsandboxed(*)', 'read_file(*)', 'write_file(*)', 'read_url(*)', 'execute_url(*)', 'download_url(*)', 'mcp(*)']
  }
}
/** The file in the run's own folder that holds `AGY_SETTINGS`. */
export const AGY_SETTINGS_FILE = 'agy-settings.json'

/**
 * What goes on a CLI's stdin. Antigravity's print mode takes its prompt from stdin only as
 * stream-json (`-p` wants it on the command line, which is too short for a prompt with context):
 * one message, then the end of stdin ends the run.
 */
export function cliInput(kind: CliKind, text: string): string {
  return kind === 'antigravity' ? `${JSON.stringify({ event: 'user', message: { content: text } })}\n` : text
}

/** Antigravity's answer: the `result` event of its stream-json output, with its `response` or `error`. */
export function agyResult(stdout: string): { response: string; error: string } | null {
  let last: { response: string; error: string } | null = null
  for (const line of stdout.split('\n')) {
    const text = line.trim()
    if (!text.startsWith('{')) continue
    try {
      const event = JSON.parse(text) as { event?: unknown; result?: { response?: unknown; error?: unknown } }
      if (event.event !== 'result' || !event.result || typeof event.result !== 'object') continue
      last = {
        response: typeof event.result.response === 'string' ? event.result.response : '',
        error: typeof event.result.error === 'string' ? event.result.error : ''
      }
    } catch {
      // a line that is not an event
    }
  }
  return last
}

/** The arguments for each CLI; `outFile` is a file in the run's own folder, where Codex writes its last message. */
export function cliArgs(kind: CliKind, model: string, outFile: string, customArgs: string, images: readonly string[] = []): string[] {
  const m = model && SAFE_TOKEN.test(model) ? model : ''
  switch (kind) {
    case 'claude-code':
      return [
        '-p',
        '--output-format', 'text',
        '--tools', '',
        '--no-session-persistence',
        '--setting-sources', '',
        '--system-prompt', INSTRUCTION,
        ...(m ? ['--model', m] : [])
      ]
    case 'codex':
      return [
        'exec',
        // Pictures attached to the prompt (checked image files on this machine). `-i` takes every
        // argument up to the next option, so they stand where one follows, never before the "-".
        ...images.flatMap((path) => ['-i', path]),
        '--skip-git-repo-check',
        '--ephemeral',
        '--sandbox', 'read-only',
        '--ignore-rules',
        '--color', 'never',
        '-o', outFile,
        ...(m ? ['-m', m] : []),
        '-'
      ]
    case 'gemini-cli':
      return ['-p', INSTRUCTION, ...(m ? ['-m', m] : [])]
    case 'antigravity':
      return [
        '--input-format', 'stream-json',
        '--output-format', 'stream-json',
        '--disable-slash-commands',
        '--settings', join(dirname(outFile), AGY_SETTINGS_FILE),
        ...(m ? ['--model', m] : [])
      ]
    case 'omp':
      // No tools (`--tools=` names none), no session saved, nothing of its own setup loaded.
      return [
        '-p',
        '--no-session',
        '--no-tools', '--tools=',
        '--no-skills', '--no-rules', '--no-context-files', '--no-extensions', '--no-lsp', '--no-title',
        ...(m ? ['--model', m] : [])
      ]
    case 'custom-cli':
      return customArgs.split(/\s+/).filter(Boolean).filter((token) => SAFE_TOKEN.test(token))
  }
}

/** cmd.exe quoting for fixed tokens; refuses anything cmd would interpret. */
function cmdQuote(arg: string): string {
  if (/["%^&|<>!\r\n]/.test(arg)) throw new LlmError(msg('error.unsafe_argument'), 'invalid_params')
  return arg === '' || /\s/.test(arg) ? `"${arg}"` : arg
}

/**
 * Stops a CLI and everything it started. On Windows a `.cmd` shim (npm installs codex and gemini
 * that way) runs node under cmd.exe, and killing cmd.exe leaves node running with our pipes open, so
 * the whole tree goes with `taskkill /T /F`. Elsewhere the CLI leads its own process group
 * (spawned detached), which is signalled as a whole. Safe to call after the process has exited.
 */
export function killTree(child: ChildProcess): void {
  const pid = child.pid
  if (pid === undefined || child.exitCode !== null || child.signalCode !== null) {
    child.kill()
    return
  }
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    killer.on('error', () => child.kill())
    return
  }
  try {
    process.kill(-pid, 'SIGTERM')
  } catch {
    child.kill()
  }
}

/** Spawn options shared by every CLI call: its own process group off Windows, so killTree reaches all of it. */
const GROUP = process.platform === 'win32' ? {} : { detached: true }

/** Runs a binary with fixed arguments (in `cwd`, with `input` on its stdin, when given) and returns stdout; null on any failure. For read-only queries. */
export function readCommand(binary: string, args: string[], timeoutMs = 20_000, cwd?: string, input?: string): Promise<string | null> {
  const isCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(binary)
  const stdin = input === undefined ? 'ignore' : 'pipe'
  return new Promise((resolve) => {
    let child
    try {
      child = isCmd
        ? spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${[cmdQuote(binary), ...args.map(cmdQuote)].join(' ')}"`], {
            windowsHide: true,
            windowsVerbatimArguments: true,
            stdio: [stdin, 'pipe', 'ignore'],
            cwd
          })
        : spawn(binary, args, { ...GROUP, windowsHide: true, stdio: [stdin, 'pipe', 'ignore'], cwd })
    } catch {
      resolve(null)
      return
    }
    let out = ''
    // On timeout: stop the whole tree and answer now, without waiting for the pipes to close.
    const timer = setTimeout(() => {
      killTree(child)
      resolve(null)
    }, timeoutMs)
    child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      if (out.length < 8_000_000) out += chunk
    })
    child.on('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve(code === 0 ? out : null)
    })
    // A program that ends without reading its stdin breaks the pipe: its exit says the rest.
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(input)
  })
}

/** What a CLI said on stderr after the prompt it was given, when it printed that there first: the prompt's words are no error. */
function afterPrompt(said: string, input: string): string {
  const end = input.trimEnd().slice(-200)
  const at = said.lastIndexOf(end)
  return (at < 0 ? said : said.slice(at + end.length)).trim()
}

/** A CLI that ended without an answer, from what it said last: a sign-in or a limit is told apart. */
function exitError(kind: CliKind, code: number | null, said: string): LlmError {
  const detail = said.trim().split('\n').slice(-3).join(' ').slice(0, 300)
  const auth = /log ?in|auth|sign in|credential|unauthori[sz]ed|401/i.test(detail)
  const exited: Message = detail
    ? msg('error.cli_exit_detail', { kind, code: String(code), detail: raw(detail) })
    : msg('error.cli_exit', { kind, code: String(code) })
  return new LlmError(auth ? msg('error.cli_sign_in', { text: exited }) : exited, /limit|quota|429|rate/i.test(detail) ? 'rate_limited' : 'action_failed')
}

export async function runCli(
  options: { kind: CliKind; command: string; model: string; customArgs: string; images?: readonly string[] },
  system: string,
  user: string,
  signal?: AbortSignal
): Promise<string> {
  const binary = resolveBinary(options.command || (options.kind === 'custom-cli' ? '' : CLI_BINARIES[options.kind]))
  if (!binary) {
    throw new LlmError(msg('error.cli_missing', { name: options.command || options.kind }), 'unavailable')
  }
  // A neutral working directory: no project rules, hooks or files of its own get loaded.
  const cwd = await mkdtemp(join(tmpdir(), 'enhance-prompt-'))
  const outFile = join(cwd, 'last-message.txt')
  const args = cliArgs(options.kind, options.model, outFile, options.customArgs, options.images ?? [])
  const input = `<instructions>\n${system}\n\n${NOT_THE_PROJECT}\n</instructions>\n\n${user}`
  const isCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(binary)
  const cancelled = () => new LlmError(msg('error.timeout'), 'timeout')
  try {
    if (options.kind === 'antigravity') await writeFile(join(cwd, AGY_SETTINGS_FILE), JSON.stringify(AGY_SETTINGS))
    const stdout = await new Promise<string>((resolve, reject) => {
      if (signal?.aborted) {
        reject(cancelled())
        return
      }
      const child = isCmd
        ? spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${[cmdQuote(binary), ...args.map(cmdQuote)].join(' ')}"`], {
            cwd,
            windowsHide: true,
            windowsVerbatimArguments: true,
            stdio: ['pipe', 'pipe', 'pipe']
          })
        : spawn(binary, args, { ...GROUP, cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
      let out = ''
      let err = ''
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        if (out.length < 2_000_000) out += chunk
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        // The end is kept: Codex prints the whole prompt here before it says what went wrong.
        err = (err + chunk).slice(-20_000)
      })
      // Cancel or timeout: stop the CLI and everything it started, and answer now (a grandchild
      // holding the pipes would otherwise delay 'close' until it finished on its own).
      const onAbort = () => {
        killTree(child)
        reject(cancelled())
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      child.on('error', (error) => {
        signal?.removeEventListener('abort', onAbort)
        reject(new LlmError(msg('error.cli_start', { binary, detail: error.message }), 'unavailable'))
      })
      child.on('close', (code) => {
        signal?.removeEventListener('abort', onAbort)
        if (signal?.aborted) {
          reject(cancelled())
        } else if (code === 0) {
          resolve(out)
        } else {
          // Antigravity prints its events on stdout: the error is the one its result names.
          const agy = options.kind === 'antigravity' ? (agyResult(out)?.error ?? '') : ''
          reject(exitError(options.kind, code, agy || afterPrompt(err, input) || out))
        }
      })
      child.stdin.on('error', () => undefined)
      child.stdin.end(cliInput(options.kind, input))
    })
    let text = stdout
    if (options.kind === 'codex') text = await readFile(outFile, 'utf8').catch(() => stdout)
    if (options.kind === 'antigravity') {
      const result = agyResult(stdout)
      if (result && !result.response.trim() && result.error) throw exitError(options.kind, 0, result.error)
      text = result?.response ?? ''
    }
    const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
    if (!clean) throw new LlmError(msg('error.cli_empty', { kind: options.kind }))
    return clean
  } finally {
    // After a cancel the killed CLI may still hold its working folder for a moment (Windows refuses
    // to delete it): keep retrying in the background instead of leaving an empty folder behind.
    const removal = rm(cwd, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => undefined)
    if (!signal?.aborted) await removal
  }
}
