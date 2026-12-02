import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Plus, Tags } from 'lucide-react'
import type { Category } from '@spendwise/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, Select } from '@/components/ui/input'
import { CategoryIcon } from '@/components/common/category-icon'
import { ConfirmDialog } from '@/components/common/confirm-dialog'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageLoading } from '@/components/common/loading-state'
import { PageHeader } from '@/components/layout/page-header'
import { useI18n } from '@/i18n'
import { countCategoryUsage, type CategoryUsage } from '@/services/categories'
import { describeError } from '@/lib/errors'
import { cn } from '@/lib/cn'
import { CategoryForm } from './components/category-form'
import { useCategories, useDeleteCategory } from './hooks'

type CategoryTypeKey = 'expense' | 'income'

const SECTIONS: { type: CategoryTypeKey; title: string; description: string }[] = [
  {
    type: 'expense',
    title: 'Expense categories',
    description: 'Used for money going out and for category budgets.',
  },
  {
    type: 'income',
    title: 'Income categories',
    description: 'Used for salary, freelance work and other money coming in.',
  },
]

interface DeleteState {
  category: Category
  usage: CategoryUsage
}

export function CategoriesPage() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: categories, isLoading, isError, error, refetch } = useCategories()
  const deleteCategory = useDeleteCategory()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [defaultType, setDefaultType] = useState<CategoryTypeKey>('expense')
  const [checkingId, setCheckingId] = useState<string | null>(null)
  const [deleteState, setDeleteState] = useState<DeleteState | null>(null)
  const [reassignTo, setReassignTo] = useState('')

  useEffect(() => {
    if (searchParams.get('new') !== '1') return
    setEditing(null)
    setDefaultType('expense')
    setFormOpen(true)
    const next = new URLSearchParams(searchParams)
    next.delete('new')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const requestDelete = async (category: Category) => {
    if (category.is_default) {
      toast.error('Default categories are read-only and cannot be deleted.')
      return
    }
    setCheckingId(category.id)
    try {
      const usage = await countCategoryUsage(category.id)
      setReassignTo('')
      setDeleteState({ category, usage })
    } catch (usageError) {
      toast.error(describeError(usageError, 'Could not check where this category is used.'))
    } finally {
      setCheckingId(null)
    }
  }

  const usageCount = deleteState ? deleteState.usage.transactions + deleteState.usage.budgets : 0
  const needsReassignment = usageCount > 0
  const replacementOptions = (categories ?? []).filter(
    (category) => category.type === deleteState?.category.type && category.id !== deleteState?.category.id,
  )

  const confirmDelete = async () => {
    if (!deleteState) return
    if (needsReassignment && !reassignTo) {
      toast.error('Choose a category to move the existing records to.')
      return
    }
    try {
      const result = await deleteCategory.mutateAsync({
        id: deleteState.category.id,
        reassignTo: needsReassignment ? reassignTo : null,
      })
      toast.success(
        needsReassignment
          ? `Category deleted. ${result.transactions_reassigned} transactions and ${result.budgets_reassigned} budgets moved.`
          : 'Category deleted',
      )
      setDeleteState(null)
    } catch (deleteError) {
      toast.error(describeError(deleteError, 'Could not delete the category.'))
    }
  }

  const groups = SECTIONS.map((section) => ({
    ...section,
    defaults: (categories ?? []).filter((category) => category.type === section.type && category.is_default),
    custom: (categories ?? []).filter((category) => category.type === section.type && !category.is_default),
  }))

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('nav.categories')}
        description="Defaults are shared by everyone; your custom categories are yours alone."
        actions={
          <Button
            leftIcon={<Plus className="size-4" />}
            onClick={() => {
              setEditing(null)
              setDefaultType('expense')
              setFormOpen(true)
            }}
          >
            New category
          </Button>
        }
      />

      {isLoading ? (
        <PageLoading cards={2} rows={4} />
      ) : isError ? (
        <ErrorState error={error} title="Could not load categories" onRetry={() => void refetch()} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {groups.map((group) => (
            <section key={group.type} className="rounded-card border border-line bg-surface">
              <div className="border-b border-line px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{group.title}</h2>
                    <p className="mt-0.5 text-xs text-ink-muted">{group.description}</p>
                  </div>
                  <Badge tone={group.type === 'income' ? 'positive' : 'neutral'}>
                    {group.defaults.length + group.custom.length}
                  </Badge>
                </div>
              </div>

              <div className="space-y-4 p-4">
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    Defaults (read-only)
                  </p>
                  <ul className="flex flex-wrap gap-1.5">
                    {group.defaults.map((category) => (
                      <li key={category.id}>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink">
                          <CategoryIcon name={category.icon} color={category.color} className="size-3.5" />
                          {category.name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle">
                    Your categories
                  </p>
                  {group.custom.length === 0 ? (
                    <EmptyState
                      title="No custom categories"
                      description={`Add an ${group.type} category that matches how you spend.`}
                      icon={Tags}
                      className="py-6"
                      action={
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(null)
                            setDefaultType(group.type)
                            setFormOpen(true)
                          }}
                        >
                          Add an {group.type} category
                        </Button>
                      }
                    />
                  ) : (
                    <ul className="divide-y divide-line">
                      {group.custom.map((category) => (
                        <li key={category.id} className="flex items-center justify-between gap-2 py-2">
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="flex size-7 items-center justify-center rounded-lg"
                              style={{ backgroundColor: `${category.color}1a` }}
                            >
                              <CategoryIcon name={category.icon} color={category.color} />
                            </span>
                            <span className="truncate text-sm font-medium text-ink">{category.name}</span>
                          </span>
                          <span className="flex shrink-0 gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditing(category)
                                setFormOpen(true)
                              }}
                              className={cn(checkingId === category.id && 'opacity-60')}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-critical hover:bg-critical-soft"
                              onClick={() => void requestDelete(category)}
                              isLoading={checkingId === category.id}
                            >
                              Delete
                            </Button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      <CategoryForm
        open={formOpen}
        category={editing}
        defaultType={defaultType}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteState)}
        title="Delete category?"
        description={
          needsReassignment ? (
            <div className="space-y-3">
              <p>
                <span className="font-medium text-ink">{deleteState?.category.name}</span> is used by{' '}
                {deleteState?.usage.transactions ?? 0} transaction
                {(deleteState?.usage.transactions ?? 0) === 1 ? '' : 's'} and{' '}
                {deleteState?.usage.budgets ?? 0} budget
                {(deleteState?.usage.budgets ?? 0) === 1 ? '' : 's'}. Choose where they should move.
              </p>
              <Field label="Move records to" htmlFor="reassign-category">
                <Select
                  id="reassign-category"
                  value={reassignTo}
                  onChange={(event) => setReassignTo(event.target.value)}
                >
                  <option value="">Select a category</option>
                  {replacementOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="text-xs text-ink-subtle">
                The database refuses a move that would overlap an existing budget for the target category.
              </p>
            </div>
          ) : (
            <>
              <span className="font-medium text-ink">{deleteState?.category.name}</span> will be removed. It is
              not used by any transaction or budget.
            </>
          )
        }
        confirmLabel="Delete category"
        isPending={deleteCategory.isPending}
        onConfirm={confirmDelete}
        onClose={() => setDeleteState(null)}
      />
    </div>
  )
}
