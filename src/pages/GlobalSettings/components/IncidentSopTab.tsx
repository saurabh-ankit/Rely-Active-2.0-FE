import { useMemo, useState, type DragEvent, type FormEvent } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Edit2,
  GripVertical,
  ListChecks,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { SaveButton } from '@/components/common/SaveButton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  useCreateIncidentSopStepsMutation,
  useDeleteIncidentSopStepMutation,
  useIncidentSopStepsQuery,
  useReorderIncidentSopStepsMutation,
  useUpdateIncidentSopStepMutation,
} from '@/hooks/react-query/incidentSop'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import {
  INCIDENT_SOP_CATEGORY_OPTIONS,
  INCIDENT_TYPE_OPTIONS,
  IncidentType,
  type IncidentType as IncidentTypeValue,
} from '@/lib/constants/incident'
import type { IncidentSopStepDefinition } from '@/lib/types/incidentSopStep'
import { cn } from '@/lib/utils'
import { notifyError, notifySuccess } from '@/utils/toast'

const MAX_STEPS_PER_SAVE = 20
const TITLE_MIN = 2
const TITLE_MAX = 150

const readApiError = (error: unknown, fallback: string) => {
  const err = error as { response?: { data?: { message?: string } }; message?: string }
  return err?.response?.data?.message || err?.message || fallback
}

const categoryLabel = (type: IncidentTypeValue) =>
  INCIDENT_SOP_CATEGORY_OPTIONS.find((o) => o.value === type)?.label ?? type

/** Short tag shown on each step, e.g. "FALL/INJURY". */
const categoryTag = (type: IncidentTypeValue) =>
  (INCIDENT_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type).toUpperCase()

const titleError = (title: string) => {
  const length = title.trim().length
  if (length === 0) return 'Step title is required'
  if (length < TITLE_MIN || length > TITLE_MAX)
    return `Step title must be between ${TITLE_MIN} and ${TITLE_MAX} characters`
  return null
}

const moveItem = <T,>(list: T[], from: number, to: number) => {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/* ------------------------------------------------------------------ */
/* Add steps dialog                                                     */
/* ------------------------------------------------------------------ */

interface DraftStep {
  key: number
  title: string
  isMandatory: boolean
}

let draftKey = 0
const newDraft = (): DraftStep => ({ key: ++draftKey, title: '', isMandatory: true })

function AddSopStepsDialog({
  defaultType,
  onClose,
  onSaved,
}: {
  defaultType: IncidentTypeValue
  onClose: () => void
  onSaved: (type: IncidentTypeValue) => void
}) {
  const [incidentType, setIncidentType] = useState<IncidentTypeValue>(defaultType)
  const [steps, setSteps] = useState<DraftStep[]>(() => [newDraft()])
  const [errorMsg, setErrorMsg] = useState('')
  const createMutation = useCreateIncidentSopStepsMutation()
  const { saved, flashSaved } = useSavedFlash()

  const updateStep = (key: number, change: Partial<DraftStep>) =>
    setSteps((prev) => prev.map((s) => (s.key === key ? { ...s, ...change } : s)))

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    const firstError = steps.map((s) => titleError(s.title)).find(Boolean)
    if (firstError) {
      setErrorMsg(firstError)
      return
    }
    try {
      const created = await createMutation.mutateAsync({
        incidentType,
        steps: steps.map((s) => ({ title: s.title.trim(), isMandatory: s.isMandatory })),
      })
      notifySuccess(
        `${created.length} SOP step${created.length === 1 ? '' : 's'} added to ${categoryLabel(incidentType)}`,
      )
      onSaved(incidentType)
      flashSaved(onClose)
    } catch (error) {
      setErrorMsg(readApiError(error, 'Could not save the SOP steps'))
    }
  }

  return (
    <DialogContent className="sm:max-w-xl p-0 overflow-hidden max-h-[90vh] flex flex-col">
      <div className="border-b border-gray-100 p-6 pb-4 pr-12">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#005390]" /> Add SOP Actions for Incident
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-500 mt-1">
            New steps are added to the end of the chosen incident type's checklist.
          </DialogDescription>
        </DialogHeader>
      </div>

      <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="sop-incident-type" className="text-xs font-semibold text-gray-700">
              Incident Type Category
            </Label>
            <Select
              value={incidentType}
              onValueChange={(value) => value && setIncidentType(value as IncidentTypeValue)}
            >
              <SelectTrigger id="sop-incident-type" className="w-full h-11 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INCIDENT_SOP_CATEGORY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label className="text-xs font-semibold text-gray-700">Steps</Label>
            {steps.map((step, index) => (
              <div key={step.key} className="rounded-xl border border-gray-200 bg-slate-50/60 p-3 space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#005390]/10 text-xs font-bold text-[#005390]">
                    {index + 1}
                  </span>
                  <Input
                    value={step.title}
                    onChange={(e) => updateStep(step.key, { title: e.target.value })}
                    placeholder="e.g. Check the resident for injuries before moving them"
                    maxLength={TITLE_MAX}
                    aria-label={`Step ${index + 1} title`}
                    className="h-10 rounded-lg bg-white"
                  />
                  {steps.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setSteps((prev) => prev.filter((s) => s.key !== step.key))}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label={`Remove step ${index + 1}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 pl-9">
                  <Switch
                    id={`sop-draft-mandatory-${step.key}`}
                    size="sm"
                    checked={step.isMandatory}
                    onCheckedChange={(checked) => updateStep(step.key, { isMandatory: checked })}
                    className="data-checked:bg-[#005390]"
                  />
                  <Label
                    htmlFor={`sop-draft-mandatory-${step.key}`}
                    className="text-xs font-normal text-gray-600 cursor-pointer"
                  >
                    Mandatory step
                  </Label>
                </div>
              </div>
            ))}
            {steps.length < MAX_STEPS_PER_SAVE && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSteps((prev) => [...prev, newDraft()])}
                className="w-full h-10 rounded-xl border-dashed text-xs font-semibold text-[#005390] cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add another step
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 p-5">
          <Button type="button" variant="outline" onClick={onClose} className="h-10 rounded-xl px-5 cursor-pointer">
            Cancel
          </Button>
          <SaveButton
            type="submit"
            saving={createMutation.isPending}
            saved={saved}
            className="h-10 rounded-xl px-5 bg-[#005390] hover:bg-[#004070] text-white font-bold"
          >
            Save {steps.length} SOP Step(s)
          </SaveButton>
        </div>
      </form>
    </DialogContent>
  )
}

/* ------------------------------------------------------------------ */
/* Edit step dialog                                                     */
/* ------------------------------------------------------------------ */

function EditSopStepDialog({ step, onClose }: { step: IncidentSopStepDefinition; onClose: () => void }) {
  const [title, setTitle] = useState(step.title)
  const [isMandatory, setIsMandatory] = useState(step.isMandatory)
  const [errorMsg, setErrorMsg] = useState('')
  const updateMutation = useUpdateIncidentSopStepMutation()
  const { saved, flashSaved } = useSavedFlash()

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const error = titleError(title)
    if (error) {
      setErrorMsg(error)
      return
    }
    try {
      await updateMutation.mutateAsync({ id: step.id, payload: { title: title.trim(), isMandatory } })
      notifySuccess('SOP step updated')
      flashSaved(onClose)
    } catch (err) {
      setErrorMsg(readApiError(err, 'Could not update the SOP step'))
    }
  }

  return (
    <DialogContent className="sm:max-w-lg p-0 overflow-hidden">
      <div className="border-b border-gray-100 p-6 pb-4 pr-12">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-gray-900">Edit SOP Step</DialogTitle>
          <DialogDescription className="text-xs text-gray-500 mt-1">
            {categoryLabel(step.incidentType)} · Changes apply to every incident of this type.
          </DialogDescription>
        </DialogHeader>
      </div>
      <form onSubmit={onSubmit}>
        <div className="space-y-4 p-6">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="sop-step-title" className="text-xs font-semibold text-gray-700">
              Step title
            </Label>
            <Input
              id="sop-step-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={TITLE_MAX}
              className="h-11 rounded-xl"
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="sop-step-mandatory"
              checked={isMandatory}
              onCheckedChange={setIsMandatory}
              className="data-checked:bg-[#005390]"
            />
            <Label htmlFor="sop-step-mandatory" className="text-sm font-normal text-gray-700 cursor-pointer">
              Mandatory step
            </Label>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 p-5">
          <Button type="button" variant="outline" onClick={onClose} className="h-10 rounded-xl px-5 cursor-pointer">
            Cancel
          </Button>
          <SaveButton
            type="submit"
            saving={updateMutation.isPending}
            saved={saved}
            className="h-10 rounded-xl px-5 bg-[#005390] hover:bg-[#004070] text-white font-bold"
          >
            Save Changes
          </SaveButton>
        </div>
      </form>
    </DialogContent>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                 */
/* ------------------------------------------------------------------ */

export function IncidentSopTab() {
  const [category, setCategory] = useState<IncidentTypeValue>(IncidentType.FALL_INJURY)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<IncidentSopStepDefinition | null>(null)
  const [deleting, setDeleting] = useState<IncidentSopStepDefinition | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const stepsQuery = useIncidentSopStepsQuery()
  const reorderMutation = useReorderIncidentSopStepsMutation()
  const deleteMutation = useDeleteIncidentSopStepMutation()

  const countByType = useMemo(() => {
    const counts = new Map<IncidentTypeValue, number>()
    for (const step of stepsQuery.data ?? []) counts.set(step.incidentType, (counts.get(step.incidentType) ?? 0) + 1)
    return counts
  }, [stepsQuery.data])

  const steps = useMemo(
    () =>
      (stepsQuery.data ?? [])
        .filter((s) => s.incidentType === category)
        .sort((a, b) => a.sortOrder - b.sortOrder || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')),
    [stepsQuery.data, category],
  )

  const saveOrder = (ordered: IncidentSopStepDefinition[]) => {
    reorderMutation.mutate(
      { incidentType: category, stepIds: ordered.map((s) => s.id) },
      { onError: (error) => notifyError(readApiError(error, 'Could not save the new order')) },
    )
  }

  const moveBy = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= steps.length) return
    saveOrder(moveItem(steps, index, target))
  }

  const onDrop = (e: DragEvent, targetId: string) => {
    e.preventDefault()
    const from = steps.findIndex((s) => s.id === dragId)
    const to = steps.findIndex((s) => s.id === targetId)
    setDragId(null)
    setDragOverId(null)
    if (from < 0 || to < 0 || from === to) return
    saveOrder(moveItem(steps, from, to))
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteMutation.mutate(deleting.id, {
      onSuccess: () => {
        notifySuccess('SOP step deleted')
        setDeleting(null)
      },
      onError: (error) => notifyError(readApiError(error, 'Could not delete the SOP step')),
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#005390]" /> Incident SOP Management
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Configure Standard Operating Procedures (SOPs) and checklist steps auto-generated when incident logs are
            created.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 h-auto bg-[#005390] hover:bg-[#004070] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add SOP Step
        </Button>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-gray-900">Select Incident Type Category</h3>
        <div className="flex flex-wrap gap-2.5">
          {INCIDENT_SOP_CATEGORY_OPTIONS.map((option) => {
            const active = option.value === category
            const count = countByType.get(option.value) ?? 0
            return (
              <Button
                key={option.value}
                type="button"
                variant="outline"
                onClick={() => setCategory(option.value)}
                aria-pressed={active}
                className={cn(
                  'h-10 rounded-full px-4 text-xs font-semibold cursor-pointer transition-colors',
                  active
                    ? 'bg-[#005390] border-[#005390] text-white hover:bg-[#004070] hover:text-white'
                    : 'bg-white text-gray-800 hover:border-[#005390]/40',
                )}
              >
                {option.label}
                {count > 0 && (
                  <span
                    className={cn(
                      'ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      active ? 'bg-white/20 text-white' : 'bg-[#005390]/10 text-[#005390]',
                    )}
                  >
                    {count}
                  </span>
                )}
              </Button>
            )
          })}
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" /> SOP Checklist Steps ({steps.length})
          </h3>
          {steps.length > 1 && (
            <p className="text-xs text-gray-500 flex items-center gap-1">
              Drag handle <GripVertical className="w-3.5 h-3.5" /> or use arrows to reorder procedure steps
            </p>
          )}
        </div>

        {stepsQuery.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-gray-100 animate-pulse" />
            ))}
          </div>
        ) : stepsQuery.isError ? (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 p-4 rounded-xl text-sm flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {readApiError(stepsQuery.error, 'Could not load SOP steps')}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => void stepsQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : steps.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 py-12 text-center">
            <ListChecks className="w-8 h-8 text-gray-300" />
            <p className="mt-3 text-sm font-semibold text-gray-700">No SOP steps for {categoryLabel(category)}</p>
            <p className="mt-1 text-xs text-gray-500">Incidents of this type have no checklist until you add steps.</p>
            <Button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-4 h-9 rounded-xl bg-[#005390] hover:bg-[#004070] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add SOP Step
            </Button>
          </div>
        ) : (
          <ol className="space-y-0">
            {steps.map((step, index) => (
              <li key={step.id}>
                {index > 0 && (
                  <div className="flex justify-center py-1.5" aria-hidden>
                    <ArrowDown className="w-4 h-4 text-gray-400" />
                  </div>
                )}
                <div
                  draggable
                  onDragStart={(e) => {
                    setDragId(step.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dragOverId !== step.id) setDragOverId(step.id)
                  }}
                  onDragLeave={() => setDragOverId((id) => (id === step.id ? null : id))}
                  onDrop={(e) => onDrop(e, step.id)}
                  onDragEnd={() => {
                    setDragId(null)
                    setDragOverId(null)
                  }}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border bg-slate-50/60 p-4 transition-all',
                    dragId === step.id ? 'opacity-50' : '',
                    dragOverId === step.id && dragId !== step.id
                      ? 'border-[#005390] ring-2 ring-[#005390]/20'
                      : 'border-gray-200',
                  )}
                >
                  <GripVertical className="w-4 h-4 shrink-0 cursor-grab text-gray-400" aria-hidden />
                  <div className="flex flex-col">
                    <button
                      type="button"
                      onClick={() => moveBy(index, -1)}
                      disabled={index === 0 || reorderMutation.isPending}
                      className="text-gray-500 hover:text-[#005390] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      aria-label={`Move "${step.title}" up`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBy(index, 1)}
                      disabled={index === steps.length - 1 || reorderMutation.isPending}
                      className="text-gray-500 hover:text-[#005390] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                      aria-label={`Move "${step.title}" down`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#005390]/10 text-sm font-bold text-[#005390]">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900 break-words">{step.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-gray-700">
                        {categoryTag(step.incidentType)}
                      </span>
                      {step.isMandatory ? (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                          Mandatory Step
                        </span>
                      ) : (
                        <span className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                          Optional Step
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setEditing(step)}
                      className="p-2 rounded-lg text-[#005390] hover:bg-blue-50 cursor-pointer"
                      title="Edit step"
                      aria-label={`Edit "${step.title}"`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setDeleting(step)}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete step"
                      aria-label={`Delete "${step.title}"`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <Dialog open={adding} onOpenChange={setAdding}>
        {adding && <AddSopStepsDialog defaultType={category} onClose={() => setAdding(false)} onSaved={setCategory} />}
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && <EditSopStepDialog step={editing} onClose={() => setEditing(null)} />}
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete SOP step?"
        description={
          deleting
            ? `"${deleting.title}" will be removed from the ${categoryLabel(deleting.incidentType)} checklist. Progress already recorded on past incidents is kept.`
            : ''
        }
        isPending={deleteMutation.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
