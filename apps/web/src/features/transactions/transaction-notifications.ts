/**
 * Notifications for transaction writes.
 *
 * A successful create, update or delete always ends here, which is the only
 * place a transaction alert is raised. Keeping this out of the form means the
 * same feedback (and sound) fires no matter which screen started the write.
 */

import type { TransactionInput } from '@spendwise/shared'
import { pushNotification } from '@/features/notifications/store'

export type TransactionChange = 'created' | 'updated' | 'deleted'

interface TransactionSummary {
  title?: string
  type?: TransactionInput['type']
}

function describe(transaction: TransactionSummary): string {
  const title = transaction.title?.trim() || 'Transaction'
  return transaction.type ? `“${title}” (${transaction.type})` : `“${title}”`
}

export function notifyTransactionChange(
  change: TransactionChange,
  transaction: TransactionSummary,
): void {
  if (change === 'created') {
    pushNotification({
      title: 'Transaction added',
      message: `Saved ${describe(transaction)}.`,
      tone: 'success',
    })
    return
  }

  if (change === 'updated') {
    pushNotification({
      title: 'Transaction updated',
      message: `Updated ${describe(transaction)}.`,
      tone: 'success',
    })
    return
  }

  pushNotification({
    title: 'Transaction deleted',
    message: transaction.title?.trim()
      ? `“${transaction.title.trim()}” was deleted. Balances and budgets were updated.`
      : 'The transaction was deleted. Balances and budgets were updated.',
    tone: 'success',
  })
}
