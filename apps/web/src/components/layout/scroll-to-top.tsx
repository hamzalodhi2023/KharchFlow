import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Route-level scroll restoration.
 *
 * A normal navigation starts at the top of the new page, while a navigation
 * that carries an `#section` hash scrolls to that section once the destination
 * page has rendered. `location.key` changes on Back/Forward too, so history
 * navigation restores the correct position instead of leaving the viewport
 * where the previous page ended.
 */
export function ScrollToTop() {
  const { pathname, hash, key } = useLocation()

  useEffect(() => {
    if (typeof window === 'undefined') return

    let frame = 0
    let attempts = 0
    const sectionId = hash ? decodeURIComponent(hash.replace(/^#/, '')) : ''

    const scroll = () => {
      if (sectionId) {
        const target = document.getElementById(sectionId)
        if (target) {
          target.scrollIntoView({ block: 'start' })
          return
        }
        // The destination page may still be painting its first frame.
        if (attempts++ < 10) {
          frame = window.requestAnimationFrame(scroll)
          return
        }
      }
      window.scrollTo({ top: 0, left: 0 })
    }

    frame = window.requestAnimationFrame(scroll)
    return () => window.cancelAnimationFrame(frame)
  }, [pathname, hash, key])

  return null
}
