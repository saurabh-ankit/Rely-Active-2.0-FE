import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Clock, History, PauseCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { SaveButton } from '@/components/common/SaveButton'
import {
  useAvailableServicesQuery,
  usePauseServicesMutation,
  useResumeServicesMutation,
  useServicePauseHistoryQuery,
  useServicePausesQuery,
} from '@/hooks/react-query/servicePause'
import { cn } from '@/lib/utils'
import type { ServicePause } from '@/lib/types/servicePause'
import { personNoun } from '@/lib/clinicalSubject'
import { ServiceChecklist, ServiceIcon, ServiceRow } from './ServiceChecklist'
import { GROUP_LABEL, SERVICE_GROUPS, itemKey } from './serviceGroups'

interface PauseServicesModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  residentId: string
}

const Optional = () => <span className="text-xs font-normal text-gray-400"> (Optional)</span>

const fmtDateTime = (iso: string) => format(new Date(iso), 'dd MMM yyyy, h:mm a')

/** Loading / empty / error message centred in the tab area, so the modal keeps its size. */
const TabMessage = ({ children, error }: { children: React.ReactNode; error?: boolean }) => (
  <div
    className={cn(
      'flex flex-1 items-center justify-center text-center text-sm',
      error ? 'text-red-600' : 'text-gray-500',
    )}
  >
    {children}
  </div>
)

const PauseTab: React.FC<{ residentId: string; onDone: () => void }> = ({ residentId, onDone }) => {
  const available = useAvailableServicesQuery(residentId)
  const pause = usePauseServicesMutation(residentId)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [reason, setReason] = useState('')
  const [expectedResumeDate, setExpectedResumeDate] = useState('')

  const items = useMemo(() => available.data ?? [], [available.data])

  const handlePause = () => {
    pause.mutate(
      {
        items: items
          .filter((item) => selected.has(itemKey(item)))
          .map(({ serviceType, sourceId }) => ({ serviceType, sourceId })),
        reason: reason.trim() || undefined,
        expectedResumeDate: expectedResumeDate || undefined,
      },
      { onSuccess: onDone },
    )
  }

  if (available.isLoading) return <TabMessage>Loading services…</TabMessage>
  if (items.length === 0) {
    return <TabMessage>No active services to pause for this {personNoun(residentId)}.</TabMessage>
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ServiceChecklist
        items={items}
        selected={selected}
        onChange={setSelected}
        hint="Select the services to pause. You can resume them any time."
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="pause-reason">
            Reason
            <Optional />
          </Label>
          <Textarea
            id="pause-reason"
            rows={2}
            maxLength={1000}
            placeholder="e.g., Travelling, family visit..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pause-resume-date">
            Expected resume date
            <Optional />
          </Label>
          <Input
            id="pause-resume-date"
            type="date"
            min={format(new Date(), 'yyyy-MM-dd')}
            value={expectedResumeDate}
            onChange={(e) => setExpectedResumeDate(e.target.value)}
          />
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Paused days of food and care packages are credited on the next month's bill.
      </p>

      <div className="flex justify-center gap-3 pt-1">
        <Button type="button" variant="outline" onClick={onDone} className="min-w-32">
          Cancel
        </Button>
        <SaveButton
          type="button"
          onClick={handlePause}
          saving={pause.isPending}
          disabled={selected.size === 0}
          className="min-w-32"
        >
          {`Pause${selected.size ? ` (${selected.size})` : ''}`}
        </SaveButton>
      </div>
    </div>
  )
}

const PausedTab: React.FC<{ residentId: string; onDone: () => void }> = ({ residentId, onDone }) => {
  const pauses = useServicePausesQuery(residentId)
  const resume = useResumeServicesMutation(residentId)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const rows: ServicePause[] = useMemo(() => pauses.data ?? [], [pauses.data])
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const allSelected = rows.length > 0 && selected.size === rows.length

  if (pauses.isLoading) return <TabMessage>Loading…</TabMessage>
  if (rows.length === 0) return <TabMessage>No services are paused.</TabMessage>

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500">Select the services to resume.</p>
        <button
          type="button"
          className="text-xs font-semibold text-[#005390] hover:underline"
          onClick={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
        >
          {allSelected ? 'Clear all' : 'Select all'}
        </button>
      </div>
      <div className="min-h-24 flex-1 basis-0 space-y-2 overflow-y-auto pr-1">
        {rows.map((row) => (
          <ServiceRow
            key={row.id}
            checked={selected.has(row.id)}
            onChange={(on) => toggle(row.id, on)}
            title={row.sourceLabel}
            icon={<ServiceIcon type={row.serviceType} />}
            subtitle={[
              GROUP_LABEL[row.serviceType],
              `Paused ${fmtDateTime(row.pausedAt)}`,
              row.expectedResumeDate ? `Resume by ${row.expectedResumeDate}` : null,
              row.reason,
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ))}
      </div>
      <div className="flex justify-center gap-3 pt-1">
        <Button type="button" variant="outline" onClick={onDone} className="min-w-32">
          Close
        </Button>
        <SaveButton
          type="button"
          onClick={() => resume.mutate([...selected], { onSuccess: () => setSelected(new Set()) })}
          saving={resume.isPending}
          disabled={selected.size === 0}
          className="min-w-32"
        >
          {`Resume${selected.size ? ` (${selected.size})` : ''}`}
        </SaveButton>
      </div>
    </div>
  )
}

const HistoryEntry = ({ label, at, by }: { label: string; at: string; by: string | null }) => (
  <p className="text-xs text-gray-600">
    <span className="font-semibold text-gray-700">{label}:</span> {fmtDateTime(at)} · by {by || 'Unknown user'}
  </p>
)

const ALL_SERVICES = 'ALL'

const toLocalDay = (iso: string) => format(new Date(iso), 'yyyy-MM-dd')

/** True when the service was paused or resumed on a day inside the (open-ended) range. */
const matchesDateRange = (row: ServicePause, from: string, to: string) => {
  if (!from && !to) return true
  return [row.pausedAt, row.resumedAt].some((iso) => {
    if (!iso) return false
    const day = toLocalDay(iso)
    return (!from || day >= from) && (!to || day <= to)
  })
}

/** Every pause of the resident, newest first, with who paused and resumed it and when. */
const HistoryTab: React.FC<{ residentId: string; onDone: () => void }> = ({ residentId, onDone }) => {
  const history = useServicePauseHistoryQuery(residentId)
  const allRows = history.data ?? []
  const [service, setService] = useState<string>(ALL_SERVICES)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const rows = allRows.filter(
    (row) => (service === ALL_SERVICES || row.serviceType === service) && matchesDateRange(row, from, to),
  )
  const serviceOptions = [
    { value: ALL_SERVICES, label: 'All services' },
    ...SERVICE_GROUPS.filter((g) => allRows.some((r) => r.serviceType === g.type)).map((g) => ({
      value: g.type as string,
      label: g.label,
    })),
  ]
  // History only exists between the first pause and today, so every other day is blocked in both calendars.
  const today = format(new Date(), 'yyyy-MM-dd')
  const firstDay = allRows.reduce((min, row) => {
    const day = toLocalDay(row.pausedAt)
    return day < min ? day : min
  }, today)
  const isFiltered = service !== ALL_SERVICES || !!from || !!to
  const clearFilters = () => {
    setService(ALL_SERVICES)
    setFrom('')
    setTo('')
  }

  if (history.isLoading) return <TabMessage>Loading history…</TabMessage>
  if (history.isError) {
    return <TabMessage error>Could not load the pause history.</TabMessage>
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {allRows.length > 0 && (
        <div className="shrink-0 space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="history-service">Service</Label>
              <Select items={serviceOptions} value={service} onValueChange={(v) => setService(String(v))}>
                <SelectTrigger id="history-service">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {serviceOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="history-from">From date</Label>
              <Input
                id="history-from"
                type="date"
                min={firstDay}
                max={to || today}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="history-to">To date</Label>
              <Input
                id="history-to"
                type="date"
                min={from || firstDay}
                max={today}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
          {isFiltered && (
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>
                Showing {rows.length} of {allRows.length}
              </span>
              <button type="button" className="font-semibold text-[#005390] hover:underline" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <TabMessage>
          {isFiltered ? 'No history matches these filters.' : 'No services have been paused yet.'}
        </TabMessage>
      ) : (
        <div className="min-h-24 flex-1 basis-0 space-y-2 overflow-y-auto pr-1">
          {rows.map((row) => {
            const paused = row.status === 'PAUSED'
            return (
              <article key={row.id} className="space-y-1 rounded-xl border bg-white px-3 py-2.5">
                <div className="flex items-start gap-3">
                  <ServiceIcon type={row.serviceType} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">{row.sourceLabel}</p>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      {GROUP_LABEL[row.serviceType]}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                      paused
                        ? 'border-yellow-300 bg-yellow-50 text-amber-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700',
                    )}
                  >
                    {paused ? 'Paused' : 'Resumed'}
                  </span>
                </div>
                <HistoryEntry label="Paused" at={row.pausedAt} by={row.pausedByName} />
                {row.resumedAt && <HistoryEntry label="Resumed" at={row.resumedAt} by={row.resumedByName} />}
                {row.expectedResumeDate && (
                  <p className="text-xs text-gray-600">
                    <span className="font-semibold text-gray-700">Expected resume:</span>{' '}
                    {format(new Date(`${row.expectedResumeDate}T00:00:00`), 'dd MMM yyyy')}
                  </p>
                )}
                {row.reason && (
                  <p className="break-words text-xs text-gray-600">
                    <span className="font-semibold text-gray-700">Reason:</span> {row.reason}
                  </p>
                )}
              </article>
            )
          })}
        </div>
      )}
      <div className="flex justify-center pt-1">
        <Button type="button" variant="outline" onClick={onDone} className="min-w-32">
          Close
        </Button>
      </div>
    </div>
  )
}

/** Mounted only while open, so selections start empty every time. */
const PauseServicesContent: React.FC<{ residentId: string; onClose: () => void }> = ({ residentId, onClose }) => {
  const [tab, setTab] = useState<'pause' | 'paused' | 'history'>('pause')
  const pausedCount = useServicePausesQuery(residentId).data?.length ?? 0

  // A fixed height keeps the modal the same size on every tab, with or without data.
  return (
    <div className="flex h-[min(640px,calc(100dvh-10rem))] flex-col gap-4 overflow-y-auto">
      <div className="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
        {(
          [
            ['pause', 'Pause services', PauseCircle, 'text-[#005390]'],
            ['paused', `Paused${pausedCount ? ` (${pausedCount})` : ''}`, Clock, 'text-amber-600'],
            ['history', 'History', History, 'text-violet-600'],
          ] as const
        ).map(([value, label, Icon, iconColor]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold transition-all',
              tab === value ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500',
            )}
          >
            <Icon className={cn('h-4 w-4 shrink-0', iconColor)} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      {tab === 'pause' && <PauseTab residentId={residentId} onDone={onClose} />}
      {tab === 'paused' && <PausedTab residentId={residentId} onDone={onClose} />}
      {tab === 'history' && <HistoryTab residentId={residentId} onDone={onClose} />}
    </div>
  )
}

export const PauseServicesModal: React.FC<PauseServicesModalProps> = ({ open, onOpenChange, residentId }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Pause Services</DialogTitle>
      </DialogHeader>
      <PauseServicesContent residentId={residentId} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
)
