import { Download, FilterX, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { cn } from '@/lib/utils'
import { COLOR } from './analyticsConstants'
import { PRESETS, type DateRange, type RangePreset } from './dateRanges'

interface AnalyticsFiltersProps {
  preset: RangePreset
  range: DateRange
  onPreset: (preset: Exclude<RangePreset, 'custom'>) => void
  onRange: (change: Partial<DateRange>) => void
  /** The highlighted department, if any. */
  departmentLabel: string | null
  onClearDepartment: () => void
  /** Anything to reset: another period than all time, or a highlighted department. */
  canClear: boolean
  onClear: () => void
  /** Download the period as an .xlsx file. */
  onExport: () => void
  isExporting: boolean
  canExport: boolean
}

/** Period pills, the date range, the highlighted-department chip and Clear. */
const AnalyticsFilters = ({
  preset,
  range,
  onPreset,
  onRange,
  departmentLabel,
  onClearDepartment,
  canClear,
  onClear,
  onExport,
  isExporting,
  canExport,
}: AnalyticsFiltersProps) => (
  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
    <div role="group" aria-label="Period" className="flex flex-wrap items-center gap-2">
      {PRESETS.map((item) => {
        const active = preset === item.key
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            onClick={() => onPreset(item.key)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
              active
                ? 'text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900',
            )}
            style={active ? { backgroundColor: COLOR.navy, borderColor: COLOR.navy } : undefined}
          >
            {item.label}
          </button>
        )
      })}
    </div>

    <div className="flex flex-wrap items-center gap-2">
      {departmentLabel && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 py-1 pr-1.5 pl-3 text-xs font-semibold text-indigo-700">
          Department: <strong>{departmentLabel}</strong>
          <button
            type="button"
            aria-label="Clear department"
            onClick={onClearDepartment}
            className="rounded-full p-0.5 transition hover:bg-indigo-200/70"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
      <DatePicker
        value={range.start}
        onChange={(start) => onRange({ start })}
        maxDate={range.end || new Date()}
        placeholder="From date"
        className="w-[140px]"
      />
      <DatePicker
        value={range.end}
        onChange={(end) => onRange({ end })}
        minDate={range.start}
        placeholder="To date"
        className="w-[140px]"
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!canExport || isExporting}
        onClick={onExport}
        className="h-9 rounded-xl"
      >
        <Download className="mr-1.5 h-4 w-4" />
        {isExporting ? 'Exporting...' : 'Export'}
      </Button>
      {canClear && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <FilterX className="h-3.5 w-3.5" />
          Clear
        </button>
      )}
    </div>
  </div>
)

export default AnalyticsFilters
