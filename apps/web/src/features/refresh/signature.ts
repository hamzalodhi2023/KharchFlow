/** Change-detection for a refresh, kept pure so it can be tested directly. */

import type { OfflineSnapshot } from '@/offline/db'

type Row = { id: string; updated_at?: string | null }

function summarize(rows: Row[]): string {
  const latest = rows
    .map((row) => row.updated_at ?? '')
    .sort()
    .at(-1)
  return `${rows.length}:${latest ?? ''}`
}

/**
 * A stable fingerprint of everything a refresh can change. Pulling identical
 * server data leaves the fingerprint unchanged, which is how the UI can say
 * "already up to date" honestly instead of guessing.
 */
export function dataSignature(snapshot: OfflineSnapshot): string {
  return [
    summarize(snapshot.accounts as Row[]),
    summarize(snapshot.transactions as Row[]),
    summarize(snapshot.budgets as Row[]),
    summarize(snapshot.categories as Row[]),
  ].join('|')
}
