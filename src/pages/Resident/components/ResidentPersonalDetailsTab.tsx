import React from 'react'
import { CreditCard, Home, KeyRound, Mail, Phone, ShieldAlert, User, Users, Utensils } from 'lucide-react'
import { daysInclusive } from '@/lib/utils/stayPeriod'
import { isStayType, residentTypeLabel, type ResidentItem } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { InfoList, NotAdded, Panel } from '@/components/common/DetailPanel'
import { cn, getFileUrl } from '@/lib/utils'
import { unitLocationLabel } from '@/utils/unitLabel'
import ResidentGuardiansPanel from './ResidentGuardiansPanel'
import { formatDate, formatDob } from './residentDates'
import { StoppedTag } from './mccd/StoppedTag'

export interface FnbSubscriptionItem {
  id: string
  residentId: string
  familyMemberId?: string | null
  propertyPackageId: string
  startDate: string
  endDate?: string | null
  dietaryPreference?: string
  allergiesNotes?: string
  diningType?: string
  deliveryCharge?: number | string
  totalPrice?: number | string
  status: string
  propertyPackage?: {
    id: string
    price: number
    globalPackage?: {
      name: string
      code: string
      dietaryType: string
      includedMealSlots: string[]
    }
  }
  familyMember?: {
    id: string
    firstName: string
    lastName?: string
    relation?: string
  }
}

export interface ResidentPersonalDetailsTabProps {
  resident: ResidentItem
  fnbSubscriptions: FnbSubscriptionItem[]
  getSlotDisplayName: (slot: string) => string
  canUpdateResident: boolean
  onAssignFoodPackage?: () => void
  servicesStopped?: boolean
  /** Opens a family member's own profile. */
  onOpenFamilyMember?: (familyMemberId: string) => void
}

/** "OWNER_OCCUPIED" -> "Owner occupied" */
const humanize = (value?: string | null) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replace(/_/g, ' ') : null

const DIET_STYLES: Record<string, string> = {
  veg: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  non_veg: 'border-rose-200 bg-rose-50 text-rose-700',
  egg: 'border-amber-200 bg-amber-50 text-amber-700',
}

/** One food plan in a single readable block: name, diet, meals and price. */
export const FoodPlan = ({
  sub,
  getSlotDisplayName,
  compact = false,
}: {
  sub: FnbSubscriptionItem
  getSlotDisplayName: (slot: string) => string
  compact?: boolean
}) => {
  const pkg = sub.propertyPackage
  const gPkg = pkg?.globalPackage
  const diet = (gPkg?.dietaryType || 'veg').toLowerCase()
  const isDelivery = sub.diningType === 'home_delivery'
  const basePrice = Number(pkg?.price) || 0
  const deliveryFee = Number(sub.deliveryCharge) || 0
  const total = sub.totalPrice != null ? Number(sub.totalPrice) : basePrice + (isDelivery ? deliveryFee : 0)
  const meals = (gPkg?.includedMealSlots || []).map(getSlotDisplayName)

  return (
    <div className={cn('flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between', !compact && 'gap-3')}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn('font-semibold text-gray-900', compact ? 'text-xs' : 'text-sm')}>
            {gPkg?.name || 'Food package'}
          </span>
          {/* Cancelled plans are only listed for someone whose death stopped them. */}
          {sub.status?.toLowerCase() === 'cancelled' && <StoppedTag />}
          <span
            className={cn(
              'rounded-full border px-2 py-px text-[10px] font-semibold capitalize',
              DIET_STYLES[diet] ?? DIET_STYLES.veg,
            )}
          >
            {diet.replace('_', ' ')}
          </span>
          <span className="rounded-full border border-gray-200 bg-gray-50 px-2 py-px text-[10px] font-semibold text-gray-600">
            {isDelivery ? 'Home delivery' : 'Dine-in'}
          </span>
        </div>
        <p className="text-xs text-gray-500">
          {meals.length > 0 ? meals.join(' · ') : 'No meals listed'}
          {sub.startDate && ` · since ${formatDate(sub.startDate) ?? sub.startDate}`}
        </p>
      </div>
      <div className="shrink-0 text-left sm:text-right">
        <p className={cn('font-bold text-[#005390]', compact ? 'text-sm' : 'text-base')}>
          ₹{total.toLocaleString('en-IN')}
          <span className="text-xs font-medium text-gray-500">/month</span>
        </p>
        {isDelivery && deliveryFee > 0 && (
          <p className="text-[10px] text-gray-400">incl. ₹{deliveryFee.toLocaleString('en-IN')} delivery</p>
        )}
      </div>
    </div>
  )
}

export const ResidentPersonalDetailsTab: React.FC<ResidentPersonalDetailsTabProps> = ({
  resident,
  fnbSubscriptions,
  getSlotDisplayName,
  canUpdateResident,
  onAssignFoodPackage,
  servicesStopped = false,
  onOpenFamilyMember,
}) => {
  const unit = resident.unit
  const propertyName = resident.property?.property_name || resident.property?.name || null
  const familyMembers = resident.familyMembers || []
  const primarySub = fnbSubscriptions.find((s) => !s.familyMemberId && (!s.familyMember || !s.familyMember.id))
  const isTenant = resident.residentType === 'RENTAL'
  const isStay = isStayType(resident.residentType)
  const flatHistory = resident.flatHistory || []
  const residentRaw = resident as unknown as Record<string, unknown>
  const currentStay =
    flatHistory.find((s) => s.current) || (flatHistory.length > 0 ? flatHistory[flatHistory.length - 1] : null)
  const oldestStay = flatHistory.length > 0 ? flatHistory[0] : null
  const currentFlatMovedIn =
    resident.currentFlatMovedIn ||
    (residentRaw.current_flat_moved_in as string | undefined) ||
    currentStay?.from ||
    resident.moveInDate
  const firstMoveInDate = resident.moveInDate || (residentRaw.move_in_date as string | undefined) || oldestStay?.from
  const hasMoved =
    flatHistory.length > 1 ||
    Boolean(currentFlatMovedIn && firstMoveInDate && formatDate(currentFlatMovedIn) !== formatDate(firstMoveInDate))

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Panel icon={Home} title="Home">
          <InfoList
            rows={[
              ['Property', propertyName],
              ['Flat', unit?.unit_number ? unitLocationLabel(unit) : null],
              ['Layout', unit?.unit_type || null],
              ['Resident type', residentTypeLabel(resident.residentType)],
              ['Flat occupancy', humanize(unit?.occupancyStatus)],
              ['Moved in', formatDate(currentFlatMovedIn)],
              ...(hasMoved ? [['First moved in', formatDate(firstMoveInDate)] as [string, string | null]] : []),
              ...(isStay
                ? [
                    [
                      resident.residentType === 'RENTAL' ? 'Contract ends' : 'Stay ends',
                      formatDate(resident.moveOutDate),
                    ] as [string, string | null],
                  ]
                : []),
            ]}
          />
          {hasMoved && (
            <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-800">
              <p className="mb-2.5 text-xs font-bold tracking-wide text-gray-500 uppercase">Flat history</p>
              <ol className="space-y-2.5">
                {[...flatHistory].reverse().map((stay, i) => (
                  <li key={`${stay.unit?.id ?? 'unit'}-${i}`} className="flex items-start gap-3 text-xs">
                    <span
                      className={cn(
                        'mt-1 h-2 w-2 shrink-0 rounded-full',
                        stay.current ? 'bg-emerald-500' : 'bg-gray-300',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900 dark:text-white">
                        {stay.unit ? unitLocationLabel(stay.unit) : 'Flat removed'}
                        {stay.unit?.unit_type && (
                          <span className="font-normal text-gray-400"> · {stay.unit.unit_type}</span>
                        )}
                        {stay.current && (
                          <span className="ml-2 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Current
                          </span>
                        )}
                      </p>
                      <p className="text-gray-500">
                        {formatDate(stay.from) || 'Not recorded'} – {stay.current ? 'now' : formatDate(stay.to)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Panel>

        {resident.isResiding && (
          <Panel
            icon={Utensils}
            title="Food plan"
            action={
              servicesStopped ? null : primarySub ? (
                // An assigned plan is changed from Food & Beverage, not from the resident profile.
                <span className="text-[11px] text-gray-500">
                  Change in <b className="text-gray-700">Food &amp; Beverage → Property Packages &amp; Pricing</b>
                </span>
              ) : canUpdateResident ? (
                <Button variant="secondary" className="h-8 rounded-xl text-xs" onClick={onAssignFoodPackage}>
                  Assign plan
                </Button>
              ) : null
            }
          >
            {primarySub?.propertyPackage ? (
              <FoodPlan sub={primarySub} getSlotDisplayName={getSlotDisplayName} />
            ) : (
              <p className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
                No food plan assigned yet.
              </p>
            )}
          </Panel>
        )}

        <Panel icon={Users} title={`Family members${familyMembers.length ? ` (${familyMembers.length})` : ''}`}>
          {familyMembers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
              No family members added.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {familyMembers.map((fm) => {
                const fmName = `${fm.firstName} ${fm.lastName || ''}`.trim()
                const livesHere = fm.isResiding !== false && (resident.isResiding || fm.isResiding)
                const fmSub = fnbSubscriptions.find((s) => s.familyMemberId === fm.id || s.familyMember?.id === fm.id)
                return (
                  <li key={fm.id || fm.firstName} className="space-y-2 py-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                          {fm.photoUrl ? (
                            <img src={getFileUrl(fm.photoUrl)} alt={fmName} className="h-full w-full object-cover" />
                          ) : (
                            fm.firstName[0]?.toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
                            {fmName}
                            <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-px text-[10px] font-semibold capitalize text-violet-700">
                              {fm.relation || 'Family'}
                            </span>
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs sm:justify-end">
                        {fm.id && onOpenFamilyMember && (
                          <Button
                            variant="secondary"
                            className="h-7 rounded-lg px-2.5 text-[11px]"
                            onClick={() => onOpenFamilyMember(fm.id as string)}
                          >
                            View profile
                          </Button>
                        )}
                        <span
                          className={cn(
                            'rounded-full border px-2 py-px text-[10px] font-semibold',
                            livesHere
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700',
                          )}
                        >
                          {livesHere ? 'Residing' : 'Off-site'}
                        </span>
                      </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border border-gray-100 p-3 sm:ml-12 sm:grid-cols-3 dark:border-gray-800">
                      {(
                        [
                          ['Gender', fm.gender ? <span className="capitalize">{fm.gender.toLowerCase()}</span> : null],
                          ['Date of birth', formatDob(fm.dob)],
                          ['Blood group', fm.bloodGroup || null],
                          [
                            'Mobile',
                            fm.phone ? (
                              <a href={`tel:${fm.phone}`} className="hover:text-[#005390]">
                                {fm.phone}
                              </a>
                            ) : null,
                          ],
                          [
                            'Email',
                            fm.email ? (
                              <a href={`mailto:${fm.email}`} className="block truncate hover:text-[#005390]">
                                {fm.email}
                              </a>
                            ) : null,
                          ],
                          [
                            'App login',
                            fm.username ? (
                              <span className="font-mono">{fm.username}</span>
                            ) : (
                              <span className="font-normal text-gray-400">No app access</span>
                            ),
                          ],
                        ] as Array<[string, React.ReactNode]>
                      ).map(([label, value]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-[11px] text-gray-500">{label}</dt>
                          <dd className="truncate text-xs font-medium text-gray-900 dark:text-white">
                            {value ?? <NotAdded />}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {fmSub?.propertyPackage && (
                      <div className="sm:ml-12 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50">
                        <FoodPlan sub={fmSub} getSlotDisplayName={getSlotDisplayName} compact />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <ResidentGuardiansPanel residentId={resident.id} canUpdateResident={canUpdateResident && !servicesStopped} />
      </div>

      <div className="space-y-5">
        <Panel icon={Phone} title="Contact">
          <InfoList
            rows={[
              [
                'Phone',
                resident.phone ? (
                  <a href={`tel:${resident.phone}`} className="hover:text-[#005390]">
                    {resident.phone}
                  </a>
                ) : null,
              ],
              [
                'Email',
                resident.email ? (
                  <a href={`mailto:${resident.email}`} className="flex items-center gap-1.5 hover:text-[#005390]">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <span className="truncate">{resident.email}</span>
                  </a>
                ) : null,
              ],
              [
                'Emergency',
                resident.emergencyContact ? (
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    {resident.emergencyContact}
                  </span>
                ) : null,
              ],
            ]}
          />
        </Panel>

        <Panel icon={User} title="Personal">
          <InfoList
            rows={[
              ['Gender', resident.gender ? <span className="capitalize">{resident.gender.toLowerCase()}</span> : null],
              ['Date of birth', formatDob(resident.dob)],
              ['Blood group', resident.bloodGroup || null],
            ]}
          />
        </Panel>

        {isTenant && (
          <Panel icon={CreditCard} title="Rent">
            <InfoList
              rows={[
                [
                  'Monthly rent',
                  resident.rentAmount != null ? `₹${Number(resident.rentAmount).toLocaleString('en-IN')}` : null,
                ],
                ['Paid to', resident.payRentToCompany ? 'Company (added to monthly bill)' : 'RTL resident directly'],
              ]}
            />
          </Panel>
        )}

        {resident.residentType === 'SHORT_STAY' && (
          <Panel icon={CreditCard} title="Stay charge">
            <InfoList
              rows={[
                [
                  'Daily rate',
                  Number(resident.dailyRate) > 0
                    ? `₹${Number(resident.dailyRate).toLocaleString('en-IN')} per day`
                    : 'Complimentary stay',
                ],
                ...(Number(resident.dailyRate) > 0 && resident.moveInDate && resident.moveOutDate
                  ? [
                      [
                        'Planned stay',
                        (() => {
                          const days = daysInclusive(resident.moveInDate, resident.moveOutDate)
                          return `${days} day${days === 1 ? '' : 's'} = ₹${(days * Number(resident.dailyRate)).toLocaleString('en-IN')}`
                        })(),
                      ] as [string, string],
                    ]
                  : []),
                ['Billed to', 'The flat’s monthly bill'],
              ]}
            />
          </Panel>
        )}

        <Panel icon={KeyRound} title="App login">
          <InfoList
            rows={[
              [
                'Username',
                resident.username ? (
                  <span className="font-mono text-xs">{resident.username}</span>
                ) : (
                  <span className="font-normal text-gray-400">No app access</span>
                ),
              ],
            ]}
          />
        </Panel>
      </div>
    </div>
  )
}

export default ResidentPersonalDetailsTab
