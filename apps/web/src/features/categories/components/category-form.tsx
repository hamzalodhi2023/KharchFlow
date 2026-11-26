import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AlertCircle } from 'lucide-react'
import {
  CATEGORY_COLOR_PALETTE,
  CATEGORY_ICON_OPTIONS,
  CATEGORY_TYPES,
  CATEGORY_TYPE_LABELS,
  categorySchema,
  type Category,
  type CategoryInput,
} from '@spendwise/shared'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { CategoryIcon } from '@/components/common/category-icon'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'
import { useCreateCategory, useUpdateCategory } from '../hooks'

interface CategoryFormProps {
  open: boolean
  onClose: () => void
  category?: Category | null
  defaultType?: CategoryInput['type']
}

export function CategoryForm({ open, onClose, category, defaultType = 'expense' }: CategoryFormProps) {
  const createCategory = useCreateCategory()
  const updateCategory = useUpdateCategory()
  const [formError, setFormError] = useState<string | null>(null)

  const isEditing = Boolean(category)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: '',
      type: defaultType,
      color: CATEGORY_COLOR_PALETTE[0]!,
      icon: CATEGORY_ICON_OPTIONS[0]!,
    },
  })

  const color = watch('color')
  const icon = watch('icon')

  useEffect(() => {
    if (!open) return
    setFormError(null)
    reset(
      category
        ? {
            name: category.name,
            type: category.type,
            color: category.color,
            icon: category.icon,
          }
        : {
            name: '',
            type: defaultType,
            color: CATEGORY_COLOR_PALETTE[0]!,
            icon: CATEGORY_ICON_OPTIONS[0]!,
          },
    )
  }, [open, category, defaultType, reset])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      if (isEditing && category) {
        await updateCategory.mutateAsync({ id: category.id, input: values })
        toast.success('Category updated')
      } else {
        await createCategory.mutateAsync(values)
        toast.success('Category created')
      }
      onClose()
    } catch (error) {
      setFormError(describeError(error, 'Could not save the category.'))
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit category' : 'New category'}
      description="Custom categories are private to your account. Default categories stay read-only."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="category-form" isLoading={isSubmitting}>
            {isEditing ? 'Save changes' : 'Create category'}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-critical-soft px-3 py-2 text-sm text-critical" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="category-name" error={errors.name?.message} required>
            <Input
              id="category-name"
              placeholder="e.g. Subscriptions"
              invalid={Boolean(errors.name)}
              {...register('name')}
            />
          </Field>

          <Field label="Type" htmlFor="category-type" error={errors.type?.message} required>
            <Select id="category-type" invalid={Boolean(errors.type)} {...register('type')}>
              {CATEGORY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {CATEGORY_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium text-ink">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_COLOR_PALETTE.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setValue('color', option, { shouldValidate: true })}
                className={cn(
                  'size-8 rounded-full border-2 transition-transform hover:scale-105',
                  color === option ? 'border-ink' : 'border-transparent',
                )}
                style={{ backgroundColor: option }}
                aria-label={`Use colour ${option}`}
                aria-pressed={color === option}
              />
            ))}
          </div>
          <Input type="hidden" {...register('color')} />
          {errors.color ? <p className="mt-1 text-xs text-critical">{errors.color.message}</p> : null}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium text-ink">Icon</legend>
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
            {CATEGORY_ICON_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setValue('icon', option, { shouldValidate: true })}
                className={cn(
                  'flex aspect-square items-center justify-center rounded-lg border transition-colors',
                  icon === option
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-line text-ink-muted hover:border-line-strong hover:text-ink',
                )}
                aria-label={`Use icon ${option}`}
                aria-pressed={icon === option}
              >
                <CategoryIcon name={option} />
              </button>
            ))}
          </div>
          <Input type="hidden" {...register('icon')} />
          {errors.icon ? <p className="mt-1 text-xs text-critical">{errors.icon.message}</p> : null}
        </fieldset>
      </form>
    </Modal>
  )
}
