import { Check, Monitor } from 'lucide-react'
import { useTheme } from '@/app/providers/theme-provider'
import { Button } from '@/components/ui/button'
import { DARK_THEMES, LIGHT_THEMES, THEMES } from '@/lib/themes'
import { cn } from '@/lib/cn'

type Theme = (typeof THEMES)[number]

/**
 * Theme card. Hovering or focusing previews the palette on the real UI without
 * saving it; clicking commits the choice. `aria-pressed` reflects the saved
 * theme, never the preview.
 */
function ThemeCard({ theme }: { theme: Theme }) {
  const { theme: saved, setTheme, previewTheme, previewing } = useTheme()
  const isSaved = saved === theme.id
  const isPreviewing = previewing === theme.id

  return (
    <button
      type="button"
      onClick={() => setTheme(theme.id)}
      onMouseEnter={() => previewTheme(theme.id)}
      onMouseLeave={() => previewTheme(null)}
      onFocus={() => previewTheme(theme.id)}
      onBlur={() => previewTheme(null)}
      aria-pressed={isSaved}
      className={cn(
        'group flex flex-col gap-2 rounded-xl border p-2.5 text-start transition-colors',
        isSaved ? 'border-brand ring-1 ring-brand/40' : 'border-line hover:border-line-strong',
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border p-2"
        style={{
          backgroundColor: theme.preview.canvas,
          borderColor: theme.mode === 'dark' ? '#ffffff1f' : '#00000012',
        }}
      >
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-6 rounded-full" style={{ backgroundColor: theme.preview.brand }} />
          <span
            className="h-1.5 w-3 rounded-full opacity-60"
            style={{ backgroundColor: theme.preview.ink }}
          />
        </span>
        <span className="flex items-end gap-1">
          <span className="h-5 flex-1 rounded" style={{ backgroundColor: theme.preview.surface }} />
          <span
            className="h-8 w-5 rounded"
            style={{ backgroundColor: theme.preview.brand, opacity: 0.85 }}
          />
          <span className="h-6 flex-1 rounded" style={{ backgroundColor: theme.preview.surface }} />
        </span>
      </span>

      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-ink">{theme.name}</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-ink-subtle">
            {theme.description}
          </span>
        </span>
        {isSaved ? (
          <span className="mt-0.5 shrink-0 rounded-full bg-brand p-0.5 text-brand-ink">
            <Check className="size-3" aria-hidden="true" />
          </span>
        ) : isPreviewing ? (
          <span className="mt-0.5 shrink-0 text-[10px] font-medium uppercase tracking-wide text-ink-subtle">
            Preview
          </span>
        ) : null}
      </span>
    </button>
  )
}

function ThemeGroup({ title, themes }: { title: string; themes: readonly Theme[] }) {
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-subtle">{title}</h4>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {themes.map((theme) => (
          <ThemeCard key={theme.id} theme={theme} />
        ))}
      </div>
    </div>
  )
}

export function ThemePicker() {
  const { theme, resolved, setTheme, previewTheme } = useTheme()
  const followingSystem = theme === 'system'

  return (
    <div className="space-y-4" onMouseLeave={() => previewTheme(null)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-subtle">
          Hover a palette to preview it on this page before applying.
        </p>
        <Button
          variant={followingSystem ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => setTheme('system')}
          aria-pressed={followingSystem}
          leftIcon={<Monitor className="size-4" aria-hidden="true" />}
        >
          Match system
        </Button>
      </div>

      <ThemeGroup title="Light" themes={LIGHT_THEMES} />
      <ThemeGroup title="Dark" themes={DARK_THEMES} />

      <p className="text-xs text-ink-subtle" role="status">
        {followingSystem
          ? `Following your device appearance — currently ${resolved}.`
          : 'Saved on this device and restored every time you open KharchFlow.'}
      </p>
    </div>
  )
}
