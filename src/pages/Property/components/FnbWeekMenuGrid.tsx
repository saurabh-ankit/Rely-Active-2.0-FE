import { useEffect, useState, type DragEvent, type ReactNode } from 'react'
import { GripVertical, Move, Plus, Search, Utensils, X } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** One dish placed in a meal slot (regular menu item or special slot dish). */
export interface GridDish {
  id: string
  name: string
  /** Special slot dishes carry their own price. */
  price?: number | null
  imageUrl?: string | null
}

export interface PickerDish {
  id: string
  name: string
  category: string
  basePrice: number
}

/** Cells show this many dishes, then a "+N" chip that lists the rest. */
const VISIBLE = 2

type Tone = 'regular' | 'custom' | 'special'

const CHIP_TONE: Record<Tone, string> = {
  regular: 'border-gray-200/90 hover:border-gray-300',
  // Date-specific and special dishes keep a thin amber edge so they read apart
  custom: 'border-gray-200/90 border-l-amber-400 border-l-[3px]',
  special: 'border-amber-200 border-l-amber-400 border-l-[3px]',
}

export const DishChip = ({ dish, tone, onRemove }: { dish: GridDish; tone: Tone; onRemove?: () => void }) => (
  <span
    title={dish.price != null ? `${dish.name} · ₹${dish.price}` : dish.name}
    className={cn(
      'group/chip relative flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-lg border bg-white pr-2 pl-1 text-[11.5px] font-semibold text-gray-800 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition hover:shadow-[0_2px_6px_rgba(15,23,42,0.08)]',
      CHIP_TONE[tone],
    )}
  >
    {dish.imageUrl ? (
      <img src={dish.imageUrl} alt="" className="h-6 w-6 shrink-0 rounded-md object-cover" />
    ) : (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-50 text-orange-500">
        <Utensils className="h-3 w-3" />
      </span>
    )}
    <span className="truncate">{dish.name}</span>
    {dish.price != null && (
      <span className="shrink-0 rounded bg-amber-50 px-1 text-[10px] font-bold text-amber-700">₹{dish.price}</span>
    )}
    {onRemove && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onRemove()
        }}
        aria-label={`Remove ${dish.name}`}
        // Floats over the name on hover, so it takes no room from it
        className="absolute top-1/2 right-1 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md bg-white text-gray-400 opacity-0 shadow-[-8px_0_8px_white] transition group-hover/chip:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <X className="h-3 w-3" />
      </button>
    )}
  </span>
)

/** Searchable dish list in a popover: the click / keyboard alternative to dragging. */
export const DishPicker = ({
  dishes,
  onPick,
  trigger,
  title,
  triggerClassName,
}: {
  dishes: PickerDish[]
  onPick: (dishId: string) => void
  trigger: ReactNode
  title: string
  triggerClassName?: string
}) => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const list = q ? dishes.filter((d) => d.name.toLowerCase().includes(q)) : dishes
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      <PopoverTrigger
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded-lg text-[11px] font-semibold text-gray-400 transition hover:bg-[#005390]/5 hover:text-[#005390] focus-visible:ring-2 focus-visible:ring-[#005390]/30 focus-visible:outline-none',
          triggerClassName,
        )}
        aria-label={title}
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2" onClick={(e) => e.stopPropagation()}>
        <p className="px-1 pb-1.5 text-[11px] font-bold text-gray-500">{title}</p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dishes"
            className="h-8 rounded-lg pl-8 text-xs"
          />
        </div>
        <div className="mt-1.5 max-h-60 overflow-y-auto">
          {list.length === 0 ? (
            <p className="py-4 text-center text-xs text-gray-400">No dishes found</p>
          ) : (
            list.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  onPick(d.id)
                  setOpen(false)
                  setQuery('')
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#005390]/5"
              >
                <span className="truncate font-semibold text-gray-800">{d.name}</span>
                <span className="shrink-0 text-[10px] text-gray-400">₹{d.basePrice}</span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Drop target: highlights while a dish is dragged over it; nested children don't flicker it off. */
const useDropZone = (onDropDish: ((dishId: string) => void) | undefined) => {
  const [over, setOver] = useState(false)
  // A drag that ends anywhere (dropped elsewhere, cancelled) clears the highlight
  useEffect(() => {
    if (!over) return
    const clear = () => setOver(false)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [over])
  if (!onDropDish) return { over: false, props: {} }
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        if (!over) setOver(true)
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        setOver(false)
        const dishId = e.dataTransfer.getData('text/plain')
        if (dishId) onDropDish(dishId)
      },
    },
  }
}

/**
 * One meal slot on one day: two dishes, then "+N" for the rest. Editable cells take drops
 * and offer an Add picker; custom-date cells are read-only here (edited from the day header).
 */
export const MenuCell = ({
  dishes,
  tone,
  pickerDishes,
  onAdd,
  onRemove,
  addTitle,
  highlight,
  weekend,
  dragging = false,
  className,
  visible = VISIBLE,
}: {
  dishes: GridDish[]
  tone: Tone
  pickerDishes: PickerDish[]
  /** Absent: read-only cell. */
  onAdd?: (dishId: string) => void
  onRemove?: (id: string) => void
  addTitle: string
  /** Today's column. */
  highlight?: boolean
  /** Saturday / Sunday: a soft tint. */
  weekend?: boolean
  /** A dish is being dragged: outline the cells it can go into. */
  dragging?: boolean
  className?: string
  visible?: number
}) => {
  const drop = useDropZone(onAdd)
  const shown = dishes.slice(0, visible)
  const hidden = dishes.length - shown.length
  return (
    <div
      {...drop.props}
      className={cn(
        'group/cell flex min-w-0 flex-col gap-1.5 p-2 transition-colors',
        highlight ? 'bg-sky-50/70' : weekend ? 'bg-slate-50/60' : 'bg-white',
        dragging && onAdd && 'outline-2 -outline-offset-4 outline-[#005390]/30 outline-dashed',
        dragging && !onAdd && 'opacity-50',
        drop.over && 'bg-[#005390]/10 outline-none ring-2 ring-inset ring-[#005390]/50',
        className,
      )}
    >
      {shown.map((d) => (
        <DishChip key={d.id} dish={d} tone={tone} onRemove={onRemove ? () => onRemove(d.id) : undefined} />
      ))}
      {hidden > 0 && (
        <Popover>
          <PopoverTrigger className="h-6 w-fit cursor-pointer rounded-full bg-[#005390]/10 px-2.5 text-[11px] font-bold text-[#005390] transition hover:bg-[#005390]/15">
            +{hidden} more
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 space-y-1 p-2">
            <p className="px-0.5 pb-1 text-[11px] font-bold text-gray-500">{dishes.length} dishes</p>
            {dishes.map((d) => (
              <DishChip key={d.id} dish={d} tone={tone} onRemove={onRemove ? () => onRemove(d.id) : undefined} />
            ))}
          </PopoverContent>
        </Popover>
      )}
      {drop.over ? (
        <span className="flex h-8 items-center justify-center rounded-lg border-2 border-dashed border-[#005390] bg-white/80 text-[11px] font-bold text-[#005390]">
          Drop here
        </span>
      ) : dragging && onAdd ? (
        <span className="flex h-8 items-center justify-center text-[11px] font-semibold text-[#005390]/60">
          Drop here
        </span>
      ) : onAdd ? (
        <DishPicker
          dishes={pickerDishes}
          onPick={onAdd}
          title={addTitle}
          // Quiet until the cell is hovered, so a full week doesn't read as a wall of buttons
          triggerClassName={cn(
            'text-gray-300 group-hover/cell:text-[#005390] group-hover/cell:bg-[#005390]/5',
            dishes.length === 0 && 'border border-dashed border-gray-200 group-hover/cell:border-[#005390]/30',
          )}
          trigger={
            <>
              <Plus className="h-3.5 w-3.5" />
              <span className="opacity-0 transition group-hover/cell:opacity-100 group-focus-within/cell:opacity-100">
                Add
              </span>
            </>
          }
        />
      ) : dishes.length === 0 ? (
        <span className="flex h-6 items-center justify-center text-[11px] text-gray-300">—</span>
      ) : null}
    </div>
  )
}

/** Small dish row in the catalogue: drag it onto the grid. */
export const CatalogueDish = ({
  dish,
  imageUrl,
  draggable,
  onDragChange,
}: {
  dish: PickerDish
  imageUrl: string | null
  draggable: boolean
  /** True when this dish starts being dragged, false when the drag ends. */
  onDragChange?: (dragging: boolean) => void
}) => (
  <div
    draggable={draggable}
    onDragStart={(e) => {
      e.dataTransfer.setData('text/plain', dish.id)
      e.dataTransfer.effectAllowed = 'copy'
      onDragChange?.(true)
    }}
    onDragEnd={() => onDragChange?.(false)}
    title={draggable ? 'Drag onto a meal slot' : undefined}
    className={cn(
      'group flex items-center gap-2.5 rounded-xl border border-gray-200/80 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition',
      draggable &&
        'cursor-grab hover:-translate-y-px hover:border-[#005390]/30 hover:shadow-[0_4px_12px_rgba(0,83,144,0.10)] active:cursor-grabbing',
    )}
  >
    {draggable && (
      <GripVertical className="-mr-1 h-4 w-4 shrink-0 text-gray-300 transition group-hover:text-[#005390]" />
    )}
    {imageUrl ? (
      <img src={imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
    ) : (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-500">
        <Utensils className="h-3.5 w-3.5" />
      </span>
    )}
    <div className="min-w-0 flex-1">
      <p className="truncate text-[13px] font-semibold text-gray-900">{dish.name}</p>
      <p className="truncate text-[11px] capitalize text-gray-500">{dish.category.replace(/_/g, ' ')}</p>
    </div>
    <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
      ₹{dish.basePrice}
    </span>
  </div>
)

/**
 * The dish list beside the week grid and in the date dialog: search, category pills, a drag
 * hint and draggable dish cards.
 */
export const DishCatalogue = <D extends PickerDish>({
  dishes,
  categories,
  query,
  onQueryChange,
  category,
  onCategoryChange,
  canDrag,
  onDragChange,
  imageOf,
  className,
}: {
  /** Already filtered by query and category. */
  dishes: D[]
  /** Only the categories that have dishes; 'all' first. */
  categories: Array<{ label: string; value: string }>
  query: string
  onQueryChange: (q: string) => void
  category: string
  onCategoryChange: (c: string) => void
  canDrag: boolean
  onDragChange?: (dragging: boolean) => void
  imageOf: (dish: D) => string | null
  className?: string
}) => (
  <aside
    className={cn(
      'flex min-h-0 flex-col gap-3 rounded-2xl bg-gradient-to-b from-slate-50 to-gray-50/40 p-3 ring-1 ring-gray-200/70',
      className,
    )}
  >
    <div className="flex items-center justify-between px-0.5">
      <h3 className="text-sm font-bold text-gray-900">Dish catalogue</h3>
      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-gray-600 ring-1 ring-gray-200">
        {dishes.length}
      </span>
    </div>
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
      <Input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Search dishes"
        className="h-9 rounded-xl border-gray-200 bg-white pl-8 text-xs"
      />
    </div>
    <div className="flex flex-wrap gap-1.5">
      {categories.map((cat) => (
        <button
          key={cat.value}
          type="button"
          onClick={() => onCategoryChange(cat.value)}
          className={cn(
            'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition',
            category === cat.value
              ? 'bg-[#005390] text-white shadow-sm'
              : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:text-[#005390] hover:ring-[#005390]/30',
          )}
        >
          {cat.value === 'all' ? 'All' : cat.label}
        </button>
      ))}
    </div>
    {canDrag && (
      <div className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#005390]/10 to-sky-100/60 px-2.5 py-2 text-[11px] leading-snug text-[#005390]">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs">
          <Move className="h-3.5 w-3.5" />
        </span>
        <span>
          <b>Drag &amp; drop</b> a dish onto a meal slot, or use <b>+ Add</b>.
        </span>
      </div>
    )}
    <div className="-mr-1 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 max-lg:max-h-72">
      {dishes.length === 0 ? (
        <p className="py-6 text-center text-xs text-gray-400">No dishes found.</p>
      ) : (
        dishes.map((dish) => (
          <CatalogueDish
            key={dish.id}
            dish={dish}
            imageUrl={imageOf(dish)}
            draggable={canDrag}
            onDragChange={onDragChange}
          />
        ))
      )}
    </div>
  </aside>
)
