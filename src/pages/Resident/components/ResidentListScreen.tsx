import { Input } from '@/components/ui/input'
import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Edit,
  Home,
  ReceiptText,
  Search,
  UserCheck,
  UserPlus,
  Plus,
} from 'lucide-react'
import { residentTypeLabel, type Property, type ResidentItem } from '@/lib/types'
import { getPropertiesAPI } from '@/lib/services/propertyService'
import { residentService } from '@/lib/services/residentService'
import { useLocationContext } from '@/hooks/useLocation'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import { cn, getFileUrl } from '@/lib/utils'
import { floorLabel as floorText } from '@/utils/unitLabel'
import { clinicalSubjectId } from '@/lib/clinicalSubject'
import { AssignCareTeamDialog } from '@/components/common/AssignCareTeamDialog'
import { CareTeamAvatars } from '@/components/common/CareTeamAvatars'
import type { CareTeamSummary } from '@/lib/types'

interface FlatGroup {
  unitId: string
  unitNumber: string
  floorLabel: string
  /** Entity the home is in, e.g. "Apartment" or "Villa". */
  entityName: string | null
  entityType: string | null
  propertyName: string
  residingTenant?: ResidentItem
  residingOwner?: ResidentItem
  offsiteOwner?: ResidentItem
  allOccupants: ResidentItem[]
}

const CHIP = {
  owner: 'border-blue-200 bg-blue-50 text-blue-700',
  tenant: 'border-purple-200 bg-purple-50 text-purple-700',
  shortStay: 'border-amber-200 bg-amber-50 text-amber-700',
  family: 'border-violet-200 bg-violet-50 text-violet-700',
  muted: 'border-gray-200 bg-white text-gray-500 dark:border-gray-700 dark:bg-transparent dark:text-gray-400',
} as const

type FamilyMember = NonNullable<ResidentItem['familyMembers']>[number]

const personName = (p: { firstName: string; lastName?: string | null }) => `${p.firstName} ${p.lastName || ''}`.trim()
/** Family members live in the flat unless explicitly marked otherwise. */
const fmResides = (fm: FamilyMember) => fm.isResiding !== false
const typeLabel = (r: ResidentItem) => residentTypeLabel(r.residentType, true)
const typeChip = (r: ResidentItem) =>
  r.residentType === 'RENTAL' ? CHIP.tenant : r.residentType === 'SHORT_STAY' ? CHIP.shortStay : CHIP.owner
const typeRank = (r: ResidentItem) => (r.residentType === 'RIGHT_TO_LIVE' ? 0 : r.residentType === 'RENTAL' ? 1 : 2)
const formatEndDate = (d?: string | null) =>
  d
    ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null

const ResidingBadge = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
    Residing
  </span>
)

const OutBadge = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
    <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
    Out
  </span>
)

const MCCD_LABEL = {
  DEATH_INITIATED: 'MCCD initiated',
  DEATH_RECORDED: 'Death recorded',
  MCCD_COMPLETED: 'MCCD completed',
} as const

interface PersonRowProps {
  name: string
  photoUrl?: string | null
  chip: { label: string; className: string }
  subline?: string | null
  phone?: string | null
  rent?: React.ReactNode
  residing?: boolean
  /** Marked out of the property. */
  out?: boolean
  /** Where the MCCD process stands, if one was started. */
  mccd?: ResidentItem['lifeRecordStatus']
  /** Off-site people: smaller, grey row. */
  muted?: boolean
  /** Off-site family member: indented under the off-site list. */
  nested?: boolean
  /** Residing family member, drawn as a branch of the resident above ('last' closes the branch). */
  branch?: 'mid' | 'last'
  /** Resident with residing family below: starts the branch line under the avatar. */
  hasBranches?: boolean
  /** Missing when the viewer may not open profiles. */
  onOpen?: () => void
  /** The care team cell; undefined hides the column, null keeps it empty (off-site people). */
  careTeam?: React.ReactNode
}

/** Branch lines sit under the centre of the resident's avatar (px-4 gutter + half of the 40px avatar). */
const BRANCH_X = 'left-[35px]'
const BRANCH_LINE = 'pointer-events-none absolute hidden border-gray-300 md:block dark:border-gray-600'

/** One person in a flat — residents and family members share the same layout. */
const PersonRow = ({
  name,
  photoUrl,
  chip,
  subline,
  phone,
  rent,
  residing,
  out,
  mccd,
  muted,
  nested,
  branch,
  hasBranches,
  onOpen,
  careTeam,
}: PersonRowProps) => (
  <div
    className={cn(
      'relative flex flex-col gap-2 px-4 transition-colors hover:bg-[#005390]/[0.03] md:flex-row md:items-center',
      muted ? 'py-2.5' : 'py-3.5',
    )}
  >
    {hasBranches && <span className={cn(BRANCH_LINE, BRANCH_X, 'top-[calc(50%+20px)] bottom-0 border-l-2')} />}
    {branch && (
      <>
        <span className={cn(BRANCH_LINE, BRANCH_X, 'top-0 h-1/2 w-5 rounded-bl-xl border-b-2 border-l-2')} />
        {branch === 'mid' && <span className={cn(BRANCH_LINE, BRANCH_X, 'top-1/2 bottom-0 border-l-2')} />}
      </>
    )}
    <div
      className={cn(
        'flex min-w-0 items-center justify-between gap-2 md:flex-1',
        nested && 'ml-6 border-l-2 border-gray-200 pl-3 dark:border-gray-700',
        branch && 'ml-6 border-l-2 border-violet-200 pl-3 md:ml-10 md:border-l-0 md:pl-0 dark:border-violet-900',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left disabled:cursor-default"
        title="View profile"
      >
        <div
          className={cn(
            'flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold',
            muted
              ? 'h-8 w-8 bg-gray-100 text-xs text-gray-500 dark:bg-gray-800'
              : branch
                ? 'h-9 w-9 bg-violet-100 text-sm text-violet-700 ring-2 ring-white dark:bg-violet-950 dark:ring-slate-900'
                : 'h-10 w-10 bg-[#005390]/10 text-sm text-[#005390]',
          )}
        >
          {photoUrl ? (
            <img src={getFileUrl(photoUrl)} alt={name} className="h-full w-full object-cover" />
          ) : (
            name[0]?.toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <p
            className={cn(
              'flex flex-wrap items-center gap-2 font-semibold group-hover:text-[#005390]',
              muted ? 'text-sm text-gray-600 dark:text-gray-300' : 'text-[15px] text-gray-900 dark:text-white',
            )}
          >
            {name}
            <span
              className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize', chip.className)}
            >
              {chip.label}
            </span>
            {mccd && (
              <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-700">
                {MCCD_LABEL[mccd]}
              </span>
            )}
          </p>
          {subline && <p className="truncate text-[13px] text-gray-500">{subline}</p>}
        </div>
      </button>
    </div>

    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-12 text-sm md:pl-0">
      <span className="w-28">{out ? <OutBadge /> : residing && <ResidingBadge />}</span>
      {careTeam !== undefined && <span className="w-48 min-w-0">{careTeam}</span>}
      <span className={cn('w-32', muted ? 'text-gray-500' : 'text-gray-700 dark:text-gray-300')}>{phone || '—'}</span>
      <span className="w-40">{rent}</span>
    </div>
  </div>
)

const OnboardStayButton = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#005390]/25 bg-[#005390]/5 px-3 text-xs font-semibold text-[#005390] transition-colors hover:border-[#005390]/50 hover:bg-[#005390]/10 active:scale-[0.98] dark:text-sky-300"
  >
    <UserPlus className="h-3.5 w-3.5" />
    {label}
  </button>
)

interface FlatCardProps {
  flat: FlatGroup
  isGlobalMode: boolean
  offsiteOpen: boolean
  onToggleOffsite: () => void
  canView: boolean
  canUpdate: boolean
  canViewBilling: boolean
  onOpenResident: (residentId: string) => void
  onOpenMember: (residentId: string, familyMemberId: string) => void
  onEditHousehold: (residentId: string) => void
  onOpenBilling: (unitId: string) => void
  /** Present when the user may onboard: opens the form with this flat and the stay type preselected. */
  onOnboardStay?: (unitId: string, type: 'RENTAL' | 'SHORT_STAY') => void
  /** Present when the user may see care teams: opens the Care Team dialog for a residing person. */
  onOpenCareTeam?: (subjectId: string, name: string) => void
  canEditCareTeam?: boolean
}

/** A residing person's care team in the list: avatars, or a prompt to assign one. */
const CareTeamCell = ({
  team,
  canEdit,
  onOpen,
}: {
  team: CareTeamSummary[] | undefined
  canEdit: boolean
  onOpen: () => void
}) => {
  if (team && team.length > 0) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="-mx-1.5 flex max-w-full cursor-pointer items-center rounded-lg px-1.5 py-1 transition-colors hover:bg-rose-50/70 dark:hover:bg-rose-950/20"
        aria-label="View care team"
      >
        <CareTeamAvatars team={team} />
      </button>
    )
  }
  if (!canEdit) return <span className="text-xs text-gray-400">No care team</span>
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 transition-colors hover:border-rose-300 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"
    >
      <Plus className="h-3.5 w-3.5" />
      Assign care team
    </button>
  )
}

/**
 * One flat: residing people in full, off-site people folded into a single
 * small line. Editing happens per household (owner's or tenant's) from the header.
 */
const FlatCard = ({
  flat,
  isGlobalMode,
  offsiteOpen,
  onToggleOffsite,
  canView,
  canUpdate,
  canViewBilling,
  onOpenResident,
  onOpenMember,
  onEditHousehold,
  onOpenBilling,
  onOnboardStay,
  onOpenCareTeam,
  canEditCareTeam = false,
}: FlatCardProps) => {
  const careCell = (subjectId: string, name: string, team: CareTeamSummary[] | undefined) =>
    onOpenCareTeam ? (
      <CareTeamCell team={team} canEdit={canEditCareTeam} onOpen={() => onOpenCareTeam(subjectId, name)} />
    ) : undefined
  const households = flat.allOccupants
  const livingCount = households.reduce(
    (n, h) => n + (h.isResiding ? 1 : 0) + (h.familyMembers || []).filter(fmResides).length,
    0,
  )

  const residingBlocks = households
    .map((head) => ({ head, family: (head.familyMembers || []).filter(fmResides) }))
    .filter((b) => b.head.isResiding || b.family.length > 0)

  const offsite: Array<{
    key: string
    name: string
    photoUrl?: string | null
    chip: string
    phone?: string | null
    head: ResidentItem
    isHead: boolean
    memberId?: string
  }> = []
  households.forEach((head) => {
    if (!head.isResiding) {
      offsite.push({
        key: head.id,
        name: personName(head),
        photoUrl: head.photoUrl,
        chip: typeLabel(head),
        phone: head.phone,
        head,
        isHead: true,
      })
    }
    ;(head.familyMembers || []).forEach((fm, i) => {
      if (!fmResides(fm)) {
        offsite.push({
          key: fm.id || `${head.id}-${i}`,
          name: personName(fm),
          photoUrl: fm.photoUrl,
          chip: fm.relation || 'Family',
          phone: fm.phone,
          head,
          isHead: false,
          memberId: fm.id,
        })
      }
    })
  })

  const rentCell = (head: ResidentItem) =>
    head.residentType === 'RENTAL' ? (
      <>
        <span className="font-semibold text-gray-900 dark:text-white">
          {head.rentAmount != null ? `₹${Number(head.rentAmount).toLocaleString('en-IN')}/mo` : 'Rent not set'}
        </span>
        <span className="block text-xs text-gray-500">
          {head.payRentToCompany ? 'Paid via company' : 'Paid to owner'}
        </span>
        {head.moveOutDate && (
          <span className="block text-xs text-gray-500">Until {formatEndDate(head.moveOutDate)}</span>
        )}
      </>
    ) : head.residentType === 'SHORT_STAY' ? (
      <>
        <span className="font-semibold text-gray-900 dark:text-white">
          {Number(head.dailyRate) > 0 ? `₹${Number(head.dailyRate).toLocaleString('en-IN')}/day` : 'Complimentary'}
        </span>
        {head.moveOutDate && (
          <span className="block text-xs text-gray-500">Until {formatEndDate(head.moveOutDate)}</span>
        )}
      </>
    ) : null

  const headerButtonClass =
    'inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold shadow-2xs transition-colors active:scale-[0.98]'
  const billingButtonClass = cn(
    headerButtonClass,
    'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-slate-900 dark:text-gray-200 dark:hover:bg-slate-800',
  )
  const editButtonClass = cn(
    headerButtonClass,
    'border-[#005390]/25 bg-[#005390]/5 text-[#005390] hover:border-[#005390]/50 hover:bg-[#005390]/10 dark:text-sky-300',
  )
  // A rental or short stay can start only where the RTL resident lives elsewhere and nobody resides yet.
  const canTakeStay =
    !!onOnboardStay &&
    flat.unitId !== 'UNASSIGNED' &&
    households.some((h) => h.residentType === 'RIGHT_TO_LIVE' && !h.isResiding) &&
    !households.some((h) => h.isResiding)

  // Billing is per flat; only flats someone lives in have invoices.
  const showBilling = canViewBilling && livingCount > 0 && flat.unitId !== 'UNASSIGNED'

  const EntityIcon = flat.entityType === 'apartment' ? Building2 : Home

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border-gray-100 bg-white shadow-2xs dark:border-gray-800 dark:bg-slate-900">
      {/* Flat header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-3.5 dark:border-gray-800 dark:bg-slate-800/50">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#005390]/10 text-[#005390]">
            <EntityIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">{flat.unitNumber}</h3>
              {flat.entityName && (
                <span className="rounded-full border border-[#005390]/20 bg-[#005390]/5 px-2.5 py-0.5 text-[11px] font-semibold text-[#005390]">
                  {flat.entityName}
                </span>
              )}
            </div>
            {(flat.floorLabel || isGlobalMode) && (
              <p className="text-xs text-gray-500">
                {[flat.floorLabel, isGlobalMode ? flat.propertyName : null].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-600 dark:border-gray-700 dark:bg-slate-900 dark:text-gray-300">
            {livingCount} residing
          </span>
          {showBilling && (
            <button type="button" onClick={() => onOpenBilling(flat.unitId)} className={billingButtonClass}>
              <ReceiptText className="h-4 w-4" />
              Billing
            </button>
          )}
          {canUpdate &&
            households.length > 0 &&
            (households.length === 1 ? (
              <button type="button" onClick={() => onEditHousehold(households[0].id)} className={editButtonClass}>
                <Edit className="h-4 w-4" />
                Edit flat
              </button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger className={editButtonClass} aria-label={`Edit flat ${flat.unitNumber}`}>
                  <Edit className="h-4 w-4" />
                  Edit flat
                  <ChevronDown className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 rounded-xl p-1 shadow-xl">
                  {households.map((h) => {
                    const familyCount = (h.familyMembers || []).length
                    return (
                      <DropdownMenuItem
                        key={h.id}
                        onClick={() => onEditHousehold(h.id)}
                        className="flex cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2"
                      >
                        <Edit className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#005390]" />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">
                            Edit {typeLabel(h).toLowerCase()} household
                          </span>
                          <span className="block truncate text-[11px] text-gray-500">
                            {personName(h)} + {familyCount} family
                            {h.isResiding ? '' : ' · off-site'}
                          </span>
                        </span>
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
        </div>
      </div>

      {/* Residing people: each resident with their family underneath */}
      {residingBlocks.length > 0 && (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {residingBlocks.map(({ head, family }) => (
            <li key={head.id} className="pb-1">
              {head.isResiding ? (
                <PersonRow
                  name={personName(head)}
                  photoUrl={head.photoUrl}
                  chip={{
                    label: typeLabel(head),
                    className: typeChip(head),
                  }}
                  subline={head.email}
                  phone={head.phone}
                  rent={rentCell(head)}
                  residing
                  out={head.isOut}
                  mccd={head.lifeRecordStatus}
                  hasBranches={family.length > 0}
                  onOpen={!canView ? undefined : () => onOpenResident(head.id)}
                  careTeam={careCell(clinicalSubjectId(head.id), personName(head), head.careTeam)}
                />
              ) : (
                <p className="px-4 pt-3 pb-1 text-xs text-gray-500">
                  Family of <span className="font-semibold">{personName(head)}</span> (off-site{' '}
                  {typeLabel(head).toLowerCase()})
                </p>
              )}
              {family.map((fm, i) => (
                <PersonRow
                  key={fm.id || `${head.id}-${i}`}
                  name={personName(fm)}
                  photoUrl={fm.photoUrl}
                  chip={{ label: fm.relation || 'Family', className: CHIP.family }}
                  subline={fm.email}
                  phone={fm.phone}
                  residing
                  out={fm.isOut}
                  mccd={fm.lifeRecordStatus}
                  branch={head.isResiding ? (i === family.length - 1 ? 'last' : 'mid') : undefined}
                  nested={!head.isResiding}
                  onOpen={!canView ? undefined : () => (fm.id ? onOpenMember(head.id, fm.id) : onOpenResident(head.id))}
                  careTeam={fm.id ? careCell(clinicalSubjectId(head.id, fm.id), personName(fm), fm.careTeam) : null}
                />
              ))}
            </li>
          ))}
        </ul>
      )}

      {/* Off-site people: one small line, expandable */}
      {offsite.length > 0 && (
        <div className={cn(residingBlocks.length > 0 && 'border-t border-gray-100 dark:border-gray-800')}>
          <div className="flex items-center gap-2 pr-4">
            <button
              type="button"
              onClick={onToggleOffsite}
              aria-expanded={offsiteOpen}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-4 py-2.5 text-left text-xs text-gray-500 transition-colors hover:text-gray-700 dark:hover:text-gray-300"
            >
              <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 transition-transform', offsiteOpen && 'rotate-90')} />
              <span className="shrink-0 font-semibold">+{offsite.length} off-site</span>
              {!offsiteOpen && (
                <span className="truncate">· {offsite.map((p) => `${p.name} (${p.chip})`).join(', ')}</span>
              )}
            </button>
            {canTakeStay && (
              <div className="flex shrink-0 items-center gap-2">
                <OnboardStayButton label="Onboard rental" onClick={() => onOnboardStay(flat.unitId, 'RENTAL')} />
                <OnboardStayButton
                  label="Onboard short stay"
                  onClick={() => onOnboardStay(flat.unitId, 'SHORT_STAY')}
                />
              </div>
            )}
          </div>
          {offsiteOpen && (
            <ul className="divide-y divide-gray-50 bg-gray-50/40 pb-1 dark:divide-gray-800/60 dark:bg-slate-800/20">
              {offsite.map((p) => (
                <li key={p.key}>
                  <PersonRow
                    name={p.name}
                    photoUrl={p.photoUrl}
                    chip={{ label: p.chip, className: CHIP.muted }}
                    phone={p.phone}
                    muted
                    nested={!p.isHead}
                    careTeam={onOpenCareTeam ? null : undefined}
                    onOpen={
                      !canView
                        ? undefined
                        : () => (p.memberId ? onOpenMember(p.head.id, p.memberId) : onOpenResident(p.head.id))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}

export interface ResidentListScreenProps {
  isGlobalMode?: boolean
}

export const ResidentListScreen: React.FC<ResidentListScreenProps> = ({ isGlobalMode = false }) => {
  const navigate = useNavigate()
  const { selectedLocationId, hasResourcePermission } = useLocationContext()
  const canCreateResident = hasResourcePermission('RESIDENT', 'create')
  const canUpdateResident = hasResourcePermission('RESIDENT', 'update')
  const canViewResident = hasResourcePermission('RESIDENT', 'view')
  const canViewBilling = useResourceAccess(RESOURCE.BILLING).canView
  const medicalAccess = useResourceAccess(RESOURCE.RESIDENT_MEDICAL)
  const rosterAccess = useResourceAccess(RESOURCE.ROSTER)
  // Same rules as the resident profile's Care Team.
  const canViewCareTeam = medicalAccess.canView
  const canEditCareTeam = medicalAccess.canUpdate || rosterAccess.canUpdate
  const [careTeamFor, setCareTeamFor] = useState<{ subjectId: string; name: string } | null>(null)
  /** Bumped after a care team change, to reload the list. */
  const [reloadKey, setReloadKey] = useState(0)

  const [residents, setResidents] = useState<ResidentItem[]>([])
  const [properties, setProperties] = useState<Property[]>([])
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('ALL')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const [searchInput, setSearchInput] = useState<string>('')
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState<string>('')
  const [filterType, setFilterType] = useState<string>('ALL')
  const [filterResiding, setFilterResiding] = useState<string>('ALL')
  /** Flats whose off-site line the user toggled (inverted while the Off-site filter is on). */
  const [openOffsite, setOpenOffsite] = useState<Set<string>>(new Set())

  // Pagination State — one page holds whole flats
  const [currentPage, setCurrentPage] = useState<number>(0)
  const pageSize = 8

  // Load properties list if in Global Mode
  useEffect(() => {
    if (isGlobalMode) {
      void getPropertiesAPI()
        .then((props) => setProperties(props))
        .catch(() => {})
    }
  }, [isGlobalMode])

  // Debounce search input by 300ms before querying Backend & reset pagination
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchInput)
      setCurrentPage(0)
    }, 300)

    return () => clearTimeout(timer)
  }, [searchInput])

  // Trigger BE load on location, debounced search, or filter changes
  useEffect(() => {
    let isCancelled = false

    const fetchData = async () => {
      const targetLoc = isGlobalMode ? selectedPropertyId : selectedLocationId
      if (!isGlobalMode && !targetLoc) {
        setIsLoading(false)
        return
      }

      try {
        const resList = await residentService.getResidents({
          locId: targetLoc && targetLoc !== 'ALL' ? targetLoc : undefined,
          search: debouncedSearchTerm && debouncedSearchTerm.trim() ? debouncedSearchTerm.trim() : undefined,
          residentType: filterType !== 'ALL' ? filterType : undefined,
          isResiding: filterResiding !== 'ALL' ? filterResiding : undefined,
        })
        if (!isCancelled) {
          setResidents(resList)
          setError(null)
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to load resident records'
          setError(msg)
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false)
        }
      }
    }

    void fetchData()

    return () => {
      isCancelled = true
    }
  }, [isGlobalMode, selectedPropertyId, selectedLocationId, debouncedSearchTerm, filterType, filterResiding, reloadKey])

  // Group residents by Flat / Unit
  const groupedFlats = useMemo(() => {
    const map = new Map<string, ResidentItem[]>()
    residents.forEach((r) => {
      const key = r.unitId || r.unit?.id || 'UNASSIGNED'
      if (!map.has(key)) {
        map.set(key, [])
      }
      map.get(key)!.push(r)
    })

    const groups: FlatGroup[] = []
    map.forEach((occupants, unitId) => {
      const firstOcc = occupants[0]
      const firstUnit = firstOcc?.unit
      const block = firstUnit?.floor?.block
      // Where in the entity: "Tower B · Floor 2"; empty for villas (their block is hidden).
      const floorLabel = [block && !block.is_virtual ? block.block_name : null, floorText(firstUnit?.floor)]
        .filter(Boolean)
        .join(' · ')
      const unitNumber = firstUnit?.unit_number ?? 'Unassigned'
      const entityName = block?.entity?.name ?? (block?.is_virtual ? block.block_name : null)
      const entityType = block?.entity?.entity_type ?? null
      const propertyName = firstOcc?.property?.property_name || firstOcc?.property?.name || 'Property'

      const residingTenant = occupants.find((r) => r.residentType === 'RENTAL' && r.isResiding)
      const residingOwner = occupants.find((r) => r.residentType === 'RIGHT_TO_LIVE' && r.isResiding)
      const offsiteOwner = occupants.find((r) => r.residentType === 'RIGHT_TO_LIVE' && !r.isResiding)

      groups.push({
        unitId,
        unitNumber,
        floorLabel,
        entityName,
        entityType,
        propertyName,
        residingTenant,
        residingOwner,
        offsiteOwner,
        allOccupants: occupants,
      })
    })

    return groups
  }, [residents])

  /**
   * Flats in reading order (property -> floor -> unit) with their occupants
   * sorted so the RTL resident of the flat is always the first line and the other
   * members follow underneath.
   */
  const orderedFlats = useMemo(() => {
    const sortedFlats = [...groupedFlats].sort((a, b) =>
      `${a.propertyName}|${a.floorLabel}|${a.unitNumber}`.localeCompare(
        `${b.propertyName}|${b.floorLabel}|${b.unitNumber}`,
        undefined,
        { numeric: true },
      ),
    )

    return sortedFlats.map((flat) => ({
      ...flat,
      allOccupants: [...flat.allOccupants].sort((a, b) => {
        if (a.residentType !== b.residentType) return typeRank(a) - typeRank(b)
        if (a.isResiding !== b.isResiding) return a.isResiding ? -1 : 1
        return `${a.firstName} ${a.lastName || ''}`.localeCompare(`${b.firstName} ${b.lastName || ''}`)
      }),
    }))
  }, [groupedFlats])

  // Pagination Calculations — a page holds whole flats so a unit never splits
  const totalGroups = orderedFlats.length
  // Every person listed: each resident plus the family members shown under them
  const totalRows = residents.reduce((n, r) => n + 1 + (r.familyMembers?.length || 0), 0)
  const pageCount = Math.ceil(totalGroups / pageSize) || 1
  /** Deleting or filtering can shrink the list past the current page. */
  const activePage = Math.min(currentPage, pageCount - 1)
  const paginatedFlats = useMemo(() => {
    const start = activePage * pageSize
    return orderedFlats.slice(start, start + pageSize)
  }, [orderedFlats, activePage, pageSize])

  const goToEditHousehold = (residentId: string) =>
    navigate(isGlobalMode ? `/global-settings/residents/edit/${residentId}` : `/admin/residents/edit/${residentId}`)

  const residentPath = (residentId: string) =>
    isGlobalMode ? `/global-settings/residents/details/${residentId}` : `/admin/residents/details/${residentId}`
  const goToResident = (residentId: string) => navigate(residentPath(residentId))

  // Filter Controls Bar
  const filterControls = (
    <div className="flex flex-wrap items-center gap-3">
      {/* Property Location Filter (Only in Global Mode) */}
      {isGlobalMode && (
        <Select
          value={selectedPropertyId || 'ALL'}
          onValueChange={(val) => {
            setSelectedPropertyId(val || 'ALL')
            setCurrentPage(0)
          }}
        >
          <SelectTrigger
            id="filter-property-select"
            aria-label="Property Location"
            className="h-9 px-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 focus:border-[#005390] shadow-2xs cursor-pointer w-auto"
          >
            <SelectValue placeholder={`All properties (${properties.length})`} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All properties ({properties.length})</SelectItem>
            {properties.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.property_name || (p as { name?: string }).name || 'Property'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Resident Type Filter */}
      <Select
        value={filterType || 'ALL'}
        onValueChange={(val) => {
          setFilterType(val || 'ALL')
          setCurrentPage(0)
        }}
      >
        <SelectTrigger
          id="filter-type-select"
          aria-label="Resident Type"
          className="h-9 px-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 focus:border-[#005390] shadow-2xs cursor-pointer w-auto"
        >
          <SelectValue placeholder="All resident types" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All resident types</SelectItem>
          <SelectItem value="RIGHT_TO_LIVE">Right To Live (RTL) only</SelectItem>
          <SelectItem value="RENTAL">Rentals only</SelectItem>
          <SelectItem value="SHORT_STAY">Short stays only</SelectItem>
        </SelectContent>
      </Select>

      {/* Residing Status Filter */}
      <Select
        value={filterResiding || 'ALL'}
        onValueChange={(val) => {
          setFilterResiding(val || 'ALL')
          setCurrentPage(0)
        }}
      >
        <SelectTrigger
          id="filter-residing-select"
          aria-label="Residing Status"
          className="h-9 px-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-[#005390]/20 focus:border-[#005390] shadow-2xs cursor-pointer w-auto"
        >
          <SelectValue placeholder="Everyone" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">Everyone</SelectItem>
          <SelectItem value="RESIDING">Residing</SelectItem>
          <SelectItem value="OFFSITE">Off-site</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )

  return (
    <div className="space-y-6 pb-12 w-full">
      {/* ── Top Header Card ──────────────────────────────────────────────────── */}
      <Card className="gap-0 flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border-gray-100 dark:border-gray-800 rounded-2xl p-5 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 dark:text-white">
            <UserCheck className="w-5 h-5 text-[#005390]" />
            {isGlobalMode ? 'Global Resident Directory' : 'Resident Directory & Onboarding'}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {isGlobalMode
              ? 'View and manage resident profiles, flat occupancy, and credentials across all properties.'
              : 'Onboard Right To Live (RTL) residents, rentals and short stays, track flat occupancy status, and manage mobile app credentials.'}
          </p>
        </div>

        {!isGlobalMode && canCreateResident && (
          <Button
            variant="primary"
            icon={<UserPlus className="w-4 h-4" />}
            onClick={() => navigate('/admin/residents/create')}
          >
            Onboard Resident
          </Button>
        )}
      </Card>

      {/* ── Filter Bar & BE Search ─────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-2xs">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
          <Input
            type="text"
            className="pl-9 pr-4 py-2 w-full rounded-xl text-xs bg-white dark:bg-slate-900 border border-gray-200 dark:border-gray-800 shadow-2xs focus:ring-2 focus:ring-[#005390]/20 focus:border-[#005390] focus:outline-none"
            placeholder="Search by name, username or flat…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        {filterControls}
      </div>

      {/* ── Table with In-Row Accordion Rows ─────────────────────────────────── */}
      {isLoading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-gray-800 p-12 text-center text-sm text-gray-400">
          Loading resident records...
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center text-xs text-rose-700 font-bold">
          {error}
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedFlats.length === 0 ? (
            <Card className="gap-0 rounded-2xl border-dashed border-gray-200 bg-white p-12 text-center text-sm text-gray-400 dark:border-gray-800 dark:bg-slate-900">
              No residents found.
            </Card>
          ) : (
            paginatedFlats.map((flat) => (
              <FlatCard
                key={flat.unitId}
                flat={flat}
                isGlobalMode={isGlobalMode}
                offsiteOpen={openOffsite.has(flat.unitId) !== (filterResiding === 'OFFSITE')}
                onToggleOffsite={() =>
                  setOpenOffsite((prev) => {
                    const next = new Set(prev)
                    if (next.has(flat.unitId)) next.delete(flat.unitId)
                    else next.add(flat.unitId)
                    return next
                  })
                }
                canView={canViewResident}
                canUpdate={canUpdateResident}
                canViewBilling={canViewBilling}
                onOpenResident={goToResident}
                onOpenMember={(residentId, memberId) => navigate(`${residentPath(residentId)}/member/${memberId}`)}
                onEditHousehold={goToEditHousehold}
                onOpenBilling={(unitId) => navigate(`/admin/billing-management/invoice/${unitId}?tab=invoices`)}
                onOnboardStay={
                  !isGlobalMode && canCreateResident
                    ? (unitId, type) => navigate(`/admin/residents/create?unitId=${unitId}&type=${type}`)
                    : undefined
                }
                onOpenCareTeam={canViewCareTeam ? (subjectId, name) => setCareTeamFor({ subjectId, name }) : undefined}
                canEditCareTeam={canEditCareTeam}
              />
            ))
          )}
          {/* Pagination Footer */}
          {totalGroups > 0 && (
            <Card className="gap-0 flex flex-col sm:flex-row items-center justify-between gap-4 py-3 px-4 bg-white dark:bg-slate-900 border-gray-100 dark:border-gray-800 rounded-2xl shadow-2xs">
              <div className="flex items-center gap-3 text-xs text-gray-500 font-medium">
                <span>
                  Showing flats{' '}
                  <span className="font-bold text-gray-900 dark:text-white">
                    {activePage * pageSize + 1}–{Math.min((activePage + 1) * pageSize, totalGroups)}
                  </span>{' '}
                  of <span className="font-bold text-gray-900 dark:text-white">{totalGroups}</span> (
                  <span className="font-bold text-[#005390]">{totalRows}</span> residents)
                </span>
                <span>
                  • Page <span className="font-bold text-gray-900 dark:text-white">{activePage + 1}</span> of{' '}
                  <span className="font-bold text-gray-900 dark:text-white">{Math.max(1, pageCount)}</span>
                </span>
              </div>

              <Pagination className="w-auto mx-0">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (activePage > 0) setCurrentPage(activePage - 1)
                      }}
                      className={
                        activePage === 0
                          ? 'pointer-events-none opacity-50 bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-800 dark:text-gray-500'
                          : 'cursor-pointer bg-white text-gray-700 hover:bg-gray-50 border-gray-200 dark:bg-gray-800 dark:text-gray-200'
                      }
                    />
                  </PaginationItem>

                  {Array.from({ length: pageCount }).map((_, idx) => {
                    if (idx === 0 || idx === pageCount - 1 || (idx >= activePage - 1 && idx <= activePage + 1)) {
                      return (
                        <PaginationItem key={idx}>
                          <PaginationLink
                            href="#"
                            isActive={idx === activePage}
                            onClick={(e) => {
                              e.preventDefault()
                              setCurrentPage(idx)
                            }}
                            className="cursor-pointer text-xs h-8 w-8 rounded-xl font-bold"
                          >
                            {idx + 1}
                          </PaginationLink>
                        </PaginationItem>
                      )
                    } else if ((idx === 1 && activePage > 2) || (idx === pageCount - 2 && activePage < pageCount - 3)) {
                      return (
                        <PaginationItem key={idx}>
                          <PaginationEllipsis />
                        </PaginationItem>
                      )
                    }
                    return null
                  })}

                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (activePage < pageCount - 1) setCurrentPage(activePage + 1)
                      }}
                      className={
                        activePage >= pageCount - 1
                          ? 'pointer-events-none opacity-50 bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-800 dark:text-gray-500'
                          : 'cursor-pointer bg-white text-gray-700 hover:bg-gray-50 border-gray-200 dark:bg-gray-800 dark:text-gray-200'
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </Card>
          )}
        </div>
      )}

      {careTeamFor && (
        <AssignCareTeamDialog
          open
          onOpenChange={(open) => !open && setCareTeamFor(null)}
          residentId={careTeamFor.subjectId}
          residentName={careTeamFor.name}
          canEdit={canEditCareTeam}
          onSuccess={() => setReloadKey((k) => k + 1)}
        />
      )}
    </div>
  )
}

export default ResidentListScreen
