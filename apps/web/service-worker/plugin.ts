/**
 * Build-time precaching for the service worker.
 *
 * `public/sw.js` used to be a static file, so it could only list the app shell
 * and discover hashed chunks lazily — a route chunk that had never been fetched
 * while online was simply unavailable offline. This plugin reads the real build
 * output and writes `dist/sw.js` with the complete asset list baked in, which
 * is what makes Dashboard, Transactions, Accounts, Budgets, Categories,
 * Analytics, Reports, Settings and the authentication screens work offline
 * after one successful online visit.
 */

import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'

/**
 * Identity of this build, shared by the client bundle (through Vite's
 * `define`) and `dist/build-id.json` (written below). A page uses it to tell
 * "the server is serving a newer build" apart from "this chunk is genuinely
 * missing", which is what decides whether one reload is justified.
 */
export const BUILD_ID = createHash('sha256')
  .update(`${Date.now()}:${Math.random()}`)
  .digest('hex')
  .slice(0, 12)

/** Static files the shell always needs, independent of the build output. */
const SHELL_ENTRIES = ['/', '/index.html']

/** Extensions that must be precached. Everything else in dist is disposable. */
const PRECACHEABLE = /\.(?:js|mjs|css|woff2?|ttf|png|jpg|jpeg|svg|webp|ico|webmanifest)$/

function walk(root: string, directory: string, out: string[]): void {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry)
    if (statSync(full).isDirectory()) {
      walk(root, full, out)
    } else {
      out.push(`/${relative(root, full).split(sep).join('/')}`)
    }
  }
}

function publicFiles(publicDir: string): string[] {
  const files: string[] = []
  if (publicDir) walk(publicDir, publicDir, files)
  return files.filter((file) => !file.endsWith('/sw.js'))
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 8)
}

export function spendwiseServiceWorker(): Plugin {
  let config: ResolvedConfig

  return {
    name: 'spendwise:service-worker',
    apply: 'build',

    configResolved(resolved) {
      config = resolved
    },

    writeBundle(options, bundle) {
      const outDir = options.dir ?? config.build.outDir
      const templatePath = join(config.root, 'service-worker', 'sw.js')
      const template = readFileSync(templatePath, 'utf8')

      if (!template.includes('__SW_CACHE_NAME__') || !template.includes('__SW_PRECACHE__')) {
        throw new Error(
          'service-worker/sw.js is missing its __SW_CACHE_NAME__/__SW_PRECACHE__ placeholders.',
        )
      }

      const built = Object.keys(bundle)
        .filter((fileName) => PRECACHEABLE.test(fileName))
        .map((fileName) => `/${fileName}`)

      const shell = readFileSync(join(outDir, 'index.html'), 'utf8')
      const entries = [...new Set([...SHELL_ENTRIES, ...publicFiles(config.publicDir), ...built])].sort()

      const output = template
        .replaceAll(
          '__SW_CACHE_NAME__',
          `spendwise-static-v4-${hash(`${shell}\n${entries.join('\n')}`)}`,
        )
        .replaceAll('__SW_PRECACHE__', JSON.stringify(entries, null, 2))

      writeFileSync(join(outDir, 'sw.js'), output)
      // Never precached: the client must read the *live* build id from the
      // network to decide whether a reload could help.
      writeFileSync(join(outDir, 'build-id.json'), JSON.stringify({ id: BUILD_ID }))
    },
  }
}
