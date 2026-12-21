import { useQueries } from '@tanstack/react-query'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import api from '@/lib/api/axios'
import { API_ENDPOINTS } from '@/lib/api/endpoints'

interface ManagerOption {
  id: string
  name: string
  employeeCode: string | null
  isSuperAdmin?: boolean
}

interface AdminReportsToSectionProps {
  /** Properties where the person is an Admin. */
  propertyIds: string[]
  properties: Array<{ id: string; property_name: string }>
  /** The person being edited (left out of the choices); undefined while creating. */
  userId?: string | null
  /** locId → who they report to there (null = Not reporting). */
  value: Record<string, string | null>
  onChange: (next: Record<string, string | null>) => void
}

const NOT_REPORTING = 'none'
const triggerClass =
  'w-full rounded-xl border border-gray-200 bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto'

/**
 * Who an Admin reports to at each property they administer: a Super Admin or another Admin of
 * that property, or no one ("Not reporting"). The server also refuses loops (A → B → A).
 */
export function AdminReportsToSection({
  propertyIds,
  properties,
  userId,
  value,
  onChange,
}: AdminReportsToSectionProps) {
  const results = useQueries({
    queries: propertyIds.map((locId) => ({
      queryKey: ['property-admins', locId, 'for-admin', userId || ''],
      queryFn: async () => {
        const params = new URLSearchParams({ for: 'admin' })
        if (userId) params.set('exclude', userId)
        const res = await api.get(`${API_ENDPOINTS.property.admins(locId)}?${params.toString()}`)
        return (res.data?.data?.admins || []) as ManagerOption[]
      },
    })),
  })
  if (propertyIds.length === 0) return null

  const nameOf = (locId: string) => properties.find((p) => p.id === locId)?.property_name || 'Property'
  const setOne = (locId: string, managerId: string | null) => onChange({ ...value, [locId]: managerId })
  /** Choices offered at every property (for "same for all"). */
  const common =
    propertyIds.length > 1
      ? (results[0]?.data || []).filter((o) => results.every((r) => (r.data || []).some((x) => x.id === o.id)))
      : []

  return (
    <div className="border-t border-gray-100 pt-4 space-y-3">
      <div>
        <p className="text-xs font-semibold text-gray-700">Reports to</p>
        <p className="text-[11px] font-medium text-gray-500">
          At each property they administer, this Admin can report to a Super Admin or another Admin of that property.
        </p>
      </div>
      {common.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-gray-500">Same for all properties:</span>
          <Select
            onValueChange={(val) =>
              onChange({
                ...value,
                ...Object.fromEntries(propertyIds.map((l) => [l, val === NOT_REPORTING ? null : val])),
              })
            }
          >
            <SelectTrigger className={`${triggerClass} max-w-xs`} aria-label="Reports to at every property">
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
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {propertyIds.map((locId, i) => {
          const options = results[i]?.data || []
          const current = value[locId] || ''
          const missing = current && !options.some((o) => o.id === current)
          return (
            <div key={locId}>
              <Label htmlFor={`reports-to-${locId}`} className="block text-xs font-medium text-gray-600 mb-1">
                {nameOf(locId)}
              </Label>
              <Select
                value={current || NOT_REPORTING}
                onValueChange={(val) => setOne(locId, val === NOT_REPORTING ? null : val)}
                disabled={results[i]?.isLoading}
              >
                <SelectTrigger id={`reports-to-${locId}`} className={triggerClass}>
                  <SelectValue placeholder="Not reporting" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOT_REPORTING}>Not reporting</SelectItem>
                  {options.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                      {o.employeeCode ? ` (${o.employeeCode})` : ''}
                      {o.isSuperAdmin ? ' · Super Admin' : ''}
                    </SelectItem>
                  ))}
                  {missing && <SelectItem value={current}>Someone no longer available</SelectItem>}
                </SelectContent>
              </Select>
            </div>
          )
        })}
      </div>
    </div>
  )
}
