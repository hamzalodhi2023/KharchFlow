import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '@/components/common/brand'
import { buttonStyles } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-5 text-center">
      <Brand />
      <span className="rounded-full bg-brand-soft p-3 text-brand">
        <Compass className="size-6" aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-2xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 max-w-sm text-sm text-ink-muted">
          The page you were looking for does not exist or may have moved.
        </p>
      </div>
      <div className="flex gap-2">
        <Link to="/dashboard" className={buttonStyles()}>
          Go to dashboard
        </Link>
        <Link to="/" className={buttonStyles({ variant: 'outline' })}>
          Back to home
        </Link>
      </div>
    </div>
  )
}
