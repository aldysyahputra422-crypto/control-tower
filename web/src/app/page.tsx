import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import { Tag } from '@/components/ui/Badge'
import { BigNumber } from '@/components/ui/BigNumber'
import { Rail } from '@/components/ui/Rail'
import { Filters } from '@/components/tower/Filters'
import { KpiCard, KpiStat } from '@/components/tower/KpiCard'
import { LeadTimeBars } from '@/components/tower/LeadTimeBars'
import { ProjectStrip } from '@/components/tower/ProjectStrip'
import { VarBreakdown } from '@/components/tower/VarBreakdown'
import { StockMix } from '@/components/tower/StockMix'
import { SlowRoutesChart } from '@/components/tower/SlowRoutesChart'
import { TrucksToday } from '@/components/tower/TrucksToday'
import { changeBadge } from '@/lib/change'
import { DEMURRAGE_COST_PER_NIGHT } from '@/lib/domain/constants'
import { todayWIB } from '@/lib/domain/dates'
import { formatDateShort, formatDecimal, formatPct, formatRupiah, rupiahParts } from '@/lib/format'
import { parseTowerFilters } from '@/lib/queries/filters'
import { getTowerData, type TowerData } from '@/lib/queries/tower'
import { getScope } from '@/lib/session'

export const metadata: Metadata = {
  title: 'Control Tower · Gudang Dingin Jawa Timur',
  description: 'Pusat kendali 4 gudang cold-chain Jawa Timur: Value at Risk FEFO, lead time, kuota truk, dan saran tindakan.',
}

type SP = Promise<Record<string, string | string[] | undefined>>

function Rupiah({ n, size = 'xl', testId }: { n: number; size?: 'xl' | 'lg'; testId?: string }) {
  const p = rupiahParts(n)
  return <BigNumber testId={testId} size={size} prefix={`${p.sign}${p.prefix}`} value={p.value} unit={p.unit || undefined} />
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <h1 className="text-[34px] leading-[1.05] tracking-[-0.025em] md:text-[40px]">
        <span className="block font-light text-neutral-400">Control Tower</span>
        <span className="block font-medium text-ink">Gudang Dingin Jawa Timur</span>
      </h1>
      {children}
    </header>
  )
}

function Soon({ id, title, note, className }: { id: string; title: string; note: string; className: string }) {
  return (
    <Card tone="soft" id={id} aria-labelledby={`${id}-title`} className={`flex flex-col ${className}`}>
      <CardTitle id={`${id}-title`}>{title}</CardTitle>
      <div className="mt-4 flex flex-1 flex-col items-start justify-center gap-2 rounded-[18px] border border-dashed border-black/10 p-6">
        <span className="inline-flex h-6 items-center rounded-full bg-black/[0.05] px-2.5 text-[12px] font-medium text-neutral-700">Segera</span>
        <p className="max-w-[46ch] text-[13px] leading-snug text-neutral-500">{note}</p>
      </div>
    </Card>
  )
}

function Dashboard({ d, demo }: { d: TowerData; demo: boolean }) {
  const { kpi } = d
  const periodLabel = `${formatDateShort(d.period.from)} – ${formatDateShort(d.period.to)}`
  const accChange = changeBadge(kpi.stockAccuracy, kpi.prev.stockAccuracy, { mode: 'points', better: 'up' })
  const dmgChange = changeBadge(kpi.damageReturnRate, kpi.prev.damageReturnRate, { mode: 'points', better: 'down' })
  const ltChange = kpi.leadTimeTrips
    ? changeBadge(kpi.avgLeadTimeHours, kpi.prev.avgLeadTimeHours, { mode: 'relative', better: 'down' }) : null
  const demChange = changeBadge(kpi.demurrage.rupiah, kpi.prev.demurrage?.rupiah ?? null, { mode: 'relative', better: 'none' })

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
      {/* Value at Risk + akurasi + rusak/retur */}
      <KpiCard
        id="var"
        className="xl:col-span-3"
        title="Value at Risk"
        value={<Rupiah n={kpi.valueAtRisk} testId="kpi-var" />}
        aside={<Tag>{kpi.batchesAtRisk} batch</Tag>}
        explain="Value at Risk — nilai stok merah + hitam yang terancam rugi"
      >
        <p className="mt-4 text-[13px] text-neutral-600">
          Nilai waspada (kuning): <span className="font-medium text-ink tabular-nums">{formatRupiah(kpi.nilaiWaspada)}</span>
          <span className="tabular-nums"> · {kpi.batchesWaspada} batch</span>
        </p>
        <StockMix batches={d.fefo.flatMap((w) => w.batches)} />
        <VarBreakdown fefo={d.fefo} />
        <div className="mt-auto grid grid-cols-2 gap-4 border-t border-black/[0.07] pt-5 max-xl:mt-6">
          <KpiStat
            label="Akurasi stok" value={formatPct(kpi.stockAccuracy)} change={accChange} testId="kpi-akurasi"
            explain="1 − selisih hitung fisik ÷ stok sistem"
          />
          <KpiStat
            label="Rusak/Retur" value={formatPct(kpi.damageReturnRate)} change={dmgChange} testId="kpi-retur"
            explain="karton rusak + retur ÷ karton diterima"
          />
        </div>
      </KpiCard>

      {/* Lead time + 5 rute */}
      <KpiCard
        id="lead-time"
        className="md:order-3 md:col-span-2 xl:order-none xl:col-span-6"
        title="Lead Time Pabrik → Gudang"
        headerRight={<span className="text-[13px] text-neutral-500 tabular-nums">{periodLabel}</span>}
        value={kpi.leadTimeTrips
          ? <BigNumber testId="kpi-leadtime" value={formatDecimal(kpi.avgLeadTimeHours)} unit={`jam · target ${formatDecimal(kpi.targetLeadTimeHours)} jam`} />
          : <BigNumber testId="kpi-leadtime" value="—" />}
        change={ltChange}
        explain={`Rata-rata durasi berangkat → tiba dari ${kpi.leadTimeTrips} perjalanan, dibanding target rute`}
      >
        <div className="mt-4">
          <LeadTimeBars data={d.leadTimeDaily} targetHours={kpi.targetLeadTimeHours} />
        </div>
        <div className="mt-5 border-t border-black/[0.07] pt-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <CardTitle as="h3">5 Rute Paling Lambat</CardTitle>
            <span className="text-[13px] text-neutral-500">vs target</span>
          </div>
          <SlowRoutesChart routes={d.slowRoutes} />
        </div>
      </KpiCard>

      {/* Truk hari ini + demurrage */}
      <div className="flex flex-col gap-4 md:order-2 xl:order-none xl:col-span-3">
        <TrucksToday rows={d.trucksToday} selected={d.filters.warehouse} />
        <KpiCard
          id="demurrage"
          className="flex-1"
          title="Hemat Demurrage"
          value={<Rupiah n={kpi.demurrage.rupiah} size="lg" testId="kpi-demurrage" />}
          change={demChange}
          aside={<Tag>{kpi.demurrage.trucks} truk</Tag>}
          explain="Biaya truk menginap yang dicegah: truk ditolak saat kuota 2/hari penuh, bukan datang lalu menunggu"
        >
          <p className="mt-auto pt-4 text-[12px] text-neutral-500">
            Asumsi {formatRupiah(DEMURRAGE_COST_PER_NIGHT)}/truk/malam
          </p>
          {demo ? (
            <p data-testid="demurrage-session" className="mt-2 rounded-[14px] bg-card px-3 py-2 text-[12px] leading-snug text-neutral-600">
              {kpi.demurrageSession.trucks > 0
                ? <>Di sesi demo Anda: <span className="font-medium text-ink tabular-nums">{kpi.demurrageSession.trucks} truk · {formatRupiah(kpi.demurrageSession.rupiah)}</span> (tidak dihitung di angka utama)</>
                : 'Di sesi demo Anda: belum ada truk yang ditolak.'}
            </p>
          ) : null}
        </KpiCard>
      </div>

      <Soon
        id="fefo" className="min-h-[300px] md:order-4 md:col-span-2 xl:order-none xl:col-span-12"
        title="Matriks FEFO per Gudang × Batch"
        note="Kotak berwarna per batch (hijau, kuning, merah, hitam) dengan suhu terkini tiap zona chilled dan frozen."
      />
      <Soon
        id="advisor" className="min-h-[340px] md:order-5 md:col-span-2 xl:order-none xl:col-span-5"
        title="Advisor: Aksi Teratas"
        note="Lima saran tindakan berbasis aturan, diurutkan menurut dampak rupiah."
      />
      <Soon
        id="gate-in" className="min-h-[340px] md:order-6 md:col-span-2 xl:order-none xl:col-span-7"
        title="Log Gate-In"
        note="Truk terjadwal, tiba, dan selesai bongkar beserta foto plat nomor."
      />
    </div>
  )
}

async function Tower({ searchParams }: { searchParams: SP }) {
  await connection() // tanggal WIB, cookie sandbox & DB dibaca per permintaan; tidak pernah di-cache lintas pengunjung
  const filters = parseTowerFilters(await searchParams)
  const scope = await getScope()
  const today = todayWIB()
  const d = await getTowerData({ scope, ...filters, today })
  return (
    <>
      <Header>
        <Filters filters={d.filters} warehouses={d.warehouses} today={today} />
      </Header>
      <div className="mt-7">
        <Dashboard d={d} demo={process.env.DEMO_MODE === 'true'} />
      </div>
    </>
  )
}

function TowerSkeleton() {
  const block = 'animate-pulse rounded-card bg-card-soft'
  return (
    <div aria-busy="true" aria-label="Memuat dasbor">
      <Header>
        <div className="flex gap-2">
          {[176, 196, 190].map((w) => <div key={w} className="h-11 animate-pulse rounded-full bg-card-soft" style={{ width: w }} />)}
        </div>
      </Header>
      <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <div className={`${block} h-[560px] xl:col-span-3`} />
        <div className={`${block} h-[560px] md:order-3 md:col-span-2 xl:order-none xl:col-span-6`} />
        <div className={`${block} h-[560px] md:order-2 xl:order-none xl:col-span-3`} />
        <div className={`${block} h-[300px] md:order-4 md:col-span-2 xl:order-none xl:col-span-12`} />
      </div>
    </div>
  )
}

export default function ControlTowerPage({ searchParams }: { searchParams: SP }) {
  return (
    <div className="mx-auto w-full max-w-[1680px] px-3 pb-4 md:px-4">
      <ProjectStrip />
      <div className="flex min-h-[calc(100dvh-3.5rem)] rounded-[32px] bg-card">
        <Rail />
        <main className="min-w-0 flex-1 px-4 py-6 md:px-7 md:py-7">
          <Suspense fallback={<TowerSkeleton />}>
            <Tower searchParams={searchParams} />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
