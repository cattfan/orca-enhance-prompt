// The version the panel shows is the one Orca installs, and the panel Orca runs is the build of these sources.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { VERSION } from './version.ts'

test('src/version.ts matches orca-plugin.json', () => {
  const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')) as { version: string }
  assert.equal(VERSION, manifest.version)
})

test('the built panel shows this version', () => {
  // The header prints VERSION, and Orca runs the committed build (src/web-dist), not web/src: after
  // a version change the panel has to be built again.
  const built = readFileSync(new URL('./web-dist/assets/app.js', import.meta.url), 'utf8')
  const quoted = new RegExp(`[\`'"]${VERSION.replace(/\./g, '\\.')}[\`'"]`)
  assert.match(built, quoted, `src/web-dist was built from another version: run npm run web:build`)
})

test('the committed panel is the build of the committed sources: no file it bundled has changed since', () => {
  // Orca runs src/web-dist, not web/src: a change to the panel's sources, or to a src/ file or a
  // changelog the panel bundles, needs the panel built again and committed with it. The build lists
  // the files it read (web/vite.config.ts, sourceHashes) with the SHA-256 of their bytes.
  const listed = new URL('./web-dist/sources.json', import.meta.url)
  assert.ok(existsSync(listed), 'src/web-dist/sources.json is missing: run npm run web:build')
  const list = JSON.parse(readFileSync(listed, 'utf8')) as { algorithm: string; files: Record<string, string> }
  const paths = Object.keys(list.files)
  assert.equal(list.algorithm, 'sha256')
  // What the build read: the panel's own files, the src/ files it imports and the changelogs; nothing installed.
  for (const path of ['web/src/main.tsx', 'web/src/index.css', 'src/i18n-dict.ts', 'src/version.ts', 'CHANGELOG.md', 'docs/changelog/CHANGELOG.vi.md']) assert.ok(paths.includes(path), `the build did not list ${path}`)
  assert.deepEqual(paths.filter((path) => path.includes('node_modules') || path.startsWith('..') || path.startsWith('/')), [])
  const changed = paths.filter((path) => {
    const at = new URL(`../${path}`, import.meta.url)
    return !existsSync(at) || createHash('sha256').update(readFileSync(at)).digest('hex') !== list.files[path]
  })
  assert.deepEqual(changed, [], 'changed since src/web-dist was built: run npm run web:build and commit src/web-dist with them')
})
