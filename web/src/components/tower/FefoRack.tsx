import type { CSSProperties } from 'react'
import { ChevronRight, Thermometer } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import { InfoPopover } from '@/components/ui/InfoPopover'
import { BigNumber } from '@/components/ui/BigNumber'
import type { FefoStatus } from '@/lib/domain/fefo'
import { BAND_BINS, BAND_ORDER, BAND_SPAN, RULER_TICKS, layoutRow, rackSummary, weekList } from '@/lib/fefo-rack'
import { formatRupiah, rupiahParts } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'
import { FEFO_META, TEMP_WORD, ZONE_LABEL, batchAriaLabel, formatCelsius, tempNote } from '@/lib/tower-view'
import type { DetailBatch } from './BatchDetail'
import { FefoInteractive } from './FefoInteractive'

type Wh = TowerData['fefo'][number]

/** Jarak tumpukan balok (px) dan tinggi minimum rak. */
const PITCH = 12
const MIN_TRACK = 100

/** Kolom pita sebagai grid pecahan, sama persis dengan BAND_SPAN (dipakai header, rak, dan label). */
const BAND_COLS: CSSProperties = {
  gridTemplateColumns: BAND_ORDER.map((s) => `${Math.round((BAND_SPAN[s][1] - BAND_SPAN[s][0]) * 1000)}fr`).join(' '),
}

/** Isian balok per status: hatch = Expired, vermilion = Kritis, oker = Waspada, sage pucat = Aman (mundur). */
const BLOCK: Record<FefoStatus, string> = {
  hitam: 'hatch-expired',
  merah: 'bg-kritis',
  kuning: 'bg-waspada',
  hijau: 'bg-aman shadow-[inset_0_0_0_1px_rgb(85_119_112/0.35)]',
}
const SEGMENT: Record<FefoStatus, string> = {
  hitam: 'hatch-band rounded-l-[6px]',
  merah: 'bg-kritis-band',
  kuning: 'bg-waspada-band',
  hijau: '',
}
const RISK_INK: Record<FefoStatus, string> = { hitam: 'text-kritis-ink', merah: 'text-kritis-ink', kuning: 'text-ink-2', hijau: 'text-ink-2' }

const pct = (x: number) => `${(x * 100).toFixed(3)}%`

function timeWIB(iso: string | null): string | null {
  if (!iso) return null
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

function Swatch({ s }: { s: FefoStatus }) {
  return <span aria-hidden className={`h-[9px] w-4 shrink-0 rounded-[2px] ${BLOCK[s]}`} />
}

function Temps({ w }: { w: Wh }) {
  return (
    <ul aria-label={`Suhu terkini di ${w.name}`} className="mt-3 flex flex-col gap-1">
      {w.zones.map((z) => {
        const bad = z.status === 'menyimpang'
        const note = tempNote(z)
        return (
          <li key={z.zone} data-testid={`temp-${z.zone}`}>
            <p className="grid grid-cols-[16px_52px_auto_1fr] items-center gap-x-1.5 text-[13px] text-ink-2">
              <Thermometer aria-hidden size={16} strokeWidth={1.5} className={bad ? 'text-kritis-ink' : 'text-muted'} />
              <span>{ZONE_LABEL[z.zone]}</span>
              <span className="text-right font-mono text-[12px] whitespace-nowrap text-ink tabular-nums">{formatCelsius(z.currentC)}</span>
              <span className={`pl-1.5 text-[12px] ${bad ? 'font-medium text-kritis-ink' : ''}`}>{TEMP_WORD[z.status]}</span>
            </p>
            {note ? <p className="mt-0.5 ml-[22px] text-[12px] leading-4 text-muted">{note}</p> : null}
          </li>
        )
      })}
    </ul>
  )
}

function RackRow({ row, trackH }: { row: ReturnType<typeof rackSummary>['rows'][number]; trackH: number }) {
  const w = row.wh as Wh
  const blocks = layoutRow(w.batches)
  return (
    <div data-testid={`fefo-${w.code}`} className="grid gap-x-6 gap-y-3 border-t border-hairline pt-4 pb-5 first:border-t-0 lg:grid-cols-[216px_minmax(0,1fr)]">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[16px] leading-6 font-medium text-ink">{w.name}</h3>
          <span className="font-mono text-[12px] text-muted tabular-nums">{row.batches} batch</span>
        </div>
        <div className="mt-2">
          <p className="text-[12px] leading-4 text-ink-2">Value at Risk</p>
          {(() => {
            const p = rupiahParts(row.valueAtRisk)
            return <BigNumber size="row" prefix={p.prefix} value={p.value} unit={p.unit || undefined} dataRp={row.valueAtRisk} testId={`fefo-var-${w.code}`} />
          })()}
        </div>
        <Temps w={w} />
      </div>

      <div className="min-w-0">
        <div className="relative" style={{ height: trackH }}>
          <div aria-hidden className="absolute inset-0 grid" style={BAND_COLS}>
            {BAND_ORDER.map((s, i) => <div key={s} className={`${SEGMENT[s]} ${i ? 'border-l border-hairline' : ''}`} />)}
          </div>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-[#c3c7cc]" />
          {blocks.length ? (
            <ul aria-label={`Batch di Gudang ${w.name}, urut sisa umur`} className="absolute inset-0">
              {blocks.map((k, i) => (
                <li
                  key={k.batch.id}
                  className="absolute -translate-x-1/2"
                  style={{
                    left: pct(k.x),
                    bottom: 3 + k.stack * PITCH,
                    width: `min(24px, ${pct((BAND_SPAN[k.band][1] - BAND_SPAN[k.band][0]) / BAND_BINS[k.band])})`,
                  }}
                >
                  <button
                    type="button"
                    data-batch={k.batch.id}
                    data-band={k.band}
                    data-bin={k.bin}
                    data-stack={k.stack}
                    tabIndex={i === 0 ? 0 : -1}
                    aria-label={batchAriaLabel(k.batch)}
                    aria-haspopup="dialog"
                    aria-expanded="false"
                    className="group grid h-3 w-full cursor-pointer place-items-center outline-none"
                  >
                    <span
                      className={`block h-[9px] w-[min(16px,calc(100%-4px))] rounded-[2px] ${BLOCK[k.band]} group-hover:outline group-hover:outline-1 group-hover:outline-offset-1 group-hover:outline-ink/50 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ink group-aria-expanded:outline-2 group-aria-expanded:outline-offset-2 group-aria-expanded:outline-ink`}
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="absolute inset-0 grid place-items-center text-[13px] text-muted">Belum ada stok tercatat di gudang ini.</p>
          )}
        </div>
        <ul aria-label={`Ringkasan per status di ${w.name}`} className="mt-2 grid" style={BAND_COLS}>
          {BAND_ORDER.map((s, i) => (
            <li
              key={s}
              data-testid={`row-band-${w.code}-${s}`}
              data-count={row.bands[s].count}
              data-rp={row.bands[s].valueRp}
              className={`min-w-0 ${i ? 'pl-1' : '-ml-2'}`}
            >
              <button
                type="button"
                data-band-list={`${w.code}|${s}`}
                aria-haspopup="dialog"
                disabled={row.bands[s].count === 0}
                className="group flex min-h-11 w-full min-w-0 items-center justify-between gap-1 rounded-control px-2 py-1 text-left text-[12px] leading-4 text-muted transition-colors enabled:cursor-pointer enabled:hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
              >
                <span className="min-w-0">
                  <span className="block text-[14px] leading-5">
                    <span className="font-medium text-ink tabular-nums">{row.bands[s].count}</span>{' '}
                    <span className="text-[13px] text-ink-2">{s === 'hitam' ? 'batch' : FEFO_META[s].count}</span>
                    {s === 'hitam' ? <span className="sr-only"> expired</span> : null}
                  </span>
                  <span className={`block tabular-nums ${RISK_INK[s]}`}>
                    <span className="sr-only">nilai </span>{formatRupiah(row.bands[s].valueRp)}
                  </span>
                  <span className="sr-only">di {w.name}, lihat daftar</span>
                </span>
                {row.bands[s].count ? (
                  <ChevronRight aria-hidden size={16} strokeWidth={1.5} className="shrink-0 text-muted opacity-50 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** Panel FEFO "Rak umur simpan": tiap gudang = satu rak, tiap batch = satu balok di posisi sisa umurnya. */
export function FefoRack({ fefo, className = '' }: { fefo: TowerData['fefo']; className?: string }) {
  const sum = rackSummary(fefo)
  const all: DetailBatch[] = fefo.flatMap((w) => w.batches.map((b) => ({ ...b, warehouseName: w.name, warehouseCode: w.code })))
  const week = weekList(all)
  const maxStack = Math.max(0, ...fefo.map((w) => Math.max(0, ...layoutRow(w.batches).map((k) => k.stack + 1))))
  const trackH = Math.max(MIN_TRACK, maxStack * PITCH + 16)
  const readAt = fefo.flatMap((w) => w.zones.map((z) => z.readingAt)).filter((x): x is string => x !== null).sort().at(-1) ?? null
  const time = timeWIB(readAt)
  const total = rupiahParts(sum.valueAtRisk)

  return (
    <Card id="fefo" aria-labelledby="fefo-title" className={`flex flex-col scroll-mt-4 ${className}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
        <div className="max-w-[640px]">
          <div className="flex items-center gap-2">
            <CardTitle id="fefo-title" className="text-[20px] leading-7">Matriks FEFO per gudang</CardTitle>
            <InfoPopover label="Penjelasan: Matriks FEFO" title="Apa itu FEFO?">
              <p>
                FEFO = First Expired, First Out: barang yang paling cepat kedaluwarsa dikirim lebih dulu, bukan yang paling lama
                disimpan.
              </p>
              <p>
                Tiap baris adalah rak satu gudang. Satu balok adalah satu batch (produk dengan tanggal kedaluwarsa yang sama),
                diletakkan menurut sisa harinya: makin ke kiri, makin mendesak. Balok Kritis dan Expired dihitung sebagai Value
                at Risk, yaitu nilai stok yang terancam jadi rugi.
              </p>
            </InfoPopover>
          </div>
          <p className="mt-1 text-[14px] leading-5 text-ink-2">
            <span className="font-medium text-ink">FEFO</span> (first expired, first out): barang yang paling cepat kedaluwarsa
            dikirim lebih dulu. Satu balok = satu batch, diletakkan di rak menurut sisa umur simpannya. Makin ke kiri, makin mendesak.
          </p>
        </div>
        <div className="lg:text-right">
          <p className="text-[13px] text-ink-2">Value at Risk · Kritis + Expired</p>
          <div className="lg:flex lg:justify-end">
            <BigNumber testId="fefo-var" dataRp={sum.valueAtRisk} prefix={total.prefix} value={total.value} unit={total.unit || undefined} />
          </div>
          <p className="text-[12px] leading-4 text-muted tabular-nums">
            {sum.batchesAtRisk} batch dari {sum.batches} · {sum.rows.length} gudang
          </p>
        </div>
      </div>
      <a
        href="#advisor"
        className="sr-only self-start rounded-control bg-ink px-3 py-2 text-[13px] font-medium text-white focus:not-sr-only focus:mt-3 focus:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Lewati ke Advisor
      </a>

      {fefo.length === 0 ? (
        <p className="mt-6 rounded-card border border-dashed border-hairline-strong p-6 text-[13px] text-muted">
          Belum ada data stok untuk filter ini.
        </p>
      ) : (
        <FefoInteractive batches={all} week={week}>
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="min-w-[560px]">
              {/* Header pita = legenda: kata, aturan, tindakan, total */}
              <div className="mt-6 grid gap-x-6 border-b border-hairline pb-3 lg:grid-cols-[216px_minmax(0,1fr)]">
                <p className="hidden self-end text-[12px] leading-4 text-muted lg:block">Gudang, diurutkan dari Value at Risk terbesar</p>
                <ul aria-label="Status FEFO: legenda dan total" className="grid" style={BAND_COLS}>
                  {BAND_ORDER.map((s, i) => {
                    const m = FEFO_META[s]
                    return (
                      <li
                        key={s}
                        data-testid={`band-${s}`}
                        data-count={sum.totals[s].count}
                        data-rp={sum.totals[s].valueRp}
                        className={`min-w-0 ${i ? 'border-l border-hairline pl-3' : 'pr-2'}`}
                      >
                        <p className="flex items-center gap-2 text-[14px] font-medium text-ink"><Swatch s={s} />{m.word}</p>
                        <p className="mt-0.5 text-[12px] leading-4 text-muted tabular-nums">{m.rule}</p>
                        <p className="mt-0.5 text-[13px] leading-5 text-ink-2">{m.action}</p>
                        <p className="mt-2 text-[12px] leading-4 text-muted">
                          <span className="text-ink tabular-nums">{sum.totals[s].count}</span> batch
                          <br />
                          <span className="text-ink tabular-nums">{formatRupiah(sum.totals[s].valueRp)}</span>
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </div>
              {/* Penggaris hari bersama */}
              <div className="grid gap-x-6 lg:grid-cols-[216px_minmax(0,1fr)]">
                <p className="hidden lg:block" />
                <div aria-hidden className="relative h-6">
                  {RULER_TICKS.map((t) => (
                    <span
                      key={t.day}
                      className={`absolute top-1.5 font-mono text-[11px] leading-4 text-muted before:absolute before:-top-1.5 before:h-1 before:w-px before:bg-hairline-strong ${
                        t.day === 365 ? '-translate-x-full before:right-0' : '-translate-x-1/2 before:left-1/2'
                      }`}
                      style={{ left: pct(t.x) }}
                    >
                      {t.label}
                    </span>
                  ))}
                </div>
              </div>
              {sum.rows.map((r) => <RackRow key={r.code} row={r} trackH={trackH} />)}
            </div>
          </div>
          <div className="flex flex-col gap-1 border-t border-hairline pt-3 text-[12px] leading-4 text-muted sm:flex-row sm:justify-between">
            <span>{time ? `Suhu terkini ${time} WIB · ` : ''}target chilled 2–8 °C, frozen ≤ −18 °C</span>
            <span>Klik balok untuk detail batch · panah untuk pindah balok · skala hari dipadatkan setelah 90 hari</span>
          </div>
        </FefoInteractive>
      )}
    </Card>
  )
}
