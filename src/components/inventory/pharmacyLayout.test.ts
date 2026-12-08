import { describe, expect, it } from 'vitest'
import type { CenterItem } from '@/lib/types/centerInventory'
import { buildPharmacyLayout, groupByPackType, packTypeLabel, SHELVES_PER_BAY } from './pharmacyLayout'

const item = (name: string, packType: string, i = 0) =>
  ({ id: `${packType}-${name}-${i}`, name, packType, quantity: 10, packQuantity: 1, threshold: 2 }) as CenterItem

describe('pharmacy layout', () => {
  it('groups by pack type in shelf order, each group A–Z', () => {
    const groups = groupByPackType([
      item('Zinc', 'strip'),
      item('cough syrup', 'bottle'),
      item('Azithro', 'strip'),
      item('Dolo', 'sheet'),
      item('Item 10', 'strip'),
      item('Item 9', 'strip'),
    ])
    expect(groups.map((g) => g.type)).toEqual(['sheet', 'strip', 'bottle'])
    expect(groups[1].items.map((i) => i.name)).toEqual(['Azithro', 'Item 9', 'Item 10', 'Zinc'])
  })

  it('gives each pack type its own columns, one item per shelf', () => {
    const items = [...Array.from({ length: 6 }, (_, i) => item(`Strip ${i}`, 'strip', i)), item('Syrup', 'bottle')]
    const layout = buildPharmacyLayout(items)
    const strips = layout.groups.find((g) => g.type === 'strip')!
    expect(strips.bays).toHaveLength(2)
    const bottleBays = layout.groups.find((g) => g.type === 'bottle')!.bays
    expect(bottleBays).toHaveLength(1)
    // No bay is shared between pack types.
    expect(new Set([...strips.bays, ...bottleBays]).size).toBe(3)
    for (const p of layout.placed) {
      const bay = layout.bays.find((b) => b.run === p.slot.run && b.index === p.slot.bay)!
      expect(bay.type).toBe(p.item.packType)
    }
  })

  it('fills the walls first, then adds rows as items grow, placing every item', () => {
    expect(buildPharmacyLayout([item('A', 'strip')]).rows).toBe(0)
    const many = Array.from({ length: 300 }, (_, i) => item(`Med ${i}`, ['strip', 'sheet', 'bottle', 'vial'][i % 4], i))
    const layout = buildPharmacyLayout(many)
    expect(layout.rows).toBeGreaterThan(0)
    expect(layout.placed).toHaveLength(300)
    const keys = layout.placed.map((p) => `${p.slot.run.id}-${p.slot.bay}-${p.slot.level}`)
    expect(new Set(keys).size).toBe(300)
    expect(layout.placed.every((p) => p.slot.level < SHELVES_PER_BAY)).toBe(true)
    // The room is deep enough for its rows.
    const lastRow = layout.runs.at(-1)!
    expect(lastRow.base).toBeLessThan(layout.Y)
  })

  it('labels pack types in the plural', () => {
    expect(packTypeLabel('strip')).toBe('Strips')
    expect(packTypeLabel('box')).toBe('Boxes')
    expect(packTypeLabel('pouch')).toBe('Pouches')
  })
})
