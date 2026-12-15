import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TimePicker } from '@/components/ui/time-picker'
import React, { useState, useMemo, useEffect } from 'react'
import { X, Loader2, Clock, Plus, Trash2, Search, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLocationContext } from '@/hooks/useLocation'
import { useResidentByIdQuery, useResidentsQuery } from '@/hooks/react-query/resident'
import { useCareTasksQuery, useCreateCareTaskAssignmentMutation } from '@/hooks/react-query/medical'
import type { CareTask } from '@/lib/types/medical'
import { residentTypeLabel, type ResidentFamilyMember, type ResidentItem } from '@/lib/types'
import { notifyError, notifySuccess } from '@/utils/toast'
import { Button } from '@/components/ui/button'
import { SaveButton } from '@/components/common/SaveButton'
import { useSavedFlash } from '@/hooks/useSavedFlash'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

function formatTimeTo12h(time24: string): string {
  if (!time24) return '12:00 PM'
  const match = time24.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return time24
  let hours = parseInt(match[1], 10)
  const minutes = match[2]
  const meridiem = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  return `${String(hours).padStart(2, '0')}:${minutes} ${meridiem}`
}

function todayYmdLocal(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function time24ToMinutes(time24: string): number | null {
  const match = time24.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const hours = parseInt(match[1], 10)
  const minutes = parseInt(match[2], 10)
  if (isNaN(hours) || isNaN(minutes)) return null
  return hours * 60 + minutes
}

function hasScheduledTimePassed(dateYmd: string, time24: string, now = new Date()): boolean {
  const today = todayYmdLocal(now)
  if (dateYmd < today) return true
  if (dateYmd > today) return false
  const mins = time24ToMinutes(time24)
  if (mins === null) return false
  const nowMins = now.getHours() * 60 + now.getMinutes()
  return mins <= nowMins
}

export interface AssignCareTaskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialResidentId?: string | null
  initialFamilyMemberId?: string | null
  initialPropertyId?: string | null
  /**
   * Opened from one person's profile: the task is for that person (initialResidentId, plus
   * initialFamilyMemberId for a family member), so the Flat and Assign To pickers are hidden.
   */
  lockSubject?: boolean
  onSuccess?: () => void
}

interface AssignCareTaskDialogContentProps {
  onOpenChange: (open: boolean) => void
  initialResidentId?: string | null
  initialFamilyMemberId?: string | null
  initialPropertyId?: string | null
  /**
   * Opened from one person's profile: the task is for that person (initialResidentId, plus
   * initialFamilyMemberId for a family member), so the Flat and Assign To pickers are hidden.
   */
  lockSubject?: boolean
  onSuccess?: () => void
}

const AssignCareTaskDialogContent: React.FC<AssignCareTaskDialogContentProps> = ({
  onOpenChange,
  initialResidentId,
  initialFamilyMemberId,
  initialPropertyId,
  lockSubject = false,
  onSuccess,
}) => {
  const { selectedLocationId } = useLocationContext()
  const effectiveLocationId = initialPropertyId || selectedLocationId

  // Form states initialized directly on mount
  const [selectedResidentId, setSelectedResidentId] = useState<string>(initialResidentId || '')
  const [selectedFamilyMemberId, setSelectedFamilyMemberId] = useState<string>(initialFamilyMemberId || '')
  const [selectedTaskId, setSelectedTaskId] = useState<string>('')
  const [taskSearchQuery, setTaskSearchQuery] = useState<string>('')
  const [frequency, setFrequency] = useState<number>(1)
  const [times, setTimes] = useState<string[]>(['10:00'])
  const todayYmd = todayYmdLocal()
  const [startDate, setStartDate] = useState<string>(() => todayYmdLocal())
  const [endDate, setEndDate] = useState<string>('')
  const [durationMinutes, setDurationMinutes] = useState<string>('')
  const [instructions, setInstructions] = useState<string>('')

  const handleFrequencyChange = (newFreq: number) => {
    setFrequency(newFreq)
    const defaultsMap: Record<number, string[]> = {
      1: ['10:00'],
      2: ['10:00', '18:00'],
      3: ['08:00', '14:00', '20:00'],
      4: ['08:00', '12:00', '16:00', '20:00'],
      5: ['08:00', '11:00', '14:00', '17:00', '20:00'],
    }
    const defaultList =
      defaultsMap[newFreq] || Array.from({ length: newFreq }, (_, i) => `${String(8 + i * 2).padStart(2, '0')}:00`)
    const updated = Array.from({ length: newFreq }, (_, i) => times[i] || defaultList[i] || '12:00')
    setTimes(updated)
  }

  const handleAddSlot = () => {
    const nextFreq = frequency + 1
    const nextTime = times.length > 0 ? times[times.length - 1] : '12:00'
    setFrequency(nextFreq)
    setTimes([...times, nextTime])
  }

  const handleRemoveSlot = (index: number) => {
    if (times.length <= 1) return
    const updated = times.filter((_, i) => i !== index)
    setTimes(updated)
    setFrequency(updated.length)
  }

  // Residents react-query hook
  const residentFilter = useMemo(() => {
    if (initialResidentId) return undefined
    return effectiveLocationId ? { locId: effectiveLocationId } : undefined
  }, [initialResidentId, effectiveLocationId])

  const { data: residentsData, isLoading: loadingResidents } = useResidentsQuery(residentFilter)
  const residents: ResidentItem[] = useMemo(() => (Array.isArray(residentsData) ? residentsData : []), [residentsData])

  // When resident list is skipped (pre-filled) or selected resident lacks nested FMs, fetch by id
  const selectedFromList = useMemo(
    () => residents.find((r) => r.id === selectedResidentId),
    [residents, selectedResidentId],
  )
  const needsResidentDetail =
    Boolean(selectedResidentId) && (!selectedFromList || !Array.isArray(selectedFromList.familyMembers))
  const { data: residentDetail, isLoading: loadingResidentDetail } = useResidentByIdQuery(
    selectedResidentId || undefined,
    needsResidentDetail,
  )

  const selectedResident: ResidentItem | undefined = selectedFromList || residentDetail

  const residingFamilyMembers: ResidentFamilyMember[] = useMemo(() => {
    const members = selectedResident?.familyMembers || []
    return members.filter((fm) => fm.id && fm.isResiding !== false)
  }, [selectedResident])

  const effectiveFamilyMemberId = useMemo(() => {
    if (!selectedFamilyMemberId) return ''
    if (loadingResidentDetail) return selectedFamilyMemberId
    if (residingFamilyMembers.some((fm) => fm.id === selectedFamilyMemberId)) {
      return selectedFamilyMemberId
    }
    return ''
  }, [selectedFamilyMemberId, residingFamilyMembers, loadingResidentDetail])

  // Locked to one profile: who the task is for, shown instead of the pickers.
  const lockedMember = lockSubject
    ? (selectedResident?.familyMembers || []).find((fm) => fm.id === initialFamilyMemberId)
    : undefined
  const lockedName = lockedMember
    ? `${lockedMember.firstName || ''} ${lockedMember.lastName || ''}`.trim()
    : `${selectedResident?.firstName || ''} ${selectedResident?.lastName || ''}`.trim()
  const lockedRole = lockedMember
    ? lockedMember.relation || 'Family member'
    : residentTypeLabel(selectedResident?.residentType, true)
  const step = (n: number) => (lockSubject ? n - 2 : n)

  const [debouncedSearch, setDebouncedSearch] = useState<string>('')

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(taskSearchQuery.trim())
    }, 250)
    return () => clearTimeout(timer)
  }, [taskSearchQuery])

  // Care tasks query directly from BE API with search and limit
  const { data: tasksData, isLoading: loadingTasks } = useCareTasksQuery({
    propertyId: effectiveLocationId || 'all',
    isActive: true,
    search: debouncedSearch || undefined,
    limit: 100,
  })
  const careTasks: CareTask[] = useMemo(() => tasksData?.data || [], [tasksData])

  const effectiveTaskId =
    selectedTaskId && careTasks.some((t) => t.id === selectedTaskId) ? selectedTaskId : careTasks[0]?.id || ''

  const createAssignmentMutation = useCreateCareTaskAssignmentMutation()
  const { saved, flashSaved } = useSavedFlash()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedResidentId) {
      notifyError('Please select a resident')
      return
    }

    if (!effectiveTaskId) {
      notifyError('Please select a care task')
      return
    }

    if (!startDate) {
      notifyError('Start date is required')
      return
    }

    if (startDate < todayYmd) {
      notifyError('Start date cannot be in the past')
      return
    }

    if (endDate && startDate && endDate < startDate) {
      notifyError('End date cannot be earlier than start date')
      return
    }

    const parsedDuration = Number(durationMinutes)
    if (!durationMinutes.trim() || !Number.isInteger(parsedDuration) || parsedDuration < 1) {
      notifyError('Task duration is required')
      return
    }

    if (times.some((t) => hasScheduledTimePassed(startDate, t))) {
      notifyError('Scheduled time has already passed for the start date')
      return
    }

    const formattedTimes = times.map((t) => formatTimeTo12h(t))

    try {
      await createAssignmentMutation.mutateAsync({
        residentId: selectedResidentId,
        familyMemberId: effectiveFamilyMemberId || null,
        taskId: effectiveTaskId,
        startDate,
        endDate: endDate ? endDate : null,
        durationMinutes: parsedDuration,
        time: formattedTimes[0] || '12:00 PM',
        times: formattedTimes,
        frequency,
        customInstructions: instructions ? instructions.trim() : null,
      })

      notifySuccess(
        formattedTimes.length > 1
          ? `Care task successfully assigned with ${formattedTimes.length} daily time slots`
          : 'Care task successfully assigned',
      )
      // ✓ on the button for a moment, then close and refresh
      flashSaved(() => {
        onOpenChange(false)
        if (onSuccess) onSuccess()
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to assign care task'
      notifyError(msg)
    }
  }

  return (
    <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-white/40 bg-white shadow-2xl dark:border-gray-800 dark:bg-slate-900 my-auto animate-in zoom-in-95 duration-200">
      {/* Modal Header */}
      <div className="flex items-start justify-between border-b px-6 pt-6 pb-4 dark:border-gray-800 shrink-0">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Assign Care Task</h2>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Assign a care task to a resident or family member with customized schedule and timing.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => onOpenChange(false)}
          className="rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-gray-300"
        >
          <X className="size-5" />
          <span className="sr-only">Close</span>
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {lockSubject ? (
            <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-3 dark:border-gray-800 dark:bg-slate-800/50">
              <div
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                  lockedMember ? 'bg-violet-100 text-violet-700' : 'bg-[#005390]/10 text-[#005390]',
                )}
              >
                {(lockedName || '?')[0]?.toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">Assigning to</p>
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
                  {loadingResidentDetail && !selectedResident ? 'Loading…' : lockedName || 'Resident'}
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize',
                      lockedMember
                        ? 'border-violet-200 bg-violet-50 text-violet-700'
                        : 'border-blue-200 bg-blue-50 text-blue-700',
                    )}
                  >
                    {lockedRole}
                  </span>
                  {selectedResident?.unit?.unit_number && (
                    <span className="text-xs font-normal text-gray-500">Flat {selectedResident.unit.unit_number}</span>
                  )}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* 1. Flat */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="assign-resident-select"
                  className="text-xs font-semibold text-gray-700 dark:text-gray-300"
                >
                  1. Flat <span className="text-rose-500">*</span>
                </Label>
                <Select
                  value={selectedResidentId || undefined}
                  onValueChange={(val) => {
                    setSelectedResidentId(val || '')
                    setSelectedFamilyMemberId('')
                  }}
                  disabled={Boolean(initialResidentId) || loadingResidents}
                >
                  <SelectTrigger
                    id="assign-resident-select"
                    className="w-full rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:bg-white dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm h-auto"
                  >
                    <SelectValue placeholder={loadingResidents ? 'Loading flats...' : '-- Select Flat --'} />
                  </SelectTrigger>
                  <SelectContent>
                    {selectedResident && !residents.some((r) => r.id === selectedResident.id) && (
                      <SelectItem key={selectedResident.id} value={selectedResident.id}>
                        {selectedResident.unit?.unit_number || '—'}
                      </SelectItem>
                    )}
                    {residents.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.unit?.unit_number || '—'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* 2. Assign To (resident self or family member) */}
              <div className="space-y-1.5">
                <label htmlFor="assign-to-select" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  2. Assign To <span className="text-rose-500">*</span>
                </label>
                <select
                  id="assign-to-select"
                  value={effectiveFamilyMemberId}
                  onChange={(e) => setSelectedFamilyMemberId(e.target.value)}
                  disabled={!selectedResidentId || loadingResidentDetail}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:bg-white focus:outline-none dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm"
                >
                  <option value="">
                    {!selectedResidentId
                      ? '-- Select resident first --'
                      : loadingResidentDetail
                        ? 'Loading family members...'
                        : (() => {
                            const name =
                              `${selectedResident?.firstName || ''} ${selectedResident?.lastName || ''}`.trim() ||
                              'Resident'
                            return `${name} (Resident)`
                          })()}
                  </option>
                  {residingFamilyMembers.map((fm) => {
                    const name = `${fm.firstName || ''} ${fm.lastName || ''}`.trim() || 'Family member'
                    const relation = fm.relation ? ` — ${fm.relation}` : ''
                    return (
                      <option key={fm.id} value={fm.id!}>
                        {name}
                        {relation} (Family Member)
                      </option>
                    )
                  })}
                </select>
                {selectedResidentId && !loadingResidentDetail && residingFamilyMembers.length === 0 && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    No residing family members for this resident. Task will be assigned to the resident.
                  </p>
                )}
              </div>
            </>
          )}

          {/* 3. Select Care Task */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="assign-task-select" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                {step(3)}. Select Care Task <span className="text-rose-500">*</span>
              </Label>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                {loadingTasks && <Loader2 className="w-3 h-3 animate-spin text-primary" />}
                <span>{careTasks.length} available from BE</span>
              </div>
            </div>

            {/* Search Input querying BE directly */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <Input
                type="text"
                value={taskSearchQuery}
                onChange={(e) => setTaskSearchQuery(e.target.value)}
                placeholder="Search care task from backend (e.g. Blood Sugar, Dressing)..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50/50 pl-8.5 pr-8 py-2 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:bg-white focus:outline-none dark:border-gray-800 dark:bg-slate-800 dark:text-white"
              />
              {taskSearchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setTaskSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span className="sr-only">Clear search</span>
                </Button>
              )}
            </div>

            <div className="relative">
              <Select
                value={effectiveTaskId || undefined}
                onValueChange={(val) => setSelectedTaskId(val || '')}
                disabled={loadingTasks}
              >
                <SelectTrigger
                  id="assign-task-select"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:bg-white dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm h-auto"
                >
                  <SelectValue
                    placeholder={
                      loadingTasks
                        ? 'Searching tasks from BE...'
                        : careTasks.length === 0
                          ? `No tasks found for "${taskSearchQuery}"`
                          : '-- Select Care Task --'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {careTasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.careTaskName} ({t.billingType || 'Session'} • ₹{Number(t.price || 0)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Quick select list when search query is typed */}
            {taskSearchQuery.trim().length > 0 && careTasks.length > 0 && (
              <div className="max-h-36 overflow-y-auto rounded-xl border border-gray-200 divide-y divide-gray-100 bg-white shadow-sm dark:border-gray-800 dark:divide-gray-800 dark:bg-slate-900">
                {careTasks.map((task) => {
                  const isSelected = task.id === effectiveTaskId
                  return (
                    <Button
                      type="button"
                      variant="ghost"
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={cn(
                        'w-full text-left p-2.5 text-xs flex items-center justify-between h-auto rounded-none justify-between whitespace-normal',
                        isSelected
                          ? 'bg-sky-50 text-[#005390] dark:bg-sky-950/40 dark:text-sky-300 font-bold border-l-4 border-l-[#005390]'
                          : 'hover:bg-gray-50 text-gray-700 dark:hover:bg-slate-800 dark:text-gray-300',
                      )}
                    >
                      <div className="truncate pr-2 text-left">
                        <div className="font-semibold">{task.careTaskName}</div>
                        {task.careTaskDescription && (
                          <p className="text-[10px] text-gray-400 truncate font-normal">{task.careTaskDescription}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-gray-400 font-medium uppercase">
                          {task.billingType || 'Session'} • ₹{Number(task.price || 0)}
                        </span>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-[#005390]" />}
                      </div>
                    </Button>
                  )
                })}
              </div>
            )}
          </div>

          {/* 4. Daily Frequency & Scheduled Times */}
          <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/40 p-4 dark:border-sky-950/60 dark:bg-sky-950/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                {step(4)}. Daily Frequency <span className="text-rose-500">*</span>
              </span>
              <span className="rounded-md bg-[#005390]/10 px-2 py-0.5 text-[11px] font-bold text-[#005390] dark:bg-sky-950 dark:text-sky-300">
                {frequency} time{frequency > 1 ? 's' : ''} per day
              </span>
            </div>

            {/* Quick Frequency Buttons */}
            <div className="grid grid-cols-6 gap-2">
              {[1, 2, 3, 4, 5].map((num) => (
                <Button
                  key={num}
                  type="button"
                  variant="ghost"
                  onClick={() => handleFrequencyChange(num)}
                  className={cn(
                    'flex flex-col items-center justify-center rounded-xl py-2 px-1 text-center font-bold transition-all border h-auto',
                    frequency === num
                      ? 'border-[#005390] bg-[#005390] text-white hover:bg-[#005390] hover:text-white shadow-sm ring-2 ring-[#005390]/20'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-sky-300 hover:bg-sky-50/60 dark:border-gray-800 dark:bg-slate-800 dark:text-gray-300 dark:hover:border-sky-700',
                  )}
                >
                  <span className="text-sm">{num}x</span>
                  <span className="text-[9px] font-medium opacity-85">{num === 1 ? 'Daily' : `${num} slots`}</span>
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                onClick={handleAddSlot}
                className={cn(
                  'flex flex-col items-center justify-center rounded-xl py-2 px-1 text-center font-bold transition-all border h-auto',
                  frequency > 5
                    ? 'border-[#005390] bg-[#005390] text-white hover:bg-[#005390] hover:text-white shadow-sm ring-2 ring-[#005390]/20'
                    : 'border-dashed border-sky-300 bg-sky-50/70 text-[#005390] hover:bg-sky-100 hover:border-sky-400 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
                )}
                title="Add another time slot"
              >
                <div className="flex items-center justify-center gap-0.5">
                  <Plus className="size-3.5" />
                  <span className="text-xs">{frequency > 5 ? `${frequency}x` : 'New'}</span>
                </div>
                <span className="text-[9px] font-medium opacity-85">{frequency > 5 ? 'Custom' : '+ Slot'}</span>
              </Button>
            </div>

            {/* Dynamic Time Slots */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300">
                  <Clock className="size-3.5 text-[#005390] dark:text-sky-400" />
                  <span>Scheduled Timing</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-gray-500 dark:text-gray-400">
                    Creates {frequency} record{frequency > 1 ? 's' : ''}
                  </span>
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    onClick={handleAddSlot}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#005390] hover:underline dark:text-sky-400 p-0 h-auto"
                  >
                    <Plus className="size-3" />
                    <span>Add Time</span>
                  </Button>
                </div>
              </div>

              <div
                className={cn(
                  'grid gap-2.5',
                  frequency === 1 ? 'grid-cols-1' : frequency === 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3',
                )}
              >
                {times.map((slotTime, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-gray-200/80 bg-white p-2.5 shadow-2xs dark:border-gray-800 dark:bg-slate-800"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Time {idx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-[#005390] dark:bg-sky-950 dark:text-sky-300">
                          {formatTimeTo12h(slotTime)}
                        </span>
                        {times.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => handleRemoveSlot(idx)}
                            className="rounded p-0.5 text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Remove this slot"
                          >
                            <Trash2 className="size-3" />
                            <span className="sr-only">Remove this slot</span>
                          </Button>
                        )}
                      </div>
                    </div>
                    <TimePicker
                      aria-label={`Time slot ${idx + 1}`}
                      value={slotTime}
                      onChange={(newVal) => {
                        const updated = [...times]
                        updated[idx] = newVal
                        setTimes(updated)
                      }}
                      className="w-full text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Dates & Notes */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="assign-start-date-input"
                className="text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                Start Date <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="assign-start-date-input"
                type="date"
                min={todayYmd}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:outline-none dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="assign-end-date-input" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                End Date <span className="text-gray-400 font-normal">(Optional — Lifetime if empty)</span>
              </Label>
              <Input
                id="assign-end-date-input"
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:outline-none dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="assign-duration-input" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Task Duration <span className="text-rose-500">*</span>{' '}
                <span className="text-gray-400 font-normal">(minutes)</span>
              </Label>
              <Input
                id="assign-duration-input"
                type="number"
                min={1}
                step={1}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="e.g. 15"
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:outline-none dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm"
                required
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label
                htmlFor="assign-instructions-input"
                className="text-xs font-semibold text-gray-700 dark:text-gray-300"
              >
                Instructions / Clinical Notes (Optional)
              </Label>
              <Input
                id="assign-instructions-input"
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Special notes for nursing staff..."
                className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:outline-none dark:border-gray-800 dark:bg-slate-800 dark:text-white sm:text-sm"
              />
            </div>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-slate-900/50 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl border border-gray-200 px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </Button>
          <SaveButton
            type="submit"
            saving={createAssignmentMutation.isPending}
            saved={saved}
            savedLabel="Assigned"
            className="gap-2 rounded-xl bg-[#005390] px-5 py-2 text-xs font-bold text-white hover:bg-[#004375] cursor-pointer shadow-sm"
          >
            {effectiveFamilyMemberId ? 'Assign Task to Family Member' : 'Assign Task to Resident'}
          </SaveButton>
        </div>
      </form>
    </div>
  )
}

export const AssignCareTaskDialog: React.FC<AssignCareTaskDialogProps> = ({
  open,
  onOpenChange,
  initialResidentId,
  initialFamilyMemberId,
  initialPropertyId,
  lockSubject = false,
  onSuccess,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent
          className="p-0 border-none bg-transparent shadow-none max-w-xl max-h-[90vh] sm:max-w-xl"
          showCloseButton={false}
        >
          <DialogTitle className="sr-only">Assign Care Task</DialogTitle>
          <DialogDescription className="sr-only">
            Assign a care task to a resident with customized schedule and timing.
          </DialogDescription>
          <AssignCareTaskDialogContent
            key={`${initialResidentId || 'all'}-${initialFamilyMemberId || 'none'}-${initialPropertyId || 'all'}`}
            onOpenChange={onOpenChange}
            initialResidentId={initialResidentId}
            initialFamilyMemberId={initialFamilyMemberId}
            initialPropertyId={initialPropertyId}
            lockSubject={lockSubject && Boolean(initialResidentId)}
            onSuccess={onSuccess}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}

export default AssignCareTaskDialog
