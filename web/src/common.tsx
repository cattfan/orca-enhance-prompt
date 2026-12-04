// Pieces every section of the web panel uses: notices as toasts, section headings, help icons, and a
// small Select wrapper over shadcn's.
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { read, set } from 'orca'
import { ChevronDownIcon, InfoIcon } from 'lucide-react'
import { toast, Toaster } from 'sonner'
import { t } from '../../src/i18n.ts'
import { runNoticeAction } from '../../src/panel/actions.ts'
import { notice } from '../../src/panel/state.ts'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/**
 * The panel's notices (the shared `notice` atom) as toasts at the bottom: each one is shown once and
 * the atom is emptied. Neutral colours from the theme; errors stay longer.
 */
export function Notices() {
  const current = read(notice)
  useEffect(() => {
    if (!current) return
    const show = { success: toast.success, danger: toast.error, warning: toast.warning, neutral: toast.info }[current.tone]
    // A notice with a button (Undo, send anyway) stays long enough to be read and pressed, and so
    // does one that says something went another way than asked (an error, a warning: why a prompt
    // was not sent by itself is three sentences).
    const action = current.action
    show(current.text, {
      duration: current.tone === 'danger' || current.tone === 'warning' || action ? 8000 : 4000,
      ...(action ? { action: { label: action.label, onClick: () => void runNoticeAction(action.run) } } : {})
    })
    set(notice, null)
  }, [current])
  return (
    <Toaster
      position="bottom-center"
      theme={document.documentElement.classList.contains('dark') ? 'dark' : 'light'}
      closeButton
      containerAriaLabel={t('Notifications')}
      toastOptions={{ className: 'text-[13px]', closeButtonAriaLabel: t('Close') }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          '--width': 'min(356px, calc(100vw - 24px))'
        } as React.CSSProperties
      }
    />
  )
}

/** An icon-only button that names itself on hover (and to screen readers). */
export function IconAction({
  label,
  children,
  onClick,
  disabled,
  className,
  variant = 'ghost'
}: {
  label: string
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
  variant?: 'ghost' | 'outline' | 'default' | 'secondary' | 'destructive'
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" size="icon" variant={variant} aria-label={label} disabled={disabled} onClick={onClick} className={cn('size-7', className)}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function Hint({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={text} className="text-muted-foreground hover:text-foreground inline-flex">
          <InfoIcon className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{text}</TooltipContent>
    </Tooltip>
  )
}

export function Section({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 px-0.5">
        <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{title}</h3>
        {hint ? <Hint text={hint} /> : null}
      </div>
      {children}
    </section>
  )
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className="text-muted-foreground text-xs font-medium">{label}</span>
      {children}
    </label>
  )
}

/**
 * A settings card: a title over a bordered list of rows (divided). An action beside the title goes
 * under it, still at the right, where the two do not fit on one row (a narrow sidebar).
 */
export function Group({ title, hint, action, children }: { title?: string; hint?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{title}</h3>
            {hint ? <Hint text={hint} /> : null}
          </div>
          {action ? <div className="ml-auto">{action}</div> : null}
        </div>
      ) : null}
      <div className="bg-card divide-y overflow-hidden rounded-xl border">{children}</div>
    </section>
  )
}

/** One row of a Group: what it is (and a muted line under it), the control on the right. */
export function Row({ title, description, control, className, children }: { title?: ReactNode; description?: ReactNode; control?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-2 px-3 py-2.5', className)}>
      {title || control ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {title ? <div className="text-sm font-medium">{title}</div> : null}
            {description ? <div className="text-muted-foreground text-xs">{description}</div> : null}
          </div>
          {control ? <div className="shrink-0">{control}</div> : null}
        </div>
      ) : null}
      {children}
    </div>
  )
}

/** A row of mutually exclusive choices (a segmented control). */
export function Segmented({ value, options, onChange, label }: { value: string; options: Option[]; onChange: (value: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="bg-muted grid gap-0.5 rounded-lg p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'truncate rounded-md px-2 py-1 text-xs font-medium transition-colors',
            option.value === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export type Option = { value: string; label: string }

/**
 * shadcn's Select from a list of options. The picked option's text is also the picker's `title`:
 * a value longer than the picker is cut at its edge, and hovering it says the whole of it.
 */
export function Pick({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  className,
  onOpen
}: {
  label: string
  value: string | undefined
  options: Option[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  /** Called each time the list opens (to reload it). */
  onOpen?: () => void
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled} onOpenChange={(open) => (open ? onOpen?.() : undefined)}>
      <SelectTrigger size="sm" aria-label={label} title={options.find((option) => option.value === value)?.label} className={cn('w-full min-w-0', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      {/* No height of its own: the list takes the room Radix reports, and its arrows show where that is too little. */}
      <SelectContent position="popper">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** What `useMoreBelow` knows of its box: whether it scrolls at all, and whether more of it is below what it shows. */
export type Cut = { ref: (box: HTMLElement | null) => void; box: HTMLElement | null; scrolls: boolean; below: boolean }

/**
 * Watches a box that scrolls on its own (a capped height, or the room a dialog leaves it). The panel
 * draws no scrollbar (index.css), so such a box says nothing by itself that it goes on: `MoreBelow`
 * says it under the box. `watch`: what changes the box's content without changing its size.
 */
export function useMoreBelow(...watch: unknown[]): Cut {
  const [box, setBox] = useState<HTMLElement | null>(null)
  const [cut, setCut] = useState({ scrolls: false, below: false })
  useLayoutEffect(() => {
    if (!box) return
    const check = () => {
      const scrolls = box.scrollHeight - box.clientHeight > 1
      const below = scrolls && box.scrollHeight - box.scrollTop - box.clientHeight > 1
      setCut((was) => (was.scrolls === scrolls && was.below === below ? was : { scrolls, below }))
    }
    check()
    box.addEventListener('scroll', check, { passive: true })
    box.addEventListener('input', check)
    const sizes = new ResizeObserver(check)
    sizes.observe(box)
    for (const child of Array.from(box.children)) sizes.observe(child)
    return () => {
      box.removeEventListener('scroll', check)
      box.removeEventListener('input', check)
      sizes.disconnect()
    }
  }, [box, ...watch])
  return { ref: setBox, box, scrolls: box ? cut.scrolls : false, below: box ? cut.below : false }
}

/**
 * The cue under a box that is cut (`useMoreBelow`): a line and "More below" while more of the box is
 * below what it shows; once its end is in view, the line's room stays empty, so nothing jumps. Flat,
 * as everything in this panel: a fade would be a gradient.
 */
export function MoreBelow({ cut }: { cut: Cut }) {
  if (!cut.scrolls) return null
  return (
    <div
      data-cue="more-below"
      aria-hidden
      className={cn('text-muted-foreground flex shrink-0 items-center justify-center gap-1 border-t pt-1 text-[11px] leading-none', !cut.below && 'invisible')}
    >
      <ChevronDownIcon className="size-3" />
      {t('More below')}
    </div>
  )
}

export const megabytes = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
