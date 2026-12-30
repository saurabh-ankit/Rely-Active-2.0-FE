import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { pct } from './dashboardUtils'

/** A pill group in a grey tray; the active pill is navy. Used for periods, departments and status filters. */
export function PillGroup<T extends string | number>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: ReadonlyArray<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/70 bg-slate-100 p-1',
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-xs transition',
            o.value === value
              ? 'bg-[#0F172A] font-semibold text-white shadow-sm'
              : 'font-medium text-slate-600 hover:text-slate-900',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const KPI_TONES = {
  slate: {
    card: 'border-slate-200 bg-white',
    label: 'text-slate-500',
    value: 'text-[#0F172A]',
    icon: 'bg-slate-100 text-slate-600',
  },
  emerald: {
    card: 'border-slate-200 bg-white',
    label: 'text-slate-500',
    value: 'text-[#0F172A]',
    icon: 'bg-emerald-50 text-[#10B981]',
  },
  indigo: {
    card: 'border-slate-200 bg-white',
    label: 'text-slate-500',
    value: 'text-[#0F172A]',
    icon: 'bg-indigo-50 text-[#4F46E5]',
  },
  amber: {
    card: 'border-amber-200/80 bg-white',
    label: 'text-amber-700',
    value: 'text-[#F59E0B]',
    icon: 'bg-amber-50 text-[#F59E0B]',
  },
  rose: {
    card: 'border-rose-200 bg-rose-50/40 hover:bg-rose-50/80',
    label: 'text-rose-700',
    value: 'text-[#F43F5E]',
    icon: 'bg-rose-100 text-[#F43F5E]',
  },
} as const

/** A KPI card: small caps label, big number, an icon tile and a footer line. Clickable when `onClick` is given. */
export function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  footer,
  onClick,
}: {
  label: string
  value: ReactNode
  icon: LucideIcon
  tone: keyof typeof KPI_TONES
  footer?: ReactNode
  onClick?: () => void
}) {
  const t = KPI_TONES[tone]
  const body = (
    <>
      <div className="flex w-full items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn('flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase', t.label)}>
            {tone === 'rose' && <span className="size-2 animate-pulse rounded-full bg-[#F43F5E]" aria-hidden />}
            {label}
          </p>
          <p className={cn('mt-1 text-3xl font-extrabold tabular-nums', t.value)}>{value}</p>
        </div>
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', t.icon)}>
          <Icon className="size-5" />
        </span>
      </div>
      {footer && <div className="mt-3 text-xs text-slate-500">{footer}</div>}
    </>
  )
  const base = cn('flex flex-col justify-between rounded-2xl border p-5 text-left shadow-sm transition', t.card)
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(base, 'group cursor-pointer')}>
      {body}
    </button>
  ) : (
    <div className={base}>{body}</div>
  )
}

/** A white card with an optional title block; the sample design's panels. */
export function Card2({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm', className)}>
      {title && (
        <header className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export function RateBar({ rate }: { rate: number }) {
  const tone = rate >= 90 ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <span
          className={cn('block h-full rounded-full', tone)}
          style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
        />
      </span>
      <span className="w-10 text-right text-xs font-bold tabular-nums">{pct(rate)}</span>
    </span>
  )
}
