import React, { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ChevronLeft, ChevronRight, ClipboardList, Clock, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useResidentHandoffNotesQuery } from '@/hooks/react-query/resident'
import type { HandoffNote } from '@/lib/types/handoffNote'
import { ClinicalCard, ClinicalEmptyState, ClinicalErrorBanner, ClinicalLoadingState } from './ClinicalShared'

const PAGE_SIZE = 10

const at = (iso: string | null | undefined, pattern: string) => {
  if (!iso) return ''
  try {
    return format(parseISO(iso), pattern)
  } catch {
    return ''
  }
}

/** "Night shift (8:00 PM – 8:00 AM)" */
const shiftText = (note: HandoffNote) =>
  note.shiftStartAt
    ? `${note.shiftName ? `${note.shiftName} shift` : 'Shift'} (${at(note.shiftStartAt, 'h:mm a')} – ${at(note.shiftEndAt, 'h:mm a')})`
    : 'Written outside a shift'

const HandoffNoteRow: React.FC<{ note: HandoffNote; onPreview: (url: string) => void }> = ({ note, onPreview }) => {
  const edited = !!note.updatedAt && !!note.createdAt && note.updatedAt !== note.createdAt
  return (
    <div className="rounded-2xl border border-gray-200/80 bg-white p-4 space-y-2.5 dark:border-gray-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-[#005390] dark:bg-sky-950/50 dark:text-sky-300">
            <UserRound className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-gray-900 dark:text-white">{note.authorName || 'Nurse'}</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">Nurse · {shiftText(note)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">{at(note.createdAt, 'dd MMM yyyy')}</p>
          <p className="flex items-center justify-end gap-1 text-[11px] text-gray-500 dark:text-gray-400">
            <Clock className="h-3 w-3" />
            {at(note.createdAt, 'h:mm a')}
            {edited ? ` · edited ${at(note.updatedAt, 'h:mm a')}` : ''}
          </p>
        </div>
      </div>
      <p className="whitespace-pre-wrap text-sm text-gray-800 dark:text-gray-200">{note.note}</p>
      {note.voiceNotes[0]?.url && (
        <audio controls src={note.voiceNotes[0].url} className="h-9 w-full max-w-md">
          <track kind="captions" />
        </audio>
      )}
      {note.photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {note.photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => onPreview(photo.url)}
              className="cursor-pointer"
              aria-label="Open photo"
            >
              <img src={photo.url} alt="Handoff attachment" className="h-16 w-16 rounded-xl object-cover bg-gray-100" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Sidebar tab: every handoff note, newest first, with a date filter and pages. */
export const HandoffNotesTab: React.FC<{ subjectId: string }> = ({ subjectId }) => {
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const query = useResidentHandoffNotesQuery(subjectId, { date: date || undefined, page, limit: PAGE_SIZE })
  const notes = query.data?.notes ?? []
  const pagination = query.data?.pagination

  return (
    <>
      <ClinicalCard
        icon={ClipboardList}
        iconClassName="text-[#005390]"
        title="Nurse Handoff Notes"
        {...(pagination ? { count: pagination.total } : {})}
        action={
          <div className="flex items-center gap-2">
            {date && (
              <Button
                type="button"
                variant="link"
                onClick={() => {
                  setDate('')
                  setPage(1)
                }}
                className="h-auto p-0 text-xs font-bold text-[#005390]"
              >
                Show all dates
              </Button>
            )}
            <DatePicker
              value={date}
              onChange={(value) => {
                setDate(value)
                setPage(1)
              }}
              maxDate={new Date()}
              placeholder="Filter by date"
              className="h-9 w-[170px] rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 shadow-2xs dark:border-gray-700 dark:bg-slate-800 dark:text-gray-200"
            />
          </div>
        }
      >
        {query.isLoading ? (
          <ClinicalLoadingState label="Loading handoff notes..." />
        ) : query.isError ? (
          <ClinicalErrorBanner message="Handoff notes could not be loaded." />
        ) : notes.length === 0 ? (
          <ClinicalEmptyState
            icon={ClipboardList}
            title={date ? 'No handoff notes on this date' : 'No handoff notes yet'}
            description="Nurses write handoff notes for the next shift from the staff app."
          />
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <HandoffNoteRow key={note.id} note={note} onPreview={setPreviewUrl} />
            ))}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 dark:border-gray-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || query.isFetching}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-xl"
            >
              <ChevronLeft className="h-4 w-4" />
              Newer
            </Button>
            <span className="text-xs text-gray-500">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages || query.isFetching}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-xl"
            >
              Older
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </ClinicalCard>

      <Dialog open={!!previewUrl} onOpenChange={(next) => !next && setPreviewUrl(null)}>
        <DialogContent className="max-w-[min(92vw,720px)] sm:max-w-[720px] rounded-2xl p-3">
          <DialogHeader className="sr-only">
            <DialogTitle>Handoff photo</DialogTitle>
          </DialogHeader>
          {previewUrl && (
            <img src={previewUrl} alt="Handoff attachment" className="max-h-[78vh] w-full object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export default HandoffNotesTab
