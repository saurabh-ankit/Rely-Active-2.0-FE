import { useState } from 'react'
import { format } from 'date-fns'
import { FileText } from 'lucide-react'
import { SaveButton } from '@/components/common/SaveButton'
import { Card } from '@/components/ui/card'
import { useHospitalDeathDefaultsQuery, useRecordHospitalDeathMutation } from '@/hooks/react-query/lifeRecord'
import type { HospitalDeathDefaults, MccdDocumentFields } from '@/lib/types/lifeRecord'
import { MccdFields } from './MccdFields'
import { FIELDS, MAX_FILE_MB } from './mccdFieldConfig'

const Editor = ({
  residentId,
  defaults,
  onSaved,
}: {
  residentId: string
  defaults: HospitalDeathDefaults
  onSaved: () => void
}) => {
  const save = useRecordHospitalDeathMutation(residentId)
  const [values, setValues] = useState(() => {
    const filled: Partial<MccdDocumentFields> = {
      patientName: defaults.patientName,
      placeOfDeath: defaults.placeOfDeath,
      patientAddress: defaults.patientAddress,
    }
    return Object.fromEntries(FIELDS.map(({ key }) => [key, filled[key] ?? ''])) as unknown as MccdDocumentFields
  })
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)

  const today = format(new Date(), 'yyyy-MM-dd')

  const handleChange = (key: keyof MccdDocumentFields, value: string) => {
    const next = { ...values, [key]: value }
    // The time input cannot stop a later time being picked today, so it is put back to now.
    const now = new Date()
    const isFuture =
      !!next.dateOfDeath && !!next.timeOfDeath && new Date(`${next.dateOfDeath}T${next.timeOfDeath}`) > now
    if (isFuture) next.timeOfDeath = format(now, 'HH:mm')
    setValues(next)
    setError(isFuture ? 'A future time cannot be selected, so it was set to the current time' : null)
  }

  const handleSave = () => {
    const { dateOfDeath, timeOfDeath } = values
    if (!dateOfDeath || !timeOfDeath) return setError('Date and time of death are required')
    if (new Date(`${dateOfDeath}T${timeOfDeath}`) > new Date()) return setError('Date and time cannot be in the future')
    if (defaults.admittedOn && dateOfDeath < defaults.admittedOn) {
      return setError('Date of death cannot be before the hospitalization date')
    }
    if (!file) return setError('Death certificate file is required')
    if (file.size > MAX_FILE_MB * 1024 * 1024) return setError(`The file must be ${MAX_FILE_MB}MB or smaller`)

    const data = new FormData()
    data.append('date', dateOfDeath)
    data.append('time', timeOfDeath)
    data.append('placeOfDeath', values.placeOfDeath)
    for (const { key, autoFilled } of FIELDS) {
      if (!autoFilled) data.append(key, values[key])
    }
    data.append('certificateFile', file)
    save.mutate(data, { onSuccess: onSaved })
  }

  return (
    <Card className="gap-4 rounded-2xl border p-5 shadow-xs">
      <h3 className="flex items-center gap-2 text-base font-bold text-gray-900">
        <FileText className="h-5 w-5 shrink-0 text-[#005390]" />
        Upload MCCD Documents
      </h3>
      <p className="text-xs text-gray-500">Saving records the death and stops all services. This cannot be undone.</p>
      <MccdFields
        values={values}
        onChange={handleChange}
        limits={{
          dateOfDeath: { min: defaults.admittedOn ?? undefined, max: today },
          timeOfDeath: { max: values.dateOfDeath === today ? format(new Date(), 'HH:mm') : undefined },
        }}
        onFile={(next) => {
          setFile(next)
          setError(null)
        }}
        isEditing
        required={['dateOfDeath', 'timeOfDeath']}
        isLocked={(key) =>
          key === 'patientName' || key === 'patientAddress' || (key === 'placeOfDeath' && !!defaults.placeOfDeath)
        }
      />
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      <div className="flex justify-center">
        <SaveButton type="button" onClick={handleSave} saving={save.isPending} className="min-w-32">
          Save MCCD Document
        </SaveButton>
      </div>
    </Card>
  )
}

/** The MCCD upload for a person who died in hospital. */
export const HospitalMccdForm = ({ residentId, onSaved }: { residentId: string; onSaved: () => void }) => {
  const { data, isLoading, isError } = useHospitalDeathDefaultsQuery(residentId)

  if (isLoading) return <div className="p-8 text-center text-sm text-gray-500">Loading…</div>
  if (isError || !data) {
    return <p className="p-8 text-center text-sm text-red-600">Could not load the MCCD details.</p>
  }
  return <Editor residentId={residentId} defaults={data} onSaved={onSaved} />
}
