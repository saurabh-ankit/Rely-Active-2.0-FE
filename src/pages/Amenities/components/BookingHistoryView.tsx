import { useEffect, useState } from 'react'
import {
  CalendarCheck2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  Loader2,
  QrCode,
  ReceiptText,
  Search,
  UserCheck,
  XCircle,
} from 'lucide-react'
import { toDataURL } from 'qrcode'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { DatePicker } from '@/components/ui/date-picker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { InfoList } from '@/components/common/DetailPanel'
import { cn } from '@/lib/utils'
import { useAmenityBookingHistory } from '@/hooks/react-query/amenityBookingHistory'
import type { BookingHistoryRow, BookingHistoryStatus } from '@/lib/services/amenitySlotService'

const PAGE_SIZE = 20

const ymdOffset = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const formatDay = (ymd: string) =>
  new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** "1 Nov 2026" or "1 Nov – 3 Nov 2026" (check-out date for stays). */
const dateLabel = (row: BookingHistoryRow) => {
  const end = row.checkOutDate ?? (row.lastDate !== row.date ? row.lastDate : null)
  return end ? `${formatDay(row.date)} → ${formatDay(end)}` : formatDay(row.date)
}

const flatLabel = (row: BookingHistoryRow) =>
  [row.blockName, row.floorName, row.unitNumber ? `Flat ${row.unitNumber}` : null].filter(Boolean).join(' · ') || null

const STATUS_STYLE: Record<BookingHistoryStatus, { label: string; className: string }> = {
  UPCOMING: { label: 'Upcoming', className: 'border-sky-200 bg-sky-50 text-sky-700' },
  IN_RIDE: { label: 'In ride', className: 'border-teal-200 bg-teal-50 text-teal-700' },
  COMPLETED: { label: 'Completed', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  CANCELLED: { label: 'Cancelled', className: 'border-rose-200 bg-rose-50 text-rose-700' },
}

const StatusBadge = ({ status }: { status: BookingHistoryStatus }) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      STATUS_STYLE[status].className,
    )}
  >
    {STATUS_STYLE[status].label}
  </span>
)

const SELECT_TRIGGER =
  'h-9 w-full cursor-pointer rounded-xl border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 shadow-2xs sm:w-auto'

interface BookingHistoryViewProps {
  locationId: string
  /** null = every amenity at the property (shows the amenity filter and column). */
  amenityId: string | null
  /** Slot-bookable amenities, for the amenity filter on the all-amenities page. */
  amenityOptions?: Array<{ id: string; name: string }>
}

/** Read-only list of amenity bookings with filters, totals and a details panel. */
export default function BookingHistoryView({ locationId, amenityId, amenityOptions = [] }: BookingHistoryViewProps) {
  const [from, setFrom] = useState(() => ymdOffset(-30))
  const [to, setTo] = useState(() => ymdOffset(30))
  const [status, setStatus] = useState<BookingHistoryStatus | 'ALL'>('ALL')
  const [amenityFilter, setAmenityFilter] = useState<string>('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<BookingHistoryRow | null>(null)
  const [qrImage, setQrImage] = useState<string | null>(null)
  const [qrLoading, setQrLoading] = useState(false)

  // Search as you type, without a request per key
  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(id)
  }, [searchInput])

  useEffect(() => {
    const code = selected?.qrCode || null
    if (!code) {
      const handle = window.setTimeout(() => {
        setQrImage(null)
        setQrLoading(false)
      }, 0)
      return () => window.clearTimeout(handle)
    }
    let cancelled = false
    const loadingHandle = window.setTimeout(() => setQrLoading(true), 0)
    toDataURL(code, { width: 260, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrImage(url)
      })
      .catch(() => {
        if (!cancelled) setQrImage(null)
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false)
      })
    return () => {
      cancelled = true
      window.clearTimeout(loadingHandle)
    }
  }, [selected?.qrCode])

  const downloadSelectedQr = () => {
    if (!selected?.bookingRef || !qrImage) return
    const link = document.createElement('a')
    link.href = qrImage
    link.download = `amenity-booking-${selected.bookingRef}.png`
    link.click()
  }

  const showAmenity = amenityId === null
  const effectiveAmenity = amenityId ?? (amenityFilter === 'ALL' ? null : amenityFilter)
  const { data, isFetching, isError } = useAmenityBookingHistory(locationId, effectiveAmenity, {
    from,
    to,
    status: status === 'ALL' ? undefined : status,
    search: search || undefined,
    page,
    pageSize: PAGE_SIZE,
  })

  const rows = data?.rows ?? []
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const summary = data?.summary

  const tiles = [
    { label: 'Total bookings', value: summary?.total ?? 0, icon: ReceiptText, tone: 'text-gray-900' },
    { label: 'Upcoming', value: summary?.upcoming ?? 0, icon: CalendarClock, tone: 'text-sky-700' },
    { label: 'In ride', value: summary?.arrived ?? 0, icon: UserCheck, tone: 'text-teal-700' },
    { label: 'Completed', value: summary?.completed ?? 0, icon: CalendarCheck2, tone: 'text-emerald-700' },
    { label: 'Cancelled', value: summary?.cancelled ?? 0, icon: XCircle, tone: 'text-rose-700' },
    { label: 'Charges', value: rupees(summary?.charges ?? 0), icon: IndianRupee, tone: 'text-[#005390]' },
  ]

  return (
    <div className="space-y-4">
      {/* Totals for the range */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <Card key={t.label} className="gap-0 rounded-2xl border-gray-200 bg-white p-4 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs text-gray-500">
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </p>
            <p className={cn('mt-1 text-2xl font-bold tabular-nums', t.tone)}>{t.value}</p>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="flex flex-col gap-3 rounded-2xl border-gray-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search resident, flat or booking number"
            className="h-9 rounded-xl border-gray-200 pl-9 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          {showAmenity && (
            <Select
              value={amenityFilter}
              onValueChange={(v) => {
                setAmenityFilter(v || 'ALL')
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
            value={status}
            onValueChange={(v) => {
              setStatus((v as BookingHistoryStatus | 'ALL') || 'ALL')
              setPage(1)
            }}
          >
            <SelectTrigger aria-label="Status" className={SELECT_TRIGGER}>
              <SelectValue placeholder="All statuses">
                {(v: string) => (v === 'ALL' ? 'All statuses' : STATUS_STYLE[v as BookingHistoryStatus]?.label)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              <SelectItem value="UPCOMING">Upcoming</SelectItem>
              <SelectItem value="IN_RIDE">In ride</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* List */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-gray-200 bg-white p-0 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-bold uppercase tracking-wide text-gray-500">
              <tr>
                {showAmenity && <th className="px-4 py-3">Amenity</th>}
                <th className="px-4 py-3">Date &amp; time</th>
                <th className="px-4 py-3">Booked for</th>
                <th className="px-4 py-3">Booked by</th>
                <th className="px-4 py-3 text-right">Charge</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  tabIndex={0}
                  onClick={() => setSelected(row)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelected(row)
                    }
                  }}
                  className="cursor-pointer transition-colors hover:bg-[#005390]/[0.03] focus-visible:bg-[#005390]/[0.05] focus-visible:outline-none"
                >
                  {showAmenity && <td className="px-4 py-3 font-semibold text-gray-900">{row.amenityName}</td>}
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{dateLabel(row)}</div>
                    <div className="text-xs text-gray-500">{row.timeLabel}</div>
                    {row.bookingRef && (
                      <div className="mt-0.5 font-mono text-[11px] text-gray-400">{row.bookingRef}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-gray-900">
                      {row.personName}
                      {row.relation && (
                        <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                          {row.relation}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500">{flatLabel(row) ?? '—'}</div>
                    {row.vehicleName ? (
                      <div className="text-xs text-gray-500">
                        {row.vehicleName}
                        {row.vehicleNumber ? ` (${row.vehicleNumber})` : ''}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{row.bookedBy}</td>
                  <td
                    className={cn(
                      'px-4 py-3 text-right font-semibold tabular-nums',
                      row.status === 'CANCELLED' ? 'text-gray-400 line-through' : 'text-gray-900',
                    )}
                  >
                    {row.chargeAmount != null ? rupees(row.chargeAmount) : <span className="text-gray-400">Free</span>}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!data && isFetching && (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading bookings…
          </div>
        )}
        {isError && !isFetching && (
          <p className="py-14 text-center text-sm text-rose-600">Could not load bookings. Please try again.</p>
        )}
        {data && rows.length === 0 && (
          <div className="py-14 text-center">
            <p className="text-sm font-semibold text-gray-700">No bookings found</p>
            <p className="mt-1 text-xs text-gray-400">Try a wider date range or clear the filters.</p>
          </div>
        )}

        {/* Paging */}
        {total > 0 && (
          <div className="flex flex-col items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-xs text-gray-500 sm:flex-row">
            <span>
              Showing <b className="text-gray-900">{(page - 1) * PAGE_SIZE + 1}</b>–
              <b className="text-gray-900">{Math.min(page * PAGE_SIZE, total)}</b> of{' '}
              <b className="text-gray-900">{total}</b> bookings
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
              <span className="px-2 font-semibold text-gray-700">
                Page {page} of {pageCount}
              </span>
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

      {/* Details */}
      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
          {selected && (
            <>
              <SheetHeader className="border-b border-gray-100 px-5 py-4">
                <SheetTitle className="text-base font-bold text-gray-900">{selected.amenityName}</SheetTitle>
                <SheetDescription className="text-xs text-gray-500">
                  {dateLabel(selected)} · {selected.timeLabel}
                </SheetDescription>
                <div className="pt-1">
                  <StatusBadge status={selected.status} />
                </div>
              </SheetHeader>
              <div className="overflow-y-auto px-5 py-3">
                <InfoList
                  rows={[
                    ['Booking number', selected.bookingRef],
                    ['Booked for', selected.personName],
                    ['Relation', selected.relation],
                    ['Household', selected.householdName],
                    ['Flat', flatLabel(selected)],
                    ['Vehicle', selected.vehicleName],
                    ['Vehicle number', selected.vehicleNumber],
                    ['Driver', selected.driverName],
                    [
                      selected.bookingUnit === 'NIGHT'
                        ? 'Nights'
                        : selected.bookingUnit === 'FULL_DAY'
                          ? 'Days'
                          : 'Slots',
                      String(selected.unitCount),
                    ],
                    ['Price', selected.unitPrice != null ? rupees(selected.unitPrice) : 'Free'],
                    ['Charge', selected.chargeAmount != null ? rupees(selected.chargeAmount) : 'Free'],
                    ['Booked by', selected.bookedBy],
                    ['Booked on', formatDateTime(selected.createdAt)],
                    ...(selected.status === 'CANCELLED'
                      ? ([
                          ['Cancelled by', selected.cancelledBy],
                          ['Cancelled on', selected.cancelledAt ? formatDateTime(selected.cancelledAt) : null],
                        ] as Array<[string, string | null]>)
                      : []),
                    ...(selected.arrivedAt
                      ? ([
                          [
                            selected.amenityKind === 'TRANSPORTATION' ? 'Ride started' : 'Arrived',
                            formatDateTime(selected.arrivedAt),
                          ],
                          [
                            selected.amenityKind === 'TRANSPORTATION' ? 'Ride started by' : 'Checked in by',
                            selected.arrivedBy,
                          ],
                          [
                            selected.amenityKind === 'TRANSPORTATION' ? 'Ride started with' : 'Checked in with',
                            selected.arrivalMethod === 'QR' ? 'QR code' : 'Booking number',
                          ],
                        ] as Array<[string, string | null]>)
                      : []),
                    ...(selected.rideCompletedAt
                      ? ([
                          ['Ride completed', formatDateTime(selected.rideCompletedAt)],
                          ['Ride completed by', selected.rideCompletedBy || null],
                        ] as Array<[string, string | null]>)
                      : []),
                    ['Notes', selected.notes],
                  ]}
                />
                {selected.qrCode && (
                  <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                        <QrCode className="h-4 w-4" /> Booking QR
                      </p>
                      <button
                        type="button"
                        onClick={downloadSelectedQr}
                        disabled={!qrImage || qrLoading}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                    </div>
                    <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-dashed border-gray-200 bg-white p-3">
                      {qrLoading ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                      ) : qrImage ? (
                        <img src={qrImage} alt="Booking QR" className="h-52 w-52 object-contain" />
                      ) : (
                        <p className="text-xs text-gray-500">Could not render QR image.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
