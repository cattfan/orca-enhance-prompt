// The look: flat colours only, in the logo and in everything that draws pictures of the panel.
import { readdirSync, readFileSync } from 'node:fs'
import { assert, test } from 'orca/testing'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('no gradients in the logo or the picture scripts', () => {
  const scripts = readdirSync(new URL('../scripts/', import.meta.url)).filter((name) => name.endsWith('.mjs'))
  for (const path of ['assets/icon.svg', ...scripts.map((name) => `scripts/${name}`)]) {
    assert.ok(!/gradient/i.test(read(path)), `${path} has a gradient`)
  }
  // The logo is the flat, monochrome tile with the prompt and the spark.
  const icon = read('assets/icon.svg')
  assert.match(icon, /fill="#0A0A0A"/)
  assert.match(icon, /fill="#FFFFFF"/)
})

/** The web panel's source (web/src, every .ts, .tsx and .css) and src/panel/view.ts: path from the repository's root, and text. */
function panelSources(folder = 'web/src/'): [string, string][] {
  const out: [string, string][] = folder === 'web/src/' ? [['src/panel/view.ts', read('src/panel/view.ts')]] : []
  for (const entry of readdirSync(new URL(`../${folder}`, import.meta.url), { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...panelSources(`${folder}${entry.name}/`))
    else if (/\.(tsx?|css)$/.test(entry.name)) out.push([`${folder}${entry.name}`, read(`${folder}${entry.name}`)])
  }
  return out
}

const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|taupe|mauve|mist|olive|black|white'
/** A colour utility with a colour of Tailwind's palette: `text-red-500`, `bg-emerald-50/40`, `dark:border-white`. */
const PALETTE_CLASS = new RegExp(`(?<![\\w-])(?:text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|decoration|divide|placeholder|caret|accent|shadow|inset-shadow|inset-ring|drop-shadow)-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?(?![\\w-])`, 'g')
/** A colour of the palette by its variable (`var(--color-zinc-900)`, `bg-(--color-sky-500)`). */
const PALETTE_VARIABLE = new RegExp(`--color-(?:${PALETTE})-\\d{2,3}`, 'g')
/** A colour written as a value: hex, or a colour function. */
const RAW_COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/g
/** A gradient, in CSS or as a utility: `linear-gradient(`, `bg-linear-to-b`, `bg-gradient-to-r`, `mask-radial-…`. */
const GRADIENT = /(?:linear|radial|conic)-gradient\s*\(|(?<![\w-])(?:bg|mask)-(?:gradient|linear|radial|conic)[-[]/g

/** The three status colours (constitution VI, DESIGN.md): the only tokens whose value comes from Tailwind's palette. */
const STATUS_TOKENS = ['--success', '--success-foreground', '--warning', '--warning-foreground', '--info', '--info-foreground']
/** The fixed neutrals that do not follow Orca (DESIGN.md, Colors): they hold a grey of their own. */
const FIXED_NEUTRALS = ['--primary', '--primary-foreground', '--ring']

/**
 * Written as a colour of the palette or a value and left so, by file; DESIGN.md says why. Nothing
 * else of the panel names a colour: it uses a token.
 */
const ALLOWED_COLOURS: Record<string, string[]> = {
  // White text on a filled red or status surface: no token is white in both themes
  // (--primary-foreground and --background are white or nearly so in the light one only).
  'web/src/components/ui/button.tsx': ['text-white'],
  'web/src/components/reui/badge.tsx': ['text-white', 'text-white', 'text-white', 'text-white'],
  // The scrim behind a dialog darkens whatever theme lies under it.
  'web/src/components/ui/dialog.tsx': ['bg-black/50'],
  // Sample data of the preview, not in the built panel (import.meta.env.DEV): the pixels of a
  // sample picture, and the dashed line at the edge of the preview's sidebar.
  'web/src/main.tsx': ['#e7e5e4', '#a8a29e', '#d6d3d1'],
  'web/src/mock-orca.ts': ['#8884']
}

test('the panel draws no gradient and no colour but its tokens: Orca\'s, the fixed neutrals and the three status colours', () => {
  // The scan sees what it must.
  const crafted = 'a = "bg-card text-red-500 dark:border-white/10 hover:bg-emerald-50/40 bg-linear-to-b from-sky-400" + "#0a0a0a" + "oklch(1 0 0)"'
  assert.deepEqual(crafted.match(PALETTE_CLASS), ['text-red-500', 'border-white/10', 'bg-emerald-50/40', 'from-sky-400'])
  assert.deepEqual(crafted.match(GRADIENT), ['bg-linear-'])
  assert.deepEqual(crafted.match(RAW_COLOUR), ['#0a0a0a', 'oklch('])
  const files = panelSources()
  // The panel's own files and its kit of components: far fewer means the scan lost its folder.
  assert.ok(files.length > 20, `only ${files.length} files found`)
  const found: string[] = []
  for (const [path, text] of files) {
    for (const match of text.matchAll(GRADIENT)) found.push(`${path}: a gradient (${match[0]})`)
    if (path === 'web/src/index.css') {
      // The tokens: a colour is the value of a variable. A raw value is the fallback of an Orca
      // token or one of the fixed neutrals' greys; a colour of the palette is a status colour's.
      for (const line of text.split('\n')) {
        const declared = /^\s*(--[\w-]+)\s*:/.exec(line)?.[1]
        for (const match of line.matchAll(PALETTE_VARIABLE)) {
          if (!declared || !STATUS_TOKENS.includes(declared)) found.push(`${path}: ${(declared ?? line.trim())} takes ${match[0]} from the palette`)
        }
        for (const match of line.matchAll(RAW_COLOUR)) {
          const orcaFallback = new RegExp(`var\\(--orca-[\\w-]+,\\s*${match[0].replace('(', '\\(')}`).test(line)
          const grey = declared !== undefined && FIXED_NEUTRALS.includes(declared) && /:\s*oklch\([\d.]+ 0 0\);/.test(line)
          if (!orcaFallback && !grey) found.push(`${path}: ${(declared ?? line.trim())} is a colour of its own (${match[0]})`)
        }
      }
      continue
    }
    const named = [...text.matchAll(PALETTE_CLASS), ...text.matchAll(PALETTE_VARIABLE), ...text.matchAll(RAW_COLOUR)].map((match) => match[0])
    const allowed = [...(ALLOWED_COLOURS[path] ?? [])]
    for (const name of named) {
      const at = allowed.indexOf(name)
      if (at >= 0) allowed.splice(at, 1)
      else found.push(`${path}: ${name}`)
    }
    // What is allowed is still there: an entry nothing needs any more goes.
    for (const name of allowed) found.push(`${path}: ${name} is allowed but no longer used`)
  }
  assert.deepEqual(found, [], 'a gradient, a colour of the palette or a colour of its own: use a token (DESIGN.md, Colors)')
})
