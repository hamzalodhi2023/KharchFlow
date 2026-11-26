import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

const controlBase =
  'w-full rounded-lg border bg-surface text-ink placeholder:text-ink-subtle ' +
  'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ' +
  'focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25'

const invalidClasses = 'border-critical/70 focus:border-critical focus:ring-critical/25'
const validClasses = 'border-line-strong'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(controlBase, 'h-10 px-3 text-sm', invalid ? invalidClasses : validClasses, className)}
      {...props}
    />
  )
})

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid, rows = 3, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(controlBase, 'resize-y px-3 py-2 text-sm', invalid ? invalidClasses : validClasses, className)}
      {...props}
    />
  )
})

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, invalid, children, ...props },
  ref,
) {
  return (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(
          controlBase,
          'h-10 appearance-none pl-3 pr-9 text-sm',
          invalid ? invalidClasses : validClasses,
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle"
        aria-hidden="true"
      />
    </div>
  )
})

interface FieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  required?: boolean
  className?: string
  children: ReactNode
}

/** Label + control + hint/error, wired for screen readers. */
export function Field({ label, htmlFor, hint, error, required, className, children }: FieldProps) {
  const generatedId = useId()
  const id = htmlFor ?? generatedId
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required ? <span className="ml-0.5 text-critical">*</span> : null}
      </label>
      <div data-describedby={describedBy}>{children}</div>
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-critical" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** Inline validation message used outside a Field wrapper. */
export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p className="text-xs font-medium text-critical" role="alert">
      {children}
    </p>
  )
}
