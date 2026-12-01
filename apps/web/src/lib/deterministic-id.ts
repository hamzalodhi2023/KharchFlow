/**
 * Deterministic identifiers.
 *
 * A scheduled transaction, a goal contribution or a bill payment must keep the
 * same id every time it is computed — on this device, after a reload, and on a
 * second device that processed the same occurrence. Two properties follow:
 *
 *   - a retried insert hits the primary key (23505) instead of creating a
 *     second record, which the sync engine already treats as success
 *   - the id is a plain UUID, so Postgres accepts it without a new function
 *
 * The hash is FNV-1a over two independently seeded lanes. It is not a
 * cryptographic digest and does not need to be: it only has to be stable and
 * collision-resistant enough for a single user's schedule dates.
 */

function fnv1a(input: string, seed: number): string {
  let hash = seed >>> 0
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/** 32 hex characters derived from the parts, joined with a NUL separator. */
export function stableHash(...parts: string[]): string {
  const input = parts.join('\u0000')
  return (
    fnv1a(input, 0x811c9dc5) +
    fnv1a(input, 0x9e3779b9) +
    fnv1a(input, 0x85ebca6b) +
    fnv1a(input, 0xc2b2ae35)
  )
}

/**
 * A version-5-shaped UUID: same parts → same string, different parts → a
 * different string in practice. The version/variant nibbles are set so the
 * value is a valid UUID for `uuid` columns and for zod's `.uuid()` check.
 */
export function deterministicUuid(...parts: string[]): string {
  const hex = stableHash(...parts).split('')
  hex[12] = '5'
  hex[16] = ((Number.parseInt(hex[16] ?? '0', 16) & 0x3) | 0x8).toString(16)
  const value = hex.join('')
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20, 32)}`
}

/** The transaction a schedule creates for one occurrence date. */
export function occurrenceTransactionId(scheduleId: string, occurrenceDate: string): string {
  return deterministicUuid('recurring-transaction', scheduleId, occurrenceDate)
}

/** One payment record per bill and due date. */
export function billPaymentId(billId: string, dueDate: string): string {
  return deterministicUuid('bill-payment', billId, dueDate)
}
