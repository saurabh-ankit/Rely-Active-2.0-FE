import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Loader2, Phone, Search, Siren, UserRound, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { InfoList } from '@/components/common/DetailPanel'
import { useCancelMedicalTicket, useMedicalTicket, useMedicalTickets } from '@/hooks/react-query/medicalTickets'
import { useLocationContext } from '@/hooks/useLocation'
import { useResourceAccess } from '@/hooks/useResourceAccess'
import { RESOURCE } from '@/lib/permissions/resourceKeys'
import type { MedicalTicket, MedicalTicketStatusFilter } from '@/lib/services/medicalTicketService'
import { cn } from '@/lib/utils'
import { notifyError, notifySuccess } from '@/utils/toast'
import { AssignMedicalStaffDialog } from './AssignMedicalStaffDialog'
import { EmergencyStatusBadge } from './emergencyUi'
import { formatDateTime, timeAgo } from './emergencyFormat'

const FILTERS: Array<{ value: MedicalTicketStatusFilter; label: string }> = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'UNASSIGNED', label: 'Unassigned' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'ALL', label: 'All' },
]

/** Residents' medical emergencies at the selected property: assign, follow, cancel. */
export function EmergencyTicketsView() {
  const { selectedLocationId } = useLocationContext()
  const access = useResourceAccess(RESOURCE.MEDICAL_EMERGENCY_TICKETS)
  const [searchParams, setSearchParams] = useSearchParams()
  const [status, setStatus] = useState<MedicalTicketStatusFilter>('ACTIVE')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading, isError, error, refetch } = useMedicalTickets(selectedLocationId, {
    status,
    page,
    limit: 20,
    ...(search.trim() ? { search: search.trim() } : {}),
  })
  const selectedId = searchParams.get('ticketId')
  const openTicket = (id: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (id) next.set('ticketId', id)
    else next.delete('ticketId')
    setSearchParams(next, { replace: true })
  }

  if (!access.canView) {
    return (
      <Card className="p-8 text-center text-sm text-gray-500">
        You don't have access to medical emergencies. Ask an admin for the "Emergency tickets" permission.
      </Card>
    )
  }
  if (!selectedLocationId) {
    return (
      <Card className="p-8 text-center text-sm text-gray-500">Choose a property to see its medical emergencies.</Card>
    )
  }

  const summary = data?.summary
  const tickets = data?.tickets ?? []

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryTile
          label="Waiting for assignment"
          value={summary?.unassigned}
          tone="rose"
          onClick={() => setStatus('UNASSIGNED')}
        />
        <SummaryTile label="Active" value={summary?.active} tone="amber" onClick={() => setStatus('ACTIVE')} />
        <SummaryTile label="Closed" value={summary?.closed} tone="emerald" onClick={() => setStatus('CLOSED')} />
        <SummaryTile label="Cancelled" value={summary?.cancelled} tone="gray" onClick={() => setStatus('CANCELLED')} />
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => {
                  setStatus(f.value)
                  setPage(1)
                }}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold',
                  status === f.value ? 'bg-white text-[#005390] shadow-sm' : 'text-gray-600',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search ticket number, resident or flat"
              className="pl-9"
              aria-label="Search medical emergencies"
            />
          </div>
        </div>

        <div className="mt-4">
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-6 animate-spin text-[#005390]" />
            </div>
          ) : isError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {error instanceof Error ? error.message : 'Could not load medical emergencies.'}{' '}
              <button type="button" className="font-semibold underline" onClick={() => refetch()}>
                Try again
              </button>
            </div>
          ) : tickets.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">No medical emergencies here.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {tickets.map((t) => (
                <TicketRow key={t.id} ticket={t} onOpen={() => openTicket(t.id)} />
              ))}
            </div>
          )}
        </div>

        {data && data.pagination.totalPages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-xs text-gray-500">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            Page {page} of {data.pagination.totalPages}
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </Card>

      <TicketDetailSheet
        locationId={selectedLocationId}
        ticketId={selectedId}
        canUpdate={access.canUpdate}
        onClose={() => openTicket(null)}
      />
    </div>
  )
}

function SummaryTile({
  label,
  value,
  tone,
  onClick,
}: {
  label: string
  value: number | undefined
  tone: 'rose' | 'amber' | 'emerald' | 'gray'
  onClick: () => void
}) {
  const tones = {
    rose: 'text-rose-700',
    amber: 'text-amber-700',
    emerald: 'text-emerald-700',
    gray: 'text-gray-600',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-2xl border bg-white p-4 text-left shadow-2xs hover:border-gray-300"
    >
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold', tones[tone])}>{value ?? '–'}</p>
    </button>
  )
}

function TicketRow({ ticket, onOpen }: { ticket: MedicalTicket; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 py-3 text-left hover:bg-gray-50">
      <span
        className={cn(
          'rounded-xl p-2',
          ticket.status === 'OPEN'
            ? 'bg-rose-600 text-white'
            : ticket.isActive
              ? 'bg-amber-100 text-amber-700'
              : 'bg-gray-100 text-gray-500',
        )}
      >
        <Siren className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-gray-900">{ticket.emergencyLabel}</span>
          <EmergencyStatusBadge status={ticket.status} label={ticket.statusLabel} />
        </span>
        <span className="mt-0.5 block truncate text-xs text-gray-500">
          {ticket.person.name}
          {ticket.person.relation ? ` (${ticket.person.relation})` : ''}
          {ticket.flatLabel ? ` · ${ticket.flatLabel}` : ''} · {ticket.ticketNumber}
        </span>
      </span>
      <span className="hidden shrink-0 text-right text-xs text-gray-500 sm:block">
        <span className="block">
          {ticket.assignee ? `${ticket.assignee.roleLabel}: ${ticket.assignee.name}` : 'Not assigned'}
        </span>
        <span className="block">{timeAgo(ticket.createdAt)}</span>
      </span>
    </button>
  )
}

function TicketDetailSheet({
  locationId,
  ticketId,
  canUpdate,
  onClose,
}: {
  locationId: string
  ticketId: string | null
  canUpdate: boolean
  onClose: () => void
}) {
  const { data: ticket, isLoading, isError, error } = useMedicalTicket(locationId, ticketId)
  const [assignOpen, setAssignOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)

  return (
    <Sheet open={!!ticketId} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-lg">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="size-6 animate-spin text-[#005390]" />
          </div>
        ) : isError || !ticket ? (
          <div className="p-6 text-sm text-rose-700">
            {error instanceof Error ? error.message : 'Could not load this medical emergency.'}
          </div>
        ) : (
          <>
            <SheetHeader className="border-b border-gray-100 px-5 py-4">
              <SheetTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                <AlertTriangle className="size-4 text-rose-600" /> {ticket.emergencyLabel}
              </SheetTitle>
              <SheetDescription className="text-xs text-gray-500">
                {ticket.ticketNumber} · raised {formatDateTime(ticket.createdAt)}
              </SheetDescription>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <EmergencyStatusBadge status={ticket.status} label={ticket.statusLabel} />
                {ticket.waitingMinutes != null && (
                  <span className="text-xs font-semibold text-rose-700">Waiting {ticket.waitingMinutes} min</span>
                )}
              </div>
              {canUpdate && ticket.isActive && (
                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    className={ticket.status === 'OPEN' ? 'bg-rose-600 hover:bg-rose-700' : ''}
                    onClick={() => setAssignOpen(true)}
                  >
                    <UserRound className="size-4" /> {ticket.assignee ? 'Reassign' : 'Assign doctor or nurse'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setCancelOpen(true)}>
                    <XCircle className="size-4" /> Cancel ticket
                  </Button>
                </div>
              )}
            </SheetHeader>
            <div className="space-y-5 overflow-y-auto px-5 py-4">
              <InfoList
                rows={[
                  ['For', `${ticket.person.name}${ticket.person.relation ? ` (${ticket.person.relation})` : ''}`],
                  [
                    'Age / gender',
                    [ticket.person.age != null ? `${ticket.person.age} yrs` : null, ticket.person.gender]
                      .filter(Boolean)
                      .join(' · ') || null,
                  ],
                  [
                    'Phone',
                    ticket.person.phone ? (
                      <a href={`tel:${ticket.person.phone}`} className="inline-flex items-center gap-1 text-[#005390]">
                        <Phone className="size-3" /> {ticket.person.phone}
                      </a>
                    ) : null,
                  ],
                  [
                    'Flat',
                    [ticket.flatLabel, ticket.floorNumber != null ? `Floor ${ticket.floorNumber}` : null]
                      .filter(Boolean)
                      .join(' · ') || null,
                  ],
                  ['Raised by', ticket.raisedByName],
                  ['Details', ticket.description],
                  [
                    'Assigned to',
                    ticket.assignee
                      ? `${ticket.assignee.roleLabel}: ${ticket.assignee.name}${ticket.assignee.phone ? ` · ${ticket.assignee.phone}` : ''}`
                      : 'Not assigned',
                  ],
                  ['Assigned at', ticket.assignedAt ? formatDateTime(ticket.assignedAt) : null],
                  ['Assignment instruction', ticket.assignmentInstruction],
                  ['Seen at', ticket.acknowledgedAt ? formatDateTime(ticket.acknowledgedAt) : null],
                  ['Started at', ticket.workStartedAt ? formatDateTime(ticket.workStartedAt) : null],
                  ...(ticket.status === 'CLOSED'
                    ? ([
                        ['Closed at', formatDateTime(ticket.closedAt)],
                        ['Care notes', ticket.resolutionNotes],
                        [
                          'Feedback',
                          ticket.feedback
                            ? `${ticket.feedback.ratingLabel}${ticket.feedback.comment ? ` – ${ticket.feedback.comment}` : ''}`
                            : 'Not given yet',
                        ],
                      ] as Array<[string, React.ReactNode]>)
                    : []),
                  ...(ticket.status === 'CANCELLED'
                    ? ([
                        [
                          'Cancelled',
                          `${formatDateTime(ticket.cancelledAt)}${ticket.cancelledByName ? ` by ${ticket.cancelledByName}` : ''}`,
                        ],
                        ['Reason', ticket.cancelReason],
                      ] as Array<[string, React.ReactNode]>)
                    : []),
                ]}
              />

              {(ticket.photos.length > 0 || ticket.audio) && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase text-gray-500">Attachments</p>
                  <div className="flex flex-wrap gap-2">
                    {ticket.photos.map((src) => (
                      <a key={src} href={src} target="_blank" rel="noreferrer">
                        <img
                          src={src}
                          alt="Attached by the resident"
                          className="size-20 rounded-lg object-cover ring-1 ring-gray-200"
                        />
                      </a>
                    ))}
                  </div>
                  {ticket.audio && (
                    <audio controls src={ticket.audio} className="w-full" aria-label="Voice note from the resident">
                      <track kind="captions" />
                    </audio>
                  )}
                </div>
              )}

              {((ticket.resolutionPhotos ?? []).length > 0 || ticket.resolutionAudio) && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase text-gray-500">Closing attachments</p>
                  <div className="flex flex-wrap gap-2">
                    {(ticket.resolutionPhotos ?? []).map((src) => (
                      <a key={src} href={src} target="_blank" rel="noreferrer">
                        <img
                          src={src}
                          alt="Attached by the doctor or nurse"
                          className="size-20 rounded-lg object-cover ring-1 ring-gray-200"
                        />
                      </a>
                    ))}
                  </div>
                  {ticket.resolutionAudio && (
                    <audio
                      controls
                      src={ticket.resolutionAudio}
                      className="w-full"
                      aria-label="Voice note from the doctor or nurse"
                    >
                      <track kind="captions" />
                    </audio>
                  )}
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-gray-500">Timeline</p>
                <ol className="space-y-3 border-l border-gray-200 pl-4">
                  {ticket.timeline.map((e) => (
                    <li key={e.id} className="relative">
                      <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-[#005390]" />
                      <p className="text-sm font-semibold text-gray-900">{e.label}</p>
                      <p className="text-xs text-gray-500">
                        {formatDateTime(e.at)}
                        {e.by ? ` · ${e.by}` : ''}
                      </p>
                      {e.comment && <p className="mt-0.5 whitespace-pre-line text-xs text-gray-700">{e.comment}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <AssignMedicalStaffDialog
              locationId={locationId}
              ticket={ticket}
              open={assignOpen}
              onClose={() => setAssignOpen(false)}
            />
            <CancelTicketDialog
              locationId={locationId}
              ticket={ticket}
              open={cancelOpen}
              onClose={() => setCancelOpen(false)}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function CancelTicketDialog({
  locationId,
  ticket,
  open,
  onClose,
}: {
  locationId: string
  ticket: MedicalTicket
  open: boolean
  onClose: () => void
}) {
  const cancel = useCancelMedicalTicket(locationId)
  const [reason, setReason] = useState('')
  const tooShort = reason.trim().length < 3

  const submit = async () => {
    try {
      const res = await cancel.mutateAsync({ id: ticket.id, reason: reason.trim() })
      notifySuccess(res.message)
      setReason('')
      onClose()
    } catch (err) {
      notifyError('Could not cancel', err instanceof Error ? err.message : undefined)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {ticket.ticketNumber}?</DialogTitle>
          <DialogDescription>
            The resident{ticket.assignee ? ` and ${ticket.assignee.name}` : ''} will be told. This can't be undone.
          </DialogDescription>
        </DialogHeader>
        <label htmlFor="medical-cancel-reason" className="text-xs font-semibold text-gray-600">
          Reason
        </label>
        <Textarea
          id="medical-cancel-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          placeholder="For example: raised by mistake, resident is fine"
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Keep ticket
          </Button>
          <Button variant="destructive" disabled={tooShort || cancel.isPending} onClick={submit}>
            {cancel.isPending && <Loader2 className="size-4 animate-spin" />} Cancel ticket
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
