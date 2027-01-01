// The Enhance section of the web panel: the composer (paste, drop or attach files; Enter enhances),
// the run's progress, the context sent, and the enhanced prompt with Send.
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { read, set, settings } from 'orca'
import {
  ArrowUpToLineIcon,
  BookMarkedIcon,
  BotIcon,
  CheckIcon,
  CopyIcon,
  CornerDownLeftIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileCode2Icon,
  FileTextIcon,
  FolderIcon,
  FolderTreeIcon,
  GitBranchIcon,
  LayersIcon,
  LightbulbIcon,
  PaperclipIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  ScrollTextIcon,
  SearchIcon,
  SendIcon,
  SlidersHorizontalIcon,
  SquareIcon,
  SquareSlashIcon,
  TerminalIcon,
  Trash2Icon,
  Wand2Icon,
  XIcon
} from 'lucide-react'
import { t } from '../../src/i18n.ts'
import { totalPercent, stepPercent } from '../../src/progress.ts'
import type { CapabilityKind, ProjectCapability } from '../../src/protocol.ts'
import {
  busy,
  capabilities,
  capabilitiesKnown,
  capabilitiesOpen,
  chatOnly,
  contextNotes,
  contextShown,
  draft,
  effectiveEnter,
  effectiveLevel,
  effectiveStyle,
  excluded,
  feedbackShown,
  files,
  lastRun,
  optionsOpen,
  outputChoice,
  personalSkillsEnabled,
  pickedTrigger,
  pressEnter,
  projectName,
  put,
  result,
  run,
  runWaits,
  say,
  structureChoice,
  style,
  tab,
  target,
  targets,
  tick,
  toolkits,
  uploadsTo,
  workspaceChoices,
  workspaceKey,
  workspaceName,
  detected
} from '../../src/panel/state.ts'
import {
  addDetected,
  allowed,
  applyCapability,
  clearCapability,
  launchAgent,
  openFile,
  cancel,
  closeFeedback,
  copy,
  copyContext,
  enhanceAndSend,
  enhanceNow,
  enhanceOrSend,
  pickLevel,
  pickQuickMode,
  pickTarget,
  pickWorkspace,
  previewContext,
  refreshTargets,
  removeFile,
  savePrompt,
  send,
  sendFeedback,
  sendsAfterEnhance,
  setPersonalSkills,
  setSetting,
  stopFeedback,
  toggleItem
} from '../../src/panel/actions.ts'
import {
  activeLead,
  addsInOnePress,
  CAPABILITY_KIND_LABELS,
  compactChars,
  contextKind,
  currentModelValue,
  DISCLOSURES,
  enterKey,
  filterCapabilities,
  isQuickModeActive,
  itemWhy,
  levelOptions,
  listedContext,
  matchingCapabilities,
  modelMenu,
  modelWarning,
  openablePath,
  PERSONAL_SKILLS_ROW,
  QUICK_MODES,
  resultNotes,
  SDD_PHASE_LABELS,
  STARTER_CAPABILITIES,
  statusSummaryLabel,
  targetLabel,
  TOOLKIT_LABELS,
  optionsSummary,
  outputOptions,
  pickModel,
  runSeconds,
  runSendLine,
  seconds,
  sendLine,
  STEP_GLYPH,
  STEP_LABELS,
  stepShare,
  stepText,
  structureOptions,
  structureValue,
  styleOptions,
  writtenBy
} from '../../src/panel/view.ts'
import { projectLabel } from '../../src/workspaces.ts'
import { Alert, AlertDescription, AlertTitle } from '@/components/reui/alert'
import { Badge } from '@/components/reui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { attachFiles, filesOf, MAX_FILES, previews } from './attach'
import { Field, IconAction, megabytes, MoreBelow, Pick, useMoreBelow } from './common'

/** A key press as `enterKey` asks for it (view.ts). */
const pressOf = (event: KeyboardEvent) => ({ key: event.key, shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, repeat: event.repeat, composing: event.nativeEvent.isComposing })

/** Attached files: a thumbnail for images, an icon for the rest, each with its size and a remove button. */
function Attachments() {
  const list = read(files)
  const pending = uploadsTo(read(workspaceKey))
  if (list.length === 0 && pending.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((file) => (
        <div key={file.path} className="bg-muted/60 group relative flex max-w-44 items-center gap-1.5 rounded-md border py-1 pr-6 pl-1" title={file.path}>
          {previews.get(file.path) ? (
            <img src={previews.get(file.path)} alt="" className="size-7 shrink-0 rounded object-cover" />
          ) : (
            <span className="bg-background grid size-7 shrink-0 place-items-center rounded">
              <FileTextIcon className="text-muted-foreground size-4" />
            </span>
          )}
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-xs font-medium">{file.name}</span>
            <span className="text-muted-foreground block text-[11px]">{megabytes(file.bytes)}</span>
          </span>
          <button
            type="button"
            aria-label={t('Remove {name}', { name: file.name })}
            onClick={() => removeFile(file.path)}
            className="text-muted-foreground hover:text-foreground absolute top-1 right-1 rounded p-0.5"
          >
            <XIcon className="size-3" />
          </button>
        </div>
      ))}
      {pending.map(({ id, name }) => (
        <div key={id} className="text-muted-foreground flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs">
          <Spinner className="size-3" />
          <span className="max-w-32 truncate">{name}</span>
        </div>
      ))}
    </div>
  )
}

/** The model menu: every model of every enabled profile, plus Auto. */
function ModelPicker() {
  const options = modelMenu()
  const value = currentModelValue()
  return (
    <Pick
      label={t('Model')}
      value={options.some((option) => option.value === value) ? value : 'auto'}
      options={options}
      onChange={pickModel}
      className="h-7 border-transparent bg-transparent px-2 shadow-none hover:bg-accent dark:bg-transparent"
    />
  )
}

/** Subtle kind icon for a project command, skill or subagent. */
export function CapabilityIcon({ kind, className = 'size-3.5 shrink-0' }: { kind: CapabilityKind; className?: string }) {
  if (kind === 'command') return <TerminalIcon className={className} />
  if (kind === 'agent') return <BotIcon className={className} />
  return <Wand2Icon className={className} />
}

/** Subtle kind icon for each item in the Context list. */
function ContextIcon({ kind }: { kind: string }) {
  const cls = 'text-muted-foreground mt-0.5 size-3.5 shrink-0'
  if (kind === 'rules') return <ScrollTextIcon className={cls} />
  if (kind === 'spec') return <BookMarkedIcon className={cls} />
  if (kind === 'skill' || kind === 'skills') return <Wand2Icon className={cls} />
  if (kind === 'stack') return <LayersIcon className={cls} />
  if (kind === 'tree') return <FolderTreeIcon className={cls} />
  if (kind === 'git') return <GitBranchIcon className={cls} />
  if (kind === 'file') return <FileCode2Icon className={cls} />
  if (kind === 'terminal') return <TerminalIcon className={cls} />
  if (kind === 'agent' || kind === 'agents' || kind === 'session') return <BotIcon className={cls} />
  return <FileTextIcon className={cls} />
}

/**
 * Compact status bar at the top of the composer when a leading `/command`, `$skill` or `@agent`
 * trigger is recognised: confirms it will be preserved on enhance, shows SDD phase or description,
 * and lets the person inspect the defining file or clear the trigger without losing their prompt.
 */
function ActiveCommandBar({ lead, onClear }: { lead: NonNullable<ReturnType<typeof activeLead>>; onClear: () => void }) {
  const kind: CapabilityKind = lead.capability?.kind ?? (lead.command.startsWith('@') ? 'agent' : lead.command.startsWith('$') ? 'skill' : 'command')
  const detail = lead.phase ? t(SDD_PHASE_LABELS[lead.phase]) : (lead.capability?.description ?? t('Preserved on enhance'))
  const tooltip = lead.capability ? `${lead.capability.path}${lead.capability.description ? ` — ${lead.capability.description}` : ''}` : t('Preserved on enhance')
  return (
    <div className="bg-muted/60 flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1" title={tooltip}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <CapabilityIcon kind={kind} className="text-muted-foreground size-3.5 shrink-0" />
        <span className="max-w-full truncate font-mono text-xs font-semibold">{lead.command}</span>
        {lead.phase ? (
          <Badge variant="outline" className="h-4.5 max-w-full shrink-0 truncate px-1.5 text-[11px] font-medium">
            {detail}
          </Badge>
        ) : (
          <span className="text-muted-foreground min-w-0 truncate text-xs">{detail}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {lead.capability && lead.capability.scope !== 'personal' && lead.capability.path && allowed('allowOpenFiles') ? (
          <IconAction label={t('Open in Orca')} className="size-5" onClick={() => void openFile(lead.capability!.path)}>
            <ExternalLinkIcon className="size-3" />
          </IconAction>
        ) : null}
        <IconAction label={t('Remove command')} className="size-5" onClick={onClear}>
          <XIcon className="size-3" />
        </IconAction>
      </div>
    </div>
  )
}

/** Inline confirmation card inside the drawer (avoids pulling Radix Dialog into the eager main bundle). */
function PersonalSkillsConfirm({ onClose }: { onClose: () => void }) {
  const row = PERSONAL_SKILLS_ROW
  const points = DISCLOSURES.personalSkills ?? [row.hint]
  const cut = useMoreBelow()
  return (
    <div className="bg-background flex flex-col gap-2 rounded-md border p-2.5 text-xs leading-relaxed">
      <div className="flex flex-col gap-0.5">
        <span className="text-foreground text-sm font-semibold">{t('Turn on "{name}"?', { name: t(row.label) })}</span>
        <span className="text-muted-foreground">{t('Read what this allows. Nothing is hidden: this is everything it does.')}</span>
      </div>
      {/* What can go wrong comes first: the box is 156 px high, a third of the text in a narrow sidebar. */}
      <div ref={cut.ref} className="flex max-h-48 flex-col gap-2 overflow-y-auto">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">{t('What can go wrong')}</h4>
          <p>{t(row.risk)}</p>
        </div>
        <div className="flex flex-col gap-1">
          <h4 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">{t('What it does')}</h4>
          <ul className="list-disc space-y-1 pl-4">
            {points.map((point) => (
              <li key={point}>{t(point)}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-0.5">
          <h4 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">{t('When to turn it on')}</h4>
          <p>{t(row.when)}</p>
        </div>
      </div>
      <MoreBelow cut={cut} />
      {/* Cancel goes over the confirming button where the two do not fit on one line (a narrow sidebar). */}
      <div className="flex flex-wrap justify-end gap-1.5">
        <Button size="xs" variant="ghost" onClick={onClose}>
          {t('Cancel')}
        </Button>
        <Button
          size="xs"
          onClick={() => {
            void setPersonalSkills(true)
            onClose()
          }}
        >
          {t('I understand, turn it on')}
        </Button>
      </div>
    </div>
  )
}

/** Max DOM rows rendered at once in the drawer so 120+ personal skills open instantaneously. */
const DRAWER_PAGE = 40

/**
 * Searchable drawer inside the composer for project-local & opt-in personal slash commands, skills
 * and subagents (falls back to built-in Spec Kit / ECC workflow starters when a repo has none yet).
 * Lives inline (like Options) so it never clips in a narrow 220–360 px Orca sidebar.
 */
function CapabilitiesDrawer({ activeTrigger, onPick }: { activeTrigger: string | null; onPick: (trigger: string) => void }) {
  const discovered = read(capabilities)
  const personalOn = read(personalSkillsEnabled)
  const kits = read(toolkits)
  const open = read(capabilitiesOpen)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | CapabilityKind>('all')
  const [activeIndex, setActiveIndex] = useState(0)
  const [askPersonal, setAskPersonal] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  // The list is cut to 234 px and no scrollbar is drawn: the line under it says when more is below.
  const listCut = useMoreBelow(open, query, kind, showAll, discovered.length)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setKind('all')
    setActiveIndex(0)
    setAskPersonal(false)
    setShowAll(false)
    // Auto-focus search when opened so keyboard users can filter immediately.
    const frame = requestAnimationFrame(() => searchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) return
    const active = listCut.box?.querySelector<HTMLElement>('[aria-selected="true"]')
    active?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex, query, kind, listCut.box])

  if (!open) return null

  if (askPersonal) {
    return (
      <div className="flex flex-col gap-2 border-t pt-2">
        <PersonalSkillsConfirm onClose={() => setAskPersonal(false)} />
      </div>
    )
  }

  const showingStarters = discovered.length === 0
  const list = showingStarters ? STARTER_CAPABILITIES : discovered
  const presentKinds = (['command', 'skill', 'agent'] as const).filter((entry) => list.some((item) => item.kind === entry))
  const filtered = filterCapabilities(list, query, kind)
  const visible = showAll ? filtered : filtered.slice(0, DRAWER_PAGE)
  const safeIndex = visible.length > 0 ? Math.min(activeIndex, visible.length - 1) : 0

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      set(capabilitiesOpen, false)
    } else if (event.key === 'ArrowDown' && visible.length > 0) {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % visible.length)
    } else if (event.key === 'ArrowUp' && visible.length > 0) {
      event.preventDefault()
      setActiveIndex((index) => (index - 1 + visible.length) % visible.length)
    } else if (event.key === 'Enter' && visible.length > 0 && !event.nativeEvent.isComposing) {
      event.preventDefault()
      onPick(visible[safeIndex].trigger)
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t pt-2">
      <div className="relative">
        <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
        <Input
          ref={searchRef}
          type="search"
          aria-label={t('Filter skills & commands…')}
          placeholder={t('Filter skills & commands…')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(0)
            setShowAll(false)
          }}
          onKeyDown={onSearchKeyDown}
          className="bg-background h-7 pl-7 text-xs"
        />
      </div>
      {showingStarters ? (
        <span className="text-muted-foreground px-0.5 text-[11px] font-medium">{t('Quick workflows (Spec Kit & Claude ECC)')}</span>
      ) : presentKinds.length > 1 ? (
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            aria-pressed={kind === 'all'}
            onClick={() => {
              setKind('all')
              setActiveIndex(0)
              setShowAll(false)
            }}
            className={cn(
              'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
              kind === 'all' ? 'bg-background text-foreground border shadow-2xs' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('All ({count})', { count: list.length })}
          </button>
          {presentKinds.map((entry) => {
            const count = list.filter((item) => item.kind === entry).length
            return (
              <button
                key={entry}
                type="button"
                aria-pressed={kind === entry}
                onClick={() => {
                  setKind(entry)
                  setActiveIndex(0)
                  setShowAll(false)
                }}
                className={cn(
                  'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors',
                  kind === entry ? 'bg-background text-foreground border shadow-2xs' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('{label} ({count})', { label: t(CAPABILITY_KIND_LABELS[entry]), count })}
              </button>
            )
          })}
        </div>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-muted-foreground py-3 text-center text-xs">{t('Nothing here matches.')}</p>
      ) : (
        <>
        <div ref={listCut.ref} role="listbox" aria-label={t('Skills & commands')} className="bg-background flex max-h-72 flex-col divide-y overflow-y-auto rounded-md border">
          {visible.map((item, index) => {
            const selected = activeTrigger?.toLowerCase() === item.trigger.toLowerCase()
            const highlighted = index === safeIndex
            const desc = showingStarters ? t(item.description) : item.description
            return (
              <div
                key={item.id}
                role="option"
                aria-selected={highlighted}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn('flex items-center gap-1 pr-1 transition-colors', highlighted && 'bg-accent')}
              >
                <button
                  type="button"
                  onClick={() => onPick(item.trigger)}
                  className="flex min-w-0 flex-1 items-start gap-2 px-2 py-1.5 text-left"
                >
                  <CapabilityIcon kind={item.kind} className="text-muted-foreground mt-0.5 size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-xs font-medium">{item.trigger}</span>
                      {item.scope === 'personal' ? (
                        <Badge variant="outline" className="h-4.5 shrink-0 px-1 text-[11px] font-normal">
                          {t('personal')}
                        </Badge>
                      ) : null}
                      {selected ? <CheckIcon className="text-foreground size-3 shrink-0" /> : null}
                    </span>
                    {desc ? <span className="text-muted-foreground block truncate text-xs">{desc}</span> : null}
                  </span>
                </button>
                {item.path && item.scope !== 'personal' && allowed('allowOpenFiles') ? (
                  <IconAction label={t('Open in Orca')} className="size-6 shrink-0" onClick={() => void openFile(item.path)}>
                    <ExternalLinkIcon className="size-3" />
                  </IconAction>
                ) : null}
              </div>
            )
          })}
          {filtered.length > visible.length ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <span className="text-muted-foreground text-[11px] tabular-nums">
                {t('{shown} of {total}', { shown: visible.length, total: filtered.length })}
              </span>
              <Button size="xs" variant="ghost" className="h-6 text-[11px]" onClick={() => setShowAll(true)}>
                {t('Show all ({count})', { count: filtered.length })}
              </Button>
            </div>
          ) : null}
        </div>
        <MoreBelow cut={listCut} />
        </>
      )}
      {!personalOn ? (
        <div className="flex items-center justify-between gap-2 border-t pt-2">
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium">{t('Personal skills')}</span>
            <span className="text-muted-foreground block truncate text-xs">~/.claude · ~/.agents · ~/.codex · ~/.gemini</span>
          </div>
          <Button size="xs" variant="outline" onClick={() => setAskPersonal(true)}>
            {t('Turn on…')}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
        <span className="text-muted-foreground text-xs">{t('Type / in the prompt box for quick commands.')}</span>
        {kits.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {kits.slice(0, 4).map((kit) => (
              <Badge key={kit} variant="outline" className="h-4.5 px-1.5 text-[11px]">
                {TOOLKIT_LABELS[kit] ?? kit}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The composer: active command bar, attachments, text + inline autocomplete, toolbar, and drawers. */
function Composer() {
  const [dragging, setDragging] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [dismissedFor, setDismissedFor] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const working = read(busy)
  // A run that waits for its files: the button that would stop it says so.
  const waits = read(runWaits) !== null
  const text = read(draft)
  const caps = read(capabilities)
  const searchable = caps.length > 0 ? caps : STARTER_CAPABILITIES
  const rawSuggestions = matchingCapabilities(text, searchable)
  const suggestions = dismissedFor === text ? [] : rawSuggestions
  const safeIndex = suggestions.length > 0 ? Math.min(activeIndex, suggestions.length - 1) : 0
  // What a run will keep: a command of the list, one picked here, or with no list read a namespaced one.
  const lead = suggestions.length === 0 ? activeLead(text, caps, read(capabilitiesKnown), read(pickedTrigger)) : null
  const attachedCount = read(files).length + uploadsTo(read(workspaceKey)).length

  useEffect(() => {
    setActiveIndex(0)
    if (dismissedFor !== null && dismissedFor !== text) setDismissedFor(null)
  }, [text])

  const pickTrigger = (trigger: string) => {
    applyCapability(trigger)
    setDismissedFor(null)
    setActiveIndex(0)
    inputRef.current?.focus()
  }

  const toggleCapabilities = () => {
    const next = !read(capabilitiesOpen)
    set(capabilitiesOpen, next)
    if (next) set(optionsOpen, false)
  }

  const toggleOptions = () => {
    const next = !read(optionsOpen)
    set(optionsOpen, next)
    if (next) set(capabilitiesOpen, false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const enter = enterKey(pressOf(event), 'prompt')
    if (enter === 'held') {
      event.preventDefault()
      return
    }
    // Ctrl+/ (or ⌘/ on macOS) opens the searchable Skills & Commands drawer directly.
    if (event.key === '/' && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
      event.preventDefault()
      toggleCapabilities()
      return
    }
    if (event.key === 'Escape' && suggestions.length === 0) {
      if (read(capabilitiesOpen)) {
        event.preventDefault()
        set(capabilitiesOpen, false)
        return
      }
    }
    if (suggestions.length > 0 && !event.nativeEvent.isComposing) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActiveIndex((index) => (index + 1) % suggestions.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActiveIndex((index) => (index - 1 + suggestions.length) % suggestions.length)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setDismissedFor(text)
        return
      }
      if ((event.key === 'Tab' || event.key === 'Enter') && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault()
        pickTrigger(suggestions[safeIndex].trigger)
        return
      }
    }
    // Enter enhances (the button shows the Enter key); Shift+Enter is a new line. Ctrl+Enter (⌘ on
    // a Mac) sends the result once it is there and still the one for this text, so a prompt goes
    // from idea to terminal without the mouse, and never unread, unless the person turned on
    // "Send right after enhancing": then Ctrl+Enter enhances and sends in one go.
    if (enter) {
      event.preventDefault()
      void (enter === 'send' ? enhanceOrSend() : enhanceNow())
    }
  }
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = filesOf(event.clipboardData)
    if (pasted.length === 0) return
    event.preventDefault()
    void attachFiles(pasted)
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    void attachFiles(filesOf(event.dataTransfer))
  }

  return (
    <div
      className={cn('bg-card relative flex flex-col gap-2 rounded-xl border p-2 shadow-xs transition-colors focus-within:border-ring', dragging && 'border-primary bg-primary/5')}
      onDragOver={(event) => {
        if (Array.from(event.dataTransfer.types).includes('Files')) {
          event.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={onDrop}
    >
      {lead ? (
        <ActiveCommandBar
          lead={lead}
          onClear={() => {
            clearCapability()
            inputRef.current?.focus()
          }}
        />
      ) : null}
      <Attachments />
      <Textarea
        ref={inputRef}
        aria-label={t('Your prompt')}
        aria-expanded={suggestions.length > 0 ? true : undefined}
        aria-autocomplete="list"
        placeholder={t('Describe what you want the agent to do…')}
        value={text}
        rows={3}
        onChange={(event) => put(draft, event.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        className="max-h-80 min-h-16 resize-none border-0 bg-transparent p-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      {suggestions.length > 0 ? (
        <div role="listbox" aria-label={t('Skills & commands')} className="bg-muted/40 flex flex-col divide-y overflow-hidden rounded-lg border">
          {suggestions.map((item, index) => {
            const highlighted = index === safeIndex
            const desc = item.id.startsWith('starter:') ? t(item.description) : item.description
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={highlighted}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => {
                  event.preventDefault()
                  pickTrigger(item.trigger)
                }}
                className={cn('flex w-full items-center gap-2 px-2 py-1.5 text-left transition-colors', highlighted ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60')}
              >
                <CapabilityIcon kind={item.kind} className="text-muted-foreground size-3.5 shrink-0" />
                <span className="shrink-0 font-mono text-xs font-medium">{item.trigger}</span>
                {desc ? <span className="text-muted-foreground min-w-0 flex-1 truncate text-[11px]">{desc}</span> : <span className="flex-1" />}
                {highlighted ? <kbd className="bg-background text-muted-foreground shrink-0 rounded border px-1 py-0.5 text-[11px] leading-none">Tab</kbd> : null}
              </button>
            )
          })}
        </div>
      ) : null}
      {dragging ? (
        <div className="border-primary text-primary pointer-events-none absolute inset-1 grid place-items-center rounded-lg border-2 border-dashed text-sm font-medium">
          {t('Drop files to attach')}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-1">
        <div className="flex min-w-0 flex-1 items-center gap-0.5">
          <ModelPicker />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant={read(capabilitiesOpen) ? 'secondary' : 'ghost'}
                aria-label={t('Skills & commands')}
                aria-expanded={read(capabilitiesOpen)}
                onClick={toggleCapabilities}
                className="h-7 shrink-0 gap-1 px-1.5 text-xs"
              >
                <SquareSlashIcon className="size-3.5" />
                {caps.length > 0 ? <span className="text-muted-foreground text-[11px] tabular-nums">{caps.length}</span> : null}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{`${t('Skills & commands')} (Ctrl+/)`}</TooltipContent>
          </Tooltip>
          <IconAction label={t('Options: {summary}', { summary: optionsSummary() })} variant={read(optionsOpen) ? 'secondary' : 'ghost'} onClick={toggleOptions}>
            <SlidersHorizontalIcon />
          </IconAction>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              void attachFiles(Array.from(event.target.files ?? []))
              event.target.value = ''
            }}
          />
          <IconAction label={t('Attach files')} onClick={() => picker.current?.click()} disabled={attachedCount >= MAX_FILES}>
            <PaperclipIcon />
          </IconAction>
          {working === 'enhance' ? (
            <IconAction label={waits ? t('Waiting for the attached files. Press again to stop.') : t('Cancel')} variant="outline" onClick={cancel}>
              {waits ? <Spinner /> : <SquareIcon className="fill-current" />}
            </IconAction>
          ) : (
            <>
              {/* "Send right after enhancing" is on: the one-step button sits next to Enhance, which still stops at the result. */}
              {sendsAfterEnhance() ? (
                <IconAction label={t('Enhance and send without reading (Ctrl+Enter)')} variant="outline" onClick={() => void enhanceAndSend()} disabled={!text.trim() || working === 'send' || !read(target)}>
                  <SendIcon />
                </IconAction>
              ) : null}
              <IconAction label={t('Enhance (Enter) · Shift+Enter for a new line')} variant="default" onClick={() => void enhanceNow()} disabled={!text.trim() || working === 'send'}>
                <CornerDownLeftIcon />
              </IconAction>
            </>
          )}
        </div>
      </div>
      <CapabilitiesDrawer activeTrigger={lead?.command ?? null} onPick={pickTrigger} />
      <PromptOptions />
    </div>
  )
}

/**
 * The "Custom only" style's instructions (the `customInstructions` setting, also in Orca's Settings):
 * the prompt follows them instead of a built-in shape. Saved when the box loses focus.
 */
function CustomInstructions() {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    void settings.get('customInstructions').then((value) => setText(typeof value === 'string' ? value : ''))
  }, [])
  if (text === null) return null
  return (
    <Field label={t('Custom instructions')}>
      <Textarea
        rows={3}
        value={text}
        placeholder={t('e.g. Write the prompt as a numbered checklist; always ask the agent to run the tests.')}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => void setSetting('customInstructions', text.slice(0, 4000))}
        className="bg-background"
      />
    </Field>
  )
}

/**
 * Style, context, output language and structure, under the composer when opened, and the context sent.
 * The four pickers are in two columns where each has room for its value, and one under the other in
 * a narrow sidebar (in two columns of a 219 px panel each showed 48 px: "Đầu ra:" for every choice).
 * The width asked about is this box's own (`@container`), not the window's.
 */
function PromptOptions() {
  if (!read(optionsOpen)) return null
  return (
    <div className="@container flex flex-col gap-2 border-t pt-2">
      <div className="grid grid-cols-2 gap-2 @max-[280px]:grid-cols-1">
        <Field label={t('Style')}>
          <Pick label={t('Style')} value={read(effectiveStyle)} options={styleOptions()} onChange={(value) => set(style, value)} />
        </Field>
        <Field label={t('Context')}>
          <Pick label={t('Context')} value={read(effectiveLevel)} options={levelOptions()} onChange={(value) => void pickLevel(value)} />
        </Field>
        <Field label={t('Output language')}>
          <Pick label={t('Output language')} value={read(outputChoice)} options={outputOptions()} onChange={(value) => set(outputChoice, value)} />
        </Field>
        <Field label={t('Structure')}>
          <Pick label={t('Structure')} value={structureValue()} options={structureOptions()} onChange={(value) => set(structureChoice, value === 'style' ? '' : value)} />
        </Field>
      </div>
      {read(effectiveStyle) === 'custom' ? <CustomInstructions /> : null}
      <ContextList />
    </div>
  )
}

/** Live progress of the current run, then how it ended when it did not end well. */
function RunCard() {
  const current = read(run)
  const waits = read(runWaits)
  if (waits) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner />
        <span className="min-w-0">{waits.key === read(workspaceKey) ? t('Starts when the attached files are ready…') : t('Writing the prompt for {name}…', { name: waits.name ?? '?' })}</span>
      </div>
    )
  }
  if (!current || current.status === 'done') return null
  const running = current.status === 'running'
  if (current.workspace && current.workspace.key !== read(workspaceKey)) {
    if (!running) return null
    return (
      <div className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner />
        <span className="truncate">{t('Writing the prompt for {name}…', { name: current.workspace.name ?? '?' })}</span>
      </div>
    )
  }
  const steps = current.steps
  const now = read(tick)
  const total = running ? totalPercent(steps, now) : (current.endPercent ?? totalPercent(steps, now))
  const active = steps.find((entry) => entry.status === 'running')
  const finished = steps.filter((entry) => entry.status === 'done' || entry.status === 'skipped')
  const next = steps.find((entry) => entry.status === 'pending')
  const idle = finished.length === 0 ? t('Starting…') : next ? stepText(next) : t('Finishing…')
  const title = running ? (active ? stepText(active) : idle) : current.status === 'cancelled' ? t('Cancelled') : t('Enhance failed')
  const failed = current.status === 'error'
  const unread = runSendLine(current)
  return (
    <div className={cn('flex flex-col gap-2 rounded-lg border p-2.5', failed && 'border-destructive/40')}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <div className="flex min-w-0 items-center gap-2 font-semibold">
          {running ? <Spinner className="text-primary" /> : null}
          <span className="tabular-nums">{total}%</span>
          <span className={cn('truncate', failed && 'text-destructive')}>{title}</span>
        </div>
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{runSeconds(current, now)}</span>
      </div>
      <Progress value={total} aria-label={t('Progress: {percent}%', { percent: total })} className="h-1.5" />
      {/* A one-step run: what its end does is said while it can still be stopped. */}
      {unread ? <p className="text-warning-foreground text-xs">{unread}</p> : null}
      {steps.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-xs">
          {steps.map((entry) => {
            const isRunning = entry.status === 'running'
            return (
              <li key={entry.key} className="flex flex-col gap-0.5">
                <div
                  className={cn(
                    'flex justify-between gap-2',
                    (entry.status === 'pending' || entry.status === 'skipped') && 'text-muted-foreground',
                    isRunning && 'text-primary',
                    entry.status === 'failed' && 'text-destructive'
                  )}
                >
                  <span className="truncate">{`${STEP_GLYPH[entry.status]}  ${stepText(entry)}`}</span>
                  <span className="tabular-nums">{stepShare(entry, now)}</span>
                </div>
                {isRunning ? <Progress value={stepPercent(entry, now) ?? 0} aria-label={t(STEP_LABELS[entry.key])} className="h-1" /> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {failed && current.error ? <p className="text-destructive text-xs">{current.error}</p> : null}
      {running ? null : (
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => void enhanceNow()}>
            <RotateCcwIcon />
            {t('Try again')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => set(run, null)}>
            {t('Dismiss')}
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * The context sent with the prompt, listed in the options. Opening them gathers it once (no model
 * call); untick an item to leave it out. The list is drawn whole, with the notes under it: the
 * panel scrolls, and a box of its own would hide rows with nothing to say so (no scrollbar is shown).
 */
function ContextList() {
  // With a row for each attached text file the worker has not listed yet (view.ts).
  const shown = listedContext()
  const notes = read(contextNotes)
  const working = read(busy)
  // Nothing was read yet: opening the options reads the list once.
  const empty = read(contextShown).length === 0 && notes.length === 0
  const ex = new Set(read(excluded))
  useEffect(() => {
    if (empty && read(busy) === null) void previewContext()
  }, [empty])
  if (shown.length === 0 && notes.length === 0) {
    return working === 'preview' ? (
      <div className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs">
        <Spinner className="size-3.5" />
        {t('Gathering…')}
      </div>
    ) : null
  }
  const activeItems = shown.filter((item) => !ex.has(item.id))
  const activeChars = activeItems.reduce((sum, item) => sum + item.chars, 0)
  return (
    <div className="flex flex-col border-t pt-2">
      {shown.length > 0 ? (
        <div className="flex items-center justify-between gap-2 pb-1.5">
          <span className="text-muted-foreground truncate text-xs tabular-nums">
            {t('{active} of {total} · {chars} chars', { active: activeItems.length, total: shown.length, chars: compactChars(activeChars) })}
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            {/* The text a run sends for the ticked items, masked and cut, to read before it goes. */}
            <IconAction label={t('Copy what will be sent')} className="size-5" disabled={working !== null || activeItems.length === 0} onClick={() => void copyContext()}>
              <CopyIcon className="size-3" />
            </IconAction>
            <IconAction label={t('Refresh context')} className="size-5" disabled={working !== null} onClick={() => void previewContext()}>
              {working === 'preview' ? <Spinner className="size-3" /> : <RefreshCwIcon className="size-3" />}
            </IconAction>
          </div>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5 pr-0.5">
        {shown.map((item) => {
          const checked = !ex.has(item.id)
          const path = openablePath(item.id)
          return (
            <div key={item.id} className={cn('flex items-start gap-1', !checked && 'opacity-55')}>
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                <Checkbox checked={checked} onCheckedChange={(value) => toggleItem(item.id, value === true)} className="mt-0.5" />
                <ContextIcon kind={item.kind} />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{item.title ? say(item.title) : item.label}</span>
                  <span className="text-muted-foreground block text-xs">
                    {t('{kind} · {chars} chars', { kind: contextKind(item.kind), chars: item.chars.toLocaleString() })}
                    {itemWhy(item)}
                  </span>
                </span>
              </label>
              {/* Outside the label: a press here must not tick or untick the item. */}
              {path && allowed('allowOpenFiles') ? (
                <IconAction label={t('Open in Orca')} className="size-6 shrink-0" onClick={() => void openFile(path)}>
                  <ExternalLinkIcon />
                </IconAction>
              ) : null}
            </div>
          )
        })}
        {notes.map((note) => (
          <p key={JSON.stringify(note)} className="text-muted-foreground text-xs">
            {say(note)}
          </p>
        ))}
      </div>
    </div>
  )
}

/**
 * The terminal to send to; the list reloads each time it opens (and on Orca's workspace events).
 * It asks for the width of an agent's name and state ("Claude Code · needs you"): where its row has
 * less left, the row wraps and the picker takes a line of its own.
 */
function TargetPicker() {
  const list = read(targets)
  return (
    <div className="min-w-0 grow basis-[180px]">
      <Pick
        label={t('Send to')}
        value={read(target) ?? undefined}
        placeholder={list.length === 0 ? t('No terminals in this workspace') : t('Choose a terminal')}
        options={list.map((item) => ({ value: item.terminalId, label: targetLabel(item) }))}
        onChange={pickTarget}
        onOpen={() => void refreshTargets()}
      />
    </div>
  )
}

function ResultCard({ output }: { output: string }) {
  // The box shows 60% of the window's height at most and no scrollbar: the line under it says when more is below.
  const resultCut = useMoreBelow(output)
  const working = read(busy)
  const info = read(lastRun)
  const failed = info?.attempts.filter((attempt) => !attempt.ok) ?? []
  const sentLine = sendLine()
  const writer = writtenBy(info)
  // A one-step run is writing another prompt above: this one is not the one that will go out.
  const current = read(run)
  const replaced = current !== null && runSendLine(current) !== null
  return (
    <div className={cn('bg-card flex flex-col gap-2 rounded-xl border p-2.5', replaced && 'opacity-60')}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-sm font-semibold">{t('Enhanced prompt')}</span>
          {info ? <Badge variant="success-light">{`${t('Done')} · ${seconds(info.ms)}`}</Badge> : null}
          <span className="text-muted-foreground text-[11px] tabular-nums">
            {t('{chars} chars · {lines} lines', { chars: compactChars(output.length), lines: output.split('\n').length })}
          </span>
          {/* The model that answered: after a fallback it is not the one in the picker. */}
          {writer ? (
            <span className="text-muted-foreground min-w-0 text-[11px] [overflow-wrap:anywhere]">{writer}</span>
          ) : null}
        </div>
        <div className="flex">
          <IconAction label={t('Copy')} onClick={() => void copy(output)}>
            <CopyIcon />
          </IconAction>
          <IconAction label={t('Save as a file')} onClick={() => void savePrompt(output)}>
            <DownloadIcon />
          </IconAction>
          <IconAction
            label={t('Refine: use the enhanced prompt as the new input')}
            onClick={() => {
              put(draft, output)
              put(result, '')
            }}
          >
            <ArrowUpToLineIcon />
          </IconAction>
          <IconAction label={t('Clear')} onClick={() => put(result, '')}>
            <Trash2Icon />
          </IconAction>
        </div>
      </div>
      <Textarea
        ref={resultCut.ref}
        aria-label={t('Enhanced prompt')}
        value={output}
        rows={10}
        onChange={(event) => put(result, event.target.value)}
        onKeyDown={(event) => {
          // Ctrl+Enter (⌘ on a Mac) sends what is in the box, edits included.
          const enter = enterKey(pressOf(event), 'result')
          if (enter) event.preventDefault()
          if (enter === 'send') void send(output)
        }}
        className="max-h-[60vh] text-[13px]"
      />
      <MoreBelow cut={resultCut} />
      {failed.length > 0 ? (
        <p className="text-warning-foreground text-xs">
          {t('Fell back after: {list}', {
            list: failed.map((attempt) => `${attempt.name} (${attempt.errorText ? say(attempt.errorText) : (attempt.error ?? 'failed')})`).join(', ')
          })}
        </p>
      ) : null}
      {/* What the run could not do or read: said where the result is read, not only in the options. */}
      {resultNotes().map((note) => (
        <p key={note} className="text-muted-foreground text-xs">
          {note}
        </p>
      ))}
      {/* Whether this text went to the agent: the notice says it for a few seconds, this line stays. */}
      {sentLine ? <p className={cn('text-xs', sentLine.tone === 'warning' ? 'text-warning-foreground' : 'text-muted-foreground')}>{sentLine.text}</p> : null}
      {chatOnly() ? (
        <ChatRow output={output} />
      ) : (
        // In a narrow sidebar the picker is on the first line and the Enter switch and Send, kept
        // together, on the second: on one line the picker had 5 to 20 px for its text (a 219 px panel).
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <TargetPicker />
          <div className="flex shrink-0 items-center gap-1.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <label className="text-muted-foreground hover:text-foreground flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1 text-xs">
                  <Switch size="sm" checked={read(effectiveEnter)} onCheckedChange={(value) => set(pressEnter, value)} aria-label={t('Press Enter after sending')} />
                  Enter
                </label>
              </TooltipTrigger>
              <TooltipContent>{t('Press Enter after sending')}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" onClick={() => void send(output)} disabled={!read(target) || (working !== null && working !== 'preview')}>
                  <SendIcon />
                  {t('Send')}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('Send to the terminal (Ctrl+Enter)')}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      )}
      {allowed('allowAgentLaunch') ? <NewAgent output={output} /> : null}
    </div>
  )
}

/**
 * Where Send would be while the agent is in Orca's chat, which takes no text from a plugin: Copy
 * (Ctrl+Enter copies too). A terminal that runs no agent may be open as well: beside a chat agent
 * it is not picked by itself, and the menu under Copy still offers it.
 */
function ChatRow({ output }: { output: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <p className="text-muted-foreground min-w-0 flex-1 text-xs">{t('Orca does not let plugins type into its chat.')}</p>
        <Button size="sm" onClick={() => void send(output)} disabled={read(busy) !== null}>
          <CopyIcon />
          {t('Copy')}
        </Button>
      </div>
      {read(targets).length > 0 ? (
        <div className="flex">
          <TargetPicker />
        </div>
      ) : null}
    </div>
  )
}

/** Agents a new session can start with: those running here, then the usual ones. */
function agentKinds(): string[] {
  const running = read(targets)
    .map((item) => item.agent)
    .filter((agent): agent is string => Boolean(agent))
  return [...new Set([...running, 'claude', 'codex', 'gemini'])]
}

/** Starts a new agent with the enhanced prompt (Privacy: Start new agents, confirmed). */
function NewAgent({ output }: { output: string }) {
  const kinds = agentKinds()
  const [kind, setKind] = useState(kinds[0])
  return (
    // In a narrow sidebar the words are on the first line, the picker and Start under them: on one
    // line the three were wider than the card (a 219 px panel), the picker an empty box, Start cut off.
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="text-muted-foreground text-xs">{t('Or start a new agent')}</span>
      <div className="flex min-w-0 items-center gap-1.5">
        <Pick label={t('Agent')} value={kind} options={kinds.map((value) => ({ value, label: value }))} onChange={setKind} className="h-7 w-28" />
        <Button size="sm" variant="outline" onClick={() => void launchAgent(kind, output)} disabled={read(busy) !== null}>
          <BotIcon />
          {t('Start')}
        </Button>
      </div>
    </div>
  )
}

/**
 * Now and then, under a result: asks for ideas and feedback (src/panel/view.ts says when). Three
 * ways out: send some, close the note for now, or never be asked again (the switch in the settings).
 */
function FeedbackNote() {
  if (!read(feedbackShown)) return null
  return (
    <div className="bg-card flex items-start gap-2 rounded-xl border py-2 pr-1.5 pl-2.5">
      <LightbulbIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-muted-foreground text-xs">{t('Got an idea, or something that could work better? Send your feedback: it is how the plugin improves.')}</p>
        <div className="flex flex-wrap items-center gap-1">
          <Button size="xs" variant="outline" onClick={() => void sendFeedback()}>
            {t('Send feedback')}
          </Button>
          <Button size="xs" variant="ghost" className="text-muted-foreground" onClick={stopFeedback}>
            {t("Don't ask again")}
          </Button>
        </div>
      </div>
      <IconAction label={t('Close')} className="size-6 shrink-0" onClick={closeFeedback}>
        <XIcon />
      </IconAction>
    </div>
  )
}

/**
 * Several workspaces share this one's name and branch: the person picks its folder once. Shown above
 * the composer, and in the Rules section (a rule is kept for one project).
 */
export function WorkspacePicker() {
  const choices = read(workspaceChoices)
  if (choices.length === 0) return null
  return (
    <Alert variant="warning">
      <AlertTitle>{t('Which folder is this project?')}</AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        <span>{t('Several projects are named {name} on the same branch. Pick its folder so its files are read and its rules are followed.', { name: read(workspaceName) ?? '?' })}</span>
        <Pick
          label={t('Project folder')}
          value={undefined}
          placeholder={t('Choose a folder')}
          options={choices.map((choice) => ({ value: choice.id, label: projectLabel(choice) }))}
          onChange={(value) => void pickWorkspace(value)}
        />
      </AlertDescription>
    </Alert>
  )
}

/**
 * Compact status strip above the composer: shows the active project, detected toolkit badge (if any),
 * and one-click status pills for the current style/structure and context level.
 */
function StatusStrip() {
  const project = read(projectName) ?? read(workspaceName)
  const kits = read(toolkits)
  const openOptions = () => {
    const next = !read(optionsOpen)
    set(optionsOpen, next)
    if (next) set(capabilitiesOpen, false)
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5 text-xs">
      <div className="text-muted-foreground flex min-w-0 items-center gap-1.5">
        {project ? (
          <>
            <FolderIcon className="size-3.5 shrink-0" />
            <span className="truncate font-medium">{project}</span>
          </>
        ) : null}
        {kits.slice(0, 2).map((kit) => (
          <Badge key={kit} variant="outline" className="h-4.5 shrink-0 px-1.5 text-[11px] font-normal">
            {TOOLKIT_LABELS[kit] ?? kit}
          </Badge>
        ))}
      </div>
      <button
        type="button"
        onClick={openOptions}
        className="text-muted-foreground hover:text-foreground hover:bg-accent ml-auto inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors"
        title={t('Change style, context level or structure')}
      >
        <span className="font-medium">{statusSummaryLabel()}</span>
      </button>
    </div>
  )
}

/** Compact one-click mode pills under the composer (wraps cleanly so no pill clips without a scrollbar). */
function QuickModeBar() {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t('Quick modes')}>
      {QUICK_MODES.map((mode) => {
        const active = isQuickModeActive(mode)
        return (
          <button
            key={mode.id}
            type="button"
            aria-pressed={active}
            title={mode.hint ? t(mode.hint) : undefined}
            onClick={() => pickQuickMode(mode)}
            className={cn(
              'rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors',
              active
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground hover:bg-accent hover:text-foreground border-border'
            )}
          >
            {t(mode.label)}
          </button>
        )
      })}
    </div>
  )
}

export function EnhanceSection() {
  const output = read(result)
  const warning = modelWarning()
  // With no model yet, an agent CLI found on this machine is one press away: it runs on the
  // subscription the person already has, with no key to paste.
  const found = warning === 'no-model' ? read(detected).filter((entry) => !entry.added && addsInOnePress(entry)) : []
  return (
    <div className="flex flex-col gap-2.5">
      <WorkspacePicker />
      <StatusStrip />
      <Composer />
      <QuickModeBar />
      <RunCard />
      {output ? <ResultCard output={output} /> : null}
      {output ? <FeedbackNote /> : null}
      {warning ? (
        <Alert variant="warning">
          <AlertTitle>{warning === 'no-model' ? t('No model yet') : t('No API key yet')}</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            {found.length > 0 ? (
              <>
                <span>{t('Found on this machine. It uses your subscription: no API key needed.')}</span>
                <span className="flex flex-wrap gap-1.5">
                  {found.map((entry) => (
                    <Button key={entry.path} size="sm" onClick={() => void addDetected(entry.preset, entry.path)}>
                      {t('Use {name}', { name: entry.label.replace(/ \(.*\)$/, '') })}
                    </Button>
                  ))}
                  <Button size="sm" variant="ghost" onClick={() => set(tab, 'models')}>
                    {t('Other models')}
                  </Button>
                </span>
              </>
            ) : (
              <span className="flex items-center justify-between gap-2">
                <span>{t('Add one in the Models tab.')}</span>
                <Button size="sm" variant="outline" onClick={() => set(tab, 'models')}>
                  {t('Open Models')}
                </Button>
              </span>
            )}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}
