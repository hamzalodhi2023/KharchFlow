import type { Bill, BillInput, BillPayment } from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { newId, nowIso, runDelete, runInsert, runRead, runUpdate } from '@/offline/api'
import { localBillPayments, localBills } from '@/offline/local'
import { billPaymentId } from '@/lib/deterministic-id'
import { advancedDueDate } from '@/features/bills/bill-status'
import { optionalText, requireUserId } from './session'

export interface BillsData {
  bills: Bill[]
  payments: BillPayment[]
}

function payloadFromInput(input: BillInput, userId: string) {
  return {
    user_id: userId,
    name: input.name.trim(),
    category_id: input.category_id ?? null,
    amount: input.amount ?? null,
    currency: input.currency,
    due_date: input.due_date,
    frequency: input.frequency,
    reminder_days_before: input.reminder_days_before,
    notes: optionalText(input.notes),
  }
}

export async function fetchBillsData(): Promise<BillsData> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const [billsResult, paymentsResult] = await Promise.all([
        supabase.from('bills').select('*').order('due_date', { ascending: true }),
        supabase.from('bill_payments').select('*').order('paid_on', { ascending: false }),
      ])
      if (billsResult.error) throw billsResult.error
      if (paymentsResult.error) throw paymentsResult.error
      return {
        bills: (billsResult.data ?? []) as Bill[],
        payments: (paymentsResult.data ?? []) as BillPayment[],
      }
    },
    async () => ({
      bills: await localBills(userId),
      payments: await localBillPayments(userId),
    }),
  )
}

export async function createBill(input: BillInput): Promise<Bill> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const timestamp = nowIso()
  const localRow: Bill = {
    id: newId(),
    ...payload,
    status: 'unpaid',
    created_at: timestamp,
    updated_at: timestamp,
  }

  return runInsert<Bill>({
    userId,
    table: 'bills',
    row: localRow,
    server: async () => {
      const { data, error } = await supabase.from('bills').insert(payload).select('*').single()
      if (error) throw error
      return data as Bill
    },
  })
}

export async function updateBill(id: string, input: BillInput): Promise<Bill> {
  const userId = await requireUserId()
  const payload = payloadFromInput(input, userId)
  const { user_id: _ignored, ...patch } = payload
  void _ignored

  return runUpdate<Bill>({
    userId,
    table: 'bills',
    id,
    patch,
    server: async () => {
      const { data, error } = await supabase
        .from('bills')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as Bill
    },
  })
}

export async function deleteBill(id: string): Promise<void> {
  const userId = await requireUserId()
  return runDelete({
    userId,
    table: 'bills',
    id,
    server: async () => {
      const { error } = await supabase.from('bills').delete().eq('id', id)
      if (error) throw error
    },
  })
}

/**
 * Mark the current due cycle paid.
 *
 * Two writes, both idempotent: a payment row keyed by (bill, due date) and the
 * bill itself (paid for a one-off, or moved to the next due date when it
 * repeats). Marking an already-paid cycle cannot add a second payment record.
 */
export async function markBillPaid(bill: Bill, paidOn: string): Promise<Bill> {
  const userId = await requireUserId()
  const timestamp = nowIso()
  const payment: BillPayment = {
    id: billPaymentId(bill.id, bill.due_date),
    user_id: userId,
    bill_id: bill.id,
    due_date: bill.due_date,
    amount: bill.amount,
    paid_on: paidOn,
    idempotency_key: `bill:${bill.id}:${bill.due_date}`,
    created_at: timestamp,
  }

  try {
    await runInsert<BillPayment>({
      userId,
      table: 'bill_payments',
      row: payment,
      server: async () => {
        const { data, error } = await supabase
          .from('bill_payments')
          .insert(payment)
          .select('*')
          .single()
        if (error) throw error
        return data as BillPayment
      },
    })
  } catch (error) {
    // Already paid for this cycle: the duplicate is the desired outcome, and
    // the bill still needs to advance if a previous attempt stopped halfway.
    const code = (error as { code?: string } | null)?.code
    if (code !== '23505') throw error
  }

  if (bill.frequency === 'once') {
    return runUpdate<Bill>({
      userId,
      table: 'bills',
      id: bill.id,
      patch: { status: 'paid' },
      server: async () => {
        const { data, error } = await supabase
          .from('bills')
          .update({ status: 'paid' })
          .eq('id', bill.id)
          .select('*')
          .single()
        if (error) throw error
        return data as Bill
      },
    })
  }

  const nextDueDate = advancedDueDate(bill.due_date, bill.frequency, bill.due_date)
  return runUpdate<Bill>({
    userId,
    table: 'bills',
    id: bill.id,
    patch: { due_date: nextDueDate, status: 'unpaid' },
    server: async () => {
      const { data, error } = await supabase
        .from('bills')
        .update({ due_date: nextDueDate, status: 'unpaid' })
        .eq('id', bill.id)
        .select('*')
        .single()
      if (error) throw error
      return data as Bill
    },
  })
}

/** Undo a mistaken "paid" on a one-off bill. */
export async function markBillUnpaid(bill: Bill): Promise<Bill> {
  const userId = await requireUserId()
  return runUpdate<Bill>({
    userId,
    table: 'bills',
    id: bill.id,
    patch: { status: 'unpaid' },
    server: async () => {
      const { data, error } = await supabase
        .from('bills')
        .update({ status: 'unpaid' })
        .eq('id', bill.id)
        .select('*')
        .single()
      if (error) throw error
      return data as Bill
    },
  })
}
