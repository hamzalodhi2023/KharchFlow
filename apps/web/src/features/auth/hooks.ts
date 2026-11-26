import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ProfileSettingsInput } from '@spendwise/shared'
import { queryKeys } from '@/lib/query-client'
import { fetchProfile, updateProfile } from '@/services/profile'
import { useAuth } from './auth-context'

export function useProfileQuery() {
  const { user } = useAuth()
  return useQuery({
    queryKey: queryKeys.profile(user?.id ?? 'anonymous'),
    queryFn: () => fetchProfile(user!.id),
    enabled: Boolean(user),
    staleTime: 5 * 60_000,
  })
}

export function useUpdateProfile() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: ProfileSettingsInput) => {
      if (!user) throw new Error('Your session has expired. Please sign in again.')
      return updateProfile(user.id, input)
    },
    onSuccess: (profile) => {
      client.setQueryData(queryKeys.profile(profile.id), profile)
    },
  })
}
