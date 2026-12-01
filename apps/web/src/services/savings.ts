import type {
  GoalStatus,
  SavingsContribution,
  SavingsContributionInput,
  SavingsGoal,
  SavingsGoalInput,
} from '@spendwise/shared'
import { supabase } from '@/lib/supabase'
import { newId, nowIso, runDelete, runInsert, runRead, runUpdate } from '@/offline/api'
import { localSavingsContributions, localSavingsGoals } from '@/offline/local'
import { optionalText, requireUserId } from './session'

export interface SavingsData {
  goals: SavingsGoal[]
  contributions: SavingsContribution[]
}

export async function fetchSavingsData(): Promise<SavingsData> {
  const userId = await requireUserId()
  return runRead(
    async () => {
      const [goalsResult, contributionsResult] = await Promise.all([
        supabase.from('savings_goals').select('*').order('created_at', { ascending: true }),
        supabase
          .from('savings_contributions')
          .select('*')
          .order('contribution_date', { ascending: false }),
      ])
      if (goalsResult.error) throw goalsResult.error
      if (contributionsResult.error) throw contributionsResult.error
      return {
        goals: (goalsResult.data ?? []) as SavingsGoal[],
        contributions: (contributionsResult.data ?? []) as SavingsContribution[],
      }
    },
    async () => ({
      goals: await localSavingsGoals(userId),
      contributions: await localSavingsContributions(userId),
    }),
  )
}

export async function createSavingsGoal(input: SavingsGoalInput): Promise<SavingsGoal> {
  const userId = await requireUserId()
  const payload = {
    user_id: userId,
    name: input.name.trim(),
    description: optionalText(input.description),
    target_amount: input.target_amount,
    currency: input.currency,
    target_date: input.target_date ?? null,
  }
  const timestamp = nowIso()
  const localRow: SavingsGoal = {
    id: newId(),
    ...payload,
    status: 'active',
    created_at: timestamp,
    updated_at: timestamp,
  }

  return runInsert<SavingsGoal>({
    userId,
    table: 'savings_goals',
    row: localRow,
    server: async () => {
      const { data, error } = await supabase
        .from('savings_goals')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error
      return data as SavingsGoal
    },
  })
}

export async function updateSavingsGoal(
  id: string,
  input: SavingsGoalInput,
): Promise<SavingsGoal> {
  const userId = await requireUserId()
  const patch = {
    name: input.name.trim(),
    description: optionalText(input.description),
    target_amount: input.target_amount,
    currency: input.currency,
    target_date: input.target_date ?? null,
  }

  return runUpdate<SavingsGoal>({
    userId,
    table: 'savings_goals',
    id,
    patch,
    server: async () => {
      const { data, error } = await supabase
        .from('savings_goals')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as SavingsGoal
    },
  })
}

export async function setSavingsGoalStatus(
  id: string,
  status: GoalStatus,
): Promise<SavingsGoal> {
  const userId = await requireUserId()
  return runUpdate<SavingsGoal>({
    userId,
    table: 'savings_goals',
    id,
    patch: { status },
    server: async () => {
      const { data, error } = await supabase
        .from('savings_goals')
        .update({ status })
        .eq('id', id)
        .select('*')
        .single()
      if (error) throw error
      return data as SavingsGoal
    },
  })
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  const userId = await requireUserId()
  return runDelete({
    userId,
    table: 'savings_goals',
    id,
    server: async () => {
      const { error } = await supabase.from('savings_goals').delete().eq('id', id)
      if (error) throw error
    },
  })
}

/**
 * One deposit or withdrawal.
 *
 * The row id doubles as the idempotency key and is reused by the queued outbox
 * operation, so a retry after a lost response is rejected by the unique key
 * instead of adding the same money twice.
 */
export async function addSavingsContribution(
  input: SavingsContributionInput,
): Promise<SavingsContribution> {
  const userId = await requireUserId()
  const id = newId()
  const timestamp = nowIso()
  const payload = {
    user_id: userId,
    goal_id: input.goal_id,
    amount: input.amount,
    kind: input.kind,
    contribution_date: input.contribution_date,
    note: optionalText(input.note),
    idempotency_key: id,
  }
  const localRow: SavingsContribution = {
    id,
    ...payload,
    created_at: timestamp,
    updated_at: timestamp,
  }

  return runInsert<SavingsContribution>({
    userId,
    table: 'savings_contributions',
    row: localRow,
    server: async () => {
      const { data, error } = await supabase
        .from('savings_contributions')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error
      return data as SavingsContribution
    },
  })
}

/** Remove a mistaken contribution; used by the goal's history list. */
export async function deleteSavingsContribution(id: string): Promise<void> {
  const userId = await requireUserId()
  return runDelete({
    userId,
    table: 'savings_contributions',
    id,
    server: async () => {
      const { error } = await supabase.from('savings_contributions').delete().eq('id', id)
      if (error) throw error
    },
  })
}
