// Masking of values that look like keys, tokens or passwords, before text goes to a model.
// Two strengths: `redactSecrets` for what was printed (terminal output, command lines), which may
// cut too much, and `redactCode` for source code (a diff, a file's lines), which must not: it
// masks only what is certainly the value of a secret. A file's text goes through `redactFile`,
// which takes both for a file that is not program code. None can catch everything, and the panel
// says so.

/** `sk-...`, `pk-...`, `rk-...`: API keys of several providers. In code these letters also start ordinary names. */
const DASHED_KEY = /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g
/** Values in a format only a credential has, whatever stands around them. */
const SECRET_PATTERNS: RegExp[] = [
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  // Not `\b` at the end: a key may end in "-", after which no word boundary follows.
  /\bAIza[0-9A-Za-z_-]{35}(?![\w-])/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\b(?:xox[abprs]|xapp)-[A-Za-z0-9-]{10,}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  // Hugging Face, xAI, Groq, SendGrid, a Stripe webhook secret, DigitalOcean, a Telegram bot, a Slack webhook address.
  /\bhf_[A-Za-z0-9]{30,}\b/g,
  /\bxai-[A-Za-z0-9]{32,}/g,
  /\bgsk_[A-Za-z0-9]{32,}/g,
  /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/g,
  /\bwhsec_[A-Za-z0-9+/=]{24,}/g,
  /\bdo[por]_v1_[a-f0-9]{64}\b/g,
  /\b\d{8,10}:AA[A-Za-z0-9_-]{33}(?![\w-])/g,
  /\bhooks\.slack\.com\/services\/[A-Za-z0-9_/-]{20,}/g
]
/** A private key block; one that a cut left without its END line goes to the end of the text. */
const KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g
/** The END line of a key, and a line of key text, each also as a diff shows it (` `, `+` or `-` first). */
const KEY_END = /^[ \t]*[+-]?[ \t]*-----END [A-Z ]*PRIVATE KEY-----/
const KEY_LINE = /^[ \t]*[+-]?[ \t]*[A-Za-z0-9+/=]+\s*$/
/**
 * A name that says it holds a secret: `password`, `apiToken`, `CLIENT_SECRET`, `private_key`,
 * `accessKey`. "key" alone is too common a word in code, so it counts only after one of the
 * words that make it a credential.
 */
const SECRET_WORD = '(?:(?:api|private|access|auth|encryption|signing)[_-]?key|token|secret|passw(?:or)?d|credential)'
// A name has a longest length: a long run of letters is then not walked again from each of its places.
const SECRET_NAME = `[A-Za-z0-9_]{0,80}${SECRET_WORD}[A-Za-z0-9_]{0,80}`
/** `API_KEY=...`, `"token": "..."`, `password: ...`: the name stays, the value goes. */
const SECRET_ASSIGNMENT = new RegExp(`\\b(${SECRET_NAME})(["']?\\s*[:=]\\s*["']?)([^\\s"',;]{6,})`, 'gi')
// The shapes below are for what was printed only (`redactSecrets`): going by them would cut source code.
/** The same with the value in quotes: it goes to its closing quote, whatever stands inside (`password="a,b;c d"`). */
const SECRET_QUOTED = new RegExp(`\\b(${SECRET_NAME})(["']?\\s*[:=]\\s*)(?:"([^"\\n]{6,})"|'([^'\\n]{6,})')`, 'gi')
/** A flag whose name says it holds a secret, and its value after a blank: `--password value`, `--api-key "a b"`. */
const SECRET_FLAG = new RegExp(`(^|\\s)(--?[A-Za-z0-9_-]{0,80}${SECRET_WORD}[A-Za-z0-9_-]{0,80}[ \\t]+)(?!-)("[^"\\n]{6,}"|'[^'\\n]{6,}'|\\S{6,})`, 'gi')
/** `curl -u name:password`, `--user name:password`: what follows the colon. */
const USER_FLAG = /((?:^|\s)(?:-u|--user|--proxy-user)[ =]+["']?[^\s:"']+:)([^\s"']+)/g
/** `Authorization: Bearer <value>`, `authorization: Basic <value>`, and `Bearer <value>` wherever it stands. */
const AUTH_HEADER = /\b(authorization["']?[ \t]*[:=][ \t]*["']?(?:[A-Za-z]+[ \t]+)?)([^\s"',;]{6,})/gi
const BEARER = /\b(Bearer[ \t]+)([A-Za-z0-9._~+/=-]{16,})/g
/** An address with a sign-in part, under whatever name (`postgres://app:password@host`): the password. */
const URL_PASSWORD = /\b([a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/]*:)([^\s@/]+)(?=@)/gi
/**
 * The same in source code, where a text may be put together around it: the password ends at a quote.
 * An `@` may be part of it (`app:p@ss@host`): it goes to the last one.
 */
const CODE_URL_PASSWORD = /\b([a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/"'`]*:)([^\s/"'`]+)(?=@)/gi
/** A parameter of an address: `jdbc:postgresql://db/shop?user=app&password=…`, `jdbc:sqlserver://db;password=…`. */
const CODE_URL_PARAMETER = /(:\/\/[^\s"'`]{0,500}?[?&;](?:password|pwd)=)([^\s"'`&;]+)/gi
/** A text in quotes that begins with `name=`, up to its closing quote or the end of the line: maybe a row of such pairs. */
const CODE_PAIRS = /(?<=(["'`]))[A-Za-z][\w .-]{0,40}=(?:(?!\1)[^\\\n]|\\.)*/g
/** The password in such a row: of pairs joined by `;` (ADO.NET, ODBC, Azure), and by blanks (libpq). Either may have quotes of its own. */
const PAIR_PASSWORD = /((?:^|;)\s*(?:password|pwd|accountkey|sharedaccesskey)\s*=\s*)(\\?["'](?:[^"'\\]|\\(?!["']))+\\?["']|[^;]+)/gi
const WORD_PASSWORD = /((?:^|\s)(?:password|pwd)=)('[^']+'|[$#]?\{[^{}]*\}\S*|\S+)/gi
/**
 * What stands where a value is put in later: `${PASSWORD}`, `{password}`, `#{password}`, `$password`,
 * `$DB_PASSWORD_2`, `$config[password]`, `$this->password`, `\(password)`, `<password>`, `%s`, `%[1]s`,
 * `%(password)s`, `%PASSWORD%`, and `?` and `$1` of SQL. It may stand in quotes or in a call
 * (`crypt($1,`), and what SQL goes on with (a cast, a comma, a bracket) may follow it. A quote alone
 * is where the text ends and the program adds the value. Digits elsewhere in a `$name` make it a
 * password (`$ecret123`).
 */
const PLACEHOLDER =
  /^(?:\w+\()*\\?["']?(?:[$#]?\{.*\}|\$(?:[A-Za-z_]+(?:_\d+)?|[A-Z][A-Z\d]*(?:_[A-Z\d]+)+|\d+|\w+(?:\[[^\]]*\]|->\w+)+)|\\\(.+\)|<.*>|%(?:\(\w+\)|\[\d+\])?[a-z]|%\w+%|\?)\\?["']?(?:::\w+)?[),]*$|^\\?["']$/
/** A parameter SQL calls by its name, `:password` or `@password`. A password can look like that, so it counts only in a row that is SQL or gives another name such a value. */
const NAMED_PARAMETER = /^(?:\w+\()*[@:][A-Za-z_]+\d*(?:::\w+)?[),]*$/
const SQL_ROW = /\b(?:set|where)\s|=\s*[@:]\w.*=\s*[@:]\w/i
/** After `http://localhost:`, a port and a query, not a password: an `@` further on is the query's (`3000?email=me@…`). */
const PORT_AND_QUERY = /^https?:\/\/[^:]*:(?:\d{1,5}|\$?\{[^{}]*\})\?[\w.%[\]-]+=/i
/** The key of an Azure storage connection string. */
const ACCOUNT_KEY = /\b(AccountKey[ \t]*=[ \t]*)([^\s"',;]{6,})/gi
/**
 * What may stand between such a name and its value in source code: `=`, `:`, `:=` (Go), `=>` (PHP,
 * Ruby), a type in between (`apiKey: string = "..."`), and the end of a subscript before it
 * (`config['SECRET_KEY'] = "..."`). Also the comma of a call or a pair that gives the value to the
 * quoted name (`define('DB_PASSWORD', '...')`, `getenv("API_KEY", "...")`), and a fallback
 * (`process.env.API_KEY ?? "..."`, `|| '...'`, `os.environ.get("API_KEY") or "..."`).
 */
const GIVEN = `(?:["']?\\]?\\s*(?::\\s*[A-Za-z_][\\w.<>\\[\\]|? ]{0,40}?\\s*=|:=|=>|[:=])|["']\\s*,|["']?[\\])]{0,2}\\s*(?:\\?\\?|\\|\\||\\bor\\b))\\s*`
/** The same name given a quoted literal: `apiKey: "..."`, `"client_secret": '...'`. */
const SECRET_LITERAL = new RegExp(`\\b(${SECRET_NAME}${GIVEN})(["'\`])([^"'\`\\s]{12,})\\2`, 'gi')

/** `[redacted]`, and as many line breaks as the value had: the lines after it keep their numbers. */
const masked = (match: string) => `[redacted]${'\n'.repeat(match.split('\n').length - 1)}`

/**
 * The rest of a private key whose first line is not in the text: a terminal is read from where its
 * last lines begin, a diff hunk from where the change does. The lines of key text that stand right
 * above an END line go, and that line with them; the line breaks stay. Line by line, not by one
 * pattern: a long file of one-word lines must not be walked again from each of its lines.
 */
function maskKeyTails(text: string): string {
  if (!text.includes('PRIVATE KEY-----')) return text
  const lines = text.split('\n')
  for (let end = 1; end < lines.length; end++) {
    if (!KEY_END.test(lines[end])) continue
    let first = end
    while (first > 0 && KEY_LINE.test(lines[first - 1])) first--
    if (first === end) continue
    lines.fill('', first, end + 1)
    lines[first] = '[redacted]'
  }
  return lines.join('\n')
}

function maskFormats(text: string): string {
  // Key blocks first, whole ones before the ends of cut ones: the other patterns must not change
  // a line of key text into one that no longer reads as such.
  let out = maskKeyTails(text.replace(KEY_BLOCK, masked))
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, masked)
  return out
}

/** Masks values that look like keys, tokens or passwords. */
export function redactSecrets(text: string): string {
  // A count of tokens is not a token: `max_tokens: 200000`, `input_tokens=1234567`, `--max-tokens 4096`
  // and `{"max_tokens": 200000}` (the value takes the closing brace with it) stay as they are.
  const count = (name: string, value: string) => /tokens\s*$/i.test(name) && /^\d+[\]})]*$/.test(value)
  return maskFormats(text.replace(DASHED_KEY, '[redacted]'))
    .replace(URL_PASSWORD, '$1[redacted]')
    .replace(BEARER, '$1[redacted]')
    .replace(AUTH_HEADER, '$1[redacted]')
    .replace(ACCOUNT_KEY, '$1[redacted]')
    // `-u 1000:1000` is a user and a group, not a sign-in.
    .replace(USER_FLAG, (match, lead: string, value: string) => (/^\d+$/.test(value) ? match : `${lead}[redacted]`))
    .replace(SECRET_FLAG, (match, start: string, flag: string, value: string) => (count(flag, value) ? match : `${start}${flag}[redacted]`))
    .replace(SECRET_QUOTED, (match, name: string, sep: string, double?: string, single?: string) => {
      const quote = double === undefined ? "'" : '"'
      return count(name, double ?? single ?? '') ? match : `${name}${sep}${quote}[redacted]${quote}`
    })
    .replace(SECRET_ASSIGNMENT, (match, name: string, sep: string, value: string) => (count(name, value) ? match : `${name}${sep}[redacted]`))
}

/**
 * Whether a dashed key at `offset` goes on from a longer name (`my-sk-…`, `--rk-colors-…`). A
 * hyphen that begins a line (a diff's removed line) or follows ":" (a shell default,
 * `${KEY:-sk-…}`) belongs to no name.
 */
function continuesName(text: string, offset: number): boolean {
  const before = text[offset - 1] ?? ''
  if (before !== '-') return /\w/.test(before)
  const earlier = text[offset - 2] ?? '\n'
  return earlier !== '\n' && earlier !== ':'
}

/** The passwords of connection strings in source code, where only the password goes: the address, the names and a placeholder stay. */
function maskConnections(text: string): string {
  const mask = (match: string, lead: string, value: string) => (PLACEHOLDER.test(value) ? match : `${lead}[redacted]`)
  return text
    .replace(CODE_URL_PASSWORD, (match, lead: string, value: string) => (PORT_AND_QUERY.test(match) ? match : mask(match, lead, value)))
    .replace(CODE_URL_PARAMETER, mask)
    .replace(CODE_PAIRS, (row) => {
      const pairs = row.includes(';') ? PAIR_PASSWORD : / \w+=/.test(row) ? WORD_PASSWORD : null
      if (!pairs) return row
      const sql = SQL_ROW.test(row)
      return row.replace(pairs, (match, lead: string, value: string) => (sql && NAMED_PARAMETER.test(value) ? match : mask(match, lead, value)))
    })
}

/** An address with a scheme and no sign-in part (`https://auth.example.com/oauth2/token`): an endpoint, not a secret. */
const PLAIN_URL = /^[a-z][a-z0-9+.-]*:\/\/[^@]*$/i

/**
 * The same for source code, where going by the name alone would cut code (`const token =
 * getToken()`, `password: string`, `tokenUrl = '/oauth/token'`). Masked here:
 * - a value in one of the credential formats; of `sk-…`, `pk-…` and `rk-…` only one that holds a
 *   digit and does not go on from a longer name, since CSS classes and file names start that way
 *   too (`sk-circleBounceDelay`, `--rk-colors-accentColor`); the "-" of a removed diff line and
 *   the ":-" of a shell default are not a name;
 * - the password of a connection string (`maskConnections`), unless it is a placeholder;
 * - a quoted literal of 12 characters or more, with both letters and digits, given to a name that
 *   says it holds a secret, unless it is a plain address.
 * Everything else stays, and a masked value keeps its line breaks, so the lines still read as the
 * code they are and keep their numbers.
 */
export function redactCode(text: string): string {
  const keys = text.replace(DASHED_KEY, (match, offset: number) => (/\d/.test(match) && !continuesName(text, offset) ? '[redacted]' : match))
  return maskConnections(maskFormats(keys)).replace(SECRET_LITERAL, (match, lead: string, quote: string, value: string) =>
    /[A-Za-z]/.test(value) && /\d/.test(value) && !PLAIN_URL.test(value) ? `${lead}${quote}[redacted]${quote}` : match
  )
}

/** Configuration in `key: value` or `key=value` lines, and shell scripts, by the file's ending. */
const CONFIG_ENDING = /\.(?:ya?ml|properties|ini|conf|cfg|cnf|toml|env|sh|bash|zsh|ksh|fish|ps1|bat|cmd)$/i
/**
 * The same by the whole name: a Dockerfile (`Dockerfile.prod`, `api.Dockerfile`), a tool's `rc`
 * file (`.npmrc`, `.yarnrc`; an attached one has lost its dot), and an env file under a name
 * `isSensitive` lets through (`env.example`). `env.ts` is program code.
 */
const CONFIG_NAME =
  /^(?:(?:[\w.-]+\.)?(?:dockerfile|containerfile)(?:\.[\w.-]+)?|\.[\w-]+rc|(?:npm|yarn|net|pypi|curl|wget)rc|\.?env(?:[._-](?:example|sample|template|dist|defaults?|local|dev|development|prod|production|stage|staging|test|ci|docker))*)$/i

/** Whether a file is configuration, a shell script or a Dockerfile rather than program code, by its name. */
export function isConfigFile(path: string): boolean {
  const name = path.split(/[/\\]/).pop() ?? path
  return CONFIG_ENDING.test(name) || CONFIG_NAME.test(name)
}

/**
 * A file's text, masked for a model: as source code, and for a file that is not program code as
 * what was printed is, too. Such a file holds its credentials without quotes
 * (`POSTGRES_PASSWORD: …`, `export API_TOKEN=…`), which `redactCode` leaves alone; there the name
 * decides, and a harmless value under a name that only sounds secret goes as well. Line breaks
 * stay, so the lines keep their numbers. Mask before cutting, as with the two it is made of.
 */
export function redactFile(path: string, text: string): string {
  const code = redactCode(text)
  return isConfigFile(path) ? redactSecrets(code) : code
}
