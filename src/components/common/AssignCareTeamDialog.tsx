import React from 'react'
import { X, Loader2, Stethoscope, Heart, HeartHandshake, AlertTriangle } from 'lucide-react'
import { getFileUrl } from '@/lib/utils'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useCareTeamQuery } from '@/hooks/react-query/resident'
import type { CareTeamMember } from '@/lib/services/residentService'

export interface AssignCareTeamDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Clinical subject id: the resident, or `residentId:familyMemberId` for a family member. */
  residentId: string
  residentName?: string
  /** Kept for callers; the dialog is read-only now. */
  propertyId?: string | null
  onSuccess?: () => void
}

function getMemberDisplayName(member: CareTeamMember): string {
  const fn = member.user?.profile?.firstName || ''
  const ln = member.user?.profile?.lastName || ''
  return `${fn} ${ln}`.trim() || member.user?.username || 'Unknown'
}

const ROLE_STYLE = {
  DOCTOR: {
    label: 'Doctor',
    title: 'Doctors',
    Icon: Stethoscope,
    heading: 'text-blue-500',
    card: 'border-blue-100 dark:border-blue-950/60',
    avatar: 'bg-blue-100 text-blue-600 dark:bg-blue-950',
  },
  NURSE: {
    label: 'Nurse',
    title: 'Nurses',
    Icon: Heart,
    heading: 'text-rose-500',
    card: 'border-rose-100 dark:border-rose-950/60',
    avatar: 'bg-rose-100 text-rose-600 dark:bg-rose-950',
  },
  CAREGIVER: {
    label: 'Caregiver',
    title: 'Caregivers',
    Icon: HeartHandshake,
    heading: 'text-violet-500',
    card: 'border-violet-100 dark:border-violet-950/60',
    avatar: 'bg-violet-100 text-violet-600 dark:bg-violet-950',
  },
} as const

/**
 * Read-only view of a person's care team. Nurses, caregivers and in-house doctors are assigned from
 * Shift & Roster → employee → "Manage residents".
 */
const CareTeamContent: React.FC<{ onClose: () => void; residentId: string; residentName?: string }> = ({
  onClose,
  residentId,
  residentName,
}) => {
  const { data: currentTeam = [], isLoading } = useCareTeamQuery(residentId)
  const activeTeam = currentTeam.filter((m) => m.isActive)

  return (
    <div className="relative my-auto flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/40 bg-white shadow-2xl animate-in zoom-in-95 duration-200 dark:border-gray-800 dark:bg-slate-900">
      <div className="flex shrink-0 items-start justify-between border-b border-gray-100 px-6 pt-6 pb-4 dark:border-gray-800">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 p-2.5 text-white shadow-md">
            <Heart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-gray-900 dark:text-white">Care Team</h2>
            {residentName && (
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Doctors, nurses and caregivers caring for{' '}
                <span className="font-bold text-[#005390]">{residentName}</span>
              </p>
            )}
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          className="cursor-pointer rounded-xl text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-gray-300"
        >
          <X className="h-5 w-5" />
          <span className="sr-only">Close</span>
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : activeTeam.length === 0 ? (
          <div className="space-y-2 py-8 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
            <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">No care team assigned yet</p>
          </div>
        ) : (
          (['DOCTOR', 'NURSE', 'CAREGIVER'] as const).map((role) => {
            const members = activeTeam.filter((m) => m.role === role)
            if (members.length === 0) return null
            const style = ROLE_STYLE[role]
            return (
              <div key={role} className="space-y-2">
                <div
                  className={`flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase ${style.heading}`}
                >
                  <style.Icon className="h-3.5 w-3.5" />
                  {style.title} ({members.length})
                </div>
                {members.map((member) => {
                  const name = getMemberDisplayName(member)
                  const photo = member.user?.profile?.photoUrl
                  return (
                    <div
                      key={member.id}
                      className={`flex items-center gap-3 rounded-xl border bg-white px-3.5 py-2.5 shadow-xs dark:bg-slate-900 ${style.card}`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold ${style.avatar}`}
                      >
                        {photo ? (
                          <img src={getFileUrl(photo)} alt={name} className="h-full w-full object-cover" />
                        ) : (
                          name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-gray-900 dark:text-white">{name}</p>
                        <p className={`text-xs font-medium ${style.heading}`}>{style.label}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 px-6 py-4 dark:border-gray-800">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Nurses, caregivers and in-house doctors are assigned in Shift &amp; Roster → employee → Manage residents.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onClose} className="shrink-0 rounded-xl">
          Done
        </Button>
      </div>
    </div>
  )
}

export const AssignCareTeamDialog: React.FC<AssignCareTeamDialogProps> = ({
  open,
  onOpenChange,
  residentId,
  residentName,
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    {open && (
      <DialogContent
        className="max-h-[90vh] max-w-lg border-none bg-transparent p-0 shadow-none sm:max-w-lg"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Care Team</DialogTitle>
        <DialogDescription className="sr-only">Doctors and nurses caring for this person</DialogDescription>
        <CareTeamContent
          key={residentId}
          onClose={() => onOpenChange(false)}
          residentId={residentId}
          residentName={residentName}
        />
      </DialogContent>
    )}
  </Dialog>
)

export default AssignCareTeamDialog
