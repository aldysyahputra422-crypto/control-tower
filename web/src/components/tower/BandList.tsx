'use client'

import { useEffect, useRef } from 'react'
import type { FefoStatus } from '@/lib/domain/fefo'
import { formatRupiah } from '@/lib/format'
import { FEFO_META } from '@/lib/tower-view'
import type { DetailBatch } from './BatchDetail'
import { ListRow } from './BatchListRow'

export type BandSel = { code: string | null; status: FefoStatus }

/**
 * Daftar semua batch satu gudang × pita sebagai laci (dialog modal di kanan). Pengganti berukuran penuh untuk
 * balok kecil di rak: memilih baris menutup laci lalu membuka callout balok yang sama.
 */
export function BandList({ sel, rows, warehouseName, onPick, onClose }: {
  sel: BandSel | null; rows: DetailBatch[]; warehouseName: string | null
  onPick: (id: string) => void; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const picking = useRef(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (sel && !d.open) d.showModal()
    if (!sel && d.open) d.close()
  }, [sel])

  const m = sel ? FEFO_META[sel.status] : null
  const total = rows.reduce((a, b) => a + b.valueRp, 0)

  return (
    <dialog
      ref={ref}
      aria-labelledby="band-list-title"
      onClose={() => {
        if (picking.current) {
          picking.current = false
          return
        }
        if (sel) onClose()
      }}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-0 ml-auto h-dvh max-h-none w-[min(440px,100vw)] bg-card p-0 text-ink backdrop:bg-black/25 sm:rounded-l-panel"
    >
      {sel && m ? (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-hairline p-5">
            <div>
              <h2 id="band-list-title" className="text-[16px] leading-6 font-medium">
                {m.word} · {warehouseName ? `Gudang ${warehouseName}` : 'semua gudang'}
              </h2>
              <p className="mt-0.5 text-[13px] text-ink-2 tabular-nums">
                {rows.length} batch · {formatRupiah(total)} · {m.rule} · urut sisa hari
              </p>
              <p className="text-[12px] text-muted">Tindakan: {m.action}. Pilih batch untuk melihat baloknya di rak.</p>
            </div>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="inline-flex h-8 shrink-0 items-center rounded-control px-3 text-[13px] font-medium text-ink-2 ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Tutup
            </button>
          </div>
          <ul aria-label={`Daftar batch ${m.word}`} className="flex-1 overflow-y-auto p-3">
            {rows.map((b) => (
              <ListRow
                key={b.id}
                b={b}
                onOpen={(id) => {
                  picking.current = true
                  ref.current?.close()
                  onPick(id)
                }}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </dialog>
  )
}
