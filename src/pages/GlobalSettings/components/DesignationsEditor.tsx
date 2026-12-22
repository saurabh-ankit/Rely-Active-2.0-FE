import { useState } from 'react'
import { Check, Pencil, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCreateDesignationMutation, useUpdateDesignationMutation } from '@/hooks/react-query/rbac'
import type { ManagedDesignationItem } from '@/lib/types'
import { notifySuccess } from '@/utils/toast'

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

const clean = (v: string) => v.trim().replace(/\s+/g, ' ')
const NAME_MAX = 100

type DesignationsEditorProps =
  | {
      /** A saved department: every change is saved straight away. */
      mode: 'live'
      departmentId: string
      designations: ManagedDesignationItem[]
      canEdit: boolean
    }
  | {
      /** A department not saved yet: names are kept here and added once it is saved. */
      mode: 'staged'
      names: string[]
      onChange: (names: string[]) => void
      canEdit: boolean
    }

/**
 * The designations (job titles) of a department, e.g. "Driver" or "Accounts Manager". Every
 * Operational Staff and Admin role holds one. Only Super Admins can add or rename them.
 */
export function DesignationsEditor(props: DesignationsEditorProps) {
  const createDesignation = useCreateDesignationMutation()
  const updateDesignation = useUpdateDesignationMutation()
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const activeDesignations = props.mode === 'live' ? props.designations.filter((d) => d.isActive) : []
  const existingNames =
    props.mode === 'live'
      ? activeDesignations.map((d) => d.name.toLowerCase())
      : props.names.map((n) => n.toLowerCase())

  const add = async () => {
    const name = clean(draft)
    if (!name) return
    if (existingNames.includes(name.toLowerCase())) {
      setError(`"${name}" is already a designation of this department.`)
      return
    }
    setError(null)
    if (props.mode === 'staged') {
      props.onChange([...props.names, name])
      setDraft('')
      return
    }
    try {
      await createDesignation.mutateAsync({ departmentId: props.departmentId, name })
      notifySuccess(`Designation "${name}" added`)
      setDraft('')
    } catch (err) {
      setError(errorMessage(err, 'Could not add the designation.'))
    }
  }

  const saveRename = async (d: ManagedDesignationItem) => {
    const name = clean(editingName)
    if (!name || name === d.name) {
      setEditingId(null)
      return
    }
    try {
      await updateDesignation.mutateAsync({ id: d.id, name })
      notifySuccess(`Designation renamed to "${name}"`)
      setEditingId(null)
      setError(null)
    } catch (err) {
      setError(errorMessage(err, 'Could not rename the designation.'))
    }
  }

  const chip = 'rounded-full border px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1.5'

  return (
    <div>
      <p className="text-xs font-semibold text-gray-700 mb-1.5">
        Designations <span className="text-red-500 font-bold">*</span>
      </p>

      <div className="flex flex-wrap gap-1.5">
        {props.mode === 'staged' &&
          props.names.map((n) => (
            <span key={n} className={`${chip} border-gray-200 bg-gray-50 text-gray-700`}>
              {n}
              {props.canEdit && (
                <button
                  type="button"
                  aria-label={`Remove ${n}`}
                  className="text-gray-400 hover:text-red-500 cursor-pointer"
                  onClick={() => props.onChange(props.names.filter((x) => x !== n))}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}

        {props.mode === 'live' &&
          activeDesignations.map((d) =>
            editingId === d.id ? (
              <span key={d.id} className="inline-flex items-center gap-1">
                <input
                  maxLength={NAME_MAX}
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void saveRename(d)
                    }
                    if (e.key === 'Escape') setEditingId(null)
                  }}
                  className="h-7 w-40 rounded-lg border border-gray-300 px-2 text-[11px]"
                  aria-label="Designation name"
                />
                <button
                  type="button"
                  aria-label="Save name"
                  className="text-emerald-600 cursor-pointer"
                  onClick={() => void saveRename(d)}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Cancel"
                  className="text-gray-400 cursor-pointer"
                  onClick={() => setEditingId(null)}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ) : (
              <span
                key={d.id}
                className={`${chip} border-gray-200 bg-gray-50 text-gray-700`}
                title={`${d.staffCount} ${d.staffCount === 1 ? 'person holds' : 'people hold'} this designation`}
              >
                {d.name}
                <span className="text-gray-400">· {d.staffCount}</span>
                {props.canEdit && (
                  <button
                    type="button"
                    aria-label={`Rename ${d.name}`}
                    className="text-gray-400 hover:text-[#005390] cursor-pointer"
                    onClick={() => {
                      setEditingId(d.id)
                      setEditingName(d.name)
                    }}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </span>
            ),
          )}

        {(props.mode === 'live' ? activeDesignations.length : props.names.length) === 0 && (
          <span className="text-[11px] italic text-gray-400">No designations yet.</span>
        )}
      </div>

      {props.canEdit ? (
        <div className="mt-2 flex items-center gap-2">
          <Input
            id="designation-new"
            maxLength={NAME_MAX}
            placeholder="e.g. Supervisor"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void add()
              }
            }}
            className="flex-1"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void add()}
            disabled={!clean(draft)}
            isLoading={createDesignation.isPending}
          >
            <Plus className="w-3.5 h-3.5 mr-1" /> Add
          </Button>
        </div>
      ) : (
        <p className="mt-1 text-[11px] font-medium text-gray-500">Only a Super Admin can change designations.</p>
      )}
      <p className="mt-1 text-[11px] font-medium text-gray-500">
        Everyone in this department (Operational Staff or Admin) is given one of these when they are added.
      </p>
      {error && <p className="mt-1 text-xs font-semibold text-red-500">{error}</p>}
    </div>
  )
}
