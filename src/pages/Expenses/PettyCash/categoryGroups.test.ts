import { describe, expect, it } from 'vitest'
import type { PettyCashCategory } from '@/lib/types/pettyCash'
import { categoryLabel, groupCategoriesByDepartment, selectedCategoryLabel } from './categoryGroups'

const category = (id: string, name: string, department?: string): PettyCashCategory => ({
  id,
  locationId: 'l1',
  name,
  isActive: true,
  createdAt: '2026-12-17T00:00:00.000Z',
  departmentId: department ? `d-${department}` : null,
  department: department ? { id: `d-${department}`, name: department } : null,
})

describe('groupCategoriesByDepartment', () => {
  it('groups by department A–Z, categories A–Z inside, general last', () => {
    const groups = groupCategoriesByDepartment([
      category('1', 'Misc'),
      category('2', 'Tools', 'Repair & Maintenance'),
      category('3', 'Supplies', 'Housekeeping'),
      category('4', 'Mops', 'Housekeeping'),
    ])
    expect(groups.map((g) => g.label)).toEqual(['Housekeeping', 'Repair & Maintenance', 'General'])
    expect(groups[0]!.categories.map((c) => c.name)).toEqual(['Mops', 'Supplies'])
  })

  it('keeps same-named categories of different departments apart', () => {
    const groups = groupCategoriesByDepartment([category('1', 'Supplies', 'HR'), category('2', 'Supplies', 'Finance')])
    expect(groups).toHaveLength(2)
  })

  it('labels a category with its department when it has one', () => {
    expect(categoryLabel(category('1', 'Supplies', 'Housekeeping'))).toBe('Housekeeping › Supplies')
    expect(categoryLabel(category('2', 'Misc'))).toBe('Misc')
  })

  it('names the picked category for the dropdown, or nothing when none is picked', () => {
    const list = [category('1', 'Supplies', 'Housekeeping')]
    expect(selectedCategoryLabel(list, '1')).toBe('Housekeeping › Supplies')
    expect(selectedCategoryLabel(list, '')).toBeUndefined()
    expect(selectedCategoryLabel(list, 'gone', 'Old category')).toBe('Old category')
  })
})
