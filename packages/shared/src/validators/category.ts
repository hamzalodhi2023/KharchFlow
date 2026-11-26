import { z } from 'zod'
import { CATEGORY_TYPES, MAX_CATEGORY_NAME_LENGTH } from '../constants/domain'
import { colorSchema, nonEmptyText } from './common'

export const categorySchema = z.object({
  name: nonEmptyText(1, MAX_CATEGORY_NAME_LENGTH, 'Category name'),
  type: z.enum(CATEGORY_TYPES, { errorMap: () => ({ message: 'Choose a category type' }) }),
  color: colorSchema,
  icon: nonEmptyText(1, 40, 'Icon'),
})

export type CategoryInput = z.infer<typeof categorySchema>

export const deleteCategorySchema = z.object({
  category_id: z.string().uuid(),
  reassign_to_category_id: z.string().uuid().nullable().optional(),
})

export type DeleteCategoryInput = z.infer<typeof deleteCategorySchema>
