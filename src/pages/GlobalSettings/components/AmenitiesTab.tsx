import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit2, Plus, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { DataTable } from '@/components/ui/data-table'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SaveButton } from '@/components/common/SaveButton'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { notifyError, notifySuccess } from '@/utils/toast'
import {
  createAmenityAPI,
  deleteAmenityAPI,
  getAmenitiesAPI,
  updateAmenityAPI,
  updateAmenityStatusAPI,
  type Amenity,
} from '@/lib/services/amenityService'

const amenityFormSchema = z.object({
  name: z.string().trim().min(2, 'Amenity name is required'),
  description: z.string().trim().max(500, 'Description must be 500 characters or fewer').optional(),
  amenityKind: z.enum(['STANDARD', 'TRANSPORTATION']),
})

type AmenityFormValues = z.infer<typeof amenityFormSchema>

const defaultValues: AmenityFormValues = {
  name: '',
  description: '',
  amenityKind: 'STANDARD',
}

const AMENITY_SUGGESTIONS = [
  'Swimming Pool',
  'Gym',
  'Club House',
  'Party Hall',
  'Tennis Court',
  'Badminton Court',
  'Co-working Lounge',
  'Guest Suites',
]

const readApiError = (error: unknown, fallback: string) => {
  const err = error as { response?: { data?: { message?: string } }; message?: string }
  return err?.response?.data?.message || err?.message || fallback
}

export function AmenitiesTab() {
  const [amenities, setAmenities] = useState<Amenity[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editing, setEditing] = useState<Amenity | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [saving, setSaving] = useState(false)
  const { saved, flashSaved } = useSavedFlash()

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm<AmenityFormValues>({
    resolver: zodResolver(amenityFormSchema),
    defaultValues,
  })

  const loadAmenities = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getAmenitiesAPI()
      setAmenities(data)
    } catch (error) {
      notifyError(readApiError(error, 'Unable to load amenities'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let ignore = false
    const load = async () => {
      if (!ignore) await loadAmenities()
    }
    void load()
    return () => {
      ignore = true
    }
  }, [loadAmenities])

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    if (!term) return amenities
    return amenities.filter(
      (a) => a.name.toLowerCase().includes(term) || (a.description || '').toLowerCase().includes(term),
    )
  }, [amenities, searchTerm])

  const amenityKindValue = useWatch({ control, name: 'amenityKind' })

  const availableSuggestions = useMemo(() => {
    const taken = new Set(amenities.map((a) => a.name.trim().toLowerCase()))
    return AMENITY_SUGGESTIONS.filter((name) => !taken.has(name.toLowerCase()))
  }, [amenities])

  const handleOpenCreate = () => {
    setEditing(null)
    setErrorMsg('')
    reset(defaultValues)
    setIsModalOpen(true)
  }

  const handleOpenEdit = (amenity: Amenity) => {
    setEditing(amenity)
    setErrorMsg('')
    reset({
      name: amenity.name,
      description: amenity.description || '',
      amenityKind: amenity.amenityKind,
    })
    setIsModalOpen(true)
  }

  const onSubmit = async (values: AmenityFormValues) => {
    setSaving(true)
    setErrorMsg('')
    const payload = {
      name: values.name.trim(),
      description: values.description?.trim() || undefined,
      amenityKind: values.amenityKind,
    }

    try {
      if (editing) {
        await updateAmenityAPI(editing.id, payload)
        notifySuccess('Amenity updated')
      } else {
        await createAmenityAPI(payload)
        notifySuccess('Amenity created')
      }
      flashSaved(() => setIsModalOpen(false))
      await loadAmenities()
    } catch (error) {
      setErrorMsg(readApiError(error, 'Could not save the amenity'))
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (amenity: Amenity) => {
    try {
      await updateAmenityStatusAPI(amenity.id, !amenity.isActive)
      notifySuccess(amenity.isActive ? 'Amenity deactivated' : 'Amenity activated')
      await loadAmenities()
    } catch (error) {
      notifyError(readApiError(error, 'Could not update status'))
    }
  }

  const handleDelete = async (amenity: Amenity) => {
    const confirmed = window.confirm(`Delete "${amenity.name}"?`)
    if (!confirmed) return

    try {
      await deleteAmenityAPI(amenity.id)
      notifySuccess('Amenity deleted')
      await loadAmenities()
    } catch (error) {
      notifyError(readApiError(error, 'Could not delete amenity'))
    }
  }

  const columns = useMemo<ColumnDef<Amenity>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Amenity',
        cell: ({ row }) => (
          <div className="min-w-[220px]">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{row.original.name}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {row.original.description || 'No description'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'amenityKind',
        header: 'Type',
        cell: ({ row }) => (
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              row.original.amenityKind === 'TRANSPORTATION' ? 'bg-sky-50 text-sky-700' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {row.original.amenityKind === 'TRANSPORTATION' ? 'Transportation' : 'Standard'}
          </span>
        ),
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleToggleStatus(row.original)}
            className={`px-2.5 py-1 h-auto rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
              row.original.isActive
                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-700'
                : 'bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-500'
            }`}
            title={row.original.isActive ? 'Click to deactivate' : 'Click to activate'}
          >
            {row.original.isActive ? 'Active' : 'Inactive'}
          </Button>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => handleOpenEdit(row.original)}
              className="p-2 rounded-lg text-[#005390] hover:bg-blue-50 transition-colors cursor-pointer"
              title="Edit amenity"
              aria-label="Edit amenity"
            >
              <Edit2 className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => handleDelete(row.original)}
              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete amenity"
              aria-label="Delete amenity"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Search amenities by name or description"
          className="sm:max-w-sm"
        />
        <Button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#005390] px-4 py-2 h-auto text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#004274] cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Add Amenity
        </Button>
      </div>

      <DataTable columns={columns} data={filtered} isLoading={loading} pageSize={10} />

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        {isModalOpen && (
          <DialogContent className="sm:max-w-2xl p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5 pr-12">
              <DialogHeader>
                <DialogTitle className="text-sm font-bold text-gray-900">
                  {editing ? 'Edit Amenity' : 'Create Amenity'}
                </DialogTitle>
                <DialogDescription className="sr-only">Configure community amenity details</DialogDescription>
              </DialogHeader>
            </div>

            <form className="space-y-4 px-5 py-4" onSubmit={handleSubmit(onSubmit)}>
              {errorMsg ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              ) : null}

              <div className="grid gap-4">
                <div>
                  <Label
                    htmlFor="amenity-name"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-gray-600"
                  >
                    Amenity Name *
                  </Label>
                  <Input id="amenity-name" {...register('name')} placeholder="e.g. Swimming Pool" />
                  {errors.name && <p className="mt-1 text-[11px] font-medium text-rose-600">{errors.name.message}</p>}
                </div>
                <div>
                  <input type="hidden" {...register('amenityKind')} />
                  <Label
                    htmlFor="amenity-kind"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-gray-600"
                  >
                    Amenity Type *
                  </Label>
                  <Select
                    value={amenityKindValue}
                    onValueChange={(value) =>
                      setValue('amenityKind', value as 'STANDARD' | 'TRANSPORTATION', { shouldValidate: true })
                    }
                  >
                    <SelectTrigger
                      id="amenity-kind"
                      className="w-full rounded-xl border border-gray-200 bg-white text-xs text-gray-900"
                    >
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="STANDARD">Standard</SelectItem>
                      <SelectItem value="TRANSPORTATION">Transportation</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.amenityKind && (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">{errors.amenityKind.message}</p>
                  )}
                </div>
              </div>

              <div>
                <Label
                  htmlFor="amenity-description"
                  className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-gray-600"
                >
                  Description
                </Label>
                <Textarea
                  id="amenity-description"
                  {...register('description')}
                  rows={3}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus-visible:border-[#005390] focus-visible:ring-2 focus-visible:ring-[#005390]/20"
                  placeholder="Optional details for admins and staff"
                />
                {errors.description && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">{errors.description.message}</p>
                )}
              </div>

              {!editing && availableSuggestions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Quick suggestions</p>
                  <div className="flex flex-wrap gap-2">
                    {availableSuggestions.map((item) => (
                      <Button
                        key={item}
                        type="button"
                        variant="ghost"
                        onClick={() => setValue('name', item, { shouldValidate: true })}
                        className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 h-auto text-[11px] font-semibold text-gray-700 hover:border-[#005390]/30 hover:bg-[#005390]/10 hover:text-[#005390] cursor-pointer"
                      >
                        {item}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-gray-200 px-3 py-2 h-auto text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </Button>
                <SaveButton
                  type="submit"
                  saving={saving}
                  saved={saved}
                  className="rounded-lg bg-[#005390] px-4 py-2 h-auto text-xs font-bold text-white hover:bg-[#004274] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Update Amenity' : 'Create Amenity'}
                </SaveButton>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
