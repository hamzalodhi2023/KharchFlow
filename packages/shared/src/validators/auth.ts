import { z } from 'zod'
import { CURRENCIES, SUPPORTED_TIMEZONES } from '../constants/domain'
import { currencyCodeSchema, nonEmptyText } from './common'

const emailSchema = z
  .string()
  .trim()
  .min(3, 'Email is required')
  .max(320, 'Email is too long')
  .email('Enter a valid email address')
  .transform((value) => value.toLowerCase())

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be 72 characters or fewer')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number')

export const registerSchema = z
  .object({
    full_name: nonEmptyText(2, 120, 'Full name'),
    email: emailSchema,
    password: passwordSchema,
    confirm_password: z.string().min(1, 'Confirm your password'),
  })
  .superRefine((values, ctx) => {
    if (values.password !== values.confirm_password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirm_password'],
        message: 'Passwords do not match',
      })
    }
  })

export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
})

export type LoginInput = z.infer<typeof loginSchema>

export const forgotPasswordSchema = z.object({
  email: emailSchema,
})

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirm_password: z.string().min(1, 'Confirm your password'),
  })
  .superRefine((values, ctx) => {
    if (values.password !== values.confirm_password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirm_password'],
        message: 'Passwords do not match',
      })
    }
  })

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: passwordSchema,
    confirm_password: z.string().min(1, 'Confirm your new password'),
  })
  .superRefine((values, ctx) => {
    if (values.new_password !== values.confirm_password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirm_password'],
        message: 'Passwords do not match',
      })
    }
    if (values.current_password === values.new_password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['new_password'],
        message: 'Choose a password different from the current one',
      })
    }
  })

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

const supportedCurrencyCodes = CURRENCIES.map((currency) => currency.code)

export const profileSettingsSchema = z.object({
  full_name: nonEmptyText(2, 120, 'Full name'),
  preferred_currency: z
    .string()
    .refine((value) => supportedCurrencyCodes.includes(value), 'Choose a supported currency')
    .or(currencyCodeSchema),
  timezone: z
    .string()
    .refine((value) => SUPPORTED_TIMEZONES.includes(value), 'Choose a supported timezone'),
})

export type ProfileSettingsInput = z.infer<typeof profileSettingsSchema>
