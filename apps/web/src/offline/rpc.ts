/**
 * Replaying a queued RPC.
 *
 * The outbox stores an RPC call as plain data — a name plus an argument object
 * written on the device before the request could leave it — so the exact
 * argument tuple the generated database types expect cannot be recovered from
 * `OutboxOp` alone. Every replayable function therefore gets a small Zod
 * schema: the stored payload is parsed into the precise argument type and only
 * then handed to `supabase.rpc()`.
 *
 * That removes the `rpcName as never` / `payload as never` casts the audit
 * found, without weakening them: an unknown function name is rejected before
 * the call, and a corrupt or truncated payload fails loudly instead of being
 * sent to the database.
 */

import { z } from 'zod'
import { supabase } from '@/lib/supabase'

/** `public.delete_category(p_category_id, p_reassign_to_category_id)` — migration 003. */
const deleteCategoryArgs = z.object({
  p_category_id: z.string().min(1),
  p_reassign_to_category_id: z.string().min(1).optional(),
})

/** `public.delete_account_with_data(p_account_id, p_transfer_to_account_id)` — migration 009. */
const deleteAccountWithDataArgs = z.object({
  p_account_id: z.string().min(1),
  p_transfer_to_account_id: z.string().min(1).nullable(),
})

/** Every RPC the offline outbox is allowed to replay. */
export type ReplayableRpc = 'delete_category' | 'delete_account_with_data'

/** What the caller needs from PostgREST: a `PostgrestError` or nothing. */
type RpcResponse = PromiseLike<{ error: { message: string } | null }>

type RpcHandler = (payload: Record<string, unknown> | null) => RpcResponse

function parseOrThrow<S extends z.ZodTypeAny>(
  name: string,
  schema: S,
  payload: Record<string, unknown> | null,
): z.output<S> {
  const result = schema.safeParse(payload ?? {})
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => (issue.path.length ? issue.path.join('.') : 'payload'))
      .join(', ')
    throw new Error(`The saved ${name} request is missing usable arguments (${problems}).`)
  }
  return result.data
}

const RPC_HANDLERS: Record<ReplayableRpc, RpcHandler> = {
  delete_category: (payload) => {
    const args = parseOrThrow('delete_category', deleteCategoryArgs, payload)
    return supabase.rpc('delete_category', args)
  },
  delete_account_with_data: (payload) => {
    const args = parseOrThrow('delete_account_with_data', deleteAccountWithDataArgs, payload)
    return supabase.rpc('delete_account_with_data', args)
  },
}

/** True when the outbox knows how to replay this function. */
export function isReplayableRpc(name: string): name is ReplayableRpc {
  return Object.prototype.hasOwnProperty.call(RPC_HANDLERS, name)
}

/**
 * Replay one queued RPC. A PostgREST error or an unusable payload rejects, so
 * the sync loop can classify the failure and keep the operation queued.
 */
export async function replayRpc(
  name: string,
  payload: Record<string, unknown> | null,
): Promise<void> {
  if (!isReplayableRpc(name)) {
    throw new Error(`"${name}" is not an offline-replayable database function.`)
  }
  await RPC_HANDLERS[name](payload)
}
