import type { Metadata } from 'next'
import { connection } from 'next/server'
import Link from 'next/link'
import { Suspense } from 'react'
import { PanelHead } from '@/components/ui/CardTitle'
import { TermInfo } from '@/components/ui/TermInfo'
import { GuidedTour } from '@/components/guide/GuidedTour'
import { Tag } from '@/components/ui/Badge'
import { BigNumber } from '@/components/ui/BigNumber'
import { Rail } from '@/components/ui/Rail'
import { Filters } from '@/components/tower/Filters'
import { KpiCard, KpiStat } from '@/components/tower/KpiCard'
import { LeadTimeBars } from '@/components/tower/LeadTimeBars'
import { ProjectStrip } from '@/components/tower/ProjectStrip'
import { VarBreakdown } from '@/components/tower/VarBreakdown'
import { SlowRoutesChart } from '@/components/tower/SlowRoutesChart'
import { ShippingNetwork } from '@/components/tower/ShippingNetwork'
import { TrucksToday } from '@/components/tower/TrucksToday'
import { FefoRack } from '@/components/tower/FefoRack'
import { TempChart24 } from '@/components/tower/TempChart24'
import { AdvisorList } from '@/components/tower/AdvisorList'
import { GateInLog } from '@/components/tower/GateInLog'
import { LotCard } from '@/components/tower/LotCard'
import { PanelBoundary } from '@/components/tower/PanelBoundary'
import { changeBadge } from '@/lib/change'
import { DEMURRAGE_COST_PER_NIGHT, WAREHOUSE_ORDER } from '@/lib/domain/constants'
import { db } from '@/lib/db/client'
import { warehouses } from '@/lib/db/schema'
import { todayWIB } from '@/lib/domain/dates'
import { formatDateShort, formatDecimal1, formatPct, formatRupiah, rupiahParts } from '@/lib/format'
import { BETTER, TERMS, accuracyContext, damageContext, gateLogFirstPage, leadTimeContext, shareOfStock } from '@/lib/tower-view'
import { parseTowerFilters } from '@/lib/queries/filters'
import { getTowerData, type TowerData } from '@/lib/queries/tower'
import { getScope } from '@/lib/session'
import { listAdviceActions, withLabel } from '@/lib/advice/service'
import type { AdviceLogEntry } from '@/lib/advice/view'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'
import { listLotHolds, searchLots } from '@/lib/lots/service'
import type { LotSearchResult } from '@/lib/lots/view'

const DEMO_TRY_WAREHOUSE = 'KJY'

export const metadata: Metadata = {
  title: 'Control Tower · Gudang Dingin Jawa Timur',
  description: 'Pusat kendali 4 gudang cold-chain Jawa Timur: Value at Risk FEFO, lead time, kuota truk, dan saran tindakan.',
}

type SP = Promise<Record<string, string | string[] | undefined>>

function Rupiah({ n, testId }: { n: number; testId?: string }) {
  const p = rupiahParts(n)
  return <BigNumber testId={testId} dataRp={n} prefix={`${p.sign}${p.prefix}`} value={p.value} unit={p.unit || undefined} />
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <h1 className="text-[28px] leading-8 tracking-[-0.01em] md:text-[32px] md:leading-10">
        <span className="block text-[14px] leading-5 font-medium tracking-normal text-ink-2">Control Tower</span>
        <span className="block font-medium text-ink">Gudang Dingin Jawa Timur</span>
      </h1>
      {children}
    </header>
  )
}

const FEFO_CLS = 'md:order-4 md:col-span-2 xl:order-none xl:col-span-12'
const SUHU_CLS = 'md:order-5 md:col-span-2 xl:order-none xl:col-span-12'
const ADVISOR_CLS = 'md:order-6 md:col-span-2 xl:order-none xl:col-span-12'
const LOT_CLS = 'md:order-7 md:col-span-2 xl:order-none xl:col-span-12'
const GATE_CLS = 'md:order-8 md:col-span-2 xl:order-none xl:col-span-12'

/**
 * Tiap panel dibungkus <Suspense> (tanpa fallback, tidak pernah menunggu): batas ini membuat React menghidrasi
 * panel satu per satu dalam task terpisah, bukan satu task panjang untuk seluruh dasbor (TBT di HP).
 */
type LotState = { heldLots: string[]; initial: LotSearchResult | null; query: string }

function Dashboard({ d, demo, adviceLog, lot }: { d: TowerData; demo: boolean; adviceLog: AdviceLogEntry[]; lot: LotState }) {
  const { kpi } = d
  const periodLabel = `${formatDateShort(d.period.from)} – ${formatDateShort(d.period.to)}`
  const accChange = changeBadge(kpi.stockAccuracy, kpi.prev.stockAccuracy, { mode: 'points', better: 'up' })
  const dmgChange = changeBadge(kpi.damageReturnRate, kpi.prev.damageReturnRate, { mode: 'points', better: 'down' })
  const ltChange = kpi.leadTimeTrips
    ? changeBadge(kpi.avgLeadTimeHours, kpi.prev.avgLeadTimeHours, { mode: 'relative', better: 'down' }) : null
  const demChange = changeBadge(kpi.demurrage.rupiah, kpi.prev.demurrage?.rupiah ?? null, { mode: 'relative', better: 'none' })
  const stockValue = d.fefo.reduce((a, w) => a + w.batches.reduce((x, b) => x + b.valueRp, 0), 0)
  const share = shareOfStock(kpi.valueAtRisk, stockValue)
  const ltContext = leadTimeContext(kpi.avgLeadTimeHours, kpi.targetLeadTimeHours)

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      {/* Value at Risk + akurasi + rusak/retur */}
      <Suspense>
      <KpiCard
        id="var"
        tour="ringkasan"
        className="xl:col-span-3 xl:self-start"
        title="Value at Risk"
        plain={TERMS.var.plain}
        value={<Rupiah n={kpi.valueAtRisk} testId="kpi-var" />}
        aside={<Tag>terancam rugi · {kpi.batchesAtRisk} batch</Tag>}
        explain={TERMS.var.hint}
        info={<TermInfo term="var" />}
        context={<>{share ? `${share} · ` : ''}{BETTER.down}</>}
      >
        <div className="mt-4 border-t border-hairline pt-3">
          <p className="flex items-center gap-1.5 text-[13px] text-ink-2">
            Nilai waspada <TermInfo term="waspada" className="-my-1" /> <span className="text-muted">(31–90 hari lagi)</span>
          </p>
          <p className="mt-0.5 text-[14px] tabular-nums">
            <span className="font-medium text-ink">{formatRupiah(kpi.nilaiWaspada)}</span>
            <span className="text-muted"> · {kpi.batchesWaspada} batch · belum terancam</span>
          </p>
        </div>
        <VarBreakdown fefo={d.fefo} />
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-hairline pt-4 xl:grid-cols-1">
          <KpiStat
            label="Akurasi stok" value={formatPct(kpi.stockAccuracy)} change={accChange} testId="kpi-akurasi"
            info={<TermInfo term="akurasi" className="-my-1" />}
            context={accuracyContext(kpi.stockAccuracy)}
            explain={`${TERMS.akurasi.hint} ${BETTER.up[0].toUpperCase()}${BETTER.up.slice(1)}.`}
          />
          <KpiStat
            label="Rusak/retur" value={formatPct(kpi.damageReturnRate)} change={dmgChange} testId="kpi-retur"
            context={damageContext(kpi.damageReturnRate)}
            explain={`${TERMS.retur.hint} ${BETTER.down[0].toUpperCase()}${BETTER.down.slice(1)}.`}
          />
        </div>
      </KpiCard>
      </Suspense>

      {/* Lead time + 5 rute */}
      <Suspense>
      <KpiCard
        id="lead-time"
        className="md:order-3 md:col-span-2 xl:order-none xl:col-span-6 xl:self-start"
        title="Lead time pabrik → gudang"
        plain={TERMS.leadTime.plain}
        info={<TermInfo term="leadTime" />}
        headerRight={<span className="pt-0.5 text-[13px] whitespace-nowrap text-muted tabular-nums">{periodLabel}</span>}
        value={kpi.leadTimeTrips
          ? <BigNumber testId="kpi-leadtime" value={formatDecimal1(kpi.avgLeadTimeHours)} unit={`jam rata-rata · target ${formatDecimal1(kpi.targetLeadTimeHours)} jam`} />
          : <BigNumber testId="kpi-leadtime" value="—" />}
        change={ltChange}
        context={kpi.leadTimeTrips ? <>{ltContext ? `${ltContext.text} · ` : ''}{BETTER.down}</> : null}
        explain={`${TERMS.leadTime.hint} Rata-rata dari ${kpi.leadTimeTrips} perjalanan.`}
      >
        <div className="mt-4">
          <LeadTimeBars data={d.leadTimeDaily} targetHours={kpi.targetLeadTimeHours} />
        </div>
        <div className="mt-5 border-t border-hairline pt-4">
          <PanelHead
            as="h3" title="5 rute paling lambat"
            hint={TERMS.rute.hint}
            right={<span className="pt-0.5 text-[13px] whitespace-nowrap text-muted">selisih vs target</span>}
          />
          <div className="mt-3">
            <SlowRoutesChart routes={d.slowRoutes} />
          </div>
        </div>
        <div id="jaringan" className="mt-5 scroll-mt-4 border-t border-hairline pt-4">
          <PanelHead
            as="h3" title="Jaringan kirim"
            hint="Dari pabrik mana ke gudang mana, dan mutasi yang sedang disarankan. Posisi kota disederhanakan."
          />
          <div className="mt-3">
            <ShippingNetwork network={d.network} />
          </div>
        </div>
      </KpiCard>
      </Suspense>

      {/* Truk hari ini + demurrage */}
      {/* tiap kolom setinggi isinya (self-start): tidak ada pita kosong di dalam kartu */}
      <Suspense>
      <div className="flex flex-col gap-4 md:order-2 xl:order-none xl:col-span-3 xl:self-start">
        <TrucksToday rows={d.trucksToday} selected={d.filters.warehouse} />
        <KpiCard
          id="demurrage"
          className="md:flex-1 xl:flex-none"
          title="Demurrage yang dihindari"
          plain={TERMS.demurrage.plain}
          value={<Rupiah n={kpi.demurrage.rupiah} testId="kpi-demurrage" />}
          change={demChange}
          aside={<Tag>{kpi.demurrage.trucks} truk ditolak</Tag>}
          explain={TERMS.demurrage.hint}
          info={<TermInfo term="demurrage" align="end" />}
          context={<>{`biaya yang dicegah, ${d.filters.rangeDays} hari terakhir · lebih tinggi lebih baik`}</>}
        >
          <p className="mt-2 text-[12px] text-muted">
            Asumsi {formatRupiah(DEMURRAGE_COST_PER_NIGHT)}/truk/malam
          </p>
          {demo ? (
            <p data-testid="demurrage-session" className="mt-4 border-t border-hairline pt-3 text-[12px] leading-4 text-ink-2 md:mt-auto xl:mt-4">
              {kpi.demurrageSession.trucks > 0
                ? <><span className="font-medium text-ink tabular-nums">{kpi.demurrageSession.trucks} truk ditolak di demo Anda · {formatRupiah(kpi.demurrageSession.rupiah)}</span> (tidak dihitung di angka utama)</>
                : <Link href={`/checkin?coba=${DEMO_TRY_WAREHOUSE}`} className="font-medium text-ink underline decoration-hairline-strong underline-offset-2 hover:decoration-ink">Coba jadi sopir di gudang yang penuh →</Link>}
            </p>
          ) : null}
        </KpiCard>
      </div>
      </Suspense>

      <Suspense>
      <PanelBoundary title="Rak FEFO per gudang" className={FEFO_CLS}>
        <FefoRack fefo={d.fefo} today={d.today} heldLots={lot.heldLots} className={FEFO_CLS} />
      </PanelBoundary>
      </Suspense>
      <Suspense>
      <PanelBoundary title="Suhu 24 jam" className={SUHU_CLS}>
        <TempChart24 data={d.temps24h} className={SUHU_CLS} />
      </PanelBoundary>
      </Suspense>
      <Suspense>
      <PanelBoundary title="Saran tindakan" className={ADVISOR_CLS}>
        <AdvisorList
          advice={d.advice} warehouses={d.warehouses} fefo={d.fefo}
          log={adviceLog} today={d.today} filters={d.filters} className={ADVISOR_CLS}
        />
      </PanelBoundary>
      </Suspense>
      <Suspense>
      <PanelBoundary title="Lacak & tahan lot" className={LOT_CLS}>
        <LotCard initial={lot.initial} initialQuery={lot.query} today={d.today} className={LOT_CLS} />
      </PanelBoundary>
      </Suspense>
      <Suspense>
      <PanelBoundary title="Log gate-in" className={GATE_CLS}>
        {(() => {
          const g = gateLogFirstPage(d.gateLog, d.today)
          return <GateInLog counts={g.counts} initial={g.rows} filters={d.filters} className={GATE_CLS} />
        })()}
      </PanelBoundary>
      </Suspense>
    </div>
  )
}

async function Tower({ searchParams }: { searchParams: SP }) {
  await connection() // tanggal WIB, cookie sandbox & DB dibaca per permintaan; tidak pernah di-cache lintas pengunjung
  await ensureSeeded()
  const sp = await searchParams
  const filters = parseTowerFilters(sp)
  const scope = await getScope()
  const today = todayWIB()
  const d = await getTowerData({ scope, ...filters, today })
  const adviceLog = (await listAdviceActions(scope)).map(withLabel)
  const heldLots = (await listLotHolds(scope)).map((h) => h.lotCode)
  // ?lot=<kode lot / batch>: kartu lot langsung terbuka dengan hasilnya (tautan yang dibagikan, tangkapan layar)
  const q = typeof sp.lot === 'string' ? sp.lot.slice(0, 60) : ''
  const initial = q ? await searchLots(q, { scope, today }) : null
  return <Dashboard d={d} demo={process.env.DEMO_MODE === 'true'} adviceLog={adviceLog} lot={{ heldLots, initial, query: initial ? q : '' }} />
}

/** Filter butuh searchParams + daftar gudang: Suspense sendiri, supaya judul ada di shell statis. */
async function TowerFilters({ searchParams }: { searchParams: SP }) {
  await connection()
  await ensureSeeded()
  const filters = parseTowerFilters(await searchParams)
  const whRows = await db.select({ code: warehouses.code, name: warehouses.name }).from(warehouses)
  const order = WAREHOUSE_ORDER as readonly string[]
  whRows.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code))
  return <Filters filters={filters} warehouses={whRows} today={todayWIB()} />
}

function FiltersSkeleton() {
  return (
    // ukuran sama dengan Filters (pilih gudang, rentang, tanggal; membungkus di HP) agar tidak ada pergeseran tata letak
    <div aria-hidden className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="h-9 w-[156px] animate-pulse rounded-control bg-card" />
      <div className="h-9 w-[196px] animate-pulse rounded-control bg-card" />
      <div className="h-5 w-[197px] animate-pulse rounded-control bg-card" />
    </div>
  )
}

function TowerSkeleton() {
  const block = 'animate-pulse rounded-panel bg-card'
  return (
    <div aria-busy="true" aria-label="Memuat dasbor" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      <div className={`${block} h-[560px] xl:col-span-3`} />
      <div className={`${block} h-[560px] md:order-3 md:col-span-2 xl:order-none xl:col-span-6`} />
      <div className={`${block} h-[560px] md:order-2 xl:order-none xl:col-span-3`} />
      <div className={`${block} h-[880px] ${FEFO_CLS}`} />
      <div className={`${block} h-[420px] ${SUHU_CLS}`} />
      <div className={`${block} h-[300px] ${ADVISOR_CLS}`} />
      <div className={`${block} h-[260px] ${LOT_CLS}`} />
      <div className={`${block} h-[520px] ${GATE_CLS}`} />
    </div>
  )
}

export default function ControlTowerPage({ searchParams }: { searchParams: SP }) {
  // Judul di luar Suspense: masuk shell statis, tampil sebelum data (LCP lebih awal). Tur tanpa UI, juga di luar Suspense.
  return (
    <div className="mx-auto w-full max-w-[1680px] px-3 pb-6 md:px-4">
      <ProjectStrip />
      <div className="flex min-h-[calc(100dvh-3.5rem)]">
        <Rail />
        <main className="min-w-0 flex-1 px-1 py-4 md:py-6 md:pr-3 md:pl-5">
          <Header>
            <Suspense fallback={<FiltersSkeleton />}>
              <TowerFilters searchParams={searchParams} />
            </Suspense>
          </Header>
          <div className="mt-6">
            <Suspense fallback={<TowerSkeleton />}>
              <Tower searchParams={searchParams} />
            </Suspense>
          </div>
        </main>
      </div>
      <GuidedTour />
    </div>
  )
}
