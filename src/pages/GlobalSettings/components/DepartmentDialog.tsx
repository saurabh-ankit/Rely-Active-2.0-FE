import { useState } from 'react'
import { Building2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Dialog,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  useCreateDepartmentMutation,
  useDepartmentFlowsQuery,
  useDepartmentsQuery,
  useUpdateDepartmentMutation,
} from '@/hooks/react-query/rbac'
import type { DepartmentItem, ManagedDepartmentItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'

interface DepartmentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The custom department to edit; leave out to add a new one. */
  department?: ManagedDepartmentItem | null
  /** Called with the department once it is saved. */
  onSaved?: (department: DepartmentItem) => void
}

const triggerClass =
  'w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto'

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

/**
 * Adds or edits a department with a name of your choice. It works in one of the standard flows
 * (workflows): its staff get that flow's screens in the staff (L3) app and its module on the web,
 * under the department's own name, and are given one of the workflow's job categories (a custom
 * department has none of its own). Departments apply to every property.
 */
export function DepartmentDialog(props: DepartmentDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {/* Mounted while open, so each opening starts from the department (or empty). */}
      {props.open && <DepartmentDialogBody key={props.department?.id || 'new'} {...props} />}
    </Dialog>
  )
}

function DepartmentDialogBody({ onOpenChange, department, onSaved }: DepartmentDialogProps) {
  const isEdit = !!department
  const [name, setName] = useState(department?.name || '')
  const [flowCode, setFlowCode] = useState(department?.flowCode || '')
  const [error, setError] = useState<string | null>(null)
  const { data: flows = [], isLoading: loadingFlows } = useDepartmentFlowsQuery(true)
  const { data: departments = [] } = useDepartmentsQuery()
  const createDepartment = useCreateDepartmentMutation()
  const updateDepartment = useUpdateDepartmentMutation()
  const saving = createDepartment.isPending || updateDepartment.isPending
  const flowLocked = isEdit && (department?.staffCount || 0) > 0

  /** The chosen workflow's job categories (those of its standard department). */
  const workflowCategories =
    departments.find((d) => !d.isCustom && (d.code || '').toUpperCase() === flowCode.toUpperCase())?.jobCategories || []

  const save = async () => {
    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (!cleanName) {
      setError('Enter a department name.')
      return
    }
    if (!flowCode) {
      setError('Choose the workflow this department works in.')
      return
    }
    try {
      let saved: DepartmentItem
      if (department) {
        saved = await updateDepartment.mutateAsync({
          id: department.id,
          name: cleanName,
          ...(flowCode !== department.flowCode ? { flowCode } : {}),
        })
        notifySuccess(`Department "${saved.name}" saved`)
      } else {
        saved = await createDepartment.mutateAsync({ name: cleanName, flowCode })
        notifySuccess(`Department "${saved.name}" added`)
      }
      onSaved?.(saved)
      onOpenChange(false)
    } catch (err: unknown) {
      const message = errorMessage(err, isEdit ? 'Could not save the department.' : 'Could not add the department.')
      setError(message)
      notifyError(isEdit ? 'Failed to save department' : 'Failed to add department', message)
    }
  }

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-[#005390]" />
          {isEdit ? 'Edit Department' : 'New Department'}
        </DialogTitle>
        <DialogDescription>
          Name the department and pick the workflow it works in. Its staff get that workflow in the staff app, shown
          with this department&apos;s name. Departments apply to all properties.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <Input
          id="dept-dialog-name"
          label="Department Name"
          required
          maxLength={150}
          placeholder="e.g. Night Cleaning Crew"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
        />

        <div>
          <Label htmlFor="dept-dialog-flow" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Workflow <span className="text-red-500 font-bold">*</span>
          </Label>
          <Select
            value={flowCode || undefined}
            onValueChange={(val) => {
              setFlowCode(val || '')
              setError(null)
            }}
            disabled={loadingFlows || flowLocked}
          >
            <SelectTrigger
              id="dept-dialog-flow"
              className={`${triggerClass} border-gray-200 disabled:bg-gray-100 disabled:text-gray-500`}
            >
              <SelectValue placeholder={loadingFlows ? 'Loading workflows…' : 'Select Workflow'} />
            </SelectTrigger>
            <SelectContent>
              {flows.map((f) => (
                <SelectItem key={f.code} value={f.code}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1 text-[11px] font-medium text-gray-500">
            {flowLocked
              ? `${department!.staffCount} ${department!.staffCount === 1 ? 'person works' : 'people work'} in this department. Move them to another department to change its workflow.`
              : "The screens and work this department's staff get, e.g. Housekeeping tasks or Repair & Maintenance tickets."}
          </p>
        </div>

        {flowCode && (
          <div>
            <p className="text-xs font-semibold text-gray-700 mb-1.5">Job Categories</p>
            <div className="flex flex-wrap gap-1.5">
              {workflowCategories.map((jc) => (
                <span
                  key={jc.id}
                  className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-700"
                >
                  {jc.name}
                </span>
              ))}
            </div>
            <p className="mt-1 text-[11px] font-medium text-gray-500">
              The workflow&apos;s job categories. Staff of this department are given one of them.
            </p>
          </div>
        )}
      </div>

      {error && <p className="text-xs font-semibold text-red-500">{error}</p>}

      <DialogFooter>
        <Button variant="cancel" type="button" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button variant="primary" type="button" onClick={save} isLoading={saving}>
          {isEdit ? 'Save Department' : 'Add Department'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
