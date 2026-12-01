import { cn } from '@/lib/cn'

export interface SwitchProps {
  id?: string
  checked: boolean
  onCheckedChange?: (checked: boolean) => void
  /** Accessible name; also used by a companion <label htmlFor={id}> row. */
  label: string
  disabled?: boolean
  className?: string
}

/**
 * A real, keyboard-operable switch.
 *
 * The visible track is the control itself (44×24px with a 20px thumb), styled
 * only with theme tokens so it is correct in every light and dark palette.
 * Disabled switches are genuinely inert: no state change, no focus ring colour
 * change, and the cursor explains why.
 */
export function Switch({
  id,
  checked,
  onCheckedChange,
  label,
  disabled = false,
  className,
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        checked ? 'border-brand bg-brand' : 'border-line-strong bg-line',
        disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer',
        className,
      )}
    >
      {/* Logical margin instead of a translate: the knob moves towards the end
          in both LTR and RTL without a direction-specific transform. */}
      <span
        className={cn(
          'pointer-events-none block size-5 rounded-full bg-surface shadow-sm transition-all duration-150',
          checked && 'ms-auto',
        )}
        aria-hidden="true"
      />
    </button>
  )
}

export interface SwitchFieldProps extends Omit<SwitchProps, 'className' | 'label'> {
  label: string
  description?: string
  /** Additional explanation, e.g. why a control is unavailable. */
  note?: string
  className?: string
}

/**
 * Label + description + switch on one row. The text is a real <label> for the
 * switch, so tapping the text toggles it, and the row wraps cleanly on narrow
 * screens instead of pushing the switch off the card.
 */
export function SwitchField({
  id,
  label,
  description,
  note,
  checked,
  onCheckedChange,
  disabled,
  className,
}: SwitchFieldProps) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="min-w-0 flex-1">
        <label
          htmlFor={id}
          className={cn(
            'block text-sm font-medium text-ink',
            disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer',
          )}
        >
          {label}
        </label>
        {description ? (
          <p className={cn('mt-0.5 text-xs', disabled ? 'text-ink-subtle' : 'text-ink-muted')}>
            {description}
          </p>
        ) : null}
        {note ? <p className="mt-1 text-[11px] text-ink-subtle">{note}</p> : null}
      </div>
      <Switch
        id={id}
        label={label}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="mt-0.5"
      />
    </div>
  )
}
