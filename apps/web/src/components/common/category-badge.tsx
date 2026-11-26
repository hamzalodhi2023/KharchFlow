import { CategoryIcon } from './category-icon'
import { cn } from '@/lib/cn'

interface CategoryBadgeProps {
  name: string
  color?: string | null
  icon?: string | null
  className?: string
}

export function CategoryBadge({ name, color, icon, className }: CategoryBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-canvas px-2 py-0.5 text-xs font-medium text-ink',
        className,
      )}
    >
      {icon ? (
        <CategoryIcon name={icon} color={color} className="size-3" />
      ) : (
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: color ?? '#64748B' }}
          aria-hidden="true"
        />
      )}
      <span className="truncate">{name}</span>
    </span>
  )
}
