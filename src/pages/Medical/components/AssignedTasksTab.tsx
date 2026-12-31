import { Input } from '@/components/ui/input'
import { TableRowsSkeleton } from '@/components/ui/skeleton'
import { Card } from '@/components/ui/card'
import React, { useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Plus,
  Search,
  StopCircle,
  Trash2,
  Sparkles,
} from 'lucide-react'
import { useLocationContext } from '@/hooks/useLocation'
import {
  useCareTaskAssignmentsQuery,
  useCareTaskCompletionsQuery,
  useDeleteCareTaskAssignmentMutation,
} from '@/hooks/react-query/medical'
import type { CareTaskAssignment, GroupedCareTaskAssignment, ResidentCareTaskCompletion } from '@/lib/types/medical'
import { AssignCareTaskDialog } from '@/components/common/AssignCareTaskDialog'
import { CompleteCareTaskDialog } from '@/components/common/CompleteCareTaskDialog'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { notifyError, notifySuccess } from '@/utils/toast'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { cn, formatDisplayDate, formatDisplayDateTime, getTodayYmdIST } from '@/lib/utils'
import { DatePicker } from '@/components/ui/date-picker'
import { ResumeServiceButton, UnavailableBadge } from '@/pages/Resident/components/servicePause/PausedService'
import {
  availabilitySummary,
  usePausedServices,
  type PausedLookup,
} from '@/pages/Resident/components/servicePause/usePausedServices'

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const
const DEFAULT_PAGE_SIZE = 10
const DEFAULT_DURATION_MINUTES = 15

const getBillingLabel = (type?: string) => {
  if (!type) return 'Session Wise'
  const upper = type.toUpperCase()
  if (upper.startsWith('MONTH')) return 'Monthly'
  if (upper.startsWith('SESS')) return 'Session Wise'
  return type
}

const getSlotDurationMinutes = (slot: {
  durationMinutes?: number | null
  rawAssignment?: CareTaskAssignment | null
}): number => {
  const value = Number(slot.durationMinutes ?? slot.rawAssignment?.durationMinutes ?? DEFAULT_DURATION_MINUTES)
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_DURATION_MINUTES
}

const parseSlotTimeToMinutes = (t?: string | null): number => {
  if (!t) return 0
  const m = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i)
  if (!m || !m[1] || !m[2]) return 0
  let hrs = parseInt(m[1], 10)
  const mins = parseInt(m[2], 10)
  const mer = m[3]?.toUpperCase()
  if (mer === 'PM' && hrs < 12) hrs += 12
  if (mer === 'AM' && hrs === 12) hrs = 0
  return hrs * 60 + mins
}

/** Client-side display filters (source / search / stopped); overdue split comes from BE. */
const filterGroupedAssignmentsForDisplay = (
  groups: GroupedCareTaskAssignment[],
  sourceFilter: string,
  searchTerm: string,
): GroupedCareTaskAssignment[] => {
  return groups
    .map((group) => {
      if (group.isStopped || group.status === 'STOPPED' || group.status === 'CANCELLED') {
        return null
      }
      const hasPackage =
        group.source === 'PACKAGE' ||
        group.sources?.includes('PACKAGE') ||
        Boolean(group.packageSubscriptionId || group.carePackageId)
      if (hasPackage && !group.sources?.includes('ADDON')) {
        if (
          group.packageInfo?.isPackageStopped ||
          (group.packageInfo?.subscriptionStatus && group.packageInfo.subscriptionStatus !== 'ACTIVE')
        ) {
          return null
        }
      }

      const validSlots = (group.slots || []).filter((slot) => {
        if (slot.isStopped || slot.status === 'STOPPED' || slot.status === 'CANCELLED') {
          return false
        }
        if (sourceFilter === 'PACKAGE') {
          const isPkgSlot =
            slot.source === 'PACKAGE' ||
            slot.rawAssignment?.source === 'PACKAGE' ||
            Boolean(slot.rawAssignment?.packageSubscriptionId || slot.rawAssignment?.carePackageId)
          return isPkgSlot
        }
        if (sourceFilter === 'ADDON') {
          const isPkgSlot =
            slot.source === 'PACKAGE' ||
            slot.rawAssignment?.source === 'PACKAGE' ||
            Boolean(slot.rawAssignment?.packageSubscriptionId || slot.rawAssignment?.carePackageId)
          return !isPkgSlot
        }
        return true
      })

      if (validSlots.length === 0) return null

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase()
        const resName = `${group.resident?.firstName || ''} ${group.resident?.lastName || ''}`.toLowerCase()
        const taskName = (group.task?.careTaskName || '').toLowerCase()
        if (!resName.includes(term) && !taskName.includes(term)) return null
      }

      return {
        ...group,
        slots: validSlots,
        totalSlots: validSlots.length,
      }
    })
    .filter((g): g is GroupedCareTaskAssignment => g !== null)
}

export type AssignedTasksTabType = 'PENDING' | 'COMPLETED' | 'OVERDUE'

/** The open pause behind a slot, its own or its care package's, so it can be resumed from here. */
const slotPause = (pausedService: PausedLookup, slot: GroupedCareTaskAssignment['slots'][number]) =>
  slot.availability
    ? (pausedService('CARE_TASK', slot.id) ?? pausedService('CARE_PACKAGE', slot.rawAssignment?.packageSubscriptionId))
    : undefined

export interface AssignedTasksTabProps {
  forcedPropertyId?: string | null
  forcedResidentId?: string | null
  /**
   * With forcedResidentId: whose tasks to show. A family member id, or null/undefined for the
   * resident themselves (their family members' tasks are on each member's own profile).
   */
  forcedFamilyMemberId?: string | null
  isCompact?: boolean
  actionSlot?: React.ReactNode
  /** The resident whose paused services to mark in the list. */
  pauseResidentId?: string
  canResume?: boolean
}

export const AssignedTasksTab: React.FC<AssignedTasksTabProps> = ({
  forcedPropertyId,
  forcedResidentId,
  forcedFamilyMemberId,
  isCompact = false,
  actionSlot,
  pauseResidentId,
  canResume = false,
}) => {
  const pausedService = usePausedServices(pauseResidentId)
  const { selectedLocationId } = useLocationContext()
  const effectiveLocId = forcedPropertyId !== undefined ? forcedPropertyId : selectedLocationId

  // Tab State: Pending Tasks by default
  const [activeTab, setActiveTab] = useState<AssignedTasksTabType>('PENDING')

  // Filters
  const [searchTerm, setSearchTerm] = useState('')
  const [sourceFilter, setSourceFilter] = useState<string>('ALL')
  const [completedStatusFilter, setCompletedStatusFilter] = useState<string>('ALL')
  // Day shown in all three tabs. A resident's profile has no date filter: today's tasks, full history.
  const [selectedDate, setSelectedDate] = useState(() => getTodayYmdIST())
  const showDateFilter = !forcedResidentId
  const todayIST = getTodayYmdIST()
  const targetDate = showDateFilter ? selectedDate : todayIST
  // A completion is recorded as of now, so tasks can only be completed from today's list.
  const isToday = targetDate === todayIST

  // Pagination (separate page per tab; shared page size)
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE)
  const [pendingPage, setPendingPage] = useState(1)
  const [completedPage, setCompletedPage] = useState(1)
  const [overduePage, setOverduePage] = useState(1)

  // Modals
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false)
  const [completingAssignment, setCompletingAssignment] = useState<CareTaskAssignment | null>(null)
  const [deletingAssignmentId, setDeletingAssignmentId] = useState<string | null>(null)

  // Query for Assignments (Filtered on BE for pending tasks)
  const assignmentsQueryParams = useMemo(() => {
    const params: Record<string, unknown> = {
      pendingOnly: 'true',
      limit: 200,
      targetDate,
    }

    if (effectiveLocId && effectiveLocId !== 'all') {
      params.propertyId = effectiveLocId
    }
    if (forcedResidentId) {
      params.residentId = forcedResidentId
      params.familyMemberId = forcedFamilyMemberId || 'none'
    }
    if (sourceFilter !== 'ALL') {
      params.source = sourceFilter
    }
    if (searchTerm.trim()) {
      params.search = searchTerm.trim()
    }
    return params
  }, [effectiveLocId, forcedResidentId, forcedFamilyMemberId, sourceFilter, searchTerm, targetDate])

  const {
    data: assignmentsData,
    isLoading: isLoadingAssignments,
    refetch: refetchAssignments,
  } = useCareTaskAssignmentsQuery(assignmentsQueryParams)

  const assignments: CareTaskAssignment[] = useMemo(() => assignmentsData?.data || [], [assignmentsData])
  const matrix = assignmentsData?.matrix

  // Pending groups from BE (already excluding overdue). Fallback: group flat data client-side.
  const rawPendingGroupedAssignments: GroupedCareTaskAssignment[] = useMemo(() => {
    if (assignmentsData?.grouped && assignmentsData.grouped.length > 0) {
      return assignmentsData.grouped
    }
    const map = new Map<string, GroupedCareTaskAssignment>()
    for (const a of assignments) {
      const key = `${a.residentId}_${a.taskId}`
      if (!map.has(key)) {
        map.set(key, {
          groupKey: key,
          residentId: a.residentId,
          resident: a.resident,
          taskId: a.taskId,
          task: a.task,
          propertyId: a.propertyId,
          property: a.property,
          packageSubscriptionId: a.packageSubscriptionId,
          carePackageId: a.carePackageId,
          carePackage: a.carePackage,
          source: a.source,
          sources: [a.source],
          billingType: a.billingType,
          price: a.price,
          frequency: a.frequency || 1,
          startDate: a.startDate,
          endDate: a.endDate,
          customInstructions: a.customInstructions,
          status: a.status,
          isStopped: a.isStopped,
          packageInfo: a.packageInfo,
          totalCompletionCount: 0,
          totalSlots: 0,
          slots: [],
        })
      } else {
        const existingGroup = map.get(key)!
        if (a.source && !existingGroup.sources?.includes(a.source)) {
          existingGroup.sources = [...(existingGroup.sources || []), a.source]
        }
        if (a.source === 'PACKAGE' || a.packageInfo?.isIncludedInPackage) {
          existingGroup.source = 'PACKAGE'
          existingGroup.packageInfo = a.packageInfo
          existingGroup.packageSubscriptionId = a.packageSubscriptionId || existingGroup.packageSubscriptionId
          existingGroup.carePackageId = a.carePackageId || existingGroup.carePackageId
          existingGroup.carePackage = a.carePackage || existingGroup.carePackage
        }
        if (!existingGroup.customInstructions && a.customInstructions) {
          existingGroup.customInstructions = a.customInstructions
        }
      }

      const g = map.get(key)!
      g.totalCompletionCount += a.completionCount || 0
      if (a.frequency && a.frequency > g.frequency) {
        g.frequency = a.frequency
      }

      const slotTime = a.time || '12:00 PM'
      const existingSlotIndex = g.slots.findIndex((s) => s.time === slotTime)
      const slotPayload = {
        id: a.id,
        time: slotTime,
        frequency: a.frequency || 1,
        startDate: a.startDate,
        endDate: a.endDate,
        durationMinutes: a.durationMinutes ?? DEFAULT_DURATION_MINUTES,
        status: a.status,
        isStopped: a.isStopped,
        completionCount: a.completionCount || 0,
        completedAt: a.completedAt,
        completedBy: a.completedBy,
        nurseId: a.nurseId,
        nurse: a.nurse,
        completedByUser: a.completedByUser,
        customInstructions: a.customInstructions,
        source: a.source,
        rawAssignment: a,
      }

      if (existingSlotIndex >= 0) {
        const existingSlot = g.slots[existingSlotIndex]
        if (a.source === 'PACKAGE' && existingSlot?.source !== 'PACKAGE') {
          g.slots[existingSlotIndex] = slotPayload
        }
      } else {
        g.slots.push(slotPayload)
      }
    }
    return Array.from(map.values()).map((g) => {
      g.slots.sort((a, b) => parseSlotTimeToMinutes(a.time) - parseSlotTimeToMinutes(b.time))
      g.totalSlots = g.slots.length
      return g
    })
  }, [assignmentsData?.grouped, assignments])

  const rawOverdueGroupedAssignments: GroupedCareTaskAssignment[] = useMemo(
    () => assignmentsData?.overdueGrouped || [],
    [assignmentsData?.overdueGrouped],
  )

  const pendingGroupedAssignments = useMemo(
    () => filterGroupedAssignmentsForDisplay(rawPendingGroupedAssignments, sourceFilter, searchTerm),
    [rawPendingGroupedAssignments, sourceFilter, searchTerm],
  )

  const overdueGroupedAssignments = useMemo(
    () => filterGroupedAssignmentsForDisplay(rawOverdueGroupedAssignments, sourceFilter, searchTerm),
    [rawOverdueGroupedAssignments, sourceFilter, searchTerm],
  )

  // Prefer BE counts when filters are default; otherwise count filtered groups.
  const filtersAreDefault = sourceFilter === 'ALL' && !searchTerm.trim()
  const pendingCount = filtersAreDefault
    ? (assignmentsData?.counts?.pending ?? pendingGroupedAssignments.length)
    : pendingGroupedAssignments.length
  const overdueCount = filtersAreDefault
    ? (assignmentsData?.counts?.overdue ?? overdueGroupedAssignments.length)
    : overdueGroupedAssignments.length

  // Query for Completed Task Records
  const completionsQueryParams = useMemo(() => {
    const params: Record<string, unknown> = {}
    if (showDateFilter) {
      params.startDate = `${targetDate}T00:00:00+05:30`
      params.endDate = `${targetDate}T23:59:59.999+05:30`
      params.limit = 200
    }
    if (effectiveLocId && effectiveLocId !== 'all') {
      params.propertyId = effectiveLocId
    }
    if (forcedResidentId) {
      params.residentId = forcedResidentId
      params.familyMemberId = forcedFamilyMemberId || 'none'
    }
    if (sourceFilter !== 'ALL') {
      params.source = sourceFilter
    }
    if (searchTerm.trim()) {
      params.search = searchTerm.trim()
    }
    return params
  }, [effectiveLocId, forcedResidentId, forcedFamilyMemberId, sourceFilter, searchTerm, showDateFilter, targetDate])

  const {
    data: completionsData,
    isLoading: isLoadingCompletions,
    refetch: refetchCompletions,
  } = useCareTaskCompletionsQuery(completionsQueryParams)

  const rawCompletions: ResidentCareTaskCompletion[] = useMemo(() => completionsData?.data || [], [completionsData])

  const completions = useMemo(() => {
    return rawCompletions.filter((c) => {
      if (completedStatusFilter !== 'ALL') {
        if (c.status !== completedStatusFilter) return false
      }
      if (sourceFilter === 'PACKAGE') {
        const isPkg =
          c.assignment?.source === 'PACKAGE' ||
          Boolean(c.assignment?.packageSubscriptionId || c.assignment?.carePackageId) ||
          c.description?.includes('Complimentary') ||
          c.description?.includes('Package')
        if (!isPkg) return false
      } else if (sourceFilter === 'ADDON') {
        const isPkg =
          c.assignment?.source === 'PACKAGE' ||
          Boolean(c.assignment?.packageSubscriptionId || c.assignment?.carePackageId) ||
          c.description?.includes('Complimentary') ||
          c.description?.includes('Package')
        if (isPkg) return false
      }
      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase()
        const residentName = `${c.resident?.firstName || ''} ${c.resident?.lastName || ''}`.toLowerCase()
        const taskName = (c.task?.careTaskName || '').toLowerCase()
        const nurseName =
          `${c.completedByUser?.profile?.firstName || ''} ${c.completedByUser?.profile?.lastName || ''}`.toLowerCase()
        if (!residentName.includes(term) && !taskName.includes(term) && !nurseName.includes(term)) {
          return false
        }
      }
      return true
    })
  }, [rawCompletions, completedStatusFilter, sourceFilter, searchTerm])

  // Counts for tabs
  const allCount = matrix?.totalAssignments ?? assignments.length
  const completedCount = completionsData?.pagination?.total ?? rawCompletions.length

  const pendingTotalPages = Math.max(1, Math.ceil(pendingGroupedAssignments.length / pageSize))
  const overdueTotalPages = Math.max(1, Math.ceil(overdueGroupedAssignments.length / pageSize))
  const completedTotalPages = Math.max(1, Math.ceil(completions.length / pageSize))

  // Reset pagination when filters/location change (adjust state during render — React-recommended)
  const paginationResetKey = `${searchTerm}|${sourceFilter}|${completedStatusFilter}|${pageSize}|${effectiveLocId ?? ''}|${forcedResidentId ?? ''}|${targetDate}`
  const [prevPaginationResetKey, setPrevPaginationResetKey] = useState(paginationResetKey)
  if (paginationResetKey !== prevPaginationResetKey) {
    setPrevPaginationResetKey(paginationResetKey)
    setPendingPage(1)
    setCompletedPage(1)
    setOverduePage(1)
  }

  // Clamp page if data shrinks below current page
  const safePendingPage = Math.min(pendingPage, pendingTotalPages)
  const safeOverduePage = Math.min(overduePage, overdueTotalPages)
  const safeCompletedPage = Math.min(completedPage, completedTotalPages)

  const activeAssignmentGroups = activeTab === 'OVERDUE' ? overdueGroupedAssignments : pendingGroupedAssignments

  const paginatedGroupedAssignments = useMemo(() => {
    const page = activeTab === 'OVERDUE' ? safeOverduePage : safePendingPage
    const start = (page - 1) * pageSize
    return activeAssignmentGroups.slice(start, start + pageSize)
  }, [activeAssignmentGroups, activeTab, safeOverduePage, safePendingPage, pageSize])

  const paginatedCompletions = useMemo(() => {
    const start = (safeCompletedPage - 1) * pageSize
    return completions.slice(start, start + pageSize)
  }, [completions, safeCompletedPage, pageSize])

  const handleRefresh = () => {
    void refetchAssignments()
    void refetchCompletions()
  }

  const renderTablePagination = (
    totalItems: number,
    currentPage: number,
    totalPages: number,
    onPageChange: (page: number) => void,
    itemLabel: string,
  ) => {
    if (totalItems === 0) return null

    const from = (currentPage - 1) * pageSize + 1
    const to = Math.min(currentPage * pageSize, totalItems)
    const maxVisiblePages = 5
    let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2))
    const endPage = Math.min(totalPages, startPage + maxVisiblePages - 1)
    startPage = Math.max(1, endPage - maxVisiblePages + 1)
    const pageNumbers = Array.from({ length: endPage - startPage + 1 }, (_, i) => startPage + i)

    return (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-3 px-4 border-t border-gray-100 bg-white dark:border-gray-800 dark:bg-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs text-gray-500 font-medium">
          <span>
            Showing <span className="font-bold text-gray-900 dark:text-white">{from}</span> to{' '}
            <span className="font-bold text-gray-900 dark:text-white">{to}</span> of{' '}
            <span className="font-bold text-gray-900 dark:text-white">{totalItems}</span> {itemLabel}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-gray-400">Rows per page</span>
            <Select value={String(pageSize)} onValueChange={(val) => setPageSize(Number(val) || DEFAULT_PAGE_SIZE)}>
              <SelectTrigger className="h-8 w-[72px] rounded-lg border border-gray-200 bg-white px-2 text-xs dark:border-gray-700 dark:bg-slate-800">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Pagination className="w-auto mx-0">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#"
                onClick={(e) => {
                  e.preventDefault()
                  if (currentPage > 1) onPageChange(currentPage - 1)
                }}
                className={
                  currentPage <= 1
                    ? 'pointer-events-none opacity-50 bg-gray-50 text-gray-400 border-gray-200'
                    : 'cursor-pointer bg-white text-gray-700 hover:bg-gray-50 border-gray-200'
                }
              />
            </PaginationItem>

            {pageNumbers.map((pageNum) => (
              <PaginationItem key={pageNum}>
                <PaginationLink
                  href="#"
                  isActive={pageNum === currentPage}
                  onClick={(e) => {
                    e.preventDefault()
                    onPageChange(pageNum)
                  }}
                  className="cursor-pointer text-xs h-8 w-8 rounded-xl font-bold"
                >
                  {pageNum}
                </PaginationLink>
              </PaginationItem>
            ))}

            <PaginationItem>
              <PaginationNext
                href="#"
                onClick={(e) => {
                  e.preventDefault()
                  if (currentPage < totalPages) onPageChange(currentPage + 1)
                }}
                className={
                  currentPage >= totalPages
                    ? 'pointer-events-none opacity-50 bg-gray-50 text-gray-400 border-gray-200'
                    : 'cursor-pointer bg-white text-gray-700 hover:bg-gray-50 border-gray-200'
                }
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    )
  }

  // Mutations
  const deleteMutation = useDeleteCareTaskAssignmentMutation()

  const handleConfirmDelete = async () => {
    if (!deletingAssignmentId) return
    try {
      await deleteMutation.mutateAsync(deletingAssignmentId)
      notifySuccess('Care task assignment deleted')
      setDeletingAssignmentId(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete assignment'
      notifyError(msg)
    }
  }

  return (
    <div className="space-y-6 min-w-0">
      {/* ── Summary Matrix Cards (if not compact) ─────────────────────────── */}
      {!isCompact && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <Card className="gap-0 rounded-2xl border-gray-100 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span>Total Care Tasks</span>
              <HeartHandshake className="size-4 text-[#005390]" />
            </div>
            <div className="mt-2 text-2xl font-black text-gray-900 dark:text-white">{allCount}</div>
          </Card>

          <Card className="gap-0 rounded-2xl border-gray-100 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span>Active / Pending</span>
              <Activity className="size-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">{pendingCount}</div>
          </Card>

          <Card className="gap-0 rounded-2xl border-gray-100 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span>Task Overdue</span>
              <AlertCircle className="size-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-amber-600 dark:text-amber-400">{overdueCount}</div>
          </Card>

          <Card className="gap-0 rounded-2xl border-gray-100 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span>Completed Sessions</span>
              <CheckCircle2 className="size-4 text-purple-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-purple-600 dark:text-purple-400">{completedCount}</div>
          </Card>

          <Card className="gap-0 rounded-2xl border-gray-100 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs font-semibold text-gray-500 dark:text-gray-400">
              <span>Stopped</span>
              <StopCircle className="size-4 text-rose-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-rose-600 dark:text-rose-400">
              {matrix?.totalStopped ?? assignments.filter((a) => a.isStopped).length}
            </div>
          </Card>
        </div>
      )}

      {/* ── Tabs Navigation Bar ───────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-gray-100 pb-3 dark:border-gray-800">
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as AssignedTasksTabType)}
          className="gap-0 w-full sm:w-auto"
        >
          <div className="w-full overflow-x-auto no-scrollbar">
            <TabsList className="flex w-full">
              <TabsTrigger value="PENDING" className="gap-1.5 sm:gap-2">
                <Clock className="size-3.5 sm:size-4 shrink-0" />
                <span>Pending Tasks</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold shrink-0',
                    activeTab === 'PENDING'
                      ? 'bg-[#005390]/10 text-[#005390]'
                      : 'bg-gray-200/80 text-gray-700 dark:bg-slate-700 dark:text-gray-300',
                  )}
                >
                  {pendingCount}
                </span>
              </TabsTrigger>

              <TabsTrigger value="COMPLETED" className="gap-1.5 sm:gap-2">
                <CheckCircle2 className="size-3.5 sm:size-4 shrink-0" />
                <span>Completed Tasks</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold shrink-0',
                    activeTab === 'COMPLETED'
                      ? 'bg-[#005390]/10 text-[#005390]'
                      : 'bg-gray-200/80 text-gray-700 dark:bg-slate-700 dark:text-gray-300',
                  )}
                >
                  {completedCount}
                </span>
              </TabsTrigger>

              <TabsTrigger value="OVERDUE" className="gap-1.5 sm:gap-2">
                <AlertCircle className="size-3.5 sm:size-4 shrink-0" />
                <span>Task Overdue</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold shrink-0',
                    activeTab === 'OVERDUE'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'bg-gray-200/80 text-gray-700 dark:bg-slate-700 dark:text-gray-300',
                  )}
                >
                  {overdueCount}
                </span>
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        {/* Actions / Assign Button */}
        {actionSlot !== undefined ? (
          actionSlot
        ) : (
          <Button
            type="button"
            onClick={() => setIsAssignModalOpen(true)}
            className="w-full sm:w-auto rounded-xl bg-[#005390] px-4 py-2 text-xs font-bold text-white hover:bg-[#004375] cursor-pointer shadow-xs"
          >
            <Plus className="mr-1.5 size-4" />
            Assign Task to Resident
          </Button>
        )}
      </div>

      {/* ── Action & Filter Bar ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-gray-400" />
          <Input
            type="text"
            placeholder={
              activeTab === 'COMPLETED'
                ? 'Search completed task or nurse...'
                : activeTab === 'OVERDUE'
                  ? 'Search overdue resident or task...'
                  : 'Search resident or task...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-white py-2 pr-3 pl-9 text-xs text-gray-900 transition-colors focus:border-[#005390] focus:outline-none dark:border-gray-800 dark:bg-slate-900 dark:text-white"
          />
        </div>

        {showDateFilter && (
          <DatePicker
            value={selectedDate}
            onChange={(date) => setSelectedDate(date || getTodayYmdIST())}
            clearable={false}
            aria-label="Filter tasks by date"
            className="w-full sm:w-[150px]"
          />
        )}

        {/* Source Filter (Available for both Pending and Completed views) */}
        <Select value={sourceFilter} onValueChange={(val) => setSourceFilter(val || 'ALL')}>
          <SelectTrigger className="w-full sm:w-auto min-w-[130px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-300">
            <SelectValue placeholder="All Sources" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Sources</SelectItem>
            <SelectItem value="PACKAGE">Package Wise</SelectItem>
            <SelectItem value="ADDON">Add On Tasks</SelectItem>
          </SelectContent>
        </Select>

        {activeTab === 'COMPLETED' && (
          /* Completed Tab Status Filter */
          <Select value={completedStatusFilter} onValueChange={(val) => setCompletedStatusFilter(val || 'ALL')}>
            <SelectTrigger className="w-full sm:w-auto min-w-[130px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 dark:border-gray-800 dark:bg-slate-900 dark:text-gray-300">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      {/* ── Tables Container ──────────────────────────────────────────────── */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-slate-900">
        <div className="overflow-x-auto scrollbar-thin">
          {activeTab === 'COMPLETED' ? (
            /* ══════════════════════════════════════════════════════════════════════
               COMPLETED TASKS TABLE
               ══════════════════════════════════════════════════════════════════════ */
            <Table className="w-full text-left text-xs text-gray-600 dark:text-gray-300">
              <TableHeader className="border-b border-gray-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-slate-800/40 dark:text-gray-400">
                <TableRow>
                  <TableHead className="px-4 py-3.5">Care Task</TableHead>
                  {!isCompact && <TableHead className="px-4 py-3.5">Resident</TableHead>}
                  <TableHead className="px-4 py-3.5">Completed By</TableHead>
                  <TableHead className="px-4 py-3.5">Completed At</TableHead>
                  <TableHead className="px-4 py-3.5">Extra Time</TableHead>
                  <TableHead className="px-4 py-3.5">Clinical Remarks / Notes</TableHead>
                  <TableHead className="px-4 py-3.5 text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                {isLoadingCompletions ? (
                  <TableRowsSkeleton columns={isCompact ? 6 : 7} />
                ) : completions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isCompact ? 6 : 7} className="py-12 text-center text-gray-400">
                      <CheckCircle2 className="mx-auto size-8 text-gray-300 dark:text-gray-600" />
                      <p className="mt-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                        No completed tasks found
                      </p>
                      <p className="text-xs text-gray-400">
                        When care tasks are marked as completed, each session record will appear here with full audit
                        details.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedCompletions.map((completion) => {
                    const taskName = completion.task?.careTaskName || 'Care Task'
                    const residentOnly =
                      `${completion.resident?.firstName || ''} ${completion.resident?.lastName || ''}`.trim() ||
                      'Resident'
                    // A family member's task shows their name (and whose family they are).
                    const resName = completion.familyMember
                      ? `${`${completion.familyMember.firstName} ${completion.familyMember.lastName || ''}`.trim()} (${completion.familyMember.relation || 'Family member'} of ${residentOnly})`
                      : residentOnly
                    const nurseUser = completion.completedByUser
                    const nurseName =
                      `${nurseUser?.profile?.firstName || ''} ${nurseUser?.profile?.lastName || ''}`.trim() ||
                      nurseUser?.username ||
                      nurseUser?.email ||
                      'Care Staff'
                    const pkgTitle = completion.assignment?.carePackage?.packageName || 'Care Package'
                    const isPackageTask =
                      completion.assignment?.source === 'PACKAGE' ||
                      Boolean(completion.assignment?.carePackageId) ||
                      Boolean(completion.assignment?.packageSubscriptionId)

                    return (
                      <TableRow
                        key={completion.id}
                        className="transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                      >
                        {/* Care Task & Package / Addon Badge */}
                        <TableCell className="px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-gray-900 dark:text-white">{taskName}</span>
                              {isPackageTask ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800">
                                  <Sparkles className="size-2.5 text-purple-600 dark:text-purple-400" />
                                  {`Package: ${pkgTitle}`}
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                                  Add-on Task
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {/* Resident (when not compact) */}
                        {!isCompact && (
                          <TableCell className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex size-7 items-center justify-center rounded-lg bg-blue-50 text-[#005390] dark:bg-blue-950 dark:text-blue-400 font-bold text-[10px]">
                                {resName.charAt(0)}
                              </div>
                              <div>
                                <div className="font-bold text-gray-900 dark:text-white">{resName}</div>
                                <div className="text-[10px] text-gray-400">
                                  {completion.resident?.phone || 'No phone'}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                        )}

                        {/* Completed By (Nurse / Staff) */}
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="flex size-7 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 font-bold text-[10px] border border-teal-200/70 dark:border-teal-800">
                              {nurseName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-gray-900 dark:text-white text-xs">{nurseName}</div>
                              <div className="text-[10px] text-gray-400">Clinical Staff</div>
                            </div>
                          </div>
                        </TableCell>

                        {/* Completed At Timestamp */}
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 text-gray-800 dark:text-gray-200 font-medium text-xs">
                            <Clock className="size-3.5 text-gray-400 shrink-0" />
                            <span>{formatDisplayDateTime(completion.completedAt)}</span>
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          {completion.extraTimeLabel ? (
                            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                              {completion.extraTimeLabel}
                            </span>
                          ) : (
                            <span className="text-[11px] text-gray-400">—</span>
                          )}
                        </TableCell>

                        {/* Clinical Remarks / Notes & Coverage */}
                        <TableCell className="px-4 py-3.5">
                          <div className="flex flex-col gap-1 items-start">
                            {completion.description?.includes('Complimentary') ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                <CheckCircle2 className="size-2.5 text-emerald-600 dark:text-emerald-400" />
                                Package Covered
                              </span>
                            ) : completion.description?.includes('Exhausted') ||
                              completion.description?.includes('extra session') ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                <AlertCircle className="size-2.5 text-amber-600 dark:text-amber-400" />
                                Extra Usage (Billed)
                              </span>
                            ) : null}

                            {completion.remarks || completion.description ? (
                              <div className="max-w-[260px] text-xs text-gray-700 dark:text-gray-300 line-clamp-2 italic bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1 rounded-lg border border-gray-100 dark:border-gray-800">
                                "{completion.remarks || completion.description}"
                              </div>
                            ) : (
                              <span className="text-[11px] text-gray-400 italic">No notes recorded</span>
                            )}
                          </div>
                        </TableCell>

                        {/* Status */}
                        <TableCell className="px-4 py-3.5 text-center">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                            COMPLETED
                          </span>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          ) : (
            /* ══════════════════════════════════════════════════════════════════════
               ASSIGNED TASKS TABLE (ALL & PENDING TABS)
               ══════════════════════════════════════════════════════════════════════ */
            <Table className="w-full text-left text-xs text-gray-600 dark:text-gray-300">
              <TableHeader className="border-b border-gray-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:border-gray-800 dark:bg-slate-800/40 dark:text-gray-400">
                <TableRow>
                  {!isCompact && <TableHead className="px-4 py-3.5">Resident</TableHead>}
                  <TableHead className="px-4 py-3.5">Care Task</TableHead>
                  <TableHead className="px-4 py-3.5">Billing Tier & Rate / Quota</TableHead>
                  <TableHead className="px-4 py-3.5">Schedule & Timing</TableHead>
                  <TableHead className="px-4 py-3.5 text-center">Status</TableHead>
                  <TableHead className="px-4 py-3.5 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                {isLoadingAssignments ? (
                  <TableRowsSkeleton columns={isCompact ? 5 : 6} />
                ) : activeAssignmentGroups.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isCompact ? 5 : 6} className="py-12 text-center text-gray-400">
                      {activeTab === 'OVERDUE' ? (
                        <AlertCircle className="mx-auto size-8 text-amber-300 dark:text-amber-700" />
                      ) : (
                        <HeartHandshake className="mx-auto size-8 text-gray-300 dark:text-gray-600" />
                      )}
                      <p className="mt-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                        {activeTab === 'OVERDUE'
                          ? 'No overdue care tasks'
                          : activeTab === 'PENDING'
                            ? 'No pending care tasks'
                            : 'No care tasks found'}
                      </p>
                      <p className="text-xs text-gray-400">
                        {activeTab === 'OVERDUE'
                          ? 'Tasks that pass their scheduled time plus duration without completion will appear here.'
                          : activeTab === 'PENDING'
                            ? 'All assigned tasks have been handled or none are currently active.'
                            : 'Care package bundled tasks and custom assigned tasks will appear here.'}
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedGroupedAssignments.map((group, groupIndex) => {
                    const residentOnly =
                      `${group.resident?.firstName || ''} ${group.resident?.lastName || ''}`.trim() || 'Resident'
                    // A family member's task shows their name (and whose family they are).
                    const resName = group.familyMember
                      ? `${group.familyMember.name} (${group.familyMember.relation || 'Family member'} of ${residentOnly})`
                      : residentOnly
                    const taskName = group.task?.careTaskName || 'Care Task'
                    const isPackageTask =
                      group.source === 'PACKAGE' ||
                      group.sources?.includes('PACKAGE') ||
                      Boolean(group.packageSubscriptionId || group.carePackageId) ||
                      group.slots.some((s) => s.source === 'PACKAGE' || s.rawAssignment?.source === 'PACKAGE')
                    const isAddonTask =
                      group.sources?.includes('ADDON') ||
                      (group.source === 'ADDON' && !isPackageTask) ||
                      group.slots.some((s) => s.source === 'ADDON' || s.rawAssignment?.source === 'ADDON')
                    const pkgInfo = group.packageInfo
                    const pkgTitle = group.carePackage?.packageName || pkgInfo?.packageName || 'Care Package'
                    const fallbackTaskRate = Number(group.task?.price || group.price || 0)
                    const slots = group.slots
                    const firstSlot = slots[0]
                    const otherSlots = slots.slice(1)
                    const firstPause = slotPause(pausedService, firstSlot)

                    return (
                      <React.Fragment key={group.groupKey}>
                        {/* ── Slot 1 (Primary Task Row) ────────────────── */}
                        <TableRow
                          className={cn(
                            'transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/30',
                            groupIndex > 0 && 'border-t-2 border-gray-200/90 dark:border-gray-700/80',
                          )}
                        >
                          {/* Resident (when not compact) */}
                          {!isCompact && (
                            <TableCell
                              rowSpan={slots.length}
                              className="px-4 py-3.5 align-top border-r border-gray-100/80 dark:border-gray-800/70 bg-white/70 dark:bg-slate-900/70"
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="flex size-7 items-center justify-center rounded-lg bg-blue-50 text-[#005390] dark:bg-blue-950 dark:text-blue-400 font-bold text-[10px]">
                                  {resName.charAt(0)}
                                </div>
                                <div>
                                  <div className="font-bold text-gray-900 dark:text-white">{resName}</div>
                                  <div className="text-[10px] text-gray-400">{group.resident?.phone || 'No phone'}</div>
                                </div>
                              </div>
                            </TableCell>
                          )}

                          {/* Care Task Column */}
                          <TableCell
                            rowSpan={slots.length}
                            className="px-4 py-3.5 align-top border-r border-gray-100/80 dark:border-gray-800/70 bg-white/70 dark:bg-slate-900/70"
                          >
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-gray-900 dark:text-white text-sm">{taskName}</span>
                                {isPackageTask && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800">
                                    <Sparkles className="size-2.5 text-purple-600 dark:text-purple-400" />
                                    {`Package: ${pkgTitle}`}
                                  </span>
                                )}
                                {isAddonTask && (
                                  <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                                    Add-on Task
                                  </span>
                                )}
                                {slots.length > 1 && (
                                  <span className="inline-flex items-center rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-[#005390] border border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800">
                                    {slots.length}x Daily • {slots.length} Slots
                                  </span>
                                )}
                              </div>
                              {group.customInstructions && (
                                <div className="text-[10px] text-gray-400 line-clamp-2 italic">
                                  "
                                  {group.customInstructions.replace(
                                    /\(0\s+complimentary\s+sessions?\)/i,
                                    '(Free / Included)',
                                  )}
                                  "
                                </div>
                              )}
                            </div>
                          </TableCell>

                          {/* Billing Tier & Rate / Quota */}
                          <TableCell
                            rowSpan={slots.length}
                            className="px-4 py-3.5 align-top border-r border-gray-100/80 dark:border-gray-800/70 bg-white/70 dark:bg-slate-900/70"
                          >
                            {isPackageTask && pkgInfo ? (
                              (() => {
                                // If task has 0 price or rate <= 0, it is 100% Free / Included in package
                                if (fallbackTaskRate <= 0) {
                                  return (
                                    <div className="flex flex-col items-start gap-1">
                                      <div className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                        <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                                        <span>Included Free</span>
                                      </div>
                                      {group.totalCompletionCount > 0 ? (
                                        <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">
                                          {group.totalCompletionCount} session
                                          {group.totalCompletionCount > 1 ? 's' : ''} completed
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-gray-400 dark:text-gray-500">
                                          No extra charge
                                        </span>
                                      )}
                                    </div>
                                  )
                                }

                                const extraCount = Math.max(
                                  0,
                                  group.totalCompletionCount - (pkgInfo.complimentaryCount || 0),
                                )

                                if (pkgInfo.complimentaryCount > 0) {
                                  return (
                                    <div className="flex flex-col items-start gap-1">
                                      {pkgInfo.remainingCount > 0 ? (
                                        <div className="flex flex-col gap-0.5">
                                          <div className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                            <CheckCircle2 className="size-3 text-emerald-600 dark:text-emerald-400" />
                                            <span>
                                              {pkgInfo.remainingCount} / {pkgInfo.complimentaryCount} free sessions left
                                            </span>
                                          </div>
                                          <span className="text-[10px] text-gray-400 dark:text-gray-500">
                                            Extra rate: ₹{fallbackTaskRate.toLocaleString('en-IN')}/session
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="flex flex-col gap-1">
                                          <div className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                            <AlertCircle className="size-3 text-amber-600 dark:text-amber-400" />
                                            <span>
                                              0 / {pkgInfo.complimentaryCount} free sessions left (Quota Used)
                                            </span>
                                          </div>

                                          {extraCount > 0 ? (
                                            <div className="flex flex-col gap-0.5">
                                              <div className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                                                <Sparkles className="size-2.5 text-blue-600 dark:text-blue-400" />
                                                <span>
                                                  +{extraCount} Extra Session{extraCount > 1 ? 's' : ''} (₹
                                                  {(extraCount * fallbackTaskRate).toLocaleString('en-IN')} billed)
                                                </span>
                                              </div>
                                              <span className="text-[10px] text-gray-500 dark:text-gray-400">
                                                @ ₹{fallbackTaskRate.toLocaleString('en-IN')}/session
                                              </span>
                                            </div>
                                          ) : (
                                            <span className="text-[10px] text-gray-500 dark:text-gray-400">
                                              Next session: ₹{fallbackTaskRate.toLocaleString('en-IN')} (Pay-per-use)
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )
                                }

                                return (
                                  <div className="flex flex-col items-start gap-1">
                                    <div className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#005390] border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800">
                                      <Sparkles className="size-2.5 text-[#005390] dark:text-blue-400" />
                                      <span>Pay-per-use</span>
                                    </div>
                                    <span className="text-[10px] text-gray-500 dark:text-gray-400">
                                      ₹{fallbackTaskRate.toLocaleString('en-IN')}/session
                                    </span>
                                    {group.totalCompletionCount > 0 && (
                                      <span className="text-[10px] text-gray-400">
                                        {group.totalCompletionCount} session{group.totalCompletionCount > 1 ? 's' : ''}{' '}
                                        billed
                                      </span>
                                    )}
                                  </div>
                                )
                              })()
                            ) : (
                              <div className="flex flex-col items-start gap-1">
                                <div className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] font-bold border-blue-200 bg-blue-50/80 text-[#005390] dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
                                  <span>{getBillingLabel(group.billingType)}</span>
                                  <span>•</span>
                                  <span>₹{Number(group.price || 0).toLocaleString('en-IN')}</span>
                                </div>
                                {group.totalCompletionCount > 0 && (
                                  <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">
                                    {group.totalCompletionCount} session{group.totalCompletionCount > 1 ? 's' : ''}{' '}
                                    completed
                                  </span>
                                )}
                              </div>
                            )}
                          </TableCell>

                          {/* Schedule & Timing (Slot 1) */}
                          <TableCell className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300 font-medium text-xs">
                              <Clock className="size-3.5 text-[#005390] dark:text-sky-400 shrink-0" />
                              <span className="font-bold text-gray-900 dark:text-white">
                                At {firstSlot.time || '12:00 PM'}
                              </span>
                              {slots.length > 1 && (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-600 dark:bg-slate-800 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700">
                                  Slot 1 of {slots.length}
                                </span>
                              )}
                              {isPackageTask && isAddonTask && (
                                <span
                                  className={cn(
                                    'rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                                    firstSlot.source === 'PACKAGE' || firstSlot.rawAssignment?.source === 'PACKAGE'
                                      ? 'bg-purple-50 text-purple-700 border border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300'
                                      : 'bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300',
                                  )}
                                >
                                  {firstSlot.source === 'PACKAGE' || firstSlot.rawAssignment?.source === 'PACKAGE'
                                    ? 'Package'
                                    : 'Add-on'}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-400 mt-0.5">
                              <span>From: {formatDisplayDate(firstSlot.startDate)}</span>
                              <span>
                                {' '}
                                • {firstSlot.endDate ? `To: ${formatDisplayDate(firstSlot.endDate)}` : 'Lifetime'}
                              </span>
                              <span> • Duration: {getSlotDurationMinutes(firstSlot)} min</span>
                            </div>
                            {firstSlot.availability && (
                              <div className="mt-1 text-[10px] font-semibold text-orange-700 dark:text-orange-300">
                                {availabilitySummary(firstSlot.availability)}
                              </div>
                            )}
                          </TableCell>

                          {/* Status (Slot 1) */}
                          <TableCell className="px-4 py-3.5 align-middle text-center">
                            {firstSlot.availability ? (
                              <UnavailableBadge availability={firstSlot.availability} />
                            ) : (
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-extrabold',
                                  activeTab === 'OVERDUE'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : firstSlot.status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : firstSlot.status === 'CANCELLED'
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                        : firstSlot.isStopped || firstSlot.status === 'STOPPED'
                                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                          : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                                )}
                              >
                                {activeTab === 'OVERDUE' ? 'OVERDUE' : firstSlot.status}
                              </span>
                            )}
                          </TableCell>

                          {/* Actions (Slot 1) */}
                          <TableCell className="px-4 py-3.5 align-middle text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {firstSlot.availability
                                ? canResume &&
                                  firstPause && (
                                    <ResumeServiceButton
                                      pause={firstPause}
                                      label={firstPause.serviceType === 'CARE_PACKAGE' ? 'Resume Package' : 'Resume'}
                                      className="min-w-[112px] justify-center"
                                    />
                                  )
                                : isToday &&
                                  firstSlot.status === 'ACTIVE' && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      onClick={() => setCompletingAssignment(firstSlot.rawAssignment)}
                                      className="h-auto inline-flex min-w-[112px] items-center justify-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-700 hover:text-white dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                                    >
                                      <CheckCircle2 className="size-3" />
                                      Complete Task
                                    </Button>
                                  )}

                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setDeletingAssignmentId(firstSlot.id)}
                                disabled={deleteMutation.isPending}
                                className="h-7 w-7 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-rose-600 dark:hover:bg-slate-800 cursor-pointer"
                                title="Delete Assignment"
                                aria-label="Delete Assignment"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>

                        {/* ── Additional Slots for the same task ──────── */}
                        {otherSlots.map((slot, sIdx) => {
                          const slotNum = sIdx + 2
                          const pause = slotPause(pausedService, slot)
                          return (
                            <TableRow
                              key={slot.id}
                              className="border-t border-dashed border-gray-200/70 dark:border-gray-800/60 transition-colors hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                            >
                              {/* Schedule & Timing (Subsequent Slot) */}
                              <TableCell className="px-4 py-3.5 align-middle">
                                <div className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300 font-medium text-xs">
                                  <Clock className="size-3.5 text-[#005390] dark:text-sky-400 shrink-0" />
                                  <span className="font-bold text-gray-900 dark:text-white">
                                    At {slot.time || '12:00 PM'}
                                  </span>
                                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-gray-600 dark:bg-slate-800 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700">
                                    Slot {slotNum} of {slots.length}
                                  </span>
                                  {isPackageTask && isAddonTask && (
                                    <span
                                      className={cn(
                                        'rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                                        slot.source === 'PACKAGE' || slot.rawAssignment?.source === 'PACKAGE'
                                          ? 'bg-purple-50 text-purple-700 border border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300'
                                          : 'bg-blue-50 text-blue-700 border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300',
                                      )}
                                    >
                                      {slot.source === 'PACKAGE' || slot.rawAssignment?.source === 'PACKAGE'
                                        ? 'Package'
                                        : 'Add-on'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-gray-400 mt-0.5">
                                  <span>From: {formatDisplayDate(slot.startDate)}</span>
                                  <span> • {slot.endDate ? `To: ${formatDisplayDate(slot.endDate)}` : 'Lifetime'}</span>
                                  <span> • Duration: {getSlotDurationMinutes(slot)} min</span>
                                </div>
                                {slot.availability && (
                                  <div className="mt-1 text-[10px] font-semibold text-orange-700 dark:text-orange-300">
                                    {availabilitySummary(slot.availability)}
                                  </div>
                                )}
                              </TableCell>

                              {/* Status (Subsequent Slot) */}
                              <TableCell className="px-4 py-3.5 align-middle text-center">
                                {slot.availability ? (
                                  <UnavailableBadge availability={slot.availability} />
                                ) : (
                                  <span
                                    className={cn(
                                      'inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-extrabold',
                                      activeTab === 'OVERDUE'
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                        : slot.status === 'ACTIVE'
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : slot.status === 'CANCELLED'
                                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                            : slot.isStopped || slot.status === 'STOPPED'
                                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                              : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                                    )}
                                  >
                                    {activeTab === 'OVERDUE' ? 'OVERDUE' : slot.status}
                                  </span>
                                )}
                              </TableCell>

                              {/* Actions (Subsequent Slot) */}
                              <TableCell className="px-4 py-3.5 align-middle text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {slot.availability
                                    ? canResume &&
                                      pause && (
                                        <ResumeServiceButton
                                          pause={pause}
                                          label={pause.serviceType === 'CARE_PACKAGE' ? 'Resume Package' : 'Resume'}
                                          className="min-w-[112px] justify-center"
                                        />
                                      )
                                    : isToday &&
                                      slot.status === 'ACTIVE' && (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          onClick={() => setCompletingAssignment(slot.rawAssignment)}
                                          className="h-auto inline-flex min-w-[112px] items-center justify-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-700 hover:text-white dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500 cursor-pointer"
                                        >
                                          <CheckCircle2 className="size-3" />
                                          Complete Task
                                        </Button>
                                      )}

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => setDeletingAssignmentId(slot.id)}
                                    disabled={deleteMutation.isPending}
                                    className="h-7 w-7 rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-rose-600 dark:hover:bg-slate-800 cursor-pointer"
                                    title="Delete Assignment"
                                    aria-label="Delete Assignment"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </React.Fragment>
                    )
                  })
                )}
              </TableBody>
            </Table>
          )}
        </div>

        {activeTab === 'COMPLETED'
          ? renderTablePagination(
              completions.length,
              safeCompletedPage,
              completedTotalPages,
              setCompletedPage,
              'completed tasks',
            )
          : activeTab === 'OVERDUE'
            ? renderTablePagination(
                overdueGroupedAssignments.length,
                safeOverduePage,
                overdueTotalPages,
                setOverduePage,
                'overdue tasks',
              )
            : renderTablePagination(
                pendingGroupedAssignments.length,
                safePendingPage,
                pendingTotalPages,
                setPendingPage,
                'pending tasks',
              )}
      </Card>

      {/* ── Assign Care Task Modal ─────────────────────────────────────────── */}
      <AssignCareTaskDialog
        open={isAssignModalOpen}
        onOpenChange={setIsAssignModalOpen}
        initialResidentId={forcedResidentId}
        initialFamilyMemberId={forcedFamilyMemberId}
        lockSubject={Boolean(forcedResidentId)}
        initialPropertyId={effectiveLocId}
        onSuccess={handleRefresh}
      />

      {/* ── Complete Care Task Modal ───────────────────────────────────────── */}
      <CompleteCareTaskDialog
        open={Boolean(completingAssignment)}
        onOpenChange={(open) => !open && setCompletingAssignment(null)}
        assignment={completingAssignment}
        onSuccess={handleRefresh}
      />

      {/* ── Delete Care Task Confirmation ──────────────────────────────────── */}
      <ConfirmDialog
        open={Boolean(deletingAssignmentId)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeletingAssignmentId(null)
        }}
        title="Delete care task assignment?"
        description="This will permanently remove this care task assignment. This action cannot be undone."
        confirmLabel="Delete"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          void handleConfirmDelete()
        }}
      />
    </div>
  )
}

export default AssignedTasksTab
