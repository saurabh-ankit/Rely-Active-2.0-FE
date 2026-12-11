import { cn } from '@/lib/utils'

export const StoppedTag = ({ className }: { className?: string }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center rounded-full border border-red-300 bg-red-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-800',
      className,
    )}
  >
    Stopped
  </span>
)
