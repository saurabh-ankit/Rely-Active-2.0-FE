import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import type { PausableServiceItem, PausableServiceType, PauseTimeOfDay } from '@/lib/types/servicePause'
import { GROUP_META, SERVICE_GROUPS, allSelectionKeys, itemKey, selectionKeys } from './serviceGroups'

const TIME_LABEL: Record<PauseTimeOfDay, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
}

/** "20:00" -> "8:00 PM" */
const formatClock = (time: string): string => {
  const [h, m] = time.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return time
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** The coloured icon that identifies a service type. */
export const ServiceIcon = ({ type }: { type: PausableServiceType }) => {
  const { icon: Icon, color } = GROUP_META[type]
  return (
    <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-lg', color)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
    </span>
  )
}

export const ServiceRow = ({
  checked,
  onChange,
  title,
  subtitle,
  disabled,
  icon,
  indeterminate,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  title: string
  subtitle?: string | null
  disabled?: boolean
  icon?: React.ReactNode
  indeterminate?: boolean
}) => (
  <label
    className={cn(
      'flex cursor-pointer items-start gap-3 rounded-xl border bg-white px-3 py-2.5 transition-colors hover:bg-gray-50',
      checked && 'border-[#005390]/40 bg-[#005390]/5',
      disabled && 'cursor-not-allowed opacity-60',
    )}
  >
    <Checkbox
      checked={checked}
      indeterminate={indeterminate}
      disabled={disabled}
      onCheckedChange={(value) => onChange(value === true)}
    />
    {icon}
    <div className="min-w-0">
      <p className="truncate text-sm font-semibold text-gray-900">{title}</p>
      {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
    </div>
  </label>
)

interface ServiceChecklistProps {
  items: PausableServiceItem[]
  selected: Set<string>
  onChange: (selected: Set<string>) => void
  hint: string
}

/** Services grouped by type, with a tick for each item, each group and all of them. */
export const ServiceChecklist = ({ items, selected, onChange, hint }: ServiceChecklistProps) => {
  const allSelected = items.length > 0 && allSelectionKeys(items).every((key) => selected.has(key))

  const toggleKeys = (keys: string[], on: boolean) => {
    const next = new Set(selected)
    for (const key of keys) {
      if (on) next.add(key)
      else next.delete(key)
    }
    onChange(next)
  }
  const toggle = (targets: PausableServiceItem[], on: boolean) => toggleKeys(allSelectionKeys(targets), on)

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-gray-500">{hint}</p>
        <button
          type="button"
          className="shrink-0 text-xs font-semibold text-[#005390] hover:underline"
          onClick={() => toggle(items, !allSelected)}
        >
          {allSelected ? 'Clear all' : 'Select all'}
        </button>
      </div>

      <div className="min-h-24 flex-1 basis-0 space-y-4 overflow-y-auto pr-1">
        {SERVICE_GROUPS.map((group) => {
          const groupItems = items.filter((item) => item.serviceType === group.type)
          if (groupItems.length === 0) return null
          const groupKeys = allSelectionKeys(groupItems)
          const groupSelected = groupKeys.filter((key) => selected.has(key)).length
          return (
            <section key={group.type} className="space-y-2">
              <label className="flex w-fit cursor-pointer items-center gap-2">
                <Checkbox
                  checked={groupSelected === groupKeys.length}
                  indeterminate={groupSelected > 0 && groupSelected < groupKeys.length}
                  onCheckedChange={(value) => toggle(groupItems, value === true)}
                  aria-label={`Select all ${group.label}`}
                />
                <ServiceIcon type={group.type} />
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  {group.label}
                  {group.note && <span className="ml-2 font-medium normal-case text-gray-400">· {group.note}</span>}
                </h4>
              </label>
              {groupItems.map((item) => {
                const keys = selectionKeys(item)
                const ticked = keys.filter((key) => selected.has(key)).length
                return (
                  <div key={keys[0]} className="space-y-1.5">
                    <ServiceRow
                      checked={ticked === keys.length}
                      indeterminate={ticked > 0 && ticked < keys.length}
                      onChange={(on) => toggleKeys(keys, on)}
                      title={item.familyMemberName ? `${item.label} (${item.familyMemberName})` : item.label}
                      subtitle={item.detail}
                    />
                    {item.timings && item.timings.length > 0 && (
                      <div className="ml-6 flex flex-wrap gap-2">
                        {item.timings.map((timing) => {
                          const key = `${itemKey(item)}:${timing.timeOfDay}`
                          return (
                            <label
                              key={key}
                              className={cn(
                                'flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50',
                                selected.has(key) && 'border-[#005390]/40 bg-[#005390]/5',
                              )}
                            >
                              <Checkbox
                                checked={selected.has(key)}
                                onCheckedChange={(value) => toggleKeys([key], value === true)}
                                aria-label={`${item.label} ${TIME_LABEL[timing.timeOfDay]}`}
                              />
                              <span className="capitalize">{TIME_LABEL[timing.timeOfDay]}</span>
                              <span className="text-gray-500">{formatClock(timing.time)}</span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
    </>
  )
}
