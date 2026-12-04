// scripts/shot-web.mjs must leave nothing in the temp folder: every call made a browser profile
// there, and none was removed. The script starts a real browser as soon as it is loaded, so this
// runs a copy of its text in which the browser is `node` with a stand-in that does what matters
// here: it writes into the profile it is given, then takes the "picture" or fails.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

/** The two lines of the script the copy replaces: where it finds the browser, and where it starts it. */
const FIND = 'const browser = browsers.find((path) => existsSync(path))'
const START = 'execFileSync(browser, [\n'
const STAND_IN = [
  "import { writeFileSync } from 'node:fs'",
  "import { join } from 'node:path'",
  'const value = (name) => process.argv.find((arg) => arg.startsWith(name))?.slice(name.length)',
  "const profile = value('--user-data-dir=')",
  'if (!profile) process.exit(4)',
  "writeFileSync(join(profile, 'Local State'), 'what a browser leaves in its profile')",
  'if (process.env.STAND_IN_FAILS) process.exit(3)',
  "writeFileSync(value('--screenshot='), 'picture')"
].join('\n')

test('a shot leaves no browser profile in the temp folder, whether the browser takes the picture or fails', () => {
  const script = readFileSync(new URL('./shot-web.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.ok(script.includes(FIND) && script.includes(START), 'scripts/shot-web.mjs no longer has the two lines this test replaces')
  const work = mkdtempSync(join(tmpdir(), 'shot-web-test-'))
  try {
    const temp = join(work, 'temp')
    mkdirSync(temp)
    const standIn = join(work, 'browser.mjs')
    writeFileSync(standIn, STAND_IN)
    const copy = join(work, 'shot-web.mjs')
    writeFileSync(copy, script.replace(FIND, 'const browser = process.execPath').replace(START, `${START}${JSON.stringify(standIn)},\n`))
    const shoot = (out, fails) =>
      spawnSync(process.execPath, [copy, out, '400', '700', 'mock=1'], {
        encoding: 'utf8',
        env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp, ...(fails ? { STAND_IN_FAILS: '1' } : {}) }
      })
    const picture = join(work, 'out.png')
    const taken = shoot(picture, false)
    assert.equal(taken.status, 0, taken.stderr)
    assert.ok(existsSync(picture), 'the picture was taken')
    assert.deepEqual(readdirSync(temp), [], 'the profile of a shot that worked')
    // A browser that fails still fails the script, and its profile goes as well.
    const failed = shoot(join(work, 'none.png'), true)
    assert.notEqual(failed.status, 0)
    assert.deepEqual(readdirSync(temp), [], 'the profile of a shot that failed')
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
})
