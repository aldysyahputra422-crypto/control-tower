import { ArrowLeftRight, ClipboardCheck, Route, Thermometer, Truck, type LucideIcon } from 'lucide-react'
import { BigNumber } from '@/components/ui/BigNumber'
import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import { InfoPopover } from '@/components/ui/InfoPopover'
import { Stamp } from '@/components/ui/Stamp'
import { TRANSPORT_COST_PER_CARTON_KM } from '@/lib/domain/constants'
import type { Advice, AdviceKind } from '@/lib/domain/advisor'
import { formatRupiah, rupiahParts } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'
import { ADVICE_KIND } from '@/lib/tower-view'

const ICON: Record<AdviceKind, LucideIcon> = {
  mutasi: ArrowLeftRight, rute: Route, suhu: Thermometer, kuota: Truck, akurasi: ClipboardCheck,
}

function Kind({ a, where }: { a: Advice; where: string }) {
  const Icon = ICON[a.kind]
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] leading-4 text-ink-2">
      <Icon aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
      <span className="font-medium text-ink">{ADVICE_KIND[a.kind].label}</span>
      <span className="text-muted">· {where}</span>
    </span>
  )
}

/** Advisor berbasis aturan: satu saran utama (Rp lebih dulu, stempel bila menyangkut satu batch) + daftar ringkas. */
export function AdvisorList({ advice, warehouses, className = '' }: {
  advice: TowerData['advice']; warehouses: TowerData['warehouses']; className?: string
}) {
  const name = new Map(warehouses.map((w) => [w.code, w.name]))
  const where = (a: Advice) => name.get(a.warehouseCode) ?? a.warehouseCode
  const [lead, ...rest] = advice
  return (
    <Card id="advisor" tabIndex={-1} aria-labelledby="advisor-title" className={`flex flex-col scroll-mt-4 outline-none ${className}`}>
      <PanelHead
        title="Advisor: aksi teratas"
        titleId="advisor-title"
        info={(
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
        )}
        hint="Saran tindakan berbasis aturan, diurutkan dari dampak Rupiah terbesar."
      />

      {!lead ? (
        <div className="mt-4 rounded-card border border-dashed border-hairline-strong p-6">
          <p className="text-[14px] font-medium text-ink">Tidak ada tindakan mendesak hari ini.</p>
          <p className="text-[13px] text-muted">Semua aturan terpenuhi untuk gudang dan rentang yang dipilih.</p>
        </div>
      ) : (
        <ol className="mt-5 grid gap-x-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:content-start">
          <li
            className="flex flex-col border-b border-hairline pb-5 xl:border-r xl:border-b-0 xl:pr-8 xl:pb-0 xl:[grid-row:1/span_var(--n)]"
            style={{ '--n': Math.max(1, rest.length) } as React.CSSProperties}
          >
            <Kind a={lead} where={where(lead)} />
            <p className="mt-3 text-[12px] leading-4 text-ink-2">{ADVICE_KIND[lead.kind].impact}</p>
            {(() => {
              const p = rupiahParts(lead.impactRp)
              return <BigNumber prefix={p.prefix} value={p.value} unit={p.unit || undefined} />
            })()}
            <div className="mt-3 flex items-start gap-3">
              {lead.batch ? <Stamp b={{ ...lead.batch, damaged: false }} /> : null}
              <div className="min-w-0">
                <p className="text-[14px] leading-5 font-medium text-ink">{lead.title}</p>
                <p className="mt-1 text-[13px] leading-5 text-ink-2">{lead.reason}</p>
              </div>
            </div>
          </li>
          {rest.map((a) => (
            <li key={`${a.kind}-${a.title}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b border-hairline py-3 last:border-b-0 xl:[&:nth-child(2)]:pt-0">
              <div className="min-w-0">
                <Kind a={a} where={where(a)} />
                <p className="mt-1 text-[14px] leading-5 text-ink">{a.title}</p>
                <p className="text-[12px] leading-4 text-muted">{a.reason}</p>
              </div>
              <p className="text-right">
                <span className="block text-[14px] font-medium whitespace-nowrap text-ink tabular-nums">{formatRupiah(a.impactRp)}</span>
                <span className="block text-[12px] leading-4 text-muted">{ADVICE_KIND[a.kind].impact}</span>
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
