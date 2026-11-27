import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/app/providers/theme-provider'
import { cn } from '@/lib/cn'

/**
 * Quick light/dark switch in the top bar. It remembers the last palette used in
 * each mode, so a user who chose Ocean Blue and Midnight gets those back rather
 * than the defaults.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { mode, toggleMode } = useTheme()
  const next = mode === 'dark' ? 'light' : 'dark'
  const label = `Switch to ${next} theme`

  return (
    <button
      type="button"
      onClick={toggleMode}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted transition-colors hover:text-ink',
        className,
      )}
      aria-label={label}
      title={label}
    >
      {mode === 'dark' ? (
        <Sun className="size-4" aria-hidden="true" />
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </button>
  )
}
