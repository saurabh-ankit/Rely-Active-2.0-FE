import React from 'react'
import { Home, KeyRound, Mail, Phone, User, Utensils } from 'lucide-react'
import { residentTypeLabel, type ResidentFamilyMember, type ResidentItem } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { InfoList, Panel } from '@/components/common/DetailPanel'
import { unitLocationLabel } from '@/utils/unitLabel'
import { FoodPlan, type FnbSubscriptionItem } from './ResidentPersonalDetailsTab'
import { formatDob } from './residentDates'

export interface FamilyMemberDetailsTabProps {
  /** The household the member belongs to (the owner or tenant record). */
  resident: ResidentItem
  member: ResidentFamilyMember
  fnbSubscriptions: FnbSubscriptionItem[]
  getSlotDisplayName: (slot: string) => string
  onOpenHousehold: () => void
}

/** Overview of one family member: their own details and food plan, plus the flat they share. */
export const FamilyMemberDetailsTab: React.FC<FamilyMemberDetailsTabProps> = ({
  resident,
  member,
  fnbSubscriptions,
  getSlotDisplayName,
  onOpenHousehold,
}) => {
  const unit = resident.unit
  const propertyName = resident.property?.property_name || resident.property?.name || null
  const headName = `${resident.firstName} ${resident.lastName || ''}`.trim()
  const livesHere = member.isResiding !== false
  const sub = fnbSubscriptions.find((s) => s.familyMemberId === member.id || s.familyMember?.id === member.id)

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Panel icon={Home} title="Home">
          <InfoList
            rows={[
              ['Property', propertyName],
              ['Flat', unit?.unit_number ? unitLocationLabel(unit) : null],
              [
                'Household',
                <button
                  key="household"
                  type="button"
                  onClick={onOpenHousehold}
                  className="cursor-pointer text-left font-semibold text-[#005390] hover:underline"
                >
                  {headName} ({residentTypeLabel(resident.residentType, true)})
                </button>,
              ],
              ['Relation', <span className="capitalize">{member.relation || 'Family'}</span>],
              ['Lives here', livesHere ? 'Yes' : 'No, off-site'],
            ]}
          />
        </Panel>

        {livesHere && (
          <Panel
            icon={Utensils}
            title="Food plan"
            action={
              sub?.status?.toLowerCase() === 'cancelled' ? null : sub ? (
                <span className="text-[11px] text-gray-500">
                  Change in <b className="text-gray-700">Food &amp; Beverage → Property Packages &amp; Pricing</b>
                </span>
              ) : (
                <Button variant="secondary" className="h-8 rounded-xl text-xs" onClick={onOpenHousehold}>
                  View household
                </Button>
              )
            }
          >
            {sub?.propertyPackage ? (
              <FoodPlan sub={sub} getSlotDisplayName={getSlotDisplayName} />
            ) : (
              <p className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
                No food plan assigned yet.
              </p>
            )}
          </Panel>
        )}
      </div>

      <div className="space-y-5">
        <Panel icon={Phone} title="Contact">
          <InfoList
            rows={[
              [
                'Phone',
                member.phone ? (
                  <a href={`tel:${member.phone}`} className="hover:text-[#005390]">
                    {member.phone}
                  </a>
                ) : null,
              ],
              [
                'Email',
                member.email ? (
                  <a href={`mailto:${member.email}`} className="flex items-center gap-1.5 hover:text-[#005390]">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <span className="truncate">{member.email}</span>
                  </a>
                ) : null,
              ],
            ]}
          />
        </Panel>

        <Panel icon={User} title="Personal">
          <InfoList
            rows={[
              ['Gender', member.gender ? <span className="capitalize">{member.gender.toLowerCase()}</span> : null],
              ['Date of birth', formatDob(member.dob)],
              ['Blood group', member.bloodGroup || null],
            ]}
          />
        </Panel>

        <Panel icon={KeyRound} title="App login">
          <InfoList
            rows={[
              [
                'Username',
                member.username ? (
                  <span className="font-mono text-xs">{member.username}</span>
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

export default FamilyMemberDetailsTab
