import { useState } from 'react'
import { Building2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCreateDepartmentMutation, useDepartmentFlowsQuery } from '@/hooks/react-query/rbac'
import type { DepartmentItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'

interface NewDepartmentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called with the new department once it is saved. */
  onCreated: (department: DepartmentItem) => void
}

/** Value of the "+ New department…" choice in a department dropdown. */
export const NEW_DEPARTMENT_VALUE = '__new_department__'

const triggerClass =
  'w-full rounded-xl border bg-white py-2.5 px-3.5 text-xs text-gray-900 font-medium shadow-2xs h-auto'

/**
 * Adds a department with a name of your choice. It works in one of the standard flows: its staff
 * get that flow's screens in the staff (L3) app and its module on the web, under the new name.
 */
export function NewDepartmentDialog({ open, onOpenChange, onCreated }: NewDepartmentDialogProps) {
  const [name, setName] = useState('')
  const [flowCode, setFlowCode] = useState('')
  const [jobCategories, setJobCategories] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { data: flows = [], isLoading: loadingFlows } = useDepartmentFlowsQuery(open)
  const createDepartment = useCreateDepartmentMutation()

  const reset = () => {
    setName('')
    setFlowCode('')
    setJobCategories('')
    setError(null)
  }

  const close = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const save = async () => {
    const cleanName = name.trim().replace(/\s+/g, ' ')
    if (!cleanName) {
      setError('Enter a department name.')
      return
    }
    if (!flowCode) {
      setError('Choose the flow this department works in.')
      return
    }
    const cats = jobCategories
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
    try {
      const created = await createDepartment.mutateAsync({ name: cleanName, flowCode, jobCategories: cats })
      notifySuccess(`Department "${created.name}" added`)
      onCreated(created)
      close(false)
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not add the department.'
      setError(message)
      notifyError('Failed to add department', message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#005390]" />
            New Department
          </DialogTitle>
          <DialogDescription>
            Name the department and pick the flow it works in. Its staff get that flow in the staff app, shown with this
            department&apos;s name.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Input
            id="new-dept-name"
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
            <Label htmlFor="new-dept-flow" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Flow <span className="text-red-500 font-bold">*</span>
            </Label>
            <Select
              value={flowCode || undefined}
              onValueChange={(val) => {
                setFlowCode(val || '')
                setError(null)
              }}
              disabled={loadingFlows}
            >
              <SelectTrigger id="new-dept-flow" className={`${triggerClass} border-gray-200`}>
                <SelectValue placeholder={loadingFlows ? 'Loading flows…' : 'Select Flow'} />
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
              The screens and work this department&apos;s staff get, e.g. Housekeeping tasks or Repair &amp; Maintenance
              tickets.
            </p>
          </div>

          <Input
            id="new-dept-job-categories"
            label="Job Categories"
            maxLength={1000}
            placeholder="e.g. Day Shift, Night Shift"
            helperText="Separate with commas. Leave empty for one job category called General."
            value={jobCategories}
            onChange={(e) => setJobCategories(e.target.value)}
          />
        </div>

        {error && <p className="text-xs font-semibold text-red-500">{error}</p>}

        <DialogFooter>
          <Button variant="cancel" type="button" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="button" onClick={save} isLoading={createDepartment.isPending}>
            Add Department
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
