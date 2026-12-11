import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import type { PausableServiceItem, PausableServiceType } from '@/lib/types/servicePause'
import { GROUP_META, SERVICE_GROUPS, itemKey } from './serviceGroups'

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
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  title: string
  subtitle?: string | null
  disabled?: boolean
  icon?: React.ReactNode
}) => (
  <label
    className={cn(
      'flex cursor-pointer items-start gap-3 rounded-xl border bg-white px-3 py-2.5 transition-colors hover:bg-gray-50',
      checked && 'border-[#005390]/40 bg-[#005390]/5',
      disabled && 'cursor-not-allowed opacity-60',
    )}
  >
    <Checkbox checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} />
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
  const allSelected = items.length > 0 && items.every((item) => selected.has(itemKey(item)))

  const toggle = (targets: PausableServiceItem[], on: boolean) => {
    const next = new Set(selected)
    for (const item of targets) {
      if (on) next.add(itemKey(item))
      else next.delete(itemKey(item))
    }
    onChange(next)
  }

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
          const groupSelected = groupItems.filter((item) => selected.has(itemKey(item))).length
          return (
            <section key={group.type} className="space-y-2">
              <label className="flex w-fit cursor-pointer items-center gap-2">
                <Checkbox
                  checked={groupSelected === groupItems.length}
                  indeterminate={groupSelected > 0 && groupSelected < groupItems.length}
                  onCheckedChange={(value) => toggle(groupItems, value === true)}
                  aria-label={`Select all ${group.label}`}
                />
                <ServiceIcon type={group.type} />
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  {group.label}
                  {group.note && <span className="ml-2 font-medium normal-case text-gray-400">· {group.note}</span>}
                </h4>
              </label>
              {groupItems.map((item) => (
                <ServiceRow
                  key={itemKey(item)}
                  checked={selected.has(itemKey(item))}
                  onChange={(on) => toggle([item], on)}
                  title={item.familyMemberName ? `${item.label} (${item.familyMemberName})` : item.label}
                  subtitle={item.detail}
                />
              ))}
            </section>
          )
        })}
      </div>
    </>
  )
}
