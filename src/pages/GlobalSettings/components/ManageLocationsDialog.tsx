import { useMemo, useState } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useUpdateUserMutation } from '@/hooks/react-query/user'
import type { UserItem, UserRoleSummary } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'
import { RolePropertyPicker } from './RolePropertyPicker'

interface ManageLocationsDialogProps {
  user: UserItem | null
  properties: Array<{ id: string; property_name: string }>
  onOpenChange: (open: boolean) => void
}

/** Stable key of a role in this dialog: its department (one role per department); Admin roles by position. */
const roleKey = (r: UserRoleSummary, i: number) => r.departmentId || `${r.roleId || 'role'}-${i}`

type BlockingShift = { roleLabel: string; locationName: string; shiftName: string; startDate: string; endDate: string }

/** "Manage Locations" from the employee list: the properties of each of the person's roles. */
export function ManageLocationsDialog({ user, properties, onOpenChange }: ManageLocationsDialogProps) {
  const roles = useMemo(() => user?.roles ?? [], [user])
  // Mounted per employee (keyed by id), so this starts from their current properties.
  const [locs, setLocs] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(roles.map((r, i) => [roleKey(r, i), [...r.locIds]])),
  )
  const [error, setError] = useState<string | null>(null)
  const updateUser = useUpdateUserMutation()

  const name =
    [user?.profile?.firstName, user?.profile?.lastName].filter(Boolean).join(' ') || user?.username || 'Employee'
  const several = roles.length > 1

  const applyToAll = (ids: string[]) => {
    setLocs(Object.fromEntries(roles.map((r, i) => [roleKey(r, i), [...ids]])))
    setError(null)
  }

  const save = async () => {
    if (!user) return
    const missing = roles.find((r, i) => (locs[roleKey(r, i)] ?? []).length === 0)
    if (missing) {
      setError(`Choose at least one property for ${missing.label}.`)
      return
    }

    // Reports to stays as it is for every property kept; new properties start as "Not reporting".
    const reporting: Record<string, string | null> = {}
    for (const ul of user.userLocations || []) {
      if (ul.locId) reporting[ul.locId] = ul.managerId ?? ul.manager?.id ?? null
    }
    const allLocIds = Array.from(new Set(Object.values(locs).flat()))

    try {
      await updateUser.mutateAsync({
        id: user.id,
        payload: {
          roles: roles.map((r, i) => ({
            roleCode: r.roleCode || '',
            roleName: r.roleName,
            departmentLabel: r.departmentLabel ?? null,
            departmentId: r.departmentId,
            originalDepartmentId: r.departmentId,
            jobCategoryId: r.jobCategoryId,
            // Only properties change here: each role keeps its designation (or still lacks one).
            designationId: r.designationId ?? null,
            keepDesignation: true,
            locIds: locs[roleKey(r, i)] ?? [],
          })),
          propertyManagers: Object.fromEntries(allLocIds.map((id) => [id, reporting[id] ?? null])),
        },
      })
      notifySuccess(`Locations updated for ${name}`)
      onOpenChange(false)
    } catch (err: unknown) {
      const data = (
        err as { response?: { data?: { message?: string; details?: { blockingShifts?: BlockingShift[] } } } }
      )?.response?.data
      const blocking = data?.details?.blockingShifts ?? []
      const list = blocking
        .slice(0, 5)
        .map((b) => `${b.roleLabel} at ${b.locationName}: ${b.shiftName} (${b.startDate} to ${b.endDate})`)
        .join('; ')
      const message = `${data?.message || 'Could not update the locations.'}${list ? ` ${list}.` : ''}`
      setError(message)
      notifyError('Failed to update locations', message)
    }
  }

  return (
    <Dialog open={!!user} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#005390]" />
            Manage Locations
          </DialogTitle>
          <p className="text-xs text-gray-500">
            {name}
            {several ? ': each role works at its own properties.' : ': the properties this person works at.'}
          </p>
        </DialogHeader>

        {roles.length === 0 ? (
          <p className="rounded-xl bg-gray-50 p-4 text-center text-xs text-gray-500">
            This employee has no role yet. Use Edit Employee Details to give them one.
          </p>
        ) : (
          <div className="space-y-3">
            {roles.map((r, i) => {
              const key = roleKey(r, i)
              return (
                <div key={key} className="rounded-2xl border border-gray-200 bg-gray-50/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-bold text-gray-900">{r.label}</span>
                    {r.department?.name && <span className="text-xs text-gray-500">{r.department.name}</span>}
                  </div>
                  <RolePropertyPicker
                    properties={properties}
                    selected={locs[key] ?? []}
                    onChange={(ids) => {
                      setLocs((prev) => ({ ...prev, [key]: ids }))
                      setError(null)
                    }}
                    onApplyToAllRoles={several ? () => applyToAll(locs[key] ?? []) : undefined}
                  />
                </div>
              )
            })}
            <p className="text-[11px] text-gray-500">
              Removing a property also removes this person&apos;s reporting there. A role&apos;s property can&apos;t be
              removed while it still has shifts for that role.
            </p>
          </div>
        )}

        {error && <p className="text-xs font-semibold text-red-500">{error}</p>}

        <DialogFooter>
          <Button variant="cancel" type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="button"
            onClick={save}
            isLoading={updateUser.isPending}
            disabled={roles.length === 0}
          >
            Save Locations
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
