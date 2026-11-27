'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { icons } from '@/components/ui/icons'
import { towerHref, type RangeDays, type WarehouseFilter } from '@/lib/queries/filters'

/** Pilihan gudang; mengganti URL (?gudang=) sehingga server merender ulang semua kartu. */
export function WarehouseSelect({ value, rangeDays, options }: {
  value: WarehouseFilter; rangeDays: RangeDays; options: { code: string; name: string }[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <label className={`relative inline-flex h-11 items-center rounded-full bg-card pl-2 pr-3 text-[14px] text-ink ring-1 ring-black/[0.06] ring-inset transition-opacity focus-within:ring-2 focus-within:ring-ink ${pending ? 'opacity-60' : ''}`}>
      <span aria-hidden className="grid size-7 place-items-center rounded-full bg-card-soft text-neutral-600">
        {icons.warehouse}
      </span>
      <select
        aria-label="Gudang"
        value={value}
        aria-busy={pending}
        onChange={(e) => {
          const warehouse = e.target.value as WarehouseFilter
          start(() => router.push(towerHref({ warehouse, rangeDays }), { scroll: false }))
        }}
        className="h-full cursor-pointer appearance-none bg-transparent pl-2 pr-6 font-medium outline-none"
      >
        <option value="ALL">Semua gudang</option>
        {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
      </select>
      <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute right-3 size-4 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 6.5 8 10.5 12 6.5" />
      </svg>
    </label>
  )
}
