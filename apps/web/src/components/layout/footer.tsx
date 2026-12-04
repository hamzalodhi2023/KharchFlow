import { Github, Globe, Linkedin } from 'lucide-react'
import { Link } from 'react-router-dom'

const FOOTER_SECTIONS = [
  {
    title: 'Product',
    links: [
      { to: '/features', label: 'Features' },
      { to: '/how-it-works', label: 'How It Works' },
      { to: '/security', label: 'Security' },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/about', label: 'About' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Support',
    links: [{ to: '/faq', label: 'FAQ' }],
  },
]

const SOCIAL_LINKS = [
  {
    href: 'https://github.com/hamzalodhi2023',
    label: 'GitHub profile of Hamza Khan Lodhi',
    Icon: Github,
  },
  {
    href: 'https://www.linkedin.com/in/hamzakhanlodhi/',
    label: 'LinkedIn profile of Hamza Khan Lodhi',
    Icon: Linkedin,
  },
  {
    href: 'https://hamza-khan-lodhi.netlify.app',
    label: 'Portfolio of Hamza Khan Lodhi',
    Icon: Globe,
  },
]

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-5 py-10">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Link to="/" className="inline-flex items-center font-semibold text-ink">
              <span className="text-lg tracking-tight">KharchFlow</span>
            </Link>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-ink-muted">
              A personal finance manager for people who want the numbers to add up.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-xs sm:flex sm:gap-12">
            {FOOTER_SECTIONS.map((section) => (
              <div key={section.title}>
                <p className="font-semibold text-ink">{section.title}</p>
                <ul className="mt-2 space-y-1.5 text-ink-muted">
                  {section.links.map((link) => (
                    <li key={link.to}>
                      <Link to={link.to} className="transition-colors hover:text-ink">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-3 px-5 py-4 text-xs text-ink-subtle sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} KharchFlow. All rights reserved.</p>
          <div className="flex flex-col items-center gap-2 sm:items-end">
            <p className="text-ink-muted">Designed &amp; Developed by Hamza Khan Lodhi</p>
            <div className="flex items-center gap-3">
              {SOCIAL_LINKS.map(({ href, label, Icon }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="text-ink-subtle transition-colors hover:text-ink"
                >
                  <Icon className="size-4" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  )
}
