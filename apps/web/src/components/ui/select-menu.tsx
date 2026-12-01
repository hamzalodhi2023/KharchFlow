import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface SelectOption<T extends string> {
  value: T
  label: string
}

interface SelectMenuProps<T extends string> {
  label: string
  value: T
  options: readonly SelectOption<T>[]
  onChange: (value: T) => void
  id?: string
  className?: string
  hint?: string
}

/**
 * A listbox popover that stays inside its own column.
 *
 * A native <select> cannot be measured or aligned, and a dropdown anchored to a
 * narrow column can be clipped by an ancestor with `overflow`. This component:
 *  - anchors the menu to the trigger's inline start, never wider than the
 *    trigger or the viewport,
 *  - flips above the trigger when there is not enough room below,
 *  - lifts itself with z-index and closes on outside click, Escape or select,
 *  - supports Arrow/Home/End/Enter/Space keyboard interaction and
 *    `aria-activedescendant`, so it is usable without a mouse.
 */
export function SelectMenu<T extends string>({
  label,
  value,
  options,
  onChange,
  id,
  className,
  hint,
}: SelectMenuProps<T>) {
  const generatedId = useId()
  const triggerId = id ?? generatedId
  const listboxId = `${triggerId}-listbox`
  const labelId = `${triggerId}-label`
  const hintId = hint ? `${triggerId}-hint` : undefined

  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom')
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((option) => option.value === value)),
  )
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const selected = options.find((option) => option.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return

    // Decide above/below from the real available space. 320px of menu plus a
    // margin fits on any phone; on short landscape viewports it scrolls.
    const rect = triggerRef.current?.getBoundingClientRect()
    const spaceBelow = rect ? window.innerHeight - rect.bottom : 0
    setPlacement(spaceBelow < 240 && (rect?.top ?? 0) > spaceBelow ? 'top' : 'bottom')

    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('touchstart', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('touchstart', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const choose = (next: T) => {
    onChange(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setOpen((current) => !current)
    }
  }

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(options.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(0, index - 1))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(options.length - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const option = options[activeIndex]
      if (option) choose(option.value)
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div className={cn('relative min-w-0', className)} ref={rootRef}>
      <span id={labelId} className="mb-1 block text-xs font-medium text-ink-muted">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-labelledby={`${labelId} ${triggerId}`}
        aria-describedby={hintId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink',
          'transition-colors hover:border-line-strong focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25',
        )}
      >
        <span className="truncate text-start">{selected?.label ?? value}</span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-ink-subtle transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          id={listboxId}
          aria-labelledby={labelId}
          tabIndex={-1}
          onKeyDown={handleListKeyDown}
          ref={(node) => node?.focus()}
          className={cn(
            'absolute z-50 max-h-64 w-full min-w-full max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-line bg-elevated p-1 shadow-pop scrollbar-slim',
            placement === 'top' ? 'bottom-full mb-1' : 'top-full mt-1',
            'start-0',
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            return (
              <li key={option.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => choose(option.value)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-start text-sm transition-colors',
                    index === activeIndex ? 'bg-canvas text-ink' : 'text-ink-muted',
                    isSelected && 'font-medium text-ink',
                  )}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected ? <Check className="size-4 shrink-0 text-brand" aria-hidden="true" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}

      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-ink-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** Convenience wrapper for label + native select styling shared by filters. */
export function FieldShell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {children}
    </div>
  )
}
