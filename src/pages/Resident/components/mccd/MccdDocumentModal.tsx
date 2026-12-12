import { useState } from 'react'
import { FileText, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SaveButton } from '@/components/common/SaveButton'
import { useSaveMccdDocumentMutation } from '@/hooks/react-query/lifeRecord'
import type { LifeRecord, MccdDocumentFields } from '@/lib/types/lifeRecord'
import { MccdFields } from './MccdFields'
import { FIELDS, MAX_FILE_MB } from './mccdFieldConfig'

interface MccdDocumentFormProps {
  record: LifeRecord
  residentId: string
  canEdit: boolean
  onClose: () => void
}

/** Mounted only while open, so it starts from the saved details (or the defaults) each time. */
const MccdDocumentForm = ({ record, residentId, canEdit, onClose }: MccdDocumentFormProps) => {
  const saved = record.document
  const save = useSaveMccdDocumentMutation(residentId)
  const initialValues = () => {
    const source: Partial<Record<keyof MccdDocumentFields, string | null>> = saved ?? record.documentDefaults ?? {}
    return Object.fromEntries(FIELDS.map(({ key }) => [key, source[key] ?? ''])) as unknown as MccdDocumentFields
  }
  const [values, setValues] = useState(initialValues)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A saved document opens read-only until Edit is pressed.
  const [isEditing, setIsEditing] = useState(!saved)

  const set = (key: keyof MccdDocumentFields, value: string) => {
    setValues((current) => ({ ...current, [key]: value }))
    setError(null)
  }

  const handleSave = () => {
    // A file already uploaded counts; choosing a new one replaces it.
    if (!file && !saved?.certificateFile) return setError('Death certificate file is required')
    if (file && file.size > MAX_FILE_MB * 1024 * 1024) {
      return setError(`The file must be ${MAX_FILE_MB}MB or smaller`)
    }
    const data = new FormData()
    for (const { key, autoFilled } of FIELDS) {
      if (!autoFilled) data.append(key, values[key])
    }
    if (file) data.append('certificateFile', file)
    save.mutate(data, { onSuccess: onClose })
  }

  const cancelEdit = () => {
    if (!saved) return onClose()
    setValues(initialValues())
    setFile(null)
    setError(null)
    setIsEditing(false)
  }

  return (
    <div className="space-y-4">
      {/* The right padding keeps Edit clear of the dialog's close button. */}
      <DialogHeader className="flex-row items-center justify-between gap-3 pr-10">
        <DialogTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5 shrink-0 text-[#005390]" />
          {saved ? 'MCCD Documents' : 'Upload MCCD Documents'}
        </DialogTitle>
        {canEdit && !isEditing && (
          <Button type="button" size="sm" onClick={() => setIsEditing(true)} className="gap-1.5">
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        )}
      </DialogHeader>
      <MccdFields
        className="max-h-[calc(100dvh-14rem)] overflow-y-auto px-1 pb-1"
        values={values}
        onChange={set}
        onFile={(next) => {
          setFile(next)
          setError(null)
        }}
        isEditing={isEditing}
        isLocked={(key) => !!FIELDS.find((field) => field.key === key)?.autoFilled}
        savedFile={saved?.certificateFile ?? null}
      />
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      <div className="flex justify-center gap-3 pt-1">
        {isEditing ? (
          <>
            <Button type="button" variant="outline" onClick={cancelEdit} className="min-w-32">
              Cancel
            </Button>
            <SaveButton type="button" onClick={handleSave} saving={save.isPending} className="min-w-32">
              {saved ? 'Update MCCD Document' : 'Save MCCD Document'}
            </SaveButton>
          </>
        ) : (
          <Button type="button" variant="outline" onClick={onClose} className="min-w-32">
            Close
          </Button>
        )}
      </div>
    </div>
  )
}

export const MccdDocumentModal = ({
  open,
  onOpenChange,
  ...form
}: Omit<MccdDocumentFormProps, 'onClose'> & { open: boolean; onOpenChange: (open: boolean) => void }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-2xl">
      <MccdDocumentForm {...form} onClose={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
)
