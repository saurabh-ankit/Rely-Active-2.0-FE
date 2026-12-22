import { useQueries } from '@tanstack/react-query'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'

export interface ManagerOption {
  id: string
  name: string
  employeeCode: string | null
  isSuperAdmin?: boolean
}

/**
 * admin: the Admin role, who can report to a Super Admin or another Admin of the property.
 * staff: any other role (one department), who reports to an Admin of the property.
 */
export type ReportsToMode = 'admin' | 'staff'

/** A role's Reports to at each of its properties, shown beside the properties it is held at. */
export interface ReportsToConfig {
  mode: ReportsToMode
  /** The person being edited (left out of the choices); null while creating. */
  userId?: string | null | undefined
  /** locId → who they report to there (null = Not reporting). */
  value: Record<string, string | null>
  onChange: (next: Record<string, string | null>) => void
  /** Column heading, e.g. "Reports to · Concierge". */
  label?: string | undefined
}

const NOT_REPORTING = 'none'
const reportsToTriggerClass =
  'w-full rounded-xl border border-gray-200 bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto'

/** Who someone can report to at each property: its Admins (and Super Admins, for an Admin role). */
function useManagerOptions(locIds: string[], mode: ReportsToMode, userId?: string | null) {
  return useQueries({
    queries: locIds.map((locId) => ({
      queryKey: ['property-admins', locId, mode === 'admin' ? 'for-admin' : 'for-staff', userId || ''],
      queryFn: async () => {
        const params = new URLSearchParams(mode === 'admin' ? { for: 'admin' } : {})
        if (userId && mode === 'admin') params.set('exclude', userId)
        const query = params.toString()
        const res = await api.get(`${API_ENDPOINTS.property.admins(locId)}${query ? `?${query}` : ''}`)
        // No one reports to themselves (an Admin who also works in a department).
        return ((res.data?.data?.admins || []) as ManagerOption[]).filter((o) => o.id !== userId)
      },
    })),
  })
}

const optionLabel = (o: ManagerOption) =>
  `${o.name}${o.employeeCode ? ` (${o.employeeCode})` : ''}${o.isSuperAdmin ? ' · Super Admin' : ''}`

/** Who a role reports to at one property. */
export function ReportsToSelect({
  locId,
  config,
  id,
  ariaLabel,
}: {
  locId: string
  config: ReportsToConfig
  id?: string
  ariaLabel?: string
}) {
  const [result] = useManagerOptions([locId], config.mode, config.userId)
  const options = result?.data || []
  const current = config.value[locId] || ''
  const missing = current && !options.some((o) => o.id === current)
  return (
    <Select
      value={current || NOT_REPORTING}
      onValueChange={(val) => config.onChange({ ...config.value, [locId]: val === NOT_REPORTING ? null : val })}
      disabled={result?.isLoading}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={reportsToTriggerClass}>
        <SelectValue placeholder="Not reporting" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NOT_REPORTING}>Not reporting</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {optionLabel(o)}
          </SelectItem>
        ))}
        {missing && <SelectItem value={current}>Someone no longer available</SelectItem>}
      </SelectContent>
    </Select>
  )
}

/** Sets one Reports to at every property given: offers the people who are a choice at all of them. */
export function ReportsToApplyAll({
  locIds,
  config,
  className = '',
}: {
  locIds: string[]
  config: ReportsToConfig
  className?: string
}) {
  const results = useManagerOptions(locIds, config.mode, config.userId)
  const common =
    locIds.length > 1
      ? (results[0]?.data || []).filter((o) => results.every((r) => (r.data || []).some((x) => x.id === o.id)))
      : []
  if (common.length === 0) return null
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-[11px] font-medium text-gray-500">Same for all properties:</span>
      <Select
        value=""
        onValueChange={(val) =>
          config.onChange({
            ...config.value,
            ...Object.fromEntries(locIds.map((l) => [l, val === NOT_REPORTING ? null : val])),
          })
        }
      >
        <SelectTrigger className={`${reportsToTriggerClass} max-w-xs`} aria-label="Reports to at every property">
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NOT_REPORTING}>Not reporting</SelectItem>
          {common.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.name}
              {o.isSuperAdmin ? ' · Super Admin' : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface AdminReportsToSectionProps {
  /** Properties the role covers (for an Admin role: where the person is an Admin). */
  propertyIds: string[]
  mode?: ReportsToMode
  /** Shown above the pickers, e.g. the role's department. */
  heading?: string
  hint?: string
  /** Inside a role's card: no top border. */
  compact?: boolean
  properties: Array<{ id: string; property_name: string }>
  /** The person being edited (left out of the choices); undefined while creating. */
  userId?: string | null
  /** locId → who they report to there (null = Not reporting). */
  value: Record<string, string | null>
  onChange: (next: Record<string, string | null>) => void
}

/**
 * Who a role reports to at each property it covers, or no one ("Not reporting"), for a form that
 * doesn't pick properties (a property's own screen). Reports To is per role (department) at a
 * property. An Admin role reports to a Super Admin or another Admin of that property (the server also
 * refuses loops, A → B → A); any other role to an Admin of that property.
 */
export function AdminReportsToSection({
  propertyIds,
  mode = 'admin',
  heading,
  hint,
  compact = false,
  properties,
  userId,
  value,
  onChange,
}: AdminReportsToSectionProps) {
  if (propertyIds.length === 0) return null
  const config: ReportsToConfig = { mode, userId, value, onChange }
  const nameOf = (locId: string) => properties.find((p) => p.id === locId)?.property_name || 'Property'

  return (
    <div className={compact ? 'space-y-3' : 'border-t border-gray-100 pt-4 space-y-3'}>
      <div>
        <p className="text-xs font-semibold text-gray-700">{heading || 'Reports to'}</p>
        <p className="text-[11px] font-medium text-gray-500">
          {hint ||
            (mode === 'admin'
              ? 'At each property they administer, this Admin can report to a Super Admin or another Admin of that property.'
              : 'At each property, who this role reports to: an Admin of that property.')}
        </p>
      </div>
      <ReportsToApplyAll locIds={propertyIds} config={config} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {propertyIds.map((locId) => {
          const id = `reports-to-${mode}-${heading || ''}-${locId}`
          return (
            <div key={locId}>
              <Label htmlFor={id} className="block text-xs font-medium text-gray-600 mb-1">
                {nameOf(locId)}
              </Label>
              <ReportsToSelect locId={locId} config={config} id={id} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
