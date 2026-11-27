'use client'

import { useEffect, useRef } from 'react'
import type { FefoStatus } from '@/lib/domain/fefo'
import { formatTanggal } from '@/lib/domain/dates'
import { formatRupiah } from '@/lib/format'
import { Stamp } from '@/components/ui/Stamp'
import { FEFO_META, ZONE_LABEL, batchRemaining, batchTag, zoneTarget, type ZoneName } from '@/lib/tower-view'

export type DetailBatch = {
  id: string; skuCode: string; skuName: string; zone: ZoneName; qtyCartons: number; unitCostRp: number
  expiry: string; daysLeft: number; damaged: boolean; status: FefoStatus; valueRp: number; warehouseName: string
  warehouseCode: string
}

const TAG_INK: Record<FefoStatus, string> = {
  hitam: 'text-ink', merah: 'text-kritis-ink', kuning: 'text-waspada-ink', hijau: 'text-aman-ink',
}

const ADVICE: Record<FefoStatus, string> = {
  hijau: 'Umur simpan masih panjang. Kirim seperti biasa.',
  kuning: 'Keluarkan batch ini lebih dulu daripada batch yang kedaluwarsanya lebih lama (prinsip FEFO).',
  merah: 'Segera jual cepat (clearance) atau pindahkan ke gudang yang lebih cepat menjual produk ini.',
  hitam: 'Jangan dikirim ke pelanggan. Pisahkan di area karantina lalu proses retur atau pemusnahan.',
}

/** Detail satu batch FEFO sebagai dialog modal (Esc / tombol Tutup / klik latar menutup). */
export function BatchDetail({ batch, onClose }: { batch: DetailBatch | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (batch && !d.open) d.showModal()
    if (!batch && d.open) d.close()
  }, [batch])

  const b = batch
  const meta = b ? FEFO_META[b.status] : null
  const sisa = b ? (b.damaged ? 'Rusak' : b.daysLeft > 0 ? `${b.daysLeft} hari` : batchRemaining(b).replace('sisa ', '')) : ''

  return (
    <dialog
      ref={ref}
      aria-labelledby="batch-detail-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-auto w-[min(460px,calc(100vw-32px))] rounded-panel bg-card p-0 text-ink backdrop:bg-black/35 max-sm:mb-0 max-sm:rounded-b-none"
    >
      {b && meta ? (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <Stamp b={b} size="lg" />
              <p className={`text-[13px] font-medium ${TAG_INK[b.status]}`}>{batchTag(b)}</p>
            </div>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="-mt-1 -mr-1 inline-flex h-8 items-center rounded-control px-3 text-[13px] font-medium text-ink-2 ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Tutup
            </button>
          </div>
          <h2 id="batch-detail-title" className="mt-4 text-[20px] leading-7 font-medium">{b.skuName}</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Batch <span className="font-mono text-ink">{b.id}</span> · SKU {b.skuCode} · Gudang {b.warehouseName}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-hairline pt-5 text-[14px]">
            <div>
              <dt className="text-[12px] text-muted">Jumlah</dt>
              <dd className="mt-0.5 tabular-nums">{b.qtyCartons} karton</dd>
            </div>
            <div>
              <dt className="text-[12px] text-muted">Zona</dt>
              <dd className="mt-0.5">{ZONE_LABEL[b.zone]} <span className="text-muted">({zoneTarget(b.zone).replace('target ', '')})</span></dd>
            </div>
            <div>
              <dt className="text-[12px] text-muted">Kedaluwarsa</dt>
              <dd className="mt-0.5 tabular-nums">{formatTanggal(b.expiry)}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-muted">Sisa umur</dt>
              <dd className="mt-0.5 tabular-nums">{sisa}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-muted">Harga pokok</dt>
              <dd className="mt-0.5 tabular-nums">{formatRupiah(b.unitCostRp)}/karton</dd>
            </div>
            <div>
              <dt className="text-[12px] text-muted">Nilai stok</dt>
              <dd className="mt-0.5 text-[16px] font-medium tabular-nums">{formatRupiah(b.valueRp)}</dd>
            </div>
          </dl>

          <div className="mt-5 border-t border-hairline pt-4">
            <p className="text-[12px] text-muted">Tindakan · {meta.word}, {meta.rule}</p>
            <p className="mt-0.5 text-[14px] font-medium">{meta.action}</p>
            <p className="mt-1 text-[13px] leading-5 text-ink-2">{ADVICE[b.status]}</p>
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
