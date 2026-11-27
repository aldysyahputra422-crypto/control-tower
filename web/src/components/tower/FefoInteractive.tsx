'use client'

import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { BatchDetail, type DetailBatch } from './BatchDetail'

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])

/** Jadikan `el` satu-satunya tab stop di daftarnya (roving tabindex). */
function makeTabStop(list: Element, el: HTMLElement) {
  for (const o of list.querySelectorAll<HTMLElement>('[data-batch]')) o.tabIndex = o === el ? 0 : -1
}

/** Panah kiri/kanan = kotak sebelah, atas/bawah = baris kotak di atas/bawah (kolom terdekat), Home/End = ujung. */
function onArrow(e: KeyboardEvent<HTMLDivElement>) {
  if (!KEYS.has(e.key)) return
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
  const list = el?.closest('ul')
  if (!el || !list) return
  const items = [...list.querySelectorAll<HTMLElement>('[data-batch]')]
  const i = items.indexOf(el)
  let j = i
  if (e.key === 'ArrowRight') j = Math.min(items.length - 1, i + 1)
  else if (e.key === 'ArrowLeft') j = Math.max(0, i - 1)
  else if (e.key === 'Home') j = 0
  else if (e.key === 'End') j = items.length - 1
  else {
    const r = el.getBoundingClientRect()
    const down = e.key === 'ArrowDown'
    const rowTops = [...new Set(items.map((o) => Math.round(o.getBoundingClientRect().top)))].sort((a, b) => a - b)
    const k = rowTops.indexOf(Math.round(r.top)) + (down ? 1 : -1)
    if (k >= 0 && k < rowTops.length) {
      const cx = r.left + r.width / 2
      const row = items.filter((o) => Math.round(o.getBoundingClientRect().top) === rowTops[k])
      const best = row.reduce((a, o) => {
        const d = Math.abs(o.getBoundingClientRect().left + o.getBoundingClientRect().width / 2 - cx)
        return d < a.d ? { o, d } : a
      }, { o: row[0], d: Infinity })
      j = items.indexOf(best.o)
    }
  }
  e.preventDefault()
  makeTabStop(list, items[j])
  items[j].focus()
}

/**
 * Satu pembungkus klien untuk seluruh matriks: kotak-kotak tetap dirender server,
 * klik ditangkap lewat delegasi `[data-batch]` lalu membuka BatchDetail.
 */
export function FefoInteractive({ batches, children }: { batches: DetailBatch[]; children: ReactNode }) {
  const byId = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches])
  const [selected, setSelected] = useState<DetailBatch | null>(null)
  const opener = useRef<HTMLElement | null>(null)

  return (
    <div
      onKeyDown={onArrow}
      onFocus={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
        const list = el?.closest('ul')
        if (el && list) makeTabStop(list, el)
      }}
      onClick={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
        const b = el ? byId.get(el.dataset.batch!) : undefined
        if (!el || !b) return
        opener.current = el
        setSelected(b)
      }}
    >
      {children}
      <BatchDetail
        batch={selected}
        onClose={() => {
          setSelected(null)
          opener.current?.focus()
        }}
      />
    </div>
  )
}
