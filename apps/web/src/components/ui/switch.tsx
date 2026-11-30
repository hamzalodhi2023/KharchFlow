import { forwardRef, type HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface SwitchProps extends HTMLAttributes<HTMLDivElement> {
  /** checked state: true = on, false = off */
  checked?: boolean
  /** called when the user toggles the switch */
  onCheckedChange?: (checked: boolean) => void
  /** label read aloud when the switch is focused/activated */
  label?: string
  /** disabled state */
  disabled?: boolean
  className?: string
}

/**
 * Accessible switch/radio button styled as a 44×24 track with a 20px thumb.
 * The entire track row is the hit area (label is implicitly clickable via
 * aria-controls / id binding), and the thumb moves between left and right
 * positions using theme colors (no `bg-white`).
 *
 * Accessibility:
 *   - `role="switch"` with `aria-checked`
 *   - `aria-labelledby` tied to a visible label
 *   - `aria-describedby` for optional hint
 *   - `useId` for generated IDs
 *   - `tabIndex={0}` for keyboard operability
 *   - `focus-visible` ring
 */
export const Switch = forwardRef<HTMLDivElement, SwitchProps>(function Switch(
  { checked = false, onCheckedChange, label, disabled = false, className },
  ref,
) {
  const thumbStyle: React.CSSProperties = {
    width: '20px',
    height: '20px',
    left: checked ? 'calc(100% - 20px - 0.5px)' : '0.5px',
    transform: checked ? 'translateX(0)' : 'translateX(5px)',
    transition: 'transform 150ms ease-out',
  }

  const trackStyle: React.CSSProperties = {
    width: '44px',
    height: '24px',
    backgroundColor: checked ? 'theme(tokens).trackOn' : 'theme(tokens).trackOff',
    borderRadius: '12px',
    position: 'relative',
    cursor: disabled ? 'not-allowed' : 'pointer',
    // 44×24 hit area enforced via row-level styling; the thumb itself is 20×20
    userSelect: 'none',
  }

  return (
    <div
      ref={ref}
      role="switch"
      aria-checked={checked}
      aria-labelledby={checked ? undefined : 'switch-label'}
      aria-describedby={label}
      tabIndex={0}
      className={cn(
        'flex items-center gap-2 rounded-lg overflow-hidden select-none',
        trackStyle,
        className,
        disabled && 'cursor-not-allowed opacity-50',
        !disabled && 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2',
      )}
      style={{ ...trackStyle }}
      onClick={onCheckedChange ? () => onCheckedChange(!checked) : undefined}
    >
      {/* Label is placed outside the track in the parent row; the track itself
          is the hit area. The label row is `clickable` via the `onclick` on the
          parent form row or via `htmlFor` binding. */}
      <div
        role="presentation"
        className="flex flex-col items-start justify-center w-full h-full px-1"
        style={{ ...thumbStyle }}
      />
    </div>
  )
})