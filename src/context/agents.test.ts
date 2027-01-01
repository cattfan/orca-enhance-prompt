// The other agents' sessions: secrets are masked, the newest output is kept, the target is left out.
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import type { OrcaWorkerApi } from 'orca/worker'
import { agentsSummary, otherAgents, readSession, redactSecrets, SESSION_CHARS } from './agents.ts'
import { gatherContext } from './index.ts'
import { redactCode, redactFile } from './secrets.ts'
import { namesWorkspace } from '../workspaces.ts'

// Fake credentials, built at run time so they never sit in the source as one string.
const AWS_ID = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('')

test('keys, tokens and passwords are masked; ordinary text stays', () => {
  const text = [
    'export OPENAI_API_KEY=sk-abcdefghijklmnopqrstuvwxyz123456',
    'token: ghp_abcdefghijklmnopqrstuvwxyz0123',
    '"password": "hunter2-very-secret"',
    `${AWS_ID} in the log`,
    'running pnpm test, 12 passed'
  ].join('\n')
  const out = redactSecrets(text)
  for (const secret of ['sk-abcdef', 'ghp_abcdef', 'hunter2', AWS_ID]) assert.ok(!out.includes(secret), out)
  assert.match(out, /OPENAI_API_KEY=\[redacted\]/)
  assert.match(out, /running pnpm test, 12 passed/)
})

test('what was printed is masked in the shapes commands and logs give a secret; counts, ports and plain addresses stay', () => {
  // Crafted values, put together here so that none of them sits in the source as one string.
  const plain = ['Sup3rS3cret', 'Pw12abc'].join('')
  const more = ['Zx9Yw8', 'Vu7Ts6'].join('')
  const hex = (length: number) => 'a1b2c3d4e5f60718293a4b5c6d7e8f90'.repeat(4).slice(0, length)
  const j = (...parts: string[]) => parts.join('')
  const formats = [
    j('hf', '_', hex(34)),
    j('xa', 'i-', hex(48)),
    j('gs', 'k_', hex(48)),
    j('S', 'G.', hex(22), '.', hex(43)),
    j('whs', 'ec_', hex(32)),
    j('AS', 'IA', 'ABCDEFGHIJKLMNOP'),
    j('xa', 'pp-', '1-A0123456789-1234567890123-', hex(32)),
    j('https://hooks.sl', 'ack.com/services/', 'T00000000/B00000000/', hex(24)),
    j('do', 'p_v1_', hex(64)),
    j('1234567890', ':A', 'A', hex(33))
  ]
  const lines: [string, string][] = [
    // A quoted value goes to its closing quote, whatever stands inside it.
    [`password="Tr0ub4dor,${plain}"`, plain],
    [`DB_PASSWORD='p4ssw0rd;${plain} and ${more}'`, more],
    // A flag and its value, a sign-in on a command line, a header, an address, a connection string.
    [`mysql -u root --password ${plain} shop`, plain],
    [`deploy --api-key "${plain} ${more}" --region eu`, more],
    [`curl -u admin:${plain} https://api.example.com/v1/orders`, plain],
    [`> Authorization: Bearer ${plain}${more}`, plain],
    [`authorization: Basic ${plain}${more}==`, plain],
    [`sent {"headers":{"x-auth":"Bearer ${plain}${more}"}}`, plain],
    [`DATABASE_URL=postgres://app:${plain}@db.internal:5432/shop`, plain],
    [`origin  https://x-access-token:${plain}@github.com/acme/shop.git (fetch)`, plain],
    [`DefaultEndpointsProtocol=https;AccountName=shop;AccountKey=${plain}${more}==;EndpointSuffix=core.windows.net`, plain],
    // Formats only a credential has, alone in a log line.
    ...formats.map((value): [string, string] => [`saw ${value} in the log`, value.slice(-20)])
  ]
  for (const [line, secret] of lines) assert.ok(!redactSecrets(line).includes(secret), `not masked: ${redactSecrets(line)}`)
  // Those formats are known in source code too.
  for (const value of formats) assert.ok(!redactCode(`const value = "${value}"`).includes(value.slice(-20)), value.slice(0, 8))
  // What stands around the value stays.
  assert.equal(redactSecrets(`password="Tr0ub4dor,${plain}" ok`), 'password="[redacted]" ok')
  assert.equal(redactSecrets(`mysql -u root --password ${plain} shop`), 'mysql -u root --password [redacted] shop')
  assert.equal(redactSecrets(`curl -u admin:${plain} https://api.example.com/v1/orders`), 'curl -u admin:[redacted] https://api.example.com/v1/orders')
  assert.equal(redactSecrets(`DATABASE_URL=postgres://app:${plain}@db.internal:5432/shop`), 'DATABASE_URL=postgres://app:[redacted]@db.internal:5432/shop')
  assert.equal(redactSecrets(`> Authorization: Bearer ${plain}${more}`), '> Authorization: Bearer [redacted]')
  // Lines that only look like one of these stay as they are.
  const kept = [
    'npx tool --max-tokens 4096 --verbose',
    '{"max_tokens": "200000"}',
    'docker run -u 1000:1000 node:22 npm test',
    'GET http://localhost:3000/img/logo@2x.png 200',
    'git clone ssh://git@github.com:22/acme/shop.git',
    'Bearer tokens go in the Authorization header',
    '  --verbose   print more',
    'running pnpm test, 12 passed'
  ]
  for (const line of kept) assert.equal(redactSecrets(line), line)
})

test('a file that is not program code is masked as what was printed is, as well: a value without quotes goes; in program code it stays', () => {
  // Fake values, put together here so that none of them sits in the source as one string.
  const plain = ['plain', 'value', 'pw', '2026'].join('-')
  const stripe = ['sk', 'live', 'abcdefghijklmnop5678'].join('_')
  const lines = ['DB_PASSWORD=' + plain, 'api_token: ' + plain, 'key = "' + stripe + '"', 'const password = readPassword()'].join('\n')
  const configuration = [
    'docker-compose.yml', 'config/app.yaml', 'application.properties', 'config.ini', 'nginx.conf', 'setup.cfg', 'my.cnf', 'settings.toml',
    'env.example', '.env.sample', 'config/env.production', 'staging.env',
    'scripts/deploy.sh', 'run.bash', 'setup.ps1', 'build.cmd',
    'Dockerfile', 'docker/api.Dockerfile', 'Dockerfile.prod', 'Containerfile',
    '.npmrc', 'npmrc', '.yarnrc', 'C:\\attached\\deploy.sh'
  ]
  const code = ['src/client.ts', 'src/env.ts', 'main.py', 'Main.java', 'server.go', 'README.md', 'schema.sql', 'styles.css', 'package.json', 'src', 'notes']
  assert.deepEqual(configuration.filter((name) => redactFile(name, lines).includes(plain)), [], 'a value without quotes is left in')
  for (const name of configuration) assert.ok(redactFile(name, lines).startsWith('DB_PASSWORD=[redacted]\napi_token: [redacted]\n'), name)
  // Program code is masked as before, where a value is certainly a secret: the rest reads as the code it is.
  for (const name of code) assert.equal(redactFile(name, lines), redactCode(lines), name)
  assert.ok(redactCode(lines).includes(plain) && redactCode(lines).endsWith('const password = readPassword()'))
  // A value in a credential format goes in every kind of file.
  for (const name of [...configuration, ...code]) assert.ok(!redactFile(name, lines).includes(stripe), name)
})

test('in source code only what is certainly a secret is masked: the code keeps reading as code', () => {
  // Fake values, put together here so that none of them sits in the source as one string.
  const stripe = ['sk', 'live', 'abcdefghijklmnop1234'].join('_')
  const google = ['AIza', 'SyA1234567890abcdefghijklmnopqrstuv'].join('')
  const literal = ['hunter2', 'very', 'secret', '99'].join('-')
  const code = [
    'const token = getToken()',
    'type Login = { password: string; apiKey?: string }',
    "const tokenUrl = '/oauth/token'",
    'if (password.length < 12) throw new Error("password too short")',
    'max_tokens: 200000,',
    `const stripeKey = "${stripe}"`,
    `const maps = { key: '${google}' }`,
    `  client_secret: '${literal}',`,
    `+DB_PASSWORD="${literal}"`
  ].join('\n')
  const out = redactCode(code)
  for (const secret of [stripe, google, literal]) assert.ok(!out.includes(secret), out)
  // Every line that held no secret is exactly as it was.
  assert.deepEqual(out.split('\n').slice(0, 5), code.split('\n').slice(0, 5))
  // Where a value went, the name and the quotes stay: it still parses as the code it was.
  assert.match(out, /client_secret: '\[redacted\]',/)
  assert.match(out, /\+DB_PASSWORD="\[redacted\]"/)
  // What was printed is masked more broadly, by the name alone.
  assert.match(redactSecrets('const token = getToken()'), /token = \[redacted\]/)
  // The newer key formats are known in both.
  for (const secret of [stripe, google]) assert.ok(!redactSecrets(`saw ${secret} in the log`).includes(secret))
})

test('a secret is masked in the shapes source code gives it; names and addresses that only look like one stay', () => {
  const value = ['a1b2c3d4', 'e5f6g7h8'].join('')
  const google = `${['AIza', 'SyA1234567890abcdefghijklmnopqrstu'].join('')}-`
  const openai = ['sk', 'proj', 'Ab12Cd34Ef56Gh78Ij90'].join('-')
  const masked = [
    `const encryptionKey = "${value}"`,
    `private_key: "${value}"`,
    `accessKey = '${value}'`,
    `apiToken := "${value}"`,
    `'password' => '${value}',`,
    `app.config['SECRET_KEY'] = '${value}'`,
    `const apiKey: string = "${value}"`,
    `db_password: str = "${value}"`,
    `maps("${google}")`,
    `client = new Client("${openai}")`
  ]
  for (const line of masked) {
    const out = redactCode(line)
    assert.ok(!out.includes(value) && !out.includes(google) && !out.includes(openai), `not masked: ${line}`)
    assert.match(out, /\[redacted\]/)
  }
  // Ordinary code that starts like a key, or gives an address to such a name, is not touched.
  const kept = [
    'animation: sk-circleBounceDelay 1.2s infinite ease-in-out;',
    '  --rk-colors-accentColorForeground: #fff;',
    "import Card from './sk-skeleton-placeholder-card'",
    '.btn--pk-button-variant-2xl-rounded { color: red }',
    'const tokenUrl = "https://oauth2.googleapis.com/token"',
    'const keyboardLayout = "qwerty12345678"',
    'const monkey = "banana1234567890"'
  ]
  for (const line of kept) assert.equal(redactCode(line), line)
  // An address that carries a sign-in is a secret all the same.
  assert.ok(!redactCode(`const dbPasswordUrl = "postgres://admin:${value}@db.internal/app"`).includes(value))
  // A masked block keeps its line breaks, so the lines after it keep their numbers.
  const pem = ['-----BEGIN RSA PRIVATE KEY-----', 'MIIEow', 'IBAAKC', '-----END RSA PRIVATE KEY-----'].join('\n')
  const file = `line 1\n${pem}\nline 6`
  assert.equal(redactCode(file).split('\n').length, file.split('\n').length)
  assert.equal(redactCode(file).split('\n')[5], 'line 6')
})

test('in source code and JSON the password of a connection string is masked, and only the password; a placeholder stays', () => {
  const value = ['S3cret', 'Pass99'].join('')
  const masked = [
    // An address with a sign-in part, in code, in JSON, in a comment.
    `export const url = process.env.DB ?? 'postgres://app:${value}@db.internal:5432/shop'`,
    `  "DATABASE_URL": "postgres://app:${value}@db:5432/shop",`,
    `const cache = new Redis("redis://:${value}@cache:6379")`,
    `// mongodb+srv://app:${value}@cluster0.mongodb.net/shop`,
    `+const url = \`amqp://\${user}:${value}@\${host}\``,
    // An @ in the password: what stands before the last one is all of it.
    `const url = 'mysql://app:p@${value}@db/shop'`,
    // A row of pairs: ADO.NET, ODBC and Azure, then libpq.
    `    "Default": "Server=db;Database=shop;User Id=app;Password=${value};Encrypt=true"`,
    `var text = "Password=${value};Server=db";`,
    `<add name="Default" connectionString="Data Source=db;Uid=app;Pwd=${value}" />`,
    `  "Default": "Server=db;Password=\\"${value};x\\";Encrypt=true"`,
    `"DefaultEndpointsProtocol=https;AccountName=shop;AccountKey=${value}/+==;EndpointSuffix=core.windows.net"`,
    `db, err := sql.Open("postgres", "host=db port=5432 user=app password=${value} dbname=shop sslmode=disable")`,
    // A parameter of an address: JDBC.
    `String url = "jdbc:postgresql://db/shop?user=app&password=${value}&ssl=true";`,
    `String url = "jdbc:sqlserver://db:1433;databaseName=shop;user=app;password=${value};";`
  ]
  for (const line of masked) {
    const out = redactCode(line)
    assert.ok(!out.includes(value), `not masked: ${line}`)
    assert.equal(out.split('[redacted]').length, 2, out)
    // What stands on both sides of the password is as it was.
    const [before, behind] = out.split('[redacted]')
    assert.ok(line.startsWith(before) && line.endsWith(behind) && before.length + behind.length > line.length - value.length - 8, out)
  }
  const kept = [
    'const url = `postgres://${user}:${password}@${host}:${port}/${name}`',
    'const url = `postgres://app:${encodeURIComponent(process.env.DB_PASSWORD)}@db/shop`',
    'url = f"postgres://{user}:{password}@{host}/{name}"',
    'url = "postgres://%s:%s@%s/%s" % (user, password, host, name)',
    'url = "postgres://%(user)s:%(password)s@db/shop"',
    '$url = "mysql://$user:$password@$host/shop";',
    'url = "postgres://app:#{password}@db/shop"',
    '// postgres://<user>:<password>@<host>/<name>',
    'const url = "postgres://app:"+password+"@db/shop"',
    "const url = 'postgres://' + user + ':' + password + '@' + host",
    'const origin = "http://localhost:3000"; send("me@example.com")',
    "import { x } from 'https://deno.land/std@0.200.0/http/mod.ts'",
    'git clone ssh://git@github.com:22/acme/shop.git',
    'var text = "Server=db;User Id=app;Password=" + password + ";";',
    'var text = $"Server=db;User Id=app;Password={password};Encrypt=true";',
    '"Default": "Server=db;User Id=app;Password=${DB_PASSWORD};"',
    'dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s", host, user, password, name)',
    'String url = "jdbc:postgresql://db/shop?user=" + user + "&password=" + password;',
    'body: "password=" + encodeURIComponent(password), type: "password=text"',
    'this.user=user;this.password=readPassword();',
    'var a="b";password=readPassword();user="c";',
    // The parameters of SQL, whatever stands behind them, and a function around one.
    'await db.query("UPDATE users SET password=$1 WHERE id=$2", [hash, id])',
    'db.Exec("UPDATE users SET name=$1, password=$2, seen=now() WHERE id=$3", name, hash, id)',
    'cur.execute("UPDATE users SET password=? WHERE id=?", (hash, id))',
    'c.prepareStatement("UPDATE users SET seen=1 WHERE (email=? AND password=?)")',
    'cmd.CommandText = "UPDATE Users SET Name=@name, Password=@password WHERE Id=@id";',
    '$q = "SELECT id FROM users WHERE email=:email AND password=:password";',
    'users.where("email=:email AND password=:password")',
    'db.query("UPDATE users SET password=crypt($1, gen_salt(\'bf\')) WHERE id=$2")',
    'cur.execute("UPDATE users SET password=%s, seen=now() WHERE id=%s", (hash, id))',
    '$q = "UPDATE users SET password=\'$hash\' WHERE id=\'$id\'";',
    'sql = "UPDATE users SET id=1, password=\'" + hash + "\'"',
    'const q = `UPDATE users SET password=${hash}, name=${name} WHERE id=${id}`',
    'const text = `host=${host} password=${user.password || config.password} port=5432`',
    // A value put in by its place, by Swift, by PHP, and a name with a number in it.
    'url := fmt.Sprintf("postgres://%[1]s:%[2]s@%[3]s/shop", user, password, host)',
    'let url = "postgres://app:\\(password)@db/shop"',
    '$dsn = "host=$host;password=$config[password]";',
    '$dsn = "host=$host dbname=shop password=$this->password";',
    'psql postgres://app:$DB_PASSWORD_2@db/shop',
    // A port, and an @ further on.
    'fetch("http://localhost:3000?email=me@example.com")'
  ]
  for (const line of kept) assert.equal(redactCode(line), line)
  // A password that only begins like one of these is a password.
  for (const secret of ['$ecret123', '@dm1n2026', ':hunter2', '?what4', '%Summer26', '$1x9Kq', '3000?x@y', '\\(x7Kq', 'SHA1(abc)']) {
    assert.ok(!redactCode(`"host=db user=app password=${secret} dbname=shop"`).includes(secret), secret)
    assert.ok(!redactCode(`"Server=db;User Id=app;Password=${secret};"`).includes(secret), secret)
    assert.ok(!redactCode(`"postgres://app:${secret}@db/shop"`).includes(secret), secret)
  }
  // So is a text given to the column, and one that looks like a parameter where there is no SQL.
  assert.equal(redactCode(`"UPDATE users SET password='${value}' WHERE id=1"`), '"UPDATE users SET password=[redacted] WHERE id=1"')
  assert.equal(redactCode('"Server=db;User Id=app;Password=@Summer;"'), '"Server=db;User Id=app;Password=[redacted];"')
  // One long line with nothing to find is read once, not again from each of its quotes.
  const started = Date.now()
  redactCode('"a=b;c",http://x/?a&'.repeat(10_000))
  assert.ok(Date.now() - started < 1500, `took ${Date.now() - started} ms`)
})

test('in source code a secret given to its name by a call or as a fallback is masked; an ordinary second argument stays', () => {
  const value = ['Sup3rS3cret', 'Pw12abc'].join('')
  const masked = [
    `define('DB_PASSWORD', '${value}');`,
    `os.environ.setdefault("API_TOKEN", "${value}")`,
    `setenv("CLIENT_SECRET", "${value}", 1);`,
    `password = os.getenv("DB_PASSWORD", "${value}")`,
    `  ("api_token", "${value}"),`,
    `const apiKey = process.env.API_KEY ?? "${value}"`,
    `const jwtSecret = process.env.JWT_SECRET || '${value}'`,
    `const apiKey = process.env['API_KEY'] || '${value}'`,
    `api_key = os.environ.get("API_KEY") or "${value}"`
  ]
  for (const line of masked) {
    // Only the value goes: the line still reads as the code it was.
    assert.equal(redactCode(line), line.replace(value, '[redacted]'))
  }
  const kept = [
    "const token = getToken() || 'anonymous'",
    "label: t('error.password', 'The password is too short'),",
    "const tokenUrl = process.env.TOKEN_URL ?? 'https://oauth2.googleapis.com/token'",
    "headers.set('Authorization', scheme)",
    "addField('password', 'new-password')",
    "if (kind === 'token' || kind === 'secret') return"
  ]
  for (const line of kept) assert.equal(redactCode(line), line)
})

test('in source code a key after a hyphen is masked where the hyphen belongs to no name: a removed diff line, a shell default', () => {
  const openai = ['sk', 'proj', 'Ab12Cd34Ef56Gh78Ij90Kl12'].join('-')
  const anthropic = ['sk', 'ant', 'api03', 'Ab12Cd34Ef56Gh78Ij90Kl12Mn34'].join('-')
  // The person takes a pasted key out of a file and gives a script a default.
  const diff = ['@@ -1,2 +1,2 @@', ' # the key the deploy script reads', `-${openai}`, '+export KEY="${OPENAI_API_KEY:-' + anthropic + '}"'].join('\n')
  const out = redactCode(diff)
  assert.ok(!out.includes(openai) && !out.includes(anthropic), out)
  assert.deepEqual(out.split('\n').slice(2), ['-[redacted]', '+export KEY="${OPENAI_API_KEY:-[redacted]}"'])
  // The first line of a text is the start of a line too.
  assert.equal(redactCode(`-${openai}`), '-[redacted]')
  // A name that goes on from a hyphen stays, on a removed line as anywhere else.
  const kept = [
    '---rk-colors-accentColorForeground2: #fff;',
    '-  --rk-colors-accentColorForeground2: #fff;',
    "-import Card from './my-sk-skeleton-placeholder-card2'",
    '-.btn--pk-button-variant-2xl-rounded { color: red }',
    'grid-area: main-sk-skeleton-placeholder-2;'
  ]
  for (const line of kept) assert.equal(redactCode(line), line)
})

test('a long text is masked before it is cut: a key at the cut is not shown in part', async () => {
  const { maskedStart } = await import('./git.ts')
  const token = ['npm', 'abcdefghijklmnopqrstuvwxyz0123456789'].join('_')
  const jwt = ['eyJ' + 'a'.repeat(200), 'b'.repeat(200), 'c'.repeat(200)].join('.')
  // An early value that masks to much less, so that the text after it moves up by hundreds of
  // characters; then a key. Wherever the key lies, also across a place where the text is cut,
  // no part of it is shown.
  const head = `+const session = "${jwt}"\n`
  const filler = '+const value = compute(input, options)\n'
  for (let at = head.length + 40; at < 3400; at += 23) {
    let text = head
    while (text.length < at) text += filler
    text = `${text.slice(0, at)}\n+publish("${token}")\n${filler.repeat(120)}`
    const out = maskedStart(text, 1000)
    assert.ok(out.length <= 1000)
    for (let length = 8; length <= token.length; length++) assert.ok(!out.includes(token.slice(0, length)), `key at ${at}: its first ${length} characters are shown`)
    assert.ok(!out.includes(jwt.slice(0, 40)))
  }
  // A pasted private key masks to almost nothing, so the text from far behind it moves up into
  // view: the line the first cut leaves unfinished is left out, not shown as it is.
  const pem = ['-----BEGIN RSA PRIVATE KEY-----', ...Array.from({ length: 40 }, () => 'M'.repeat(64)), '-----END RSA PRIVATE KEY-----'].join('\n')
  for (let at = 2940; at < 3010; at += 7) {
    let text = `+const pem = \`${pem}\`\n`
    while (text.length < at) text += filler
    text = `${text.slice(0, at)}\n+publish("${token}")\n${filler.repeat(120)}`
    const out = maskedStart(text, 1000)
    for (let length = 8; length <= token.length; length++) assert.ok(!out.includes(token.slice(0, length)), `key at ${at}, behind a masked block: its first ${length} characters are shown`)
    assert.ok(!out.includes('MMMMMMMM'))
  }
  // A short text is masked whole, and one very long line is cut at a blank, never inside a word.
  assert.equal(maskedStart(`+publish("${token}")`, 1000), '+publish("[redacted]")')
  const oneLine = `${'x '.repeat(600)}${token.slice(0, 20)}${'y'.repeat(3000)}`
  assert.ok(!maskedStart(oneLine, 1000).includes(token.slice(0, 8)))
})

test('a private key is masked also when the text begins inside it: a terminal read that starts below its first line, a session cut to its last lines, a diff hunk', async () => {
  // Crafted, not a real key; put together here so that it does not sit in the source as one string.
  const start = ['MIIEvQIBADANBgkq', 'hkiG9w0BAQEFAASC'].join('')
  const body = Array.from({ length: 26 }, (_, index) => `${start}BKcwggSjAgEAAoIBAQC7VJTUt9Us8c+/${String(index).padStart(2, '0')}`)
  const last = ['q1w2e3r4', 't5y6u7i8=='].join('')
  const printed = ['$ cat deploy_key', '-----BEGIN PRIVATE KEY-----', ...body, last, '-----END PRIVATE KEY-----', '$ npm test', 'FAIL src/a.test.ts']
  const shown = (text: string) => text.split('\n').filter((line) => line.includes(start) || line.includes(last) || line.includes('PRIVATE KEY'))
  for (const mask of [redactSecrets, redactCode]) {
    assert.deepEqual(shown(mask(printed.join('\n'))), [])
    // The last 20 lines, as a terminal read of 20 lines hands them over: the key's first lines are not there.
    const tail = mask(printed.slice(-20).join('\n'))
    assert.deepEqual(shown(tail), [])
    // Like every masked value it keeps its line breaks, and what stands around it stays.
    assert.equal(tail.split('\n').length, 20)
    assert.ok(tail.endsWith('\n$ npm test\nFAIL src/a.test.ts'), tail)
    // A diff hunk that begins inside a removed and an added key.
    const hunk = [' const pem = `', ...body.slice(20).map((line) => `-${line}`), '------END PRIVATE KEY-----', ...body.slice(22).map((line) => `+${line}`), '+-----END PRIVATE KEY-----', ' `'].join('\n')
    assert.deepEqual(shown(mask(hunk)), [])
  }
  // Lines that only look like key text, with no END line under them, stay as they are.
  const plain = ['sha512', 'aGVsbG8gd29ybGQ=', 'const end = "-----END PRIVATE KEY-----"', 'done'].join('\n')
  assert.equal(redactCode(plain), plain)

  // Through the reads themselves. Orca may hand over more lines than asked (an older version): a
  // session is masked before it is cut to its last lines.
  const host = mockHost({
    results: {
      'workspace.readContext': { branch: 'main', displayName: 'demo', terminals: [{ id: 't1', title: 'Claude' }] },
      'workspace.list': { workspaces: [], truncated: false },
      'agents.list': { agents: [] },
      'terminal.read': (params: { maxLines: number }) => ({ lines: params.maxLines === 20 ? printed.slice(-20) : printed, truncated: true })
    }
  })
  let captured: OrcaWorkerApi | null = null
  const worker = await mountWorker({ default: (api: OrcaWorkerApi) => void (captured = api) }, { host })
  const orca = captured as unknown as OrcaWorkerApi
  const gathered = await gatherContext(orca, { level: 'max', prompt: 'make the tests pass', terminalId: 't1', terminalLines: 20, exclude: new Set<string>(), extraFiles: [], excludePatterns: '' })
  const terminal = gathered.items.find((entry) => entry.id === 'terminal')?.content ?? ''
  assert.match(terminal, /FAIL src\/a\.test\.ts$/)
  assert.deepEqual(shown(terminal), [])
  const session = await readSession(orca, 't2', undefined, 12)
  assert.match(session, /FAIL src\/a\.test\.ts$/)
  assert.deepEqual(shown(session), [])
  await worker.deactivate()
})

test('a Max run reads the other agents of the project it was started in, also when another project is in focus by the time it asks', async () => {
  // Two projects Orca calls "main" on "main"; workspace.list names them one way, the run's hint is that id.
  const listed = [
    { id: 'identity:wt2:ssh:1111', kind: 'worktree', name: 'main', project: 'Shop', path: '/work/shop', branch: 'main', hostId: 'ssh:box' },
    { id: 'identity:wt2:ssh:2222', kind: 'worktree', name: 'main', project: 'Reup', path: '/work/reup', branch: 'main', hostId: 'ssh:box' }
  ]
  const contexts = {
    shop: { branch: 'main', displayName: 'main', terminals: [{ id: 'shop_target', title: 'Claude' }, { id: 'shop_other', title: 'Codex' }] },
    reup: { branch: 'main', displayName: 'main', terminals: [{ id: 'reup_agent', title: 'Codex' }] }
  }
  const agentsOf = {
    shop: [
      { terminalId: 'shop_target', title: 'Claude', agent: 'claude', state: 'waiting', stateStartedAt: 0 },
      { terminalId: 'shop_other', title: 'Shop tests', agent: 'codex', state: 'working', stateStartedAt: 0 }
    ],
    reup: [{ terminalId: 'reup_agent', title: 'Reup migration', agent: 'codex', state: 'working', stateStartedAt: 0 }]
  }
  /** How this Orca treats `workspaceId` in agents.list: host API 1.10 answers for it, an older one may not look at it or refuse it. */
  const run = async (orcaIs: 'takes the id' | 'ignores the id' | 'refuses the id', switches: boolean) => {
    let focus: 'shop' | 'reup' = 'shop'
    const host = mockHost({
      results: {
        'workspace.readContext': () => contexts[focus],
        'workspace.list': { workspaces: listed, truncated: false },
        'agents.list': (params?: { workspaceId?: string }) => {
          if (params?.workspaceId && orcaIs === 'refuses the id') throw new Error('invalid params')
          if (!params?.workspaceId || orcaIs === 'ignores the id') return { agents: agentsOf[focus] }
          return { agents: namesWorkspace(params.workspaceId, listed[0]) ? agentsOf.shop : namesWorkspace(params.workspaceId, listed[1]) ? agentsOf.reup : [] }
        },
        'terminal.read': (params: { terminalId: string }) => {
          // While the run reads its own terminal (in real use: while a model picks files) the person opens the other project.
          if (params.terminalId === 'shop_target' && switches) focus = 'reup'
          return { lines: [`output of ${params.terminalId}`], truncated: false }
        }
      }
    })
    let captured: OrcaWorkerApi | null = null
    const worker = await mountWorker({ default: (api: OrcaWorkerApi) => void (captured = api) }, { host })
    const gathered = await gatherContext(captured as unknown as OrcaWorkerApi, {
      level: 'max',
      prompt: 'fix the index page',
      terminalId: 'shop_target',
      terminalLines: 20,
      exclude: new Set<string>(),
      extraFiles: [],
      excludePatterns: '',
      allowOtherAgents: true,
      workspaceId: 'identity:wt2:ssh:1111'
    })
    await worker.deactivate()
    return {
      sessions: gathered.items.filter((entry) => entry.kind === 'session').map((entry) => entry.id),
      read: host.callsOf('terminal.read').map((params) => (params as { terminalId: string }).terminalId)
    }
  }
  for (const orcaIs of ['takes the id', 'ignores the id', 'refuses the id'] as const) {
    // The person stays in the project: its other agent is read, as before.
    assert.deepEqual((await run(orcaIs, false)).sessions, ['session:shop_other'], orcaIs)
    // The person looks at the other project meanwhile: none of its agents is listed, none of its terminals read.
    const switched = await run(orcaIs, true)
    assert.ok(!switched.read.includes('reup_agent'), `${orcaIs}: ${switched.read.join(', ')}`)
    // An Orca that takes the id still answers for the run's own project; the others answer for the focus, which is dropped.
    assert.deepEqual(switched.sessions, orcaIs === 'takes the id' ? ['session:shop_other'] : [], orcaIs)
  }
})

test('other agents: busiest first, without the target or agents with no terminal; a long session keeps its end', async () => {
  const host = mockHost({
    results: {
      'agents.list': {
        agents: [
          { terminalId: 'done', title: 'Old', agent: 'codex', state: 'done', stateStartedAt: 1 },
          { terminalId: 'target', title: 'Me', agent: 'claude', state: 'working', stateStartedAt: 2 },
          { terminalId: 'busy', title: 'Busy', agent: 'claude', state: 'working', stateStartedAt: 3 },
          { terminalId: null, title: 'None', agent: null, state: 'working', stateStartedAt: 4 }
        ]
      },
      'terminal.read': { lines: Array.from({ length: 80 }, (_, index) => `line ${index} ${'x'.repeat(60)}`), truncated: true }
    }
  })
  let captured: OrcaWorkerApi | null = null
  const worker = await mountWorker({ default: (api: OrcaWorkerApi) => void (captured = api) }, { host })
  const orca = captured as unknown as OrcaWorkerApi
  const agents = await otherAgents(orca, 'target')
  assert.deepEqual(agents.map((entry) => entry.terminalId), ['busy', 'done'])
  assert.match(agentsSummary(agents, 63_000), /claude · Busy · working for 1 min/)
  const session = await readSession(orca, 'busy')
  assert.ok(session.length <= SESSION_CHARS + 2)
  assert.match(session, /line 79/)
  await worker.deactivate()
})
