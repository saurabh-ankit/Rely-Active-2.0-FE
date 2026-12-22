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
import { useAuth } from '@/hooks/useAuth'
import {
  useCreateDepartmentMutation,
  useCreateDesignationMutation,
  useDepartmentFlowsQuery,
  useDepartmentsQuery,
  useManagedDepartmentsQuery,
  useUpdateDepartmentMutation,
} from '@/hooks/react-query/rbac'
import type { DepartmentItem, ManagedDepartmentItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'
import { DesignationsEditor } from './DesignationsEditor'

interface DepartmentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The department to edit (a standard one: designations only); leave out to add a new one. */
  department?: ManagedDepartmentItem | null
  /** Called with the department once it is saved. */
  onSaved?: (department: DepartmentItem) => void
}

const triggerClass =
  'w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto'

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback

/**
 * Adds or edits a department. With a workflow, its staff get that flow's screens in the staff (L3)
 * app and its module on the web, under the department's own name, and one of the workflow's job
 * categories. Admins of any department hold one of its designations (they get no workflow from it).
 * Each department has designations (job titles) that Super Admins manage. Departments apply to
 * every property. Standard departments can't be renamed or moved to another workflow.
 */
export function DepartmentDialog(props: DepartmentDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {/* Mounted while open, so each opening starts from the department (or empty). */}
      {props.open && <DepartmentDialogBody key={props.department?.id || 'new'} {...props} />}
    </Dialog>
  )
}

/** Select value (and API value) for a department without a workflow. */
const NO_WORKFLOW = 'NONE'

function DepartmentDialogBody({ onOpenChange, department, onSaved }: DepartmentDialogProps) {
  const isEdit = !!department
  const isStandard = isEdit && !department?.isCustom
  const { isSuperAdmin } = useAuth()
  const [name, setName] = useState(department?.name || '')
  /** '' = no workflow: the department is for Admins only. */
  const [flowCode, setFlowCode] = useState(department?.flowCode || '')
  const [stagedDesignations, setStagedDesignations] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [touchedFlow, setTouchedFlow] = useState(false)
  const { data: flows = [], isLoading: loadingFlows } = useDepartmentFlowsQuery(true)
  const { data: departments = [] } = useDepartmentsQuery()
  const { data: managed = [] } = useManagedDepartmentsQuery()
  const createDepartment = useCreateDepartmentMutation()
  const updateDepartment = useUpdateDepartmentMutation()
  const createDesignation = useCreateDesignationMutation()
  const saving = createDepartment.isPending || updateDepartment.isPending || createDesignation.isPending
  const flowLocked = isEdit && (isStandard || (department?.staffCount || 0) > 0)
  /** The department as last loaded, so designation changes show at once. */
  const live = (department && managed.find((d) => d.id === department.id)) || department

  /** The chosen workflow's job categories (those of its standard department). */
  const workflowCategories =
    departments.find((d) => !d.isCustom && (d.code || '').toUpperCase() === flowCode.toUpperCase())?.jobCategories || []

  const save = async () => {
    if (isStandard) {
      onOpenChange(false)
      return
    }
    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (!cleanName) {
      setError('Enter a department name.')
      return
    }
    try {
      let saved: DepartmentItem
      if (department) {
        saved = await updateDepartment.mutateAsync({
          id: department.id,
          name: cleanName,
          ...(flowCode !== (department.flowCode || '') ? { flowCode: flowCode || NO_WORKFLOW } : {}),
        })
        notifySuccess(`Department "${saved.name}" saved`)
      } else {
        saved = await createDepartment.mutateAsync({ name: cleanName, flowCode: flowCode || NO_WORKFLOW })
        for (const designation of stagedDesignations) {
          await createDesignation.mutateAsync({ departmentId: saved.id, name: designation })
        }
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
          {isStandard ? department!.name : isEdit ? 'Edit Department' : 'New Department'}
        </DialogTitle>
        <DialogDescription>
          {isStandard
            ? 'A standard department: its name and workflow are fixed. Manage its designations here.'
            : 'Name the department and pick the workflow its staff work in. Without a workflow it is for Admins only. Admins can be given its designations. Departments apply to all properties.'}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {!isStandard && (
          <Input
            id="dept-dialog-name"
            label="Department Name"
            required
            maxLength={150}
            placeholder="e.g. Night Cleaning Crew or Finance"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
          />
        )}

        <div>
          <Label htmlFor="dept-dialog-flow" className="block text-xs font-semibold text-gray-700 mb-1.5">
            Workflow
          </Label>
          <Select
            value={flowCode || (isEdit || touchedFlow ? NO_WORKFLOW : undefined)}
            onValueChange={(val) => {
              setTouchedFlow(true)
              setFlowCode(val && val !== NO_WORKFLOW ? val : '')
              setError(null)
            }}
            disabled={loadingFlows || flowLocked}
          >
            <SelectTrigger
              id="dept-dialog-flow"
              className={`${triggerClass} border-gray-200 disabled:bg-gray-100 disabled:text-gray-500`}
            >
              <SelectValue placeholder={loadingFlows ? 'Loading workflows…' : 'None (Admins only)'} />
            </SelectTrigger>
            <SelectContent>
              {!isStandard && <SelectItem value={NO_WORKFLOW}>None (Admins only)</SelectItem>}
              {flows.map((f) => (
                <SelectItem key={f.code} value={f.code}>
                  {f.name}
                </SelectItem>
              ))}
              {isStandard && department?.flowCode && !flows.some((f) => f.code === department.flowCode) && (
                <SelectItem value={department.flowCode}>{department.flowName || department.flowCode}</SelectItem>
              )}
            </SelectContent>
          </Select>
          <p className="mt-1 text-[11px] font-medium text-gray-500">
            {isStandard
              ? 'Standard departments keep their own workflow.'
              : flowLocked
                ? `${department!.staffCount} ${department!.staffCount === 1 ? 'person works' : 'people work'} in this department. Move them to another department to change its workflow.`
                : flowCode
                  ? "The screens and work this department's staff get, e.g. Housekeeping tasks or Repair & Maintenance tickets."
                  : 'No workflow: only Admins can be put in this department, not Operational Staff.'}
          </p>
        </div>

        {flowCode && workflowCategories.length > 0 && (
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

        {live ? (
          <DesignationsEditor
            mode="live"
            departmentId={live.id}
            designations={live.designations || []}
            canEdit={isSuperAdmin}
          />
        ) : (
          <DesignationsEditor
            mode="staged"
            names={stagedDesignations}
            onChange={setStagedDesignations}
            canEdit={isSuperAdmin}
          />
        )}
      </div>

      {error && <p className="text-xs font-semibold text-red-500">{error}</p>}

      <DialogFooter>
        {isStandard ? (
          <Button variant="primary" type="button" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="cancel" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="button" onClick={save} isLoading={saving}>
              {isEdit ? 'Save Department' : 'Add Department'}
            </Button>
          </>
        )}
      </DialogFooter>
    </DialogContent>
  )
}
