import { Suspense, type CSSProperties } from 'react'
import { ChevronRight, Thermometer } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { CardTitle, PlainTerm } from '@/components/ui/CardTitle'
import { StatusSwatch } from '@/components/ui/StatusSwatch'
import { TermInfo } from '@/components/ui/TermInfo'
import { BigNumber } from '@/components/ui/BigNumber'
import type { FefoStatus } from '@/lib/domain/fefo'
import { BAND_BINS, BAND_ORDER, BAND_SPAN, RULER_TICKS, dayToX, layoutRow, rackSummary, weekList } from '@/lib/fefo-rack'
import { formatRupiah, rupiahParts } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'
import { FEFO_META, TEMP_WORD, TERMS, ZONE_LABEL, batchAriaLabel, formatCelsius, tempNote, tempStatusWord } from '@/lib/tower-view'
import type { DetailBatch } from './BatchDetail'
import { FefoInteractive, type SkuCatalog, type WeekSummary } from './FefoInteractive'
import { HELD_ARIA } from './lot-events'

type Wh = TowerData['fefo'][number]

/** Jarak tumpukan balok (px) dan tinggi minimum rak. */
const PITCH = 12
const MIN_TRACK = 100

/** Kolom pita sebagai grid pecahan, sama persis dengan BAND_SPAN (dipakai header, rak, dan label). */
const BAND_COLS: CSSProperties = {
  gridTemplateColumns: BAND_ORDER.map((s) => `${Math.round((BAND_SPAN[s][1] - BAND_SPAN[s][0]) * 1000)}fr`).join(' '),
}

const SEGMENT: Record<FefoStatus, string> = {
  hitam: 'hatch-band rounded-l-[6px]',
  merah: 'bg-kritis-band',
  kuning: 'bg-waspada-band',
  hijau: '',
}
const RISK_INK: Record<FefoStatus, string> = { hitam: 'text-kritis-ink', merah: 'text-kritis-ink', kuning: 'text-ink-2', hijau: 'text-ink-2' }

const pct = (x: number) => `${(x * 100).toFixed(3)}%`

/** Lebar kolom balok per pita sebagai variabel CSS (dipakai .rk[data-w] di globals.css). */
const RACK_VARS = Object.fromEntries(
  BAND_ORDER.map((s) => [`--bw-${s}`, pct((BAND_SPAN[s][1] - BAND_SPAN[s][0]) / BAND_BINS[s])]),
) as CSSProperties

function timeWIB(iso: string | null): string | null {
  if (!iso) return null
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

function Temps({ w, tour }: { w: Wh; tour?: string }) {
  return (
    <ul data-tour={tour} aria-label={`Suhu terkini di ${w.name}`} className="mt-3 flex flex-col gap-1">
      {w.zones.map((z) => {
        const bad = z.status === 'menyimpang'
        const note = tempNote(z)
        return (
          <li key={z.zone} data-testid={`temp-${z.zone}`}>
            <p className="grid grid-cols-[16px_52px_auto_1fr] items-center gap-x-1.5 text-[13px] text-ink-2">
              <Thermometer aria-hidden size={16} strokeWidth={1.5} className={bad ? 'text-kritis-ink' : 'text-muted'} />
              <span>{ZONE_LABEL[z.zone]}</span>
              <span className="text-right font-mono text-[12px] whitespace-nowrap text-ink tabular-nums">{formatCelsius(z.currentC)}</span>
              {bad ? <span /> : <span className="pl-1.5 text-[12px]">{TEMP_WORD.normal}</span>}
            </p>
            {/* status menyimpang di baris sendiri (kalimatnya panjang): kata + keadaan sekarang, lalu kejadiannya */}
            {bad ? (
              <p className="mt-0.5 ml-[22px] text-[12px] leading-4 font-medium">
                <a href={`#suhu-${w.code}`} className="text-kritis-ink underline decoration-kritis-ink/40 underline-offset-2 hover:decoration-kritis-ink">
                  {tempStatusWord(z)}<span className="sr-only">, lihat grafik suhu 24 jam</span>
                </a>
              </p>
            ) : null}
            {note ? <p className="mt-0.5 ml-[22px] max-w-[18rem] text-[12px] leading-4 text-muted">{note}</p> : null}
          </li>
        )
      })}
    </ul>
  )
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (v: string | number) => String(v).replace(/[&<>"']/g, (c) => ESC[c])

type Block = ReturnType<typeof layoutRow<Wh['batches'][number]>>[number]

/**
 * Balok rak sebagai string HTML. Gaya di globals.css (.rk / .rk-btn per data-band); inline hanya posisi.
 * Detail batch dibaca klien dari data-* (+ katalog SKU kecil) saat diklik: tidak ada array batch di props klien.
 */
function blocksHtml(blocks: Block[], wh: string, held: Set<string>): string {
  return blocks.map((k, i) => {
    const b = k.batch
    return `<li class="rk" data-w="${k.band}" style="left:${pct(k.x)};bottom:${3 + k.stack * PITCH}px">`
      + `<button type="button" class="rk-btn" data-batch="${esc(b.id)}" data-band="${k.band}" data-bin="${k.bin}"`
      + ` data-stack="${k.stack}" data-wh="${esc(wh)}" data-sku="${esc(b.skuCode)}" data-qty="${b.qtyCartons}"`
      + ` data-days="${b.daysLeft}" data-lot="${esc(b.lotCode)}"${b.damaged ? ' data-dmg="1"' : ''}${held.has(b.lotCode) ? ' data-held="1"' : ''}`
      + ` tabindex="${i === 0 ? 0 : -1}" aria-label="${esc(batchAriaLabel(b))}${held.has(b.lotCode) ? HELD_ARIA : ''}"`
      + ` aria-haspopup="dialog" aria-expanded="false"></button></li>`
  }).join('')
}

/** `first`: baris teratas menjadi sasaran tur (rak + suhu). */
function RackRow({ row, trackH, first, held }: {
  row: ReturnType<typeof rackSummary>['rows'][number]; trackH: number; first?: boolean; held: Set<string>
}) {
  const w = row.wh as Wh
  const blocks = layoutRow(w.batches)
  return (
    <div data-testid={`fefo-${w.code}`} data-tour={first ? 'rak' : undefined} className="grid gap-x-6 gap-y-3 border-t border-hairline pt-4 pb-5 first:border-t-0 lg:grid-cols-[216px_minmax(0,1fr)]">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[16px] leading-6 font-medium text-ink">{w.name}</h3>
          <span className="font-mono text-[12px] text-muted tabular-nums">{row.batches} batch</span>
        </div>
        <div className="mt-2">
          <p className="text-[12px] leading-4 text-ink-2">Value at Risk · terancam rugi</p>
          {(() => {
            const p = rupiahParts(row.valueAtRisk)
            return <BigNumber size="row" prefix={p.prefix} value={p.value} unit={p.unit || undefined} dataRp={row.valueAtRisk} testId={`fefo-var-${w.code}`} />
          })()}
        </div>
        <Temps w={w} tour={first ? 'suhu' : undefined} />
      </div>

      <div className="min-w-0">
        <div className="relative" style={{ height: trackH }}>
          <div aria-hidden className="absolute inset-0 grid" style={BAND_COLS}>
            {BAND_ORDER.map((s, i) => <div key={s} className={`${SEGMENT[s]} ${i ? 'border-l border-hairline' : ''}`} />)}
          </div>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-[#c3c7cc]" />
          {blocks.length ? (
            // HTML statis (bukan elemen React): ±60 balok per rak tidak perlu dihidrasi satu per satu; semua interaksi
            // lewat delegasi di FefoInteractive yang mengubah tabindex/aria-expanded langsung di DOM.
            <ul
              aria-label={`Batch di Gudang ${w.name}, urut sisa umur`}
              className="absolute inset-0"
              dangerouslySetInnerHTML={{ __html: blocksHtml(blocks, w.code, held) }}
            />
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
                    <span className="text-muted">nilai </span><span className="whitespace-nowrap">{formatRupiah(row.bands[s].valueRp)}</span>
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

/** Panel "Rak FEFO per gudang": tiap gudang = satu rak, tiap batch = satu balok di posisi sisa umurnya. */
export function FefoRack({ fefo, today, heldLots = [], className = '' }: {
  fefo: TowerData['fefo']; today: string; heldLots?: string[]; className?: string
}) {
  const sum = rackSummary(fefo)
  const held = new Set(heldLots)
  const all: DetailBatch[] = fefo.flatMap((w) => w.batches.map((b) => ({
    ...b, warehouseName: w.name, warehouseCode: w.code, held: held.has(b.lotCode),
  })))
  const heldInfo = heldLots.map((lotCode) => ({ lotCode, batches: all.filter((b) => b.lotCode === lotCode).length })).filter((h) => h.batches > 0)
  const wk = weekList(all)
  // ke klien hanya ringkasan + ≤ 10 baris yang langsung tampil; sisanya dibaca dari data-* balok bila diminta
  const week: WeekSummary = {
    blocked: wk.blocked, urgentCount: wk.urgent.length, urgentValueRp: wk.urgentValueRp, shown: wk.shown,
    kritisCount: wk.kritis.length, kritisValueRp: wk.kritis.reduce((a, b) => a + b.valueRp, 0), rest: wk.rest,
  }
  const names = Object.fromEntries(fefo.map((w) => [w.code, w.name]))
  const skus: SkuCatalog = Object.fromEntries(all.map((b) => [b.skuCode, { name: b.skuName, zone: b.zone, cost: b.unitCostRp }]))
  const maxStack = Math.max(0, ...fefo.map((w) => Math.max(0, ...layoutRow(w.batches).map((k) => k.stack + 1))))
  const trackH = Math.max(MIN_TRACK, maxStack * PITCH + 16)
  const readAt = fefo.flatMap((w) => w.zones.map((z) => z.readingAt)).filter((x): x is string => x !== null).sort().at(-1) ?? null
  const time = timeWIB(readAt)
  const total = rupiahParts(sum.valueAtRisk)

  return (
    <Card id="fefo" aria-labelledby="fefo-title" className={`flex min-w-0 flex-col scroll-mt-4 ${className}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
        <div className="max-w-[640px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <CardTitle id="fefo-title" className="text-[20px] leading-7">Rak FEFO per gudang</CardTitle>
            <TermInfo term="fefo" />
            <PlainTerm text={TERMS.fefo.plain} className="text-[15px]" />
          </div>
          <p className="mt-1 text-[14px] leading-5 text-ink-2">{TERMS.fefo.hint}</p>
        </div>
        <div className="lg:text-right">
          <p className="text-[13px] text-ink-2">Value at Risk · terancam rugi (Kritis + Expired)</p>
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
        Lewati ke saran tindakan
      </a>

      {fefo.length === 0 ? (
        <p className="mt-6 rounded-card border border-dashed border-hairline-strong p-6 text-[13px] text-muted">
          Belum ada data stok untuk filter ini.
        </p>
      ) : (
        <FefoInteractive names={names} skus={skus} today={today} week={week} heldLots={heldInfo} style={RACK_VARS}>
          {/* relative: teks sr-only (absolute) di dalam rak ikut terpotong scroller, tidak melebarkan halaman HP */}
          <div className="relative -mx-1 overflow-x-auto px-1 pb-1">
            <div className="min-w-[560px]">
              {/* Header pita = legenda: kata, aturan, tindakan, total */}
              <div className="mt-6 grid gap-x-6 border-b border-hairline pb-3 lg:grid-cols-[216px_minmax(0,1fr)]">
                <p className="hidden self-end text-[12px] leading-4 text-muted lg:block">Gudang dengan Value at Risk terbesar di atas</p>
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
                        <p className="flex items-center gap-2 text-[14px] font-medium text-ink"><StatusSwatch s={s} />{m.word}</p>
                        <p className="mt-0.5 text-[12px] leading-4 text-muted tabular-nums">{m.rule}</p>
                        <p className="mt-0.5 text-[13px] leading-5 text-ink-2">{m.action}</p>
                        <p className="mt-2 text-[12px] leading-4 text-muted">
                          <span className="text-ink tabular-nums">{sum.totals[s].count}</span> batch
                          <br />
                          <span className="whitespace-nowrap">nilai <span className="text-ink tabular-nums">{formatRupiah(sum.totals[s].valueRp)}</span></span>
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </div>
              {/* Penggaris hari bersama */}
              <div className="grid gap-x-6 lg:grid-cols-[216px_minmax(0,1fr)]">
                <p className="hidden pt-1.5 text-right text-[12px] leading-4 text-ink-2 lg:block">
                  <span className="font-medium">Sisa hari sebelum kedaluwarsa →</span>
                  <br />
                  Tinggi tumpukan = jumlah batch
                </p>
                <div>
                  <p className="pt-1.5 text-[12px] leading-4 text-ink-2 lg:hidden">
                    <span className="font-medium">Sisa hari sebelum kedaluwarsa →</span> · tinggi tumpukan = jumlah batch
                  </p>
                  <div aria-hidden className="relative h-6">
                    {RULER_TICKS.map((t) => (
                      <span
                        key={t.day}
                        className={`absolute top-1.5 font-mono text-[12px] leading-4 text-muted before:absolute before:-top-1.5 before:h-1 before:w-px before:bg-hairline-strong ${
                          t.day === 365 ? '-translate-x-full before:right-0' : '-translate-x-1/2 before:left-1/2'
                        }`}
                        style={{ left: pct(t.x) }}
                      >
                        {t.label}
                      </span>
                    ))}
                    {/* tanda patah skala: setelah 90 hari satu kolom mewakili lebih banyak hari */}
                    <svg viewBox="0 0 10 12" className="absolute -top-0.5 h-3 w-2.5 -translate-x-1/2 text-ink-2" style={{ left: `calc(${pct(dayToX(90))} + 14px)` }}>
                      <path d="M1 11 5 1M5 11 9 1" stroke="currentColor" strokeWidth="1.3" fill="none" />
                    </svg>
                  </div>
                  <div className="relative h-5 text-[12px] leading-4 text-ink-2">
                    <span className="absolute top-0" style={{ left: pct(BAND_SPAN.merah[0]) }}>← makin mendesak</span>
                    <span className="absolute top-0 pl-2" style={{ left: pct(dayToX(90)) }}>skala dipadatkan setelah 90 hari</span>
                  </div>
                </div>
              </div>
              {/* Suspense per rak: hidrasi per gudang dalam task terpisah */}
              {sum.rows.map((r, i) => <Suspense key={r.code}><RackRow row={r} trackH={trackH} first={i === 0} held={held} /></Suspense>)}
            </div>
          </div>
          <div className="flex flex-col gap-1 border-t border-hairline pt-3 text-[12px] leading-4 text-muted sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-2">
              <span>{time ? `Suhu terkini ${time} WIB · ` : ''}{TERMS.suhu.hint}</span>
            </span>
            <span>
              Klik balok untuk detail batch · panah untuk pindah balok · tiap balok berada di kolom hari kedaluwarsanya
            </span>
          </div>
        </FefoInteractive>
      )}
    </Card>
  )
}
