import { format } from 'date-fns'
import { ChevronDown, FileX2, Hospital, MoreHorizontal, PauseCircle, Undo2 } from 'lucide-react'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { HospitalizationPendingCard } from '../hospitalization/HospitalizationPendingCard'
import { HospitalizationRequestModal } from '../hospitalization/HospitalizationRequestModal'
import { HospitalizedCard } from '../hospitalization/HospitalizedCard'
import { InOutSwitch } from '../inOut/InOutSwitch'
import { InitiateMccdModal } from '../mccd/InitiateMccdModal'
import { MccdInitiatedCard, ServicesStoppedCard } from '../mccd/MccdCards'
import { confirmationLabel } from '../mccd/mccdFormat'
import { PauseServicesModal } from '../servicePause/PauseServicesModal'
import type { PersonCare } from './usePersonCare'

// The header and page pieces a resident and a family member share.

export const PersonInOutSwitch = ({ care }: { care: PersonCare }) =>
  care.canPauseServices ? (
    <InOutSwitch
      residentId={care.subjectId}
      blockedReason={
        care.isHospitalized
          ? `A hospitalized ${care.noun} cannot be marked out`
          : care.activeHospitalization
            ? 'A hospitalization request is pending'
            : null
      }
    />
  ) : null

export const PersonCareBadges = ({ care }: { care: PersonCare }) => (
  <>
    {care.isMccdPending && !care.isDeceased && (
      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-700">
        MCCD initiated
      </span>
    )}
    {care.isDeceased && (
      <>
        <span className="rounded-full border border-red-300 bg-red-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-red-800">
          {care.isMccdCompleted ? 'MCCD completed' : 'Death recorded'}
        </span>
        {care.lifeRecord?.confirmedDeathAt && (
          <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700">
            {confirmationLabel(care.lifeRecord.confirmedByName)}
          </span>
        )}
      </>
    )}
    {care.isHospitalized && (
      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
        Hospitalized
      </span>
    )}
    {!care.isHospitalized && care.activeHospitalization && (
      <span className="rounded-full border border-yellow-300 bg-yellow-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-800">
        Hospitalization pending
      </span>
    )}
    {care.exit && (
      <span className="rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-orange-700">
        Out since {format(new Date(care.exit.outAt), 'dd MMM, h:mm a')}
      </span>
    )}
    {care.pausedServices.length > 0 && (
      <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-700">
        {care.pausedServices.length} {care.pausedServices.length === 1 ? 'service' : 'services'} paused
      </span>
    )}
  </>
)

const itemClass = 'cursor-pointer gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-gray-800'

export const PersonCareMenu = ({ care }: { care: PersonCare }) =>
  care.hasMenu ? (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex items-center gap-1.5 rounded-full border border-gray-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-gray-800 shadow-2xs hover:bg-gray-50 hover:border-gray-300 hover:text-gray-900 hover:shadow-xs transition-all duration-150 cursor-pointer">
        <MoreHorizontal className="h-3.5 w-3.5 text-gray-600" />
        <span>More</span>
        <ChevronDown className="h-3.5 w-3.5 text-gray-500" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl p-1 shadow-xl">
        {care.canRequestHospitalization && (
          <DropdownMenuItem className={itemClass} onClick={() => care.setIsHospitalizationModalOpen(true)}>
            <Hospital className="text-gray-600" />
            <span>Hospitalization</span>
          </DropdownMenuItem>
        )}
        {care.canMarkReturned && (
          <DropdownMenuItem className={itemClass} onClick={care.openReturn}>
            <Undo2 className="text-gray-600" />
            <span>Mark Returned</span>
          </DropdownMenuItem>
        )}
        {care.canPauseServices && (
          <DropdownMenuItem className={itemClass} onClick={() => care.setPauseModalOpen(true)}>
            <PauseCircle className="text-gray-600" />
            <span>Pause</span>
            {care.pausedServices.length > 0 && (
              <span className="ml-auto rounded-full bg-slate-700 px-1.5 text-[10px] font-bold text-white">
                {care.pausedServices.length}
              </span>
            )}
          </DropdownMenuItem>
        )}
        {care.canInitiateMccd && (
          <DropdownMenuItem
            className={`${itemClass} text-red-700 focus:text-red-700`}
            onClick={() => care.setIsMccdModalOpen(true)}
          >
            <FileX2 className="text-red-600" />
            <span>Initiate MCCD</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null

export const PersonCareCards = ({ care }: { care: PersonCare }) => {
  const request = care.activeHospitalization
  return (
    <>
      {care.isDeceased && (
        <ServicesStoppedCard
          record={care.lifeRecord}
          noun={care.noun}
          residentId={care.subjectId}
          canEdit={care.canManage}
        />
      )}
      {care.isMccdPending && !care.isDeceased && care.lifeRecord && (
        <MccdInitiatedCard record={care.lifeRecord} noun={care.noun} />
      )}
      {care.isHospitalized && !care.isDeceased && (
        <HospitalizedCard noun={care.noun} canReturn={care.canManage} onMarkReturned={care.openReturn} />
      )}
      {request && !care.isHospitalized && !care.isDeceased && (
        <HospitalizationPendingCard
          noun={care.noun}
          request={request}
          canReview={care.canManage}
          onCancel={() => care.setIsCancelConfirmOpen(true)}
          onReview={() => care.openNote(request.id)}
        />
      )}
    </>
  )
}

export const PersonCareDialogs = ({ care }: { care: PersonCare }) => (
  <>
    {care.canManage && care.resides && (
      <InitiateMccdModal
        open={care.isMccdModalOpen}
        onOpenChange={care.setIsMccdModalOpen}
        residentId={care.subjectId}
        personName={care.personName}
      />
    )}
    {care.canPauseServices && (
      <PauseServicesModal
        open={care.isPauseModalOpen}
        onOpenChange={care.setPauseModalOpen}
        residentId={care.subjectId}
      />
    )}
    {care.canManage && care.resides && (
      <>
        <HospitalizationRequestModal
          open={care.isHospitalizationModalOpen}
          onOpenChange={care.setIsHospitalizationModalOpen}
          residentId={care.subjectId}
        />
        <ConfirmDialog
          open={care.isCancelConfirmOpen}
          onOpenChange={care.setIsCancelConfirmOpen}
          title="Cancel hospitalization request?"
          description="The pending request will be removed. You can start a new one later."
          confirmLabel="Cancel Request"
          isPending={care.cancelHospitalization.isPending}
          onConfirm={() =>
            care.activeHospitalization &&
            care.cancelHospitalization.mutate(care.activeHospitalization.id, {
              onSuccess: () => care.setIsCancelConfirmOpen(false),
            })
          }
        />
      </>
    )}
  </>
)
