// The release rules: odometer versions, only release files committed, the chore(release) commit
// and the GitHub release notes.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { commitSubject, latestTag, nextVersions, releaseNotes, unexpectedChanges, versionProblem } from './release-lib.mjs'

test('versions count like an odometer and must follow the last tag', () => {
  assert.deepEqual(nextVersions('2.0.1'), { patch: '2.0.2', minor: '2.1.0', major: '3.0.0' })
  assert.deepEqual(nextVersions('1.8.9'), { patch: '1.9.0', minor: '1.9.0', major: '2.0.0' })
  assert.deepEqual(nextVersions('1.9.9'), { patch: '2.0.0', minor: '2.0.0', major: '2.0.0' })
  assert.deepEqual(nextVersions('13.9.9'), { patch: '14.0.0', minor: '14.0.0', major: '14.0.0' })
  assert.equal(versionProblem('2.0.1', '2.0.2'), null)
  assert.equal(versionProblem('2.0.1', '2.1.0'), null)
  assert.equal(versionProblem(null, '1.0.0'), null)
  assert.match(versionProblem('2.0.1', '2.0.4'), /does not follow 2\.0\.1: use 2\.0\.2/)
  assert.match(versionProblem('2.0.1', '2.0.1'), /does not follow/)
  assert.match(versionProblem('2.0.1', '1.9.9'), /does not follow/)
  assert.match(versionProblem('1.9.9', '1.10.0'), /single-digit/)
  assert.equal(latestTag(['v1.9.0', 'v2.0.1', 'v2.0.0', 'v10.0.0-beta', 'junk', '']), '2.0.1')
  assert.equal(latestTag([]), null)
})

test('a release commits only the version, the four changelogs and the panel it builds', () => {
  const edited = ' M orca-plugin.json\n M src/version.ts\n M CHANGELOG.md\n M docs/changelog/CHANGELOG.vi.md\n M docs/changelog/CHANGELOG.zh-CN.md\n M docs/changelog/CHANGELOG.zh-TW.md\n'
  assert.deepEqual(unexpectedChanges(edited), [])
  // The release builds the panel itself, so a panel already rebuilt is no obstacle.
  assert.deepEqual(unexpectedChanges(`${edited} M src/web-dist/assets/app.js\n?? src/web-dist/assets/new-chunk.js\n`), [])
  // Anything else would ride along unreviewed: a scratch test, a source change, a rename.
  assert.deepEqual(unexpectedChanges(' M orca-plugin.json\n?? src/zz-perf.test.ts\n M src/worker.ts\nR  a.ts -> b.ts\n'), ['src/zz-perf.test.ts', 'src/worker.ts', 'b.ts'])
})

test('the release commit is chore(release) in Conventional Commits form', () => {
  assert.equal(commitSubject('v2.8.1'), 'chore(release): v2.8.1')
  assert.match(commitSubject('v13.9.9'), /^chore\(release\): v\d+\.\d+\.\d+$/)
})

test('the GitHub release notes are the changelog section and a link to the full diff', () => {
  const section = '\n### Fixed\n\n- The panel opens faster.\n'
  assert.equal(
    releaseNotes(section, 'v2.8.1', 'v2.8.0'),
    '### Fixed\n\n- The panel opens faster.\n\n**Full changelog**: https://github.com/cattfan/orca-enhance-prompt/compare/v2.8.0...v2.8.1\n'
  )
  // The first release has nothing to compare with.
  assert.equal(releaseNotes(section, 'v1.0.0', null), '### Fixed\n\n- The panel opens faster.\n')
})

/**
 * What scripts/release.mjs must have asked before its first command that builds, commits, tags,
 * pushes or publishes, read from its text (the script cannot be run in a test: it releases). Null
 * when every refusal stands there, else the one that is missing.
 */
function missingRefusal(script) {
  const firstWrite = script.search(/\brun\('(?:npm|npx|orca|git|gh)'/)
  if (firstWrite < 0) return 'no build, commit or push found'
  const before = script.slice(0, firstWrite)
  if (!/if \(branch !== 'main'\) fail\(/.test(before)) return 'another branch than main does not stop it'
  // The whole status and untrimmed: a trimmed one loses the first line's status letters, and with them a path.
  const asked = /const (\w+) = unexpectedChanges\(raw\('git', \['status', '--porcelain', '--untracked-files=all'\]\)\)/.exec(before)
  if (!asked) return 'unexpectedChanges is not given the whole, untrimmed git status'
  if (!new RegExp(`if \\(${asked[1]}\\.length > 0\\) fail\\(`).test(before)) return 'a changed or untracked file does not stop it'
  if (!/const problem = versionProblem\(latest, version\)\s+if \(problem\) fail\(problem\)/.test(before)) return 'a version out of turn does not stop it'
  if (!/if \(out\('git', \['tag', '--list', tag\]\)\) fail\(/.test(before)) return 'an existing tag does not stop it'
  if (!/if \(manifest\.version !== version\) fail\(/.test(before)) return 'another version in orca-plugin.json does not stop it'
  if (!/if \(shown !== version\) fail\(/.test(before)) return 'another version in src/version.ts does not stop it'
  if (!/if \(!section\) fail\(/.test(before)) return 'a changelog without the section does not stop it'
  return null
}

test('the release script asks every refusal before it builds, commits or pushes: the branch, files that are not the release\'s, the version, the tag, the files that name it', () => {
  const script = readFileSync(new URL('./release.mjs', import.meta.url), 'utf8')
  assert.equal(missingRefusal(script), null)
  // The slips this stands against, each made on a copy of the text.
  const slip = (from, to) => {
    assert.ok(script.includes(from), `release.mjs no longer has: ${from}`)
    return missingRefusal(script.replace(from, to))
  }
  const asked = "unexpectedChanges(raw('git', ['status', '--porcelain', '--untracked-files=all']))"
  assert.equal(slip(`const stray = ${asked}`, 'const stray = []'), 'unexpectedChanges is not given the whole, untrimmed git status')
  assert.equal(slip(asked, asked.replace('raw(', 'out(')), 'unexpectedChanges is not given the whole, untrimmed git status')
  assert.equal(slip(asked, asked.replace(", '--untracked-files=all'", '')), 'unexpectedChanges is not given the whole, untrimmed git status')
  assert.equal(slip('if (stray.length > 0) fail(', 'if (stray.length > 0) console.warn('), 'a changed or untracked file does not stop it')
  assert.equal(slip("if (branch !== 'main') fail(", "if (branch !== 'main') console.warn("), 'another branch than main does not stop it')
  assert.equal(slip('if (problem) fail(problem)', ''), 'a version out of turn does not stop it')
  assert.equal(slip("if (out('git', ['tag', '--list', tag])) fail(", "if (false) fail("), 'an existing tag does not stop it')
  // A refusal that comes after the build or the commit is too late.
  const moved = script.replace(`const stray = ${asked}`, '').replace("run('git', ['add'", `const stray = ${asked}\nrun('git', ['add'`)
  assert.equal(missingRefusal(moved), 'unexpectedChanges is not given the whole, untrimmed git status')
})

/** The scratch tests among the paths git tracks: AGENTS.md names them `src/zz-*` and says they are never committed. */
const scratchTests = (tracked) => tracked.filter((path) => /^src\/(?:.*\/)?zz-[^/]*$/.test(path))

test('git tracks no scratch test: the release reads git status, so one that was committed is no longer seen and ships as a test of the product', (t) => {
  assert.deepEqual(scratchTests(['src/worker.ts', 'src/zz-perf.test.ts', 'src/context/zz-walk.test.ts', 'src/puzzle.ts', 'docs/zz-notes.md']), ['src/zz-perf.test.ts', 'src/context/zz-walk.test.ts'])
  let tracked
  try {
    tracked = execFileSync('git', ['ls-files', '--', 'src', 'scripts/release-lib.test.mjs'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean)
  } catch {
    tracked = []
  }
  // An exported tree (git archive), a copy inside another repository or a machine without git:
  // this file itself is not tracked there, and there is nothing to look at.
  if (!tracked.includes('scripts/release-lib.test.mjs')) {
    t.skip('not the work tree git tracks')
    return
  }
  assert.deepEqual(scratchTests(tracked), [])
})
