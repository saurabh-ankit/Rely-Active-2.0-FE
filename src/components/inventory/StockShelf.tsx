import { useEffect, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, ShoppingBasket, Truck, X } from 'lucide-react'
import type { CenterItem, StockTransaction } from '@/lib/types/centerInventory'
import { getStockMovement, setStockMovement, subscribeStockMovement } from './stockMovement'
import { ProductUnit } from './PackArt'
import { packsOf, toneOf, type Tone } from './shelfLayout'
import { useStockPulses, type Pulse } from './useStockPulses'

/* ------------------------------------------------------------------ */
/* Shelf view                                                          */
/* ------------------------------------------------------------------ */

/** Packs drawn per bay; anything beyond shows as "+N". */
const MAX_UNITS = 12
const tagClass: Record<Tone, string> = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  low: 'border-amber-200 bg-amber-50 text-amber-800',
  out: 'border-red-200 bg-red-50 text-red-700',
}
const dotClass: Record<Tone, string> = { ok: 'bg-emerald-500', low: 'bg-amber-500', out: 'bg-red-500' }

export function StockShelf({ items, onSelect }: { items: CenterItem[]; onSelect: (id: string) => void }) {
  const pulses = useStockPulses(items)

  return (
    <div className="rounded-2xl border border-slate-300 bg-gradient-to-b from-slate-100 to-slate-200/70 p-2 shadow-inner dark:border-slate-700 dark:from-slate-800 dark:to-slate-900">
      {/* Rack: side posts + rows of bays; each bay draws its own plank so planks join across a row. */}
      <div className="relative rounded-xl border-x-[6px] border-slate-400 bg-[repeating-linear-gradient(90deg,transparent_0_23px,rgba(100,116,139,0.06)_23px_24px)] px-1 pt-3 dark:border-slate-600">
        <div className="grid grid-cols-2 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {items.map((item, index) => (
            <Bay key={item.id} item={item} index={index} pulse={pulses[item.id]} onSelect={() => onSelect(item.id)} />
          ))}
        </div>
      </div>
      <div className="mx-auto mt-1 flex justify-between px-3">
        <span className="h-2 w-3 rounded-b bg-slate-400 dark:bg-slate-600" />
        <span className="h-2 w-3 rounded-b bg-slate-400 dark:bg-slate-600" />
      </div>
    </div>
  )
}

function Bay({
  item,
  index,
  pulse,
  onSelect,
}: {
  item: CenterItem
  index: number
  pulse?: Pulse
  onSelect: () => void
}) {
  const packs = packsOf(item.quantity, item.packQuantity)
  const units = Math.min(MAX_UNITS, packs)
  const overflow = packs - units
  const tone = toneOf(item)
  const deltaPacks = pulse ? packsOf(Math.abs(pulse.delta), item.packQuantity) : 0
  const incoming = (pulse?.delta ?? 0) > 0
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${item.name}: ${item.stockDisplay}`}
      className="group relative flex min-w-0 cursor-pointer flex-col items-stretch text-left outline-none focus-visible:ring-2 focus-visible:ring-[#005390] rounded-md"
    >
      {/* Glow when stock moved */}
      <AnimatePresence>
        {pulse && (
          <motion.span
            key={pulse.key}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.6, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.2 }}
            className={`pointer-events-none absolute inset-x-1 -top-1 bottom-6 rounded-lg ${
              incoming ? 'bg-emerald-400/15 ring-2 ring-emerald-400/60' : 'bg-rose-400/15 ring-2 ring-rose-400/60'
            }`}
          />
        )}
      </AnimatePresence>

      {/* Moved-quantity chip */}
      <AnimatePresence>
        {pulse && (
          <motion.span
            key={`chip-${pulse.key}`}
            initial={{ opacity: 0, y: incoming ? -4 : 10, scale: 0.8 }}
            animate={{ opacity: 1, y: incoming ? -18 : -10, scale: 1 }}
            exit={{ opacity: 0, y: -28 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className={`absolute left-1/2 top-0 z-10 -translate-x-1/2 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow ${
              incoming ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            {incoming ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />}
            {incoming ? '+' : '−'}
            {deltaPacks} {item.packType}
            {deltaPacks === 1 ? '' : 's'}
          </motion.span>
        )}
      </AnimatePresence>

      {/* Products standing on the plank */}
      <div className="relative flex h-[74px] flex-wrap-reverse content-start items-end justify-center gap-x-0.5 overflow-visible px-2">
        <AnimatePresence initial>
          {Array.from({ length: units }, (_, i) => (
            <motion.span
              key={i}
              layout
              initial={{ y: -70, opacity: 0, rotate: -8 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              exit={{ x: 70, y: -6, opacity: 0, rotate: 14, transition: { duration: 0.5, delay: (units - i) * 0.04 } }}
              transition={{
                type: 'spring',
                stiffness: 420,
                damping: 20,
                delay: pulse ? i * 0.05 : index * 0.05 + i * 0.03,
              }}
              className="inline-flex transition-transform group-hover:-translate-y-0.5"
            >
              <ProductUnit packType={item.packType} colorKey={item.name} size={units > 8 ? 24 : 30} />
            </motion.span>
          ))}
        </AnimatePresence>
        {overflow > 0 && (
          <span className="absolute right-1 top-0 rounded-full bg-slate-700/85 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
            +{overflow}
          </span>
        )}
        {units === 0 && (
          <span className="mb-1 flex h-9 w-full items-center justify-center rounded-md border border-dashed border-slate-400/70 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Empty
          </span>
        )}
      </div>

      {/* Plank */}
      <span className="relative block h-2.5 bg-gradient-to-b from-[#e7d3b5] via-[#c9a77c] to-[#8f6a43] shadow-[0_4px_6px_-2px_rgba(0,0,0,0.3)] dark:from-[#6b5238] dark:via-[#54402c] dark:to-[#3a2c1e]" />

      {/* Shelf tag */}
      <span
        className={`mx-1.5 -mt-0.5 flex min-w-0 flex-col rounded-b-md border border-t-0 px-2 py-1 transition-colors group-hover:brightness-95 ${tagClass[tone]}`}
      >
        <span className="flex min-w-0 items-center gap-1">
          <span className={`size-1.5 shrink-0 rounded-full ${dotClass[tone]}`} />
          <span className="truncate text-[11px] font-semibold">{item.name}</span>
        </span>
        <span className="truncate text-[10px] tabular-nums opacity-80">{item.stockDisplay}</span>
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Stock movement overlay                                              */
/* ------------------------------------------------------------------ */

/** Mount once per page; plays after Stock In / PO receive / Assign Items. */
export function StockMovementHost() {
  const tx = useSyncExternalStore(subscribeStockMovement, getStockMovement)
  useEffect(() => () => setStockMovement(null), [])
  return (
    <AnimatePresence>
      {tx && <MovementScene key={tx.id} tx={tx} onDone={() => setStockMovement(null)} />}
    </AnimatePresence>
  )
}

function MovementScene({ tx, onDone }: { tx: StockTransaction; onDone: () => void }) {
  const reduced = useReducedMotion()
  const incoming = tx.transactionType !== 'issue'
  const duration = reduced ? 1600 : 3200
  const lines = (tx.items ?? []).slice(0, 4)
  const extraLines = Math.max(0, (tx.items?.length ?? 0) - lines.length)

  useEffect(() => {
    const timer = setTimeout(onDone, duration)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDone()
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [duration, onDone])

  const who = incoming
    ? tx.supplier?.name
      ? `from ${tx.supplier.name}`
      : ''
    : tx.recipientName
      ? `to ${tx.recipientName}`
      : ''

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onDone}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/25 px-4 backdrop-blur-[2px]"
    >
      <motion.div
        initial={{ y: 24, scale: 0.96 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 12, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[560px] overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <button
          type="button"
          onClick={onDone}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <X className="size-4" />
        </button>

        {/* Scene */}
        <div className="relative h-[190px] overflow-hidden bg-gradient-to-b from-sky-50 to-slate-100 dark:from-slate-800 dark:to-slate-900">
          {/* Floor */}
          <div className="absolute inset-x-0 bottom-0 h-8 bg-slate-200 dark:bg-slate-800" />

          {/* Shelf unit */}
          <div className="absolute bottom-8 left-1/2 w-[240px] -translate-x-1/2">
            <div className="relative h-[130px] border-x-[5px] border-slate-400 dark:border-slate-600">
              {[0, 1].map((row) => (
                <div key={row} className="absolute inset-x-0" style={{ top: row === 0 ? 52 : 120 }}>
                  <div className="h-2 bg-gradient-to-b from-[#e7d3b5] via-[#c9a77c] to-[#8f6a43] shadow" />
                </div>
              ))}
              {lines.map((line, li) => {
                const n = Math.max(1, Math.min(4, packsOf(line.quantity, line.packQuantity)))
                const row = li < 2 ? 0 : 1
                const col = li % 2
                return (
                  <div
                    key={line.id ?? li}
                    className="absolute flex items-end gap-0.5"
                    style={{ left: 10 + col * 115, top: row === 0 ? 52 - 34 : 120 - 34 }}
                  >
                    {Array.from({ length: n }, (_, i) => {
                      const step = li * n + i
                      return (
                        <motion.span
                          key={i}
                          className="inline-flex"
                          initial={
                            incoming
                              ? { x: -260 + col * -60, y: 80, opacity: 0, rotate: -20, scale: 0.6 }
                              : { x: 0, y: 0, opacity: 1 }
                          }
                          animate={
                            incoming
                              ? { x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 }
                              : { x: 260 - col * 40, y: 110 - row * 50, opacity: [1, 1, 0], rotate: 25, scale: 0.6 }
                          }
                          transition={
                            incoming
                              ? { type: 'spring', stiffness: 160, damping: 16, delay: 0.75 + step * 0.12 }
                              : { duration: 0.75, ease: 'easeIn', delay: 0.5 + step * 0.12 }
                          }
                        >
                          <ProductUnit packType={line.packType} colorKey={line.itemName} size={28} />
                        </motion.span>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Delivery crate (stock in) or basket (stock out) */}
          {incoming ? (
            <motion.div
              className="absolute bottom-6 left-4 flex flex-col items-center text-cyan-700"
              initial={{ x: -140 }}
              animate={{ x: [-140, 0, 0, -160] }}
              transition={{ duration: 3, times: [0, 0.2, 0.75, 1], ease: 'easeInOut' }}
            >
              <span className="mb-0.5 rounded-md border-2 border-amber-600 bg-amber-300 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-900 shadow">
                Delivery
              </span>
              <Truck className="size-10" strokeWidth={1.6} />
            </motion.div>
          ) : (
            <motion.div
              className="absolute bottom-6 right-6 text-purple-600"
              initial={{ x: 0 }}
              animate={{ x: [0, 0, -6, 6, 0, 0, 160], rotate: [0, 0, -6, 6, 0, 0, 0] }}
              transition={{ duration: 3, times: [0, 0.4, 0.55, 0.62, 0.7, 0.78, 1], ease: 'easeInOut' }}
            >
              <ShoppingBasket className="size-11" strokeWidth={1.6} />
            </motion.div>
          )}
        </div>

        {/* Summary */}
        <div className="flex flex-col gap-2 p-5">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex size-7 items-center justify-center rounded-full text-white ${
                incoming ? 'bg-emerald-600' : 'bg-purple-600'
              }`}
            >
              {incoming ? <ArrowDown className="size-4" /> : <ArrowUp className="size-4" />}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 dark:text-gray-100">
                {incoming ? 'Stocked onto shelves' : 'Taken off shelves'}
              </p>
              <p className="truncate text-xs text-gray-500">
                {tx.transactionNumber} {who}
              </p>
            </div>
          </div>
          {lines.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {lines.map((line, i) => (
                <motion.li
                  key={line.id ?? i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6 + i * 0.12 }}
                  className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-gray-200"
                >
                  <span className={incoming ? 'font-bold text-emerald-700' : 'font-bold text-purple-700'}>
                    {incoming ? '+' : '−'}
                    {line.stockDisplay}
                  </span>
                  {line.itemName}
                </motion.li>
              ))}
              {extraLines > 0 && <li className="px-1 text-[11px] text-gray-500">+{extraLines} more</li>}
            </ul>
          )}
        </div>

        {/* Auto-close progress */}
        <motion.div
          className={`h-1 origin-left ${incoming ? 'bg-emerald-500' : 'bg-purple-500'}`}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: duration / 1000, ease: 'linear' }}
        />
      </motion.div>
    </motion.div>
  )
}
