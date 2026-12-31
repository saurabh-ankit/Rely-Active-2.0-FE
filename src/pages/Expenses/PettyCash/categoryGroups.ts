import type { PettyCashCategory } from '@/lib/types/pettyCash'

export const GENERAL_DEPARTMENT_LABEL = 'General'

export interface CategoryGroup {
  /** The department id, or 'general'. */
  key: string
  label: string
  categories: PettyCashCategory[]
}

/** Categories under their department (A–Z), with the general ones last. */
export const groupCategoriesByDepartment = (categories: PettyCashCategory[]): CategoryGroup[] => {
  const groups = new Map<string, CategoryGroup>()
  for (const category of categories) {
    const key = category.departmentId ?? 'general'
    const group = groups.get(key) ?? {
      key,
      label: category.department?.name ?? GENERAL_DEPARTMENT_LABEL,
      categories: [],
    }
    group.categories.push(category)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, categories: [...group.categories].sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => Number(a.key === 'general') - Number(b.key === 'general') || a.label.localeCompare(b.label))
}

/** "Housekeeping › Supplies": a name that is clear even when two departments share a category name. */
export const categoryLabel = (category: Pick<PettyCashCategory, 'name' | 'department'>): string =>
  category.department?.name && category.department.name !== category.name
    ? `${category.department.name} › ${category.name}`
    : category.name

/** What a category Select shows once one is picked: "Department › Name", or the stored name if it's since been switched off. */
export const selectedCategoryLabel = (
  categories: PettyCashCategory[],
  id: string,
  fallbackName?: string | null,
): string | undefined => {
  if (!id) return undefined
  const category = categories.find((c) => c.id === id)
  return category ? categoryLabel(category) : (fallbackName ?? undefined)
}

/** True when the typed text is found in any of the names, ignoring case; an empty search matches all. */
export const matchesSearch = (search: string, ...names: (string | undefined)[]): boolean => {
  const needle = search.trim().toLowerCase()
  return !needle || names.some((name) => name?.toLowerCase().includes(needle))
}

/** Category dropdown options under their department headings, searchable by either name. */
export const categoryOptionGroups = (categories: PettyCashCategory[]) =>
  groupCategoriesByDepartment(categories).map((group) => ({
    key: group.key,
    label: group.label,
    items: group.categories.map((c) => ({ value: c.id, label: c.name, fullLabel: categoryLabel(c) })),
  }))
