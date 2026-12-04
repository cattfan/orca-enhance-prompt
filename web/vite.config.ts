// The web panel: React + Tailwind + shadcn/ReUI components, built into ../src/web-dist, which Orca
// shows as the Enhance Prompt panel. `npm run dev` here shows it in a browser with sample data.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { orcaBridge } from './orca-bridge.ts'
import { defineConfig, type Plugin } from 'vite'

/**
 * Writes src/web-dist/sources.json: the SHA-256 of the bytes of every file of this repository the
 * bundle was built from (web/src, the src/ files the panel imports, the changelogs it bundles;
 * nothing from node_modules), by path from the repository's root. src/version.test.ts hashes them
 * again and names each file changed since, so a committed panel older than its sources fails a test.
 */
function sourceHashes(): Plugin {
  const root = path.resolve(import.meta.dirname, '..')
  return {
    name: 'enhance-prompt:source-hashes',
    apply: 'build',
    generateBundle() {
      const files: Record<string, string> = {}
      for (const id of this.getModuleIds()) {
        const file = id.split('?')[0]
        if (file.startsWith('\0') || !path.isAbsolute(file) || !existsSync(file)) continue
        const relative = path.relative(root, file).split(path.sep).join('/')
        if (relative.startsWith('../') || path.isAbsolute(relative) || relative.split('/').includes('node_modules')) continue
        files[relative] = createHash('sha256').update(readFileSync(file)).digest('hex')
      }
      const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)))
      this.emitFile({ type: 'asset', fileName: 'sources.json', source: `${JSON.stringify({ algorithm: 'sha256', files: sorted }, null, 1)}\n` })
    }
  }
}

export default defineConfig({
  // Orca serves the panel from the plugin folder: every asset path must be relative.
  base: './',
  plugins: [react(), tailwindcss(), orcaBridge(), sourceHashes()],
  // 'orca' is the panel-runtime module the panel's state uses; in the frame it is orca-runtime.ts.
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src'), orca: path.resolve(import.meta.dirname, 'src/orca-runtime.ts') } },
  server: { port: 5174, fs: { allow: ['..'] } },
  build: {
    outDir: '../src/web-dist',
    emptyOutDir: true,
    // Minified for a fast load; the listing policy allows bundled output when the source is in the
    // repository (web/src). The other sections load on first use (see main.tsx).
    minify: true,
    chunkSizeWarningLimit: 700,
    // One script and one stylesheet: the frame loads nothing from the network.
    rollupOptions: { output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } }
  }
})
