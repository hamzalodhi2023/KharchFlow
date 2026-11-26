import { describe, expect, it } from 'vitest'
import { describeError, isDuplicateName } from './errors'

describe('describeError', () => {
  it('translates constraint and RLS codes into readable messages', () => {
    expect(describeError({ code: '23505', message: 'duplicate key value' })).toMatch(/already in use/)
    expect(describeError({ code: '23503', message: 'violates foreign key' })).toMatch(/still referenced/)
    expect(describeError({ code: '42501', message: 'permission denied' })).toMatch(/permission/)
    expect(describeError({ code: '23P01', message: 'conflicting key value' })).toMatch(/overlapping budget/)
  })

  it('explains auth failures in user terms', () => {
    expect(describeError({ message: 'Invalid login credentials' })).toBe('Incorrect email or password.')
    expect(describeError({ message: 'Email not confirmed' })).toMatch(/Confirm your email/)
  })

  it('falls back for unknown errors and empty input', () => {
    expect(describeError({ message: 'weird failure' })).toBe('weird failure')
    expect(describeError(null, 'Fallback message')).toBe('Fallback message')
    expect(describeError(new Error(''), 'Fallback message')).toBe('Fallback message')
  })

  it('detects duplicate-name conflicts', () => {
    expect(isDuplicateName({ code: '23505', message: 'duplicate' })).toBe(true)
    expect(isDuplicateName({ code: '23503', message: 'fk' })).toBe(false)
  })
})
