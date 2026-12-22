export interface CategorySplitValue {
  categoryId: string
  splitEnabled: boolean
  splitCategoryIds: string[]
  customPercentages: boolean
  percentages: Record<string, string>
}

/** Checks a split selection; returns a message when it cannot be submitted. */
export const validateCategorySplit = (value: CategorySplitValue, required: boolean): string | undefined => {
  if (!value.splitEnabled) return required && !value.categoryId ? 'Select a category' : undefined
  if (value.splitCategoryIds.length < 2) return 'Select at least two categories to split'
  if (value.customPercentages) {
    const total = value.splitCategoryIds.reduce((sum, id) => sum + (Number(value.percentages[id]) || 0), 0)
    const missing = value.splitCategoryIds.some((id) => !(Number(value.percentages[id]) > 0))
    if (missing || Math.abs(total - 100) > 0.01) {
      return 'Give every selected category a percentage; they must add up to 100%'
    }
  }
  return undefined
}
