import { useCallback, useEffect, useMemo, useState } from 'react'
import { BusFront, Loader2, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  createAmenityVehicleAPI,
  deleteAmenityVehicleAPI,
  getAmenityVehicleAssigneesAPI,
  getAmenityVehiclesAPI,
  updateAmenityVehicleAPI,
  type AmenityVehicleAssigneeItem,
  type AmenityVehicleItem,
} from '@/lib/services/amenitySlotService'
import { cn } from '@/lib/utils'
import { notifyError, notifySuccess } from '@/utils/toast'

interface VehicleForm {
  name: string
  vehicleNumber: string
  seatCapacity: number
  driverUserId: string | null
  isActive: boolean
}

interface VehicleManagerProps {
  locationId: string
  amenityId: string
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
}

type EditorMode =
  | {
      type: 'create'
    }
  | {
      type: 'edit'
      vehicleId: string
    }

const cleanName = (value: string) => value.trim().replace(/\s+/g, ' ')
const cleanVehicleNumber = (value: string) => value.trim().toUpperCase()

const toForm = (vehicle?: Partial<VehicleForm>): VehicleForm => ({
  name: vehicle?.name || '',
  vehicleNumber: vehicle?.vehicleNumber || '',
  seatCapacity: Number(vehicle?.seatCapacity) > 0 ? Number(vehicle?.seatCapacity) : 4,
  driverUserId: vehicle?.driverUserId ?? null,
  isActive: vehicle?.isActive ?? true,
})

const fieldLabel = 'mb-1 block text-sm font-semibold text-gray-800'

const sortVehicles = (list: AmenityVehicleItem[]) =>
  [...list].sort((a, b) => {
    const byName = a.name.localeCompare(b.name)
    if (byName !== 0) return byName
    return a.vehicleNumber.localeCompare(b.vehicleNumber)
  })

const sameForm = (a: VehicleForm, b: VehicleForm): boolean =>
  cleanName(a.name) === cleanName(b.name) &&
  cleanVehicleNumber(a.vehicleNumber) === cleanVehicleNumber(b.vehicleNumber) &&
  Number(a.seatCapacity) === Number(b.seatCapacity) &&
  (a.driverUserId || null) === (b.driverUserId || null) &&
  a.isActive === b.isActive

const validateVehicle = (form: VehicleForm, existing: AmenityVehicleItem[], currentId?: string): string | null => {
  const name = cleanName(form.name)
  const vehicleNumber = cleanVehicleNumber(form.vehicleNumber)
  if (!name) return 'Vehicle name is required'
  if (!vehicleNumber) return 'Vehicle number is required'
  if (!Number.isInteger(form.seatCapacity) || form.seatCapacity < 1) return 'Seat capacity must be at least 1'

  const clash = existing.some(
    (vehicle) => cleanVehicleNumber(vehicle.vehicleNumber) === vehicleNumber && vehicle.id !== currentId,
  )
  if (clash) return `Vehicle number ${vehicleNumber} already exists`
  return null
}

export default function VehicleManager({
  locationId,
  amenityId,
  canCreate,
  canUpdate,
  canDelete,
}: VehicleManagerProps) {
  const [loading, setLoading] = useState(true)
  const [vehicles, setVehicles] = useState<AmenityVehicleItem[]>([])
  const [editorMode, setEditorMode] = useState<EditorMode>({ type: 'create' })
  const [form, setForm] = useState<VehicleForm>(toForm())
  const [initialForm, setInitialForm] = useState<VehicleForm>(toForm())
  const [assignees, setAssignees] = useState<AmenityVehicleAssigneeItem[]>([])
  const [loadingAssignees, setLoadingAssignees] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [deletingVehicleId, setDeletingVehicleId] = useState<string | null>(null)

  const loadVehicles = useCallback(async () => {
    setLoading(true)
    try {
      const list = await getAmenityVehiclesAPI(locationId, amenityId)
      setVehicles(sortVehicles(list))
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to load vehicles')
      setVehicles([])
    } finally {
      setLoading(false)
    }
  }, [locationId, amenityId])

  useEffect(() => {
    const handle = window.setTimeout(() => void loadVehicles(), 0)
    return () => window.clearTimeout(handle)
  }, [loadVehicles])

  const loadAssignees = useCallback(async () => {
    setLoadingAssignees(true)
    try {
      const list = await getAmenityVehicleAssigneesAPI(locationId, amenityId)
      setAssignees(list)
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to load assigned staff')
      setAssignees([])
    } finally {
      setLoadingAssignees(false)
    }
  }, [locationId, amenityId])

  useEffect(() => {
    const handle = window.setTimeout(() => void loadAssignees(), 0)
    return () => window.clearTimeout(handle)
  }, [loadAssignees])

  const activeCount = useMemo(() => vehicles.filter((vehicle) => vehicle.isActive).length, [vehicles])
  const selectedVehicle = useMemo(
    () => (editorMode.type === 'edit' ? vehicles.find((vehicle) => vehicle.id === editorMode.vehicleId) || null : null),
    [editorMode, vehicles],
  )
  const hasChanges = useMemo(() => !sameForm(form, initialForm), [form, initialForm])
  const selectedDriver = useMemo(() => {
    if (!form.driverUserId) return null
    const inList = assignees.find((item) => item.id === form.driverUserId)
    if (inList) return inList
    if (selectedVehicle?.driver && selectedVehicle.driver.id === form.driverUserId) return selectedVehicle.driver
    return null
  }, [assignees, form.driverUserId, selectedVehicle])

  const startCreate = useCallback(() => {
    const empty = toForm()
    setEditorMode({ type: 'create' })
    setForm(empty)
    setInitialForm(empty)
  }, [])

  const startEdit = useCallback((vehicle: AmenityVehicleItem) => {
    const next = toForm(vehicle)
    setEditorMode({ type: 'edit', vehicleId: vehicle.id })
    setForm(next)
    setInitialForm(next)
  }, [])

  useEffect(() => {
    if (editorMode.type !== 'edit') return
    const liveVehicle = vehicles.find((vehicle) => vehicle.id === editorMode.vehicleId)
    if (!liveVehicle) {
      const handle = window.setTimeout(startCreate, 0)
      return () => window.clearTimeout(handle)
    }
    const liveForm = toForm(liveVehicle)
    if (!hasChanges && !sameForm(liveForm, form)) {
      const handle = window.setTimeout(() => {
        setForm(liveForm)
        setInitialForm(liveForm)
      }, 0)
      return () => window.clearTimeout(handle)
    }
  }, [editorMode, form, hasChanges, startCreate, vehicles])

  const patchForm = (patch: Partial<VehicleForm>) => {
    setForm((prev) => ({ ...prev, ...patch }))
  }

  const saveVehicle = async () => {
    if (editorMode.type === 'create' && !canCreate) return
    if (editorMode.type === 'edit' && !canUpdate) return

    const currentId = editorMode.type === 'edit' ? editorMode.vehicleId : undefined
    const validationError = validateVehicle(form, vehicles, currentId)
    if (validationError) {
      notifyError(validationError)
      return
    }
    try {
      setSubmitting(true)
      if (editorMode.type === 'create') {
        const created = await createAmenityVehicleAPI(locationId, amenityId, {
          name: cleanName(form.name),
          vehicleNumber: cleanVehicleNumber(form.vehicleNumber),
          seatCapacity: form.seatCapacity,
          driverUserId: form.driverUserId,
          isActive: form.isActive,
        })
        setVehicles((prev) => sortVehicles([...prev, created]))
        startCreate()
        notifySuccess('Vehicle added')
      } else {
        const updated = await updateAmenityVehicleAPI(locationId, amenityId, editorMode.vehicleId, {
          name: cleanName(form.name),
          vehicleNumber: cleanVehicleNumber(form.vehicleNumber),
          seatCapacity: form.seatCapacity,
          driverUserId: form.driverUserId,
          isActive: form.isActive,
        })
        setVehicles((prev) => sortVehicles(prev.map((item) => (item.id === updated.id ? updated : item))))
        const next = toForm(updated)
        setForm(next)
        setInitialForm(next)
        notifySuccess('Vehicle updated')
      }
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to save vehicle')
    } finally {
      setSubmitting(false)
    }
  }

  const removeVehicle = async () => {
    if (editorMode.type !== 'edit') return
    if (!canDelete) return
    if (!selectedVehicle) return
    if (!window.confirm(`Delete ${selectedVehicle.name} (${selectedVehicle.vehicleNumber})?`)) return
    try {
      setDeletingVehicleId(selectedVehicle.id)
      await deleteAmenityVehicleAPI(locationId, amenityId, selectedVehicle.id)
      setVehicles((prev) => prev.filter((item) => item.id !== selectedVehicle.id))
      startCreate()
      notifySuccess('Vehicle removed')
    } catch (error) {
      const err = error as { response?: { data?: { message?: string } }; message?: string }
      notifyError(err?.response?.data?.message || err?.message || 'Failed to delete vehicle')
    } finally {
      setDeletingVehicleId(null)
    }
  }

  const saveDisabled = submitting || (editorMode.type === 'create' ? !canCreate : !canUpdate || !hasChanges)
  const deleteBusy = editorMode.type === 'edit' && deletingVehicleId === editorMode.vehicleId
  const actionTitle =
    editorMode.type === 'create'
      ? canCreate
        ? undefined
        : 'You need Add access to Amenities > Slots & blocks'
      : canUpdate
        ? undefined
        : 'You need Edit access to Amenities > Slots & blocks'

  return (
    <Card className="overflow-hidden rounded-2xl border-gray-200 bg-white p-0 shadow-sm">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-2 text-2xl font-bold text-gray-900">
                <BusFront className="h-5 w-5 text-[#005390]" />
                Vehicles ({activeCount} active)
              </p>
              <p className="mt-1 text-sm text-gray-500">Manage this property's transportation fleet for bookings.</p>
            </div>
            <Button
              type="button"
              onClick={startCreate}
              disabled={!canCreate}
              className="h-10 rounded-xl bg-[#0a4a88] px-4 text-sm font-semibold text-white hover:bg-[#083b6e]"
              title={canCreate ? undefined : 'You need Add access to Amenities > Slots & blocks'}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add vehicle
            </Button>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-gray-200">
            {loading ? (
              <p className="px-4 py-10 text-center text-sm text-gray-500">Loading vehicles...</p>
            ) : vehicles.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-gray-500">
                No vehicles yet for this property. Add your first transportation vehicle.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                    <tr>
                      <th className="px-4 py-3">Vehicle</th>
                      <th className="px-4 py-3">Number</th>
                      <th className="px-4 py-3">Seats</th>
                      <th className="px-4 py-3">Driver</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vehicles.map((vehicle) => {
                      const selected = editorMode.type === 'edit' && editorMode.vehicleId === vehicle.id
                      const rowBusy = deletingVehicleId === vehicle.id
                      return (
                        <tr key={vehicle.id} className={cn('border-t border-gray-200', selected && 'bg-[#f5f9ff]')}>
                          <td className="px-4 py-3 font-semibold text-gray-900">{vehicle.name}</td>
                          <td className="px-4 py-3 font-semibold tracking-wide text-gray-800">
                            {vehicle.vehicleNumber}
                          </td>
                          <td className="px-4 py-3 font-semibold text-gray-900">{vehicle.seatCapacity}</td>
                          <td className="px-4 py-3">
                            {vehicle.driver ? (
                              <div>
                                <p className="font-semibold text-gray-900">{vehicle.driver.name}</p>
                                <p className="text-xs text-gray-500">
                                  {[vehicle.driver.employeeCode, vehicle.driver.roleLabel]
                                    .filter(Boolean)
                                    .join(' · ') || 'Assigned'}
                                </p>
                              </div>
                            ) : (
                              <span className="text-gray-400">Unassigned</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold',
                                vehicle.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600',
                              )}
                            >
                              {vehicle.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => startEdit(vehicle)}
                              disabled={!canUpdate || rowBusy}
                              className="h-9 rounded-xl border-gray-300 px-4 text-sm font-semibold text-gray-900 hover:bg-gray-50"
                              title={canUpdate ? undefined : 'You need Edit access to Amenities > Slots & blocks'}
                            >
                              Edit
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <aside className="border-t border-gray-200 bg-gray-50 p-4 sm:p-5 lg:border-t-0 lg:border-l">
          <p className="text-[30px] font-bold leading-tight text-gray-900">
            {editorMode.type === 'edit' ? 'Edit vehicle' : 'Add vehicle'}
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <Label className={fieldLabel}>Vehicle name</Label>
              <Input
                value={form.name}
                onChange={(event) => patchForm({ name: event.target.value })}
                placeholder="e.g. Shuttle Van"
                className="h-11 rounded-xl border-gray-300 text-base text-gray-900"
              />
            </div>

            <div>
              <Label className={fieldLabel}>Vehicle number</Label>
              <Input
                value={form.vehicleNumber}
                onChange={(event) => patchForm({ vehicleNumber: event.target.value.toUpperCase() })}
                placeholder="MH 12 AB 1234"
                className="h-11 rounded-xl border-gray-300 text-base text-gray-900"
              />
              <p className="mt-1 text-xs font-medium text-gray-500">As shown on the number plate</p>
            </div>

            <div>
              <Label className={fieldLabel}>Passenger seats</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={form.seatCapacity}
                onChange={(event) => patchForm({ seatCapacity: Math.max(1, Number(event.target.value) || 1) })}
                className="h-11 rounded-xl border-gray-300 text-base text-gray-900"
              />
              <p className="mt-1 text-xs font-medium text-gray-500">Do not count the driver</p>
            </div>

            <div>
              <Label className={fieldLabel}>Assigned driver (optional)</Label>
              <Select
                value={form.driverUserId || 'UNASSIGNED'}
                onValueChange={(value) => patchForm({ driverUserId: value === 'UNASSIGNED' ? null : value })}
              >
                <SelectTrigger className="h-11 rounded-xl border-gray-300 text-base text-gray-900">
                  <SelectValue
                    placeholder={loadingAssignees ? 'Loading assigned staff...' : 'Select driver (optional)'}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="UNASSIGNED">Unassigned</SelectItem>
                  {assignees.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      {staff.name}
                      {staff.employeeCode || staff.roleLabel
                        ? ` (${[staff.employeeCode, staff.roleLabel].filter(Boolean).join(' · ')})`
                        : ''}
                    </SelectItem>
                  ))}
                  {selectedDriver && !assignees.some((item) => item.id === selectedDriver.id) && (
                    <SelectItem value={selectedDriver.id}>
                      {selectedDriver.name}
                      {' (no longer assigned)'}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs font-medium text-gray-500">
                Only employees assigned to this amenity at this property are listed.
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white px-3 py-2.5">
              <label htmlFor="vehicle-active" className="inline-flex cursor-pointer items-center gap-2.5">
                <Checkbox
                  id="vehicle-active"
                  checked={form.isActive}
                  onCheckedChange={(checked) => patchForm({ isActive: checked === true })}
                />
                <span className="text-sm font-semibold text-gray-800">Available for booking</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                onClick={() => void saveVehicle()}
                disabled={saveDisabled}
                title={actionTitle}
                className="h-10 min-w-[148px] rounded-xl bg-[#0a4a88] px-4 text-sm font-semibold text-white hover:bg-[#083b6e]"
              >
                {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {editorMode.type === 'edit' ? 'Save changes' : 'Add vehicle'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={startCreate}
                disabled={submitting || (editorMode.type === 'create' && !hasChanges)}
                className="h-10 rounded-xl border-gray-300 px-4 text-sm font-semibold text-gray-800 hover:bg-white"
              >
                Cancel
              </Button>
            </div>

            {editorMode.type === 'edit' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void removeVehicle()}
                disabled={!canDelete || deleteBusy || !selectedVehicle}
                title={canDelete ? undefined : 'You need Delete access to Amenities > Slots & blocks'}
                className="h-10 w-full rounded-xl border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700 hover:bg-rose-100"
              >
                {deleteBusy ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-1.5 h-4 w-4" />
                )}
                Delete vehicle
              </Button>
            )}
          </div>
        </aside>
      </div>
    </Card>
  )
}
