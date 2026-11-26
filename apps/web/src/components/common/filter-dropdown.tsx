import { useId } from 'react'
import { Select } from '@/components/ui/input'
import { cn } from '@/lib/cn'

export interface FilterOption {
  value: string
  label: string
}

interface FilterDropdownProps {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
  className?: string
  allLabel?: string
}

/** A compact labelled filter; an empty value means "all". */
export function FilterDropdown({
  label,
  value,
  options,
  onChange,
  className,
  allLabel,
}: FilterDropdownProps) {
  const id = useId()
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="h-9 text-sm">
        {allLabel ? <option value="">{allLabel}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  )
}
