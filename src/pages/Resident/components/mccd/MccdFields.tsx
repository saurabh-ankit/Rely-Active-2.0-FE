import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { MccdDocumentFields } from '@/lib/types/lifeRecord'
import { cn, getFileUrl } from '@/lib/utils'
import { FIELDS } from './mccdFieldConfig'

interface MccdFieldsProps {
  values: MccdDocumentFields
  onChange: (key: keyof MccdDocumentFields, value: string) => void
  onFile: (file: File | null) => void
  isEditing: boolean
  /** Fields filled by the system, which stay disabled while editing. */
  isLocked: (key: keyof MccdDocumentFields) => boolean
  /** Fields marked as mandatory, besides the certificate file. */
  required?: Array<keyof MccdDocumentFields>
  savedFile?: { url: string; name: string } | null
  /** Limits for the date and time inputs. */
  limits?: Partial<Record<keyof MccdDocumentFields, { min?: string | undefined; max?: string | undefined }>>
  className?: string
}

const Required = () => <span className="font-bold text-red-500"> *</span>

/** The certificate's inputs, shared by the MCCD modal and the hospital return screen. */
export const MccdFields = ({
  values,
  onChange,
  onFile,
  isEditing,
  isLocked,
  required = [],
  savedFile,
  limits,
  className,
}: MccdFieldsProps) => (
  <div className={cn('grid gap-3 sm:grid-cols-2', className)}>
    {FIELDS.map(({ key, label, type, placeholder, maxLength, wide }) => (
      <div key={key} className={cn('space-y-1.5', wide && 'sm:col-span-2')}>
        <Label htmlFor={`mccd-${key}`}>
          {label}
          {required.includes(key) && <Required />}
        </Label>
        {type === 'textarea' ? (
          <Textarea
            id={`mccd-${key}`}
            rows={3}
            maxLength={maxLength}
            disabled={isLocked(key) || !isEditing}
            value={values[key]}
            onChange={(e) => onChange(key, e.target.value)}
          />
        ) : (
          <Input
            id={`mccd-${key}`}
            type={type ?? 'text'}
            maxLength={maxLength}
            placeholder={isEditing ? placeholder : '—'}
            disabled={isLocked(key) || !isEditing}
            value={values[key]}
            onChange={(e) => onChange(key, e.target.value)}
            {...limits?.[key]}
          />
        )}
      </div>
    ))}
    <div className="space-y-1.5 sm:col-span-2">
      <Label htmlFor="mccd-certificate-file">
        Death Certificate File
        <Required />
      </Label>
      {isEditing && (
        <Input
          id="mccd-certificate-file"
          type="file"
          required={!savedFile}
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      )}
      {savedFile ? (
        <p className="text-xs text-gray-500">
          Currently uploaded:{' '}
          <a
            href={getFileUrl(savedFile.url)}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#005390] hover:underline"
          >
            View File
          </a>{' '}
          ({savedFile.name})
        </p>
      ) : (
        !isEditing && <p className="text-xs text-gray-500">No file uploaded</p>
      )}
    </div>
  </div>
)
