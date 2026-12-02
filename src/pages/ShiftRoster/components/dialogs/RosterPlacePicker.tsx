import { useMemo } from 'react'
import { Label } from '@/components/ui/label'
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  useComboboxAnchor,
} from '@/components/ui/combobox'
import { floorLabel } from '@/utils/unitLabel'

export type PlaceBlock = {
  id: string
  block_name: string
  floors?: Array<{
    id: string
    floor_name?: string | null
    floor_number: number
    is_virtual?: boolean | null
    units?: Array<{ id: string; unit_number: string }>
  }>
}

type FloorOption = {
  id: string
  floor_name?: string | null
  floor_number: number
  blockId: string
  blockName: string
  units?: Array<{ id: string; unit_number: string }>
}
type FlatOption = { id: string; unit_number: string; floorId: string; floorLabel: string }

export interface PlaceSelection {
  blockIds: string[]
  floorIds: string[]
  unitIds: string[]
}

interface RosterPlacePickerProps {
  blocks: PlaceBlock[]
  value: PlaceSelection
  onChange: (next: PlaceSelection) => void
  required?: boolean
}

/**
 * Blocks → floors → flats, each multi-select (same as Create Roster). Empty floors = whole block(s);
 * empty flats = whole floor(s). Unticking a block or floor drops the floors / flats under it.
 */
export const RosterPlacePicker = ({ blocks, value, onChange, required }: RosterPlacePickerProps) => {
  const blockAnchor = useComboboxAnchor()
  const floorAnchor = useComboboxAnchor()
  const flatAnchor = useComboboxAnchor()

  const floors = useMemo(() => {
    const out: FloorOption[] = []
    for (const block of blocks.filter((b) => value.blockIds.includes(b.id))) {
      for (const floor of block.floors || []) out.push({ ...floor, blockId: block.id, blockName: block.block_name })
    }
    return out
  }, [blocks, value.blockIds])

  const flats = useMemo(() => {
    const out: FlatOption[] = []
    for (const floor of floors.filter((f) => value.floorIds.includes(f.id))) {
      const label = [floor.blockName, floorLabel(floor)].filter(Boolean).join(' · ')
      for (const unit of floor.units || []) {
        out.push({ id: unit.id, unit_number: unit.unit_number, floorId: floor.id, floorLabel: label })
      }
    }
    return out
  }, [floors, value.floorIds])

  const setBlocks = (blockIds: string[]) => {
    const keptFloors = new Set(
      blocks.filter((b) => blockIds.includes(b.id)).flatMap((b) => (b.floors || []).map((f) => f.id)),
    )
    const floorIds = value.floorIds.filter((id) => keptFloors.has(id))
    onChange({ blockIds, floorIds, unitIds: pruneUnits(floorIds) })
  }
  const pruneUnits = (floorIds: string[]) => {
    const keptUnits = new Set(
      floors.filter((f) => floorIds.includes(f.id)).flatMap((f) => (f.units || []).map((u) => u.id)),
    )
    return value.unitIds.filter((id) => keptUnits.has(id))
  }

  const selectedBlocks = blocks.filter((b) => value.blockIds.includes(b.id))
  const selectedFloors = floors.filter((f) => value.floorIds.includes(f.id))
  const selectedFlats = flats.filter((u) => value.unitIds.includes(u.id))

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label>Block{required ? ' *' : ''}</Label>
        <Combobox
          multiple
          items={blocks}
          value={selectedBlocks}
          onValueChange={(vals: PlaceBlock[]) => setBlocks(vals.map((b) => b.id))}
          itemToStringLabel={(item) => item.block_name}
          isItemEqualToValue={(a, b) => a.id === b.id}
        >
          <ComboboxChips ref={blockAnchor} className="w-full min-h-9 rounded-md">
            {selectedBlocks.length === 0 && (
              <span className="flex-1 text-sm text-muted-foreground">Select blocks...</span>
            )}
            {selectedBlocks.map((b) => (
              <ComboboxChip key={b.id}>{b.block_name}</ComboboxChip>
            ))}
            <ComboboxTrigger className="ml-auto shrink-0 self-center" />
          </ComboboxChips>
          <ComboboxContent anchor={blockAnchor} side="bottom" align="start" className="w-[var(--anchor-width)]">
            <ComboboxInput placeholder="Search blocks..." showTrigger={false} className="w-full" />
            <ComboboxList className="max-h-60">
              {(b: PlaceBlock) => (
                <ComboboxItem key={b.id} value={b}>
                  {b.block_name}
                </ComboboxItem>
              )}
            </ComboboxList>
            <ComboboxEmpty className="py-2 text-xs text-gray-500">No blocks found</ComboboxEmpty>
          </ComboboxContent>
        </Combobox>
        {selectedBlocks.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {selectedBlocks.length} block{selectedBlocks.length === 1 ? '' : 's'} selected
          </p>
        )}
      </div>

      {value.blockIds.length > 0 && (
        <div className="space-y-2">
          <Label>Floor (optional)</Label>
          <Combobox
            multiple
            items={floors}
            value={selectedFloors}
            onValueChange={(vals: FloorOption[]) => {
              const floorIds = vals.map((f) => f.id)
              onChange({ ...value, floorIds, unitIds: pruneUnits(floorIds) })
            }}
            itemToStringLabel={(item) => `${item.blockName} · ${floorLabel(item) ?? 'All units'}`}
            isItemEqualToValue={(a, b) => a.id === b.id}
          >
            <ComboboxChips ref={floorAnchor} className="w-full min-h-9 rounded-md">
              {selectedFloors.length === 0 && (
                <span className="flex-1 text-sm text-muted-foreground">Entire selected block(s)...</span>
              )}
              {selectedFloors.map((f) => (
                <ComboboxChip key={f.id}>
                  {f.blockName} · {floorLabel(f) ?? 'All units'}
                </ComboboxChip>
              ))}
              <ComboboxTrigger className="ml-auto shrink-0 self-center" />
            </ComboboxChips>
            <ComboboxContent anchor={floorAnchor} side="bottom" align="start" className="w-[var(--anchor-width)]">
              <ComboboxInput placeholder="Search floors..." showTrigger={false} className="w-full" />
              <ComboboxList className="max-h-60">
                {(f: FloorOption) => (
                  <ComboboxItem key={f.id} value={f}>
                    {f.blockName} · {floorLabel(f) ?? 'All units'}
                  </ComboboxItem>
                )}
              </ComboboxList>
              <ComboboxEmpty className="py-2 text-xs text-gray-500">No floors found</ComboboxEmpty>
            </ComboboxContent>
          </Combobox>
          <p className="text-xs text-gray-500">
            {selectedFloors.length > 0
              ? `${selectedFloors.length} floor${selectedFloors.length === 1 ? '' : 's'} selected`
              : 'Leave empty to cover the complete selected block(s).'}
          </p>
        </div>
      )}

      {value.blockIds.length > 0 && value.floorIds.length > 0 && (
        <div className="space-y-2">
          <Label>Flat (optional)</Label>
          <Combobox
            multiple
            items={flats}
            value={selectedFlats}
            onValueChange={(vals: FlatOption[]) => onChange({ ...value, unitIds: vals.map((u) => u.id) })}
            itemToStringLabel={(item) => `${item.floorLabel} · ${item.unit_number}`}
            isItemEqualToValue={(a, b) => a.id === b.id}
          >
            <ComboboxChips ref={flatAnchor} className="w-full min-h-9 rounded-md">
              {selectedFlats.length === 0 && (
                <span className="flex-1 text-sm text-muted-foreground">Entire selected floor(s)...</span>
              )}
              {selectedFlats.map((u) => (
                <ComboboxChip key={u.id}>
                  {u.floorLabel} · {u.unit_number}
                </ComboboxChip>
              ))}
              <ComboboxTrigger className="ml-auto shrink-0 self-center" />
            </ComboboxChips>
            <ComboboxContent anchor={flatAnchor} side="bottom" align="start" className="w-[var(--anchor-width)]">
              <ComboboxInput placeholder="Search flats..." showTrigger={false} className="w-full" />
              <ComboboxList className="max-h-60">
                {(u: FlatOption) => (
                  <ComboboxItem key={u.id} value={u}>
                    {u.floorLabel} · {u.unit_number}
                  </ComboboxItem>
                )}
              </ComboboxList>
              <ComboboxEmpty className="py-2 text-xs text-gray-500">No flats found</ComboboxEmpty>
            </ComboboxContent>
          </Combobox>
          <p className="text-xs text-gray-500">
            {selectedFlats.length > 0
              ? `${selectedFlats.length} flat${selectedFlats.length === 1 ? '' : 's'} selected`
              : 'Leave empty to cover the complete selected floor(s).'}
          </p>
        </div>
      )}
    </div>
  )
}

export default RosterPlacePicker
