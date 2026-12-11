import { useState } from 'react'
import { Eye, FileClock, FileX2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { LifeRecord } from '@/lib/types/lifeRecord'
import { GROUP_LABEL } from '../servicePause/serviceGroups'
import type { PausableServiceType } from '@/lib/types/servicePause'
import { MccdDocumentModal } from './MccdDocumentModal'
import { confirmationLabel, mccdMoment } from './mccdFormat'

export const MccdInitiatedCard = ({ record, noun }: { record: LifeRecord; noun: string }) => (
  <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
    <FileClock className="mt-0.5 h-5 w-5 shrink-0" />
    <div className="space-y-0.5 text-sm">
      <p className="font-bold">MCCD initiated, waiting for doctor confirmation</p>
      <p className="text-xs">
        Incident: {mccdMoment(record.incidentAt)}
        {record.initiatedByName ? ` · Initiated by ${record.initiatedByName}` : ''}
      </p>
      <p className="text-xs">The {noun}&apos;s services keep running until a doctor confirms.</p>
    </div>
  </div>
)

/** The upload button until the certificate is saved, then the view button. */
const MccdDocumentButton = ({
  record,
  residentId,
  canEdit,
}: {
  record: LifeRecord
  residentId: string
  canEdit: boolean
}) => {
  const [open, setOpen] = useState(false)
  const isSaved = record.status === 'MCCD_COMPLETED'
  if (!isSaved && !(canEdit && record.status === 'DEATH_RECORDED')) return null
  const Icon = isSaved ? Eye : Upload
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} className="shrink-0 gap-1.5 self-start">
        <Icon className="h-4 w-4" />
        {isSaved ? 'View MCCD Documents' : 'Upload MCCD Document'}
      </Button>
      <MccdDocumentModal open={open} onOpenChange={setOpen} record={record} residentId={residentId} canEdit={canEdit} />
    </>
  )
}

export const ServicesStoppedCard = ({
  record,
  noun,
  residentId,
  canEdit,
}: {
  record: LifeRecord | null
  noun: string
  residentId: string
  canEdit: boolean
}) => (
  <div className="flex flex-wrap gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
    <FileX2 className="mt-0.5 h-5 w-5 shrink-0" />
    <div className="min-w-0 flex-1 space-y-1 text-sm">
      <p className="font-bold">All services for this {noun} have been stopped</p>
      {record?.confirmedDeathAt && (
        <p className="text-xs">
          {confirmationLabel(record.confirmedByName)} · {mccdMoment(record.confirmedDeathAt)} · Incident:{' '}
          {mccdMoment(record.incidentAt)}
        </p>
      )}
      {!!record?.stoppedServices.length && (
        <ul className="flex flex-wrap gap-1.5 pt-1">
          {record.stoppedServices.map((service, index) => (
            <li
              key={`${service.serviceType}-${index}`}
              className="rounded-full border border-red-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold dark:bg-slate-900"
              title={GROUP_LABEL[service.serviceType as PausableServiceType]}
            >
              {service.label}
            </li>
          ))}
        </ul>
      )}
    </div>
    {record && <MccdDocumentButton record={record} residentId={residentId} canEdit={canEdit} />}
  </div>
)
