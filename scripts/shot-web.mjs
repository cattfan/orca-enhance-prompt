// Screenshots of the web panel's dev server (cd web && npm run dev) with headless Edge or Chrome:
// node scripts/shot-web.mjs [out.png] [width] [height] [query]. Used to check a layout change.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const [out = '.orca/web.png', width = '400', height = '700', query = 'lang=vi'] = process.argv.slice(2)
const browsers = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome'
]
const browser = browsers.find((path) => existsSync(path))
if (!browser) throw new Error('No Edge or Chrome found')
// A browser profile of its own for this one shot, removed when the browser is gone: left in the
// temp folder, each is 26 MB or more.
const target = resolve(out)
const wait = Number(process.env.SHOT_WAIT_MS) || 5000
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const size = () => (existsSync(target) ? statSync(target).size : -1)
// An older picture of the same name must not pass for this shot.
rmSync(target, { force: true })
const profile = mkdtempSync(join(tmpdir(), 'shot-web-'))
try {
  // One that hangs is stopped two minutes after the page's own wait (a shot takes seconds).
  execFileSync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--user-data-dir=${profile}`,
    `--virtual-time-budget=${wait}`,
    `--window-size=${width},${height}`,
    `--screenshot=${target}`,
    `http://localhost:5174/?${query}`
  ], { stdio: 'ignore', timeout: 120_000 + wait })
  // On Windows the program that was started can return while the browser is still drawing (seen
  // with Edge): the picture, written whole, is the sign that the shot is done.
  for (let until = Date.now() + 30_000 + wait, last = -2; Date.now() < until; ) {
    const now = size()
    if (now > 0 && now === last) break
    last = now
    pause(200)
  }
  if (size() <= 0) throw new Error(`shot-web: no picture was written to ${target}`)
} finally {
  // The browser lets go of its profile a moment after the picture; until then the folder cannot be
  // removed, or comes back. It counts as gone once it has stayed away for three looks.
  for (let tries = 0, gone = 0; tries < 60 && gone < 3; tries += 1) {
    try {
      rmSync(profile, { recursive: true, force: true })
    } catch {
      // still held: looked at again below
    }
    gone = existsSync(profile) ? 0 : gone + 1
    pause(250)
  }
  // A folder that still cannot be removed is said, and does not hide whether the shot was taken.
  if (existsSync(profile)) console.error(`shot-web: could not remove ${profile}`)
}
console.log(target)
