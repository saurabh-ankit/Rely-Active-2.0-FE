import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAddTaskAssignmentsMutation } from '@/hooks/react-query/taskChecklist'
import type { TaskAssignmentInput, TaskChecklist } from '@/lib/types/taskChecklist'
import { AssignmentsSection } from './AssignmentsSection'

function AssignForm({
  checklist,
  lockedDepartmentId,
  onClose,
}: {
  checklist: TaskChecklist
  lockedDepartmentId?: string | null
  onClose: () => void
}) {
  const [rows, setRows] = useState<TaskAssignmentInput[]>([])
  const add = useAddTaskAssignmentsMutation()
  const complete = rows.filter((r) =>
    r.targetType === 'DEPARTMENT' ? r.departmentId : r.targetType === 'TEAM' ? r.managerUserId : r.userId,
  )
  return (
    <>
      <AssignmentsSection
        defaultDepartmentId={checklist.departmentId ?? lockedDepartmentId ?? null}
        value={rows}
        onChange={setRows}
        lockedDepartmentId={lockedDepartmentId ?? null}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={add.isPending || complete.length === 0 || complete.length !== rows.length}
          onClick={() => add.mutate({ id: checklist.id, assignments: rows }, { onSuccess: onClose })}
        >
          Assign
        </Button>
      </DialogFooter>
    </>
  )
}

/** Adds assignees to an existing checklist. A department admin passes their own department so they can only assign inside it. */
export function AssignDialog({
  checklist,
  lockedDepartmentId,
  onClose,
}: {
  checklist: TaskChecklist | null
  lockedDepartmentId?: string | null
  onClose: () => void
}) {
  return (
    <Dialog open={!!checklist} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Assign “{checklist?.title}”</DialogTitle>
          <DialogDescription>
            Choose who should receive this checklist. They are notified straight away.
          </DialogDescription>
        </DialogHeader>
        {checklist && (
          <AssignForm
            key={checklist.id}
            checklist={checklist}
            lockedDepartmentId={lockedDepartmentId}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
