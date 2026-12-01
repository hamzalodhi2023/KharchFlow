import type {
  RecurringStatus,
  RecurringTransaction,
  RecurringTransactionInput,
  Transaction,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { newId, nowIso, runDelete, runInsert, runRead, runUpdate } from '@/offline/api'
import { localRecurringTransactions } from '@/offline/local'
import { occurrenceTransactionId } from '@/lib/deterministic-id'
import { occurrenceAt } from '@/features/recurring/schedule'
import { optionalText, requireUserId } from './session'

function payloadFromInput(input: RecurringTransactionInput, userId: string) {
  return {
    user_id: userId,
    title: input.title.trim(),
    description: optionalText(input.description),
    amount: input.amount,
    type: input.type,
    account_id: input.account_id,
    category_id: input.category_id,
    payment_method: input.payment_method ?? null,
    frequency: input.frequency,
    start_date: input.start_date,
    end_date: input.end_date ?? null,
    next_occurrence_date: input.start_date,
  }
}

export async function fetchRecurringTransactions(): Promise<RecurringTransaction[]> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .select('*')
        .order('next_occurrence_date', { ascending: true })
      if (error) throw error
      return (data ?? []) as RecurringTransaction[]
    },
    () => localRecurringTransactions(userId),
  )
}

export async function createRecurringTransaction(
  input: RecurringTransactionInput,
): Promise<RecurringTransaction> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const timestamp = nowIso()
  const localRow: RecurringTransaction = {
    id: newId(),
    ...payload,
    last_run_on: null,
    status: 'active',
    created_at: timestamp,
    updated_at: timestamp,
  }

  return runInsert<RecurringTransaction>({
    userId,
    table: 'recurring_transactions',
    row: localRow,
    server: async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error
      return data as RecurringTransaction
    },
  })
}

export async function updateRecurringTransaction(
  id: string,
  input: RecurringTransactionInput,
): Promise<RecurringTransaction> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const { user_id: _ignored, next_occurrence_date, ...writable } = payload
  void _ignored
  void next_occurrence_date

  // A changed anchor or cadence starts a fresh sequence. Already generated
  // occurrences keep their deterministic ids, so re-walking the sequence can
  // never create a second transaction for the same date.
  const patch = { ...writable }

  return runUpdate<RecurringTransaction>({
    userId,
    table: 'recurring_transactions',
    id,
    patch,
    server: async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as RecurringTransaction
    },
  })
}

export async function setRecurringStatus(
  id: string,
  status: RecurringStatus,
): Promise<RecurringTransaction> {
  const userId = await requireUserId()
  return runUpdate<RecurringTransaction>({
    userId,
    table: 'recurring_transactions',
    id,
    patch: { status },
    server: async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .update({ status })
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as RecurringTransaction
    },
  })
}

export async function deleteRecurringTransaction(id: string): Promise<void> {
  const userId = await requireUserId()
  return runDelete({
    userId,
    table: 'recurring_transactions',
    id,
    server: async () => {
      const { error } = await supabase.from('recurring_transactions').delete().eq('id', id)
      if (error) throw error
    },
  })
}

/**
 * Advance the schedule after a run. This is an ordinary queued update, which is
 * what makes offline catch-up safe: the new date is in the local mirror before
 * the next render, and it uploads with the rest of the outbox.
 */
export async function recordRecurringRun(
  id: string,
  nextOccurrenceDate: string,
  lastRunOn: string,
): Promise<RecurringTransaction> {
  const userId = await requireUserId()
  const patch = { next_occurrence_date: nextOccurrenceDate, last_run_on: lastRunOn }

  return runUpdate<RecurringTransaction>({
    userId,
    table: 'recurring_transactions',
    id,
    patch,
    server: async () => {
      const { data, error } = await supabase
        .from('recurring_transactions')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as RecurringTransaction
    },
  })
}

/**
 * Create the transaction for one occurrence.
 *
 * The id is derived from the schedule and the date, so this is idempotent by
 * construction: running the processor twice, on two devices, or replaying a
 * queued insert all converge on the same single row.
 */
export async function createRecurringOccurrence(
  schedule: RecurringTransaction,
  occurrenceDate: string,
): Promise<Transaction> {
  const userId = await requireUserId()
  const id = occurrenceTransactionId(schedule.id, occurrenceDate)
  const timestamp = nowIso()
  const localRow: Transaction = {
    id,
    user_id: userId,
    account_id: schedule.account_id,
    transfer_account_id: null,
    category_id: schedule.category_id,
    title: schedule.title,
    amount: schedule.amount,
    type: schedule.type,
    description: schedule.description,
    payment_method: schedule.payment_method,
    transaction_date: occurrenceDate,
    notes: null,
    created_at: timestamp,
    updated_at: timestamp,
  }

  return runInsert<Transaction>({
    userId,
    table: 'transactions',
    row: localRow,
    server: async () => {
      const { data, error } = await supabase
        .from('transactions')
        .insert({
          id,
          user_id: userId,
          account_id: schedule.account_id,
          category_id: schedule.category_id,
          title: schedule.title,
          amount: schedule.amount,
          type: schedule.type,
          description: schedule.description,
          payment_method: schedule.payment_method,
          transaction_date: occurrenceDate,
        })
        .select('*')
        .single()
      if (error) throw error
      return data as Transaction
    },
  })
}

/** The first occurrence on or after a date, for previewing a new schedule. */
export function firstOccurrenceOnOrAfter(
  startDate: string,
  frequency: RecurringTransactionInput['frequency'],
  date: string,
): string {
  let index = 0
  for (; index < 4800; index += 1) {
    const candidate = occurrenceAt(startDate, frequency, index)
    if (candidate >= date) return candidate
  }
  return startDate
}
