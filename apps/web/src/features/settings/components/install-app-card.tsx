import { Download, Info } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { manualInstallInstructions } from '@/lib/pwa'
import { useInstallPrompt } from '@/hooks/use-install-prompt'

/**
 * Device-level install control. The native prompt is only available when the
 * browser captured `beforeinstallprompt`; everywhere else — iOS Safari, macOS
 * Safari, Android Firefox — the same card shows the browser's own steps.
 */
export function InstallAppCard() {
  const { canPrompt, installed, platform, supported, install } = useInstallPrompt()
  const instructions = manualInstallInstructions(platform)

  const handleInstall = async () => {
    const outcome = await install()
    if (outcome === 'accepted') toast.success('SpendWise installed')
  }

  return (
    <Card>
      <CardHeader
        title="Install app"
        description="Use SpendWise in its own window on your phone or desktop."
        action={installed ? <Badge tone="positive">Installed</Badge> : undefined}
      />
      <CardContent className="space-y-3">
        {installed ? (
          <p className="text-sm text-ink-muted">
            SpendWise is installed on this device and opens in its own window.
          </p>
        ) : canPrompt ? (
          <>
            <Button
              onClick={() => void handleInstall()}
              leftIcon={<Download className="size-4" aria-hidden="true" />}
            >
              Install app
            </Button>
            <p className="text-xs text-ink-subtle">
              Adds SpendWise to this device — no app store and no extra account needed.
            </p>
          </>
        ) : supported && instructions ? (
          <>
            <p className="text-sm text-ink-muted">
              This browser installs web apps from its own menu.
            </p>
            <div className="rounded-lg border border-line bg-canvas px-3 py-2.5">
              <p className="text-sm font-medium text-ink">{instructions.title}</p>
              <ol className="mt-1.5 list-decimal space-y-1 ps-5 text-sm text-ink-muted">
                {instructions.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          </>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
            <p>
              This browser cannot install web apps. Open SpendWise in Chrome, Edge or Safari to
              install it.
            </p>
          </div>
        )}

        <p className="text-xs text-ink-subtle">
          Installation only caches the app's static files — accounts, transactions and budgets are
          always loaded fresh from your Supabase session and never stored on the device.
        </p>
      </CardContent>
    </Card>
  )
}
