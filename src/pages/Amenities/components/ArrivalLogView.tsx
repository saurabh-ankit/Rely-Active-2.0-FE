import { useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, ShieldAlert, UserCheck } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useAmenityArrivalLog } from '@/hooks/react-query/amenityBookingHistory'

const PAGE_SIZE = 20

const ymdOffset = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const SELECT_TRIGGER =
  'h-9 w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 shadow-2xs sm:w-auto'

const ACTION_LABEL = { ALL: 'Check-ins and refusals', ARRIVED: 'Check-ins', REFUSED: 'Refused attempts' } as const
type ActionFilter = keyof typeof ACTION_LABEL

interface ArrivalLogViewProps {
  locationId: string
  amenityOptions?: Array<{ id: string; name: string }>
}

/** Residents checked in by Amenities Staff at the property, and refused attempts (read-only). */
export default function ArrivalLogView({ locationId, amenityOptions = [] }: ArrivalLogViewProps) {
  const [from, setFrom] = useState(() => ymdOffset(-7))
  const [to, setTo] = useState(() => ymdOffset(0))
  const [action, setAction] = useState<ActionFilter>('ALL')
  const [amenity, setAmenity] = useState('ALL')
  const [page, setPage] = useState(1)

  const { data, isFetching, isError } = useAmenityArrivalLog(locationId, {
    from,
    to,
    action: action === 'ALL' ? undefined : action,
    amenityId: amenity === 'ALL' ? undefined : amenity,
    page,
    pageSize: PAGE_SIZE,
  })
  const rows = data?.rows ?? []
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Card className="gap-0 rounded-2xl border-gray-200 bg-white p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <UserCheck className="h-3.5 w-3.5" /> Checked in
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-teal-700">{data?.summary.arrived ?? 0}</p>
        </Card>
        <Card className="gap-0 rounded-2xl border-gray-200 bg-white p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-xs text-gray-500">
            <ShieldAlert className="h-3.5 w-3.5" /> Refused attempts
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-rose-700">{data?.summary.refused ?? 0}</p>
        </Card>
      </div>

      <Card className="flex flex-col gap-2 rounded-2xl border-gray-200 bg-white p-3 shadow-sm sm:flex-row sm:flex-wrap sm:items-center">
        <div className="w-36">
          <DatePicker
            value={from}
            clearable={false}
            maxDate={to}
            onChange={(v) => {
              if (!v) return
              setFrom(v)
              setPage(1)
            }}
          />
        </div>
        <span className="text-xs text-gray-400">to</span>
        <div className="w-36">
          <DatePicker
            value={to}
            clearable={false}
            minDate={from}
            onChange={(v) => {
              if (!v) return
              setTo(v)
              setPage(1)
            }}
          />
        </div>
        {amenityOptions.length > 0 && (
          <Select
            value={amenity}
            onValueChange={(v) => {
              setAmenity(v || 'ALL')
              setPage(1)
            }}
          >
            <SelectTrigger aria-label="Amenity" className={SELECT_TRIGGER}>
              <SelectValue placeholder="All amenities">
                {(v: string) => (v === 'ALL' ? 'All amenities' : amenityOptions.find((a) => a.id === v)?.name)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All amenities</SelectItem>
              {amenityOptions.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select
          value={action}
          onValueChange={(v) => {
            setAction((v as ActionFilter) || 'ALL')
            setPage(1)
          }}
        >
          <SelectTrigger aria-label="Entries" className={SELECT_TRIGGER}>
            <SelectValue>{(v: string) => ACTION_LABEL[v as ActionFilter]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(ACTION_LABEL) as ActionFilter[]).map((k) => (
              <SelectItem key={k} value={k}>
                {ACTION_LABEL[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      <Card className="gap-0 overflow-hidden rounded-2xl border-gray-200 bg-white p-0 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-bold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Amenity</th>
                <th className="px-4 py-3">Resident</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 text-gray-700">{formatDateTime(row.at)}</td>
                  <td className="px-4 py-3 font-semibold text-gray-900">{row.amenityName ?? '—'}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{row.personName ?? '—'}</div>
                    {row.unitNumber && <div className="text-xs text-gray-500">Flat {row.unitNumber}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-gray-700">{row.code ?? '—'}</div>
                    <div className="text-[11px] text-gray-400">{row.method === 'QR' ? 'QR scan' : 'Typed number'}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{row.staffName}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                        row.action === 'ARRIVED'
                          ? 'border-teal-200 bg-teal-50 text-teal-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700',
                      )}
                    >
                      {row.action === 'ARRIVED' ? 'Checked in' : row.reasonLabel || 'Refused'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!data && isFetching && (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        )}
        {isError && !isFetching && (
          <p className="py-14 text-center text-sm text-rose-600">Could not load the arrival log. Please try again.</p>
        )}
        {data && rows.length === 0 && (
          <div className="py-14 text-center">
            <p className="text-sm font-semibold text-gray-700">No check-ins in this period</p>
            <p className="mt-1 text-xs text-gray-400">Amenities Staff check residents in from the staff app.</p>
          </div>
        )}

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-xs text-gray-500">
            <span>
              Page {page} of {pageCount}
              {isFetching && <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-gray-200 px-2.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-gray-200 px-2.5 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
