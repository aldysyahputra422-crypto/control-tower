import type { ReactNode } from 'react'
import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import { InfoPopover } from '@/components/ui/InfoPopover'
import { icons } from '@/components/ui/icons'
import { TRANSPORT_COST_PER_CARTON_KM } from '@/lib/domain/constants'
import type { AdviceKind } from '@/lib/domain/advisor'
import { formatRupiah } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'
import { ADVICE_KIND } from '@/lib/tower-view'

const ICON: Record<AdviceKind, ReactNode> = {
  mutasi: icons.swap, rute: icons.route, suhu: icons.thermo, kuota: icons.truckSm, akurasi: icons.clipboard,
}

/** Advisor berbasis aturan: maks. 5 kartu, urut dampak Rupiah. */
export function AdvisorList({ advice, warehouses, className = '' }: {
  advice: TowerData['advice']; warehouses: TowerData['warehouses']; className?: string
}) {
  const name = new Map(warehouses.map((w) => [w.code, w.name]))
  return (
    <Card tone="soft" id="advisor" tabIndex={-1} aria-labelledby="advisor-title" className={`flex flex-col scroll-mt-4 outline-none ${className}`}>
      <div className="flex items-center gap-2">
        <CardTitle id="advisor-title">Advisor: Aksi Teratas</CardTitle>
        <InfoPopover label="Penjelasan: Advisor" title="Dari mana saran ini?">
          <p>
            Saran dibuat dari aturan tetap yang bisa diperiksa, bukan AI. Contoh: batch yang tidak akan habis terjual sebelum
            kedaluwarsa disarankan pindah ke gudang yang stoknya kurang dari 7 hari.
          </p>
          <p>
            Angka Rupiah adalah perkiraan dampak. Mutasi: nilai stok yang terselamatkan dikurangi ongkos angkut
            ({formatRupiah(TRANSPORT_COST_PER_CARTON_KM)}/karton/km). Suhu: nilai stok di zona itu. Kuota: biaya truk menginap
            yang dicegah. Diurutkan dari dampak terbesar, maksimal 5.
          </p>
        </InfoPopover>
      </div>
      <p className="mt-1.5 text-[13px] text-neutral-500">Saran tindakan berbasis aturan, diurutkan dari dampak Rupiah terbesar.</p>

      {advice.length === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-start justify-center gap-1 rounded-[18px] border border-dashed border-black/10 p-6">
          <p className="text-[15px] font-medium text-ink">Tidak ada tindakan mendesak hari ini.</p>
          <p className="text-[13px] text-neutral-500">Semua aturan terpenuhi untuk gudang dan rentang yang dipilih.</p>
        </div>
      ) : (
        <ol className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {advice.map((a, i) => {
            const k = ADVICE_KIND[a.kind]
            return (
              <li key={`${a.kind}-${a.title}`} className="flex flex-col rounded-[18px] bg-card p-4">
                <div className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-neutral-700">
                    <span aria-hidden className="grid size-6 place-items-center rounded-full bg-card-soft text-ink">{ICON[a.kind]}</span>
                    {k.label}
                    <span className="font-normal text-neutral-500">· {name.get(a.warehouseCode) ?? a.warehouseCode}</span>
                  </span>
                  <span className="text-neutral-400 tabular-nums">#{i + 1}</span>
                </div>
                <p className="mt-2 text-[14px] leading-snug font-medium text-ink">{a.title}</p>
                <p className="mt-1 mb-3 text-[13px] leading-snug text-neutral-600">{a.reason}</p>
                <p className="mt-auto flex flex-wrap items-baseline gap-x-2 border-t border-black/[0.06] pt-2.5">
                  <span className="text-[12px] text-neutral-500">{k.impact}</span>
                  <strong className="text-[15px] font-semibold text-ink tabular-nums">{formatRupiah(a.impactRp)}</strong>
                </p>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
