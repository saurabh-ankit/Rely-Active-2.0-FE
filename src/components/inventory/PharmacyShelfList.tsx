import type { CenterItem } from '@/lib/types/centerInventory'
import { ProductUnit } from './PackArt'
import { groupByPackType } from './pharmacyLayout'
import { tagText, toneLabel, toneOf } from './shelfLayout'

/** Pharmacy items grouped by pack type, A–Z: the view for browsers that cannot show the 3D room. */
export function PharmacyShelfList({ items, onSelect }: { items: CenterItem[]; onSelect: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-4 p-2">
      {groupByPackType(items).map((group) => (
        <section key={group.type} aria-label={group.label}>
          <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#005390]">
            {group.label}
            <span className="rounded-full bg-[#005390]/10 px-1.5 text-[10px]">{group.items.length}</span>
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => {
              const tone = toneOf(item)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-left hover:border-[#005390]"
                  >
                    <span aria-hidden className="flex size-9 shrink-0 items-end justify-center">
                      <ProductUnit packType={item.packType} colorKey={item.name} size={30} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-gray-900">{item.name}</span>
                      <span className="text-xs text-gray-500">
                        {item.stockDisplay}
                        <span className="ml-1.5 font-semibold" style={{ color: tagText[tone] }}>
                          {toneLabel[tone]}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
