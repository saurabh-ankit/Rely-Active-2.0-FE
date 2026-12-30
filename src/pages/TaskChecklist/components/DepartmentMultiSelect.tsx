import { ChevronDown } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

/** A dropdown of departments where several can be ticked. */
export function DepartmentMultiSelect({
  id,
  options,
  value,
  onChange,
  placeholder,
  names = options,
  invalid,
}: {
  id: string
  options: Array<{ id: string; name: string }>
  value: string[]
  onChange: (next: string[]) => void
  placeholder: string
  /** Where to look up the names of chosen departments that are not among the options. */
  names?: Array<{ id: string; name: string }>
  invalid?: boolean
}) {
  const label = value
    .map((v) => [...options, ...names].find((d) => d.id === v)?.name)
    .filter(Boolean)
    .join(', ')

  return (
    <Popover>
      <PopoverTrigger
        id={id}
        type="button"
        aria-invalid={invalid}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-white px-3 text-left text-sm sm:max-w-sm',
          invalid && 'border-rose-400',
        )}
      >
        <span className={cn('truncate', !label && 'text-muted-foreground')}>{label || placeholder}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-64 w-(--anchor-width) gap-0.5 overflow-y-auto p-1">
        {options.map((d) => (
          <span key={d.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
            <Checkbox
              id={`${id}-${d.id}`}
              checked={value.includes(d.id)}
              onCheckedChange={(c) => onChange(c === true ? [...value, d.id] : value.filter((v) => v !== d.id))}
            />
            <label htmlFor={`${id}-${d.id}`} className="min-w-0 flex-1 cursor-pointer truncate">
              {d.name}
            </label>
          </span>
        ))}
        {options.length === 0 && <p className="px-2 py-1.5 text-xs text-gray-500">No departments.</p>}
      </PopoverContent>
    </Popover>
  )
}
