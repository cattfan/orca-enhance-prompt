// What's new and the changelog, from CHANGELOG.md and its translations (bundled as text, loaded when
// the dialog opens).
// The version in the header opens it; after an update it opens once by itself.
import { useEffect, useState, type ReactNode } from 'react'
import { currentLanguage, t, type UiLanguage } from '../../src/i18n.ts'
import { openIssues, openLink } from '../../src/panel/actions.ts'
import { VERSION } from '../../src/version.ts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MoreBelow, Segmented, useMoreBelow } from './common'

type Release = { version: string; date: string; body: string }

/** The releases in CHANGELOG.md, newest first: "## [X.Y.Z] - date" and what follows. */
export function parseChangelog(text: string): Release[] {
  const out: Release[] = []
  for (const part of text.split(/^## /m).slice(1)) {
    const match = /^\[([^\]]+)\](?:\s*-\s*(\S+))?\s*\n([\s\S]*)$/.exec(part)
    if (!match) continue
    // Drop the link list at the end of the file.
    const body = match[3].replace(/^\[[^\]]+\]:.*$/gm, '').trim()
    out.push({ version: match[1], date: match[2] ?? '', body })
  }
  return out
}

/** `code`, **bold** and [links](https://…) inside a line; a link opens in the browser. */
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g).map((piece, index) => {
    if (piece.startsWith('`')) {
      return (
        <code key={index} className="bg-muted rounded px-1 font-mono text-[12px]">
          {piece.slice(1, -1)}
        </code>
      )
    }
    if (piece.startsWith('**')) return <strong key={index}>{piece.slice(2, -2)}</strong>
    const link = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(piece)
    if (link) {
      return (
        <a
          key={index}
          href={link[2]}
          className="text-primary underline underline-offset-2"
          onClick={(event) => {
            event.preventDefault()
            void openLink(link[2])
          }}
        >
          {link[1]}
        </a>
      )
    }
    return piece
  })
}

/** The small Markdown a changelog section uses: ### headings, - bullets, paragraphs. */
function ReleaseBody({ body }: { body: string }) {
  const blocks: ReactNode[] = []
  let bullets: string[] = []
  const flush = () => {
    if (bullets.length === 0) return
    blocks.push(
      <ul key={`ul${blocks.length}`} className="ml-4 list-disc space-y-1">
        {bullets.map((item, index) => (
          <li key={index}>{inline(item)}</li>
        ))}
      </ul>
    )
    bullets = []
  }
  for (const line of body.split('\n')) {
    if (/^\s*- /.test(line)) bullets.push(line.replace(/^\s*- /, ''))
    else if (/^\s{2,}\S/.test(line) && bullets.length > 0) bullets[bullets.length - 1] += ` ${line.trim()}`
    else {
      flush()
      if (line.startsWith('### ')) blocks.push(<h4 key={`h${blocks.length}`} className="text-muted-foreground mt-2 text-xs font-semibold tracking-wide uppercase">{line.slice(4)}</h4>)
      else if (line.trim()) blocks.push(<p key={`p${blocks.length}`}>{inline(line)}</p>)
    }
  }
  flush()
  return <div className="flex flex-col gap-1.5 text-sm leading-relaxed">{blocks}</div>
}

const SEEN_KEY = 'enhance-prompt:seen-version'

const CHANGELOG_TRANSLATIONS: Partial<Record<UiLanguage, () => Promise<{ default: string }>>> = {
  vi: () => import('../../docs/changelog/CHANGELOG.vi.md?raw'),
  zh: () => import('../../docs/changelog/CHANGELOG.zh-CN.md?raw'),
  'zh-TW': () => import('../../docs/changelog/CHANGELOG.zh-TW.md?raw')
}

/**
 * The changelog in the panel's language (docs/changelog/CHANGELOG.<lang>.md), each release falling
 * back to the English one when its translation is missing. Loaded only when the dialog opens.
 */
async function loadChangelog(lang: UiLanguage): Promise<Release[]> {
  const english = parseChangelog((await import('../../CHANGELOG.md?raw')).default)
  // A language without a translated changelog (Spanish) reads the English one, not another language's.
  const load = CHANGELOG_TRANSLATIONS[lang]
  if (!load) return english
  const translated = new Map(parseChangelog((await load()).default).map((release) => [release.version, release]))
  return english.map((release) => translated.get(release.version) ?? release)
}

/**
 * `?version=0` on the dev server leaves the version out of the header: the listing's and the
 * README's pictures are drawn that way, since a number in them is out of date with the next
 * release. Never in the built panel.
 */
const versionHidden = import.meta.env.DEV && new URLSearchParams(location.search).get('version') === '0'

export function WhatsNew() {
  const lang = currentLanguage()
  const [loaded, setLoaded] = useState<{ lang: string; releases: Release[] } | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (open && loaded?.lang !== lang) void loadChangelog(lang).then((list) => setLoaded({ lang, releases: list }))
  }, [open, lang, loaded?.lang])
  const releases = loaded?.releases ?? []
  const [view, setView] = useState('new')
  const cut = useMoreBelow(view, loaded)
  // After an update (not on the first install), show what changed once.
  useEffect(() => {
    const seen = localStorage.getItem(SEEN_KEY)
    if (seen && seen !== VERSION) setOpen(true)
    localStorage.setItem(SEEN_KEY, VERSION)
  }, [])
  const latest = releases.find((release) => release.version === VERSION) ?? releases[0]
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {versionHidden ? null : (
        <button type="button" onClick={() => setOpen(true)} title={t("What's new")} className="text-muted-foreground hover:text-foreground text-xs">
          {`v${VERSION}`}
        </button>
      )}
      <DialogContent className="flex max-h-[85vh] max-w-[calc(100vw-24px)] flex-col gap-3 p-4">
        <DialogHeader>
          <DialogTitle>{view === 'new' ? t("What's new in {version}", { version: latest?.version ?? VERSION }) : t('Changelog')}</DialogTitle>
          <DialogDescription className="sr-only">{t('Changelog')}</DialogDescription>
        </DialogHeader>
        <Segmented
          label={t('Changelog')}
          value={view}
          options={[
            { value: 'new', label: t("What's new") },
            { value: 'all', label: t('Changelog') }
          ]}
          onChange={setView}
        />
        <div ref={cut.ref} className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {view === 'new' && latest ? (
            <ReleaseBody body={latest.body} />
          ) : (
            <div className="flex flex-col gap-4">
              {releases.map((release) => (
                <section key={release.version} className="flex flex-col gap-1">
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-sm font-semibold">{`v${release.version}`}</h3>
                    <span className="text-muted-foreground text-xs">{release.date}</span>
                  </div>
                  <ReleaseBody body={release.body} />
                </section>
              ))}
            </div>
          )}
        </div>
        <MoreBelow cut={cut} />
        {/* Right after an update is a good moment to ask what could be better. */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <p className="text-muted-foreground min-w-0 flex-1 basis-48 text-xs">{t('Got an idea, or something that could work better? Send your feedback: it is how the plugin improves.')}</p>
          <Button size="xs" variant="outline" onClick={() => void openIssues()}>
            {t('Send feedback')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
