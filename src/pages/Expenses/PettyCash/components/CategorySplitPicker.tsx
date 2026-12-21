import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { PettyCashCategory } from '@/lib/types/pettyCash'
import { cn } from '@/lib/utils'
import { formatCurrencyINR } from '../constants'
import type { CategorySplitValue } from './categorySplit'
import CategorySelectOptions from './CategorySelectOptions'
import { groupCategoriesByDepartment, selectedCategoryLabel } from '../categoryGroups'

interface CategorySplitPickerProps {
  categories: PettyCashCategory[]
  value: CategorySplitValue
  onChange: (value: CategorySplitValue) => void
  /** The amount to be shared, to show an equal share when percentages are not custom. */
  amount?: number
  /** A category that is no longer selectable (switched off) but still the current one. */
  legacyCategory?: { id: string; name: string } | null
  allowSplit?: boolean
  required?: boolean
  error?: string | undefined
  idPrefix: string
}

/** One category, or a split across several (equal shares or custom percentages). */
const CategorySplitPicker = ({
  categories,
  value,
  onChange,
  amount = 0,
  legacyCategory,
  allowSplit = true,
  required = false,
  error,
  idPrefix,
}: CategorySplitPickerProps) => {
  const patch = (next: Partial<CategorySplitValue>) => onChange({ ...value, ...next })
  const percentageTotal = value.splitCategoryIds.reduce((sum, id) => sum + (Number(value.percentages[id]) || 0), 0)

  const toggle = (id: string, checked: boolean) =>
    patch({
      splitCategoryIds: checked ? [...value.splitCategoryIds, id] : value.splitCategoryIds.filter((v) => v !== id),
    })

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`${idPrefix}-category`}>
          Departments and Categories {required && <span className="text-red-500">*</span>}
        </Label>
        {allowSplit && (
          <div className="flex items-center gap-2 text-xs text-gray-600">
            Split across categories
            <Switch
              checked={value.splitEnabled}
              onCheckedChange={(checked) => patch({ splitEnabled: checked })}
              aria-label="Split across categories"
            />
          </div>
        )}
      </div>

      {categories.length === 0 && (
        <p className="rounded-md border border-dashed p-3 text-xs text-gray-500">
          No petty cash categories yet. Add one from “Add Category” first.
        </p>
      )}

      {!value.splitEnabled ? (
        <Select value={value.categoryId} onValueChange={(v) => patch({ categoryId: v ?? '' })}>
          <SelectTrigger id={`${idPrefix}-category`} className="w-full">
            <SelectValue placeholder="Select a department and category">
              {selectedCategoryLabel(categories, value.categoryId, legacyCategory?.name)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <CategorySelectOptions categories={categories} />
            {legacyCategory && !categories.some((c) => c.id === legacyCategory.id) && (
              <SelectItem value={legacyCategory.id}>{legacyCategory.name}</SelectItem>
            )}
          </SelectContent>
        </Select>
      ) : (
        <div className="space-y-2 rounded-lg border p-3">
          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {groupCategoriesByDepartment(categories).map((group) => (
              <div key={group.key} className="space-y-1.5">
                <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-gray-400">{group.label}</p>
                {group.categories.map((category) => {
                  const checked = value.splitCategoryIds.includes(category.id)
                  return (
                    <div key={category.id} className="flex items-center justify-between gap-3">
                      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                        <Checkbox checked={checked} onCheckedChange={(v) => toggle(category.id, v === true)} />
                        <span className="truncate">{category.name}</span>
                      </label>
                      {checked && value.customPercentages && (
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            aria-label={`${category.name} percentage`}
                            className="h-8 w-20"
                            value={value.percentages[category.id] ?? ''}
                            onChange={(e) =>
                              patch({ percentages: { ...value.percentages, [category.id]: e.target.value } })
                            }
                          />
                          <span className="text-xs text-gray-500">%</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t pt-2 text-xs text-gray-600">
            <div className="flex items-center gap-2">
              Custom percentages
              <Switch
                checked={value.customPercentages}
                onCheckedChange={(checked) => patch({ customPercentages: checked })}
                aria-label="Custom percentages"
              />
            </div>
            {value.customPercentages ? (
              <span className={cn(Math.abs(percentageTotal - 100) > 0.01 && 'text-red-600')}>
                Total {percentageTotal}%
              </span>
            ) : (
              value.splitCategoryIds.length > 1 &&
              amount > 0 && <span>≈ {formatCurrencyINR(amount / value.splitCategoryIds.length)} each</span>
            )}
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  )
}

export default CategorySplitPicker
