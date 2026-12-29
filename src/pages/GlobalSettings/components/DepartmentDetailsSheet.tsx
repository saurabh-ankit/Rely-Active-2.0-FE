import { useEffect, useState, type UIEvent } from 'react'
import { InfoList } from '@/components/common/DetailPanel'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/ui/combobox'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useDepartmentBudgetQuery } from '@/hooks/react-query/departmentBudget'
import { useDebounce } from '@/hooks/useDebounce'
import { refreshAccessibleLocations } from '@/hooks/useLocation'
import { useLocationStore } from '@/lib/stores/locationStore'
import type { ManagedDepartmentItem } from '@/lib/types'
import SpendingLimitDialog from '@/pages/Expenses/PettyCash/components/SpendingLimitDialog'
import { formatCurrencyINR } from '@/pages/Expenses/PettyCash/constants'

interface DepartmentDetailsSheetProps {
  department: ManagedDepartmentItem
  onClose: () => void
}

const namesOf = (items: Array<{ name: string; isActive: boolean }> = []) =>
  items
    .filter((x) => x.isActive)
    .map((x) => x.name)
    .join(', ') || 'None yet'

/** Green while there is money, red when overspent, grey at zero. */
const balanceColour = (amount: number) =>
  amount > 0 ? 'text-emerald-600' : amount < 0 ? 'text-red-600' : 'text-gray-500'

type PropertyOption = { id: string; property_name: string }
const PROPERTIES_AT_ONCE = 10

/** Property dropdown with a search: ten properties at first, ten more each time the list's end is reached. */
function PropertySearchSelect({
  id,
  properties,
  value,
  onChange,
}: {
  id: string
  properties: PropertyOption[]
  value: PropertyOption | null
  onChange: (propertyId: string) => void
}) {
  const [search, setSearch] = useState('')
  const [count, setCount] = useState(PROPERTIES_AT_ONCE)
  const debounced = useDebounce(search, 300)
  // An emptied search shows everything again at once.
  const term = search.trim() ? debounced.trim().toLowerCase() : ''
  const matches = properties.filter((p) => p.property_name.toLowerCase().includes(term))

  const showMoreAtEnd = (e: UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget
    if (count < matches.length && scrollTop + clientHeight >= scrollHeight - 24) setCount(count + PROPERTIES_AT_ONCE)
  }

  return (
    <Combobox
      items={matches.slice(0, count)}
      filter={null}
      value={value}
      onValueChange={(property: PropertyOption | null) => property && onChange(property.id)}
      itemToStringLabel={(p: PropertyOption) => p.property_name}
      isItemEqualToValue={(a: PropertyOption, b: PropertyOption) => a.id === b.id}
      inputValue={search}
      onInputValueChange={(text) => {
        setSearch(text)
        setCount(PROPERTIES_AT_ONCE)
      }}
      onOpenChange={() => {
        setSearch('')
        setCount(PROPERTIES_AT_ONCE)
      }}
    >
      <ComboboxTrigger
        id={id}
        className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 text-left text-xs font-semibold text-gray-900 shadow-2xs hover:border-gray-300"
      >
        <span className="truncate">{value?.property_name ?? 'Choose a property'}</span>
      </ComboboxTrigger>
      <ComboboxContent className="min-w-(--anchor-width)">
        <ComboboxInput placeholder="Search properties" aria-label="Search properties" showTrigger={false} />
        <ComboboxEmpty>No properties found</ComboboxEmpty>
        <ComboboxList onScroll={showMoreAtEnd}>
          {(p: PropertyOption) => (
            <ComboboxItem key={p.id} value={p} className="py-2 pl-2.5 text-xs font-medium">
              {p.property_name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

/**
 * One department: what applies everywhere, then its money at the chosen property (the spending limit
 * and the petty cash balance are kept per property). Super Admins only, like the page it opens from.
 */
export function DepartmentDetailsSheet({ department, onClose }: DepartmentDetailsSheetProps) {
  const selectedLocationId = useLocationStore((s) => s.selectedLocationId)
  const selectedLocationName = useLocationStore((s) => s.selectedLocationName)
  const accessible = useLocationStore((s) => s.accessibleLocations)
  // The property being worked in can be chosen even while the others are still loading.
  const locations =
    accessible.length === 0 && selectedLocationId
      ? [{ id: selectedLocationId, property_name: selectedLocationName ?? 'Current property' }]
      : accessible
  const propertiesMissing = accessible.length === 0
  useEffect(() => {
    if (propertiesMissing) void refreshAccessibleLocations()
  }, [propertiesMissing])

  const [pickedLocationId, setPickedLocationId] = useState<string | null>(null)
  const locationId = pickedLocationId ?? (selectedLocationId || locations[0]?.id || '')
  const { data: budget, isError, refetch } = useDepartmentBudgetQuery(department.id, locationId)
  const [changingLimit, setChangingLimit] = useState(false)

  const hasLimit = !!budget?.isActive && budget.expenseLimit != null

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <SheetHeader className="border-b border-gray-100 px-5 py-4">
          <SheetTitle className="text-base font-bold text-gray-900">{department.name}</SheetTitle>
          <SheetDescription className="text-xs text-gray-500">
            {department.isCustom ? 'Custom' : 'Standard'} department · {department.isActive ? 'Active' : 'Inactive'}
          </SheetDescription>
        </SheetHeader>

        <section className="space-y-3 border-b border-gray-100 px-5 py-4">
          <div className="space-y-1.5">
            <Label htmlFor="department-property">Property</Label>
            <PropertySearchSelect
              id="department-property"
              properties={locations}
              value={
                locations.find((l) => l.id === locationId) ??
                (locationId ? { id: locationId, property_name: selectedLocationName ?? 'Current property' } : null)
              }
              onChange={setPickedLocationId}
            />
          </div>

          {isError ? (
            <div role="alert" className="flex items-center gap-2 text-sm">
              <p className="text-red-600">The limit and balance could not be loaded.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
                Try again
              </Button>
            </div>
          ) : !locationId ? (
            <p className="text-sm text-gray-500">Choose a property to see its spending limit and balance.</p>
          ) : (
            <InfoList
              rows={[
                [
                  'Available balance',
                  budget ? (
                    <span>
                      <span className={`text-base font-bold ${balanceColour(budget.availableAmount)}`}>
                        {formatCurrencyINR(budget.availableAmount)}
                      </span>
                      <span className="block text-xs font-normal text-gray-500">In petty cash</span>
                    </span>
                  ) : (
                    'Loading...'
                  ),
                ],
                [
                  'Spending limit',
                  budget ? (
                    <div className="flex items-start justify-between gap-2">
                      <span>
                        <span className={hasLimit ? 'text-base font-bold text-[#005390]' : 'text-gray-500'}>
                          {hasLimit ? formatCurrencyINR(budget.expenseLimit ?? 0) : 'No limit'}
                        </span>
                        <span className="block text-xs font-normal text-gray-500">Per expense, without approval</span>
                      </span>
                      {department.isActive && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label="Change spending limit"
                          onClick={() => setChangingLimit(true)}
                        >
                          Change
                        </Button>
                      )}
                    </div>
                  ) : (
                    'Loading...'
                  ),
                ],
              ]}
            />
          )}
        </section>

        <section className="px-5 py-4">
          <h3 className="text-sm font-bold text-gray-900">At every property</h3>
          <InfoList
            rows={[
              ['Workflow', department.flowName || 'None (Admins only)'],
              ['Designations', namesOf(department.designations)],
              ['Job categories', namesOf(department.jobCategories)],
              ['Staff', department.staffCount],
              ['Admins', department.adminCount ?? 0],
            ]}
          />
        </section>

        {changingLimit && (
          <SpendingLimitDialog
            department={department}
            locationId={locationId}
            onClose={() => setChangingLimit(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
