import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Brand } from '@/components/common/brand'

interface MobileDrawerProps {
  open: boolean
  onClose: () => void
  children: ReactNode
}

/** Off-canvas navigation: Escape closes, focus moves in and scroll is locked. */
export function MobileDrawer({ open, onClose, children }: MobileDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = originalOverflow
      document.removeEventListener('keydown', handleKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        className="absolute inset-y-0 start-0 flex w-[86%] max-w-xs flex-col border-e border-line bg-surface shadow-pop animate-in-up"
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <Brand to="/dashboard" />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
            aria-label="Close navigation"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
