import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import { InfoPopover } from '@/components/ui/InfoPopover'
import type { FefoStatus } from '@/lib/domain/fefo'
import type { TowerData } from '@/lib/queries/tower'
import { FEFO_ORDER, batchAriaLabel, batchBoxText } from '@/lib/tower-view'
import type { DetailBatch } from './BatchDetail'
import { FefoInteractive } from './FefoInteractive'
import { Legend } from './Legend'
import { BOX_TONE, StatusShape } from './StatusShape'
import { TempIndicator } from './TempIndicator'

type Wh = TowerData['fefo'][number]
type Batch = Wh['batches'][number]

const COUNT_WORD: Record<FefoStatus, string> = { hitam: 'Expired/rusak', merah: 'Kritis', kuning: 'Waspada', hijau: 'Aman' }

/** Urut sisa umur naik; batch rusak dihitung 0 hari (ikut diblokir di depan). */
const effDays = (b: Batch) => (b.damaged ? Math.min(0, b.daysLeft) : b.daysLeft)
const sortBatches = (bs: Batch[]) => [...bs].sort((a, b) => effDays(a) - effDays(b) || (a.id < b.id ? -1 : 1))

function timeWIB(iso: string | null): string | null {
  if (!iso) return null
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

function BatchBox({ b, first }: { b: Batch; first: boolean }) {
  const tone = BOX_TONE[b.status]
  const text = batchBoxText(b)
  return (
    <li>
      <button
        type="button"
        data-batch={b.id}
        tabIndex={first ? 0 : -1}
        aria-label={batchAriaLabel(b)}
        aria-haspopup="dialog"
        className={`relative flex h-10 w-[3.25rem] items-end justify-center rounded-[8px] pb-1.5 ring-1 ring-inset transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${tone.box}`}
      >
        <StatusShape status={b.status} className={`absolute top-1.5 left-1.5 size-2 ${tone.shape}`} />
        {text === 'Rusak'
          ? <span className="text-[11px] leading-none font-medium">Rusak</span>
          : (
            <span className="text-[13px] leading-none font-medium tabular-nums">
              {text}<span className="ml-px text-[10px] font-normal opacity-70">hr</span>
            </span>
          )}
      </button>
    </li>
  )
}

function WarehouseRow({ w }: { w: Wh }) {
  const batches = sortBatches(w.batches)
  const count = (s: FefoStatus) => w.batches.filter((b) => b.status === s).length
  const time = timeWIB(w.zones.find((z) => z.readingAt)?.readingAt ?? null)
  return (
    <div data-testid={`fefo-${w.code}`} className="grid gap-4 border-t border-black/[0.07] py-5 first:border-t-0 first:pt-1 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[16px] font-medium text-ink">{w.name}</h3>
          <span className="text-[12px] text-neutral-500 tabular-nums">{w.batches.length} batch</span>
        </div>
        <ul aria-label={`Jumlah batch per status di ${w.name}`} className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-neutral-600">
          {FEFO_ORDER.map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <StatusShape status={s} className={`size-2 ${s === 'hitam' ? 'text-hitam' : BOX_TONE[s].shape}`} />
              <span className="font-medium text-ink tabular-nums">{count(s)}</span> {COUNT_WORD[s]}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2.5 rounded-[16px] bg-card p-3">
          <p className="text-[11px] font-medium tracking-wide text-neutral-500 uppercase">
            Suhu terkini{time ? <span className="font-normal normal-case tracking-normal"> · {time} WIB</span> : null}
          </p>
          {w.zones.map((z) => <TempIndicator key={z.zone} z={z} />)}
        </div>
      </div>
      {batches.length ? (
        <ul aria-label={`Batch di Gudang ${w.name}, urut sisa umur`} className="flex flex-wrap content-start gap-1.5">
          {batches.map((b, i) => <BatchBox key={b.id} b={b} first={i === 0} />)}
        </ul>
      ) : (
        <p className="self-center rounded-[16px] border border-dashed border-black/10 p-5 text-[13px] text-neutral-500">
          Belum ada stok tercatat di gudang ini.
        </p>
      )}
    </div>
  )
}

/** Matriks FEFO: baris = gudang, kotak = batch (urut sisa umur), suhu per zona, legenda. */
export function FefoMatrix({ fefo, className = '' }: { fefo: TowerData['fefo']; className?: string }) {
  const detail: DetailBatch[] = fefo.flatMap((w) => w.batches.map((b) => ({ ...b, warehouseName: w.name })))
  return (
    <Card tone="soft" id="fefo" aria-labelledby="fefo-title" className={`flex flex-col scroll-mt-4 ${className}`}>
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex items-center gap-2">
          <CardTitle id="fefo-title">Matriks FEFO per Gudang × Batch</CardTitle>
          <InfoPopover label="Penjelasan: Matriks FEFO" title="Apa itu FEFO?">
            <p>
              FEFO = First Expired, First Out: barang yang paling cepat kedaluwarsa dikirim lebih dulu, bukan yang paling lama
              disimpan.
            </p>
            <p>
              Satu kotak adalah satu batch, yaitu satu kelompok produk dengan tanggal kedaluwarsa yang sama. Angkanya sisa
              hari sebelum kedaluwarsa. Kotak merah dan hitam dihitung sebagai Value at Risk (stok yang terancam jadi rugi).
            </p>
          </InfoPopover>
        </div>
        <p className="text-[13px] text-neutral-500">
          Satu kotak = satu batch · angka = sisa hari (hr) sebelum kedaluwarsa · klik kotak untuk detail · tombol panah untuk pindah kotak
        </p>
      </div>
      <a
        href="#advisor"
        className="sr-only self-start rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white focus:not-sr-only focus:mt-3 focus:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Lewati ke Advisor
      </a>
      <div className="mt-4">
        <Legend />
      </div>
      {fefo.length === 0 ? (
        <p className="mt-5 rounded-[16px] border border-dashed border-black/10 p-6 text-[13px] text-neutral-500">
          Belum ada data stok untuk filter ini.
        </p>
      ) : (
        <FefoInteractive batches={detail}>
          <div className="mt-5">
            {fefo.map((w) => <WarehouseRow key={w.code} w={w} />)}
          </div>
        </FefoInteractive>
      )}
    </Card>
  )
}
