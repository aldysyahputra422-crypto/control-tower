import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import { TermInfo } from '@/components/ui/TermInfo'
import type { TowerData } from '@/lib/queries/tower'
import {
  TARGET_LINES, chartSummary, clashNote, clockWIB, linePaths, roomHeadline, sixHourTicks, targetBand, zoneDomain,
} from '@/lib/temp-chart'
import { TEMP_WORD, ZONE_LABEL, formatCelsius, tempStatusWord, type ZoneName } from '@/lib/tower-view'

type Wh = TowerData['temps24h']['warehouses'][number]
type Room = Wh['rooms'][number]

/** Ukuran grafik (px): kecil untuk 4 gudang, besar bila filter satu gudang. */
const SIZE = { sm: { plot: 72 }, lg: { plot: 128 } } as const
const PAD_TOP = 6
/** Bilah jam bongkar di bawah sumbu, lalu label jam. */
const STRIP_GAP = 5
const STRIP_H = 5
const TICK_Y = 30

const pc = (x: number) => `${+x.toFixed(3)}%`
const fmtAxis = (c: number) => (c < 0 ? `−${Math.abs(c)}` : String(c))

/**
 * Satu grafik ruang: SVG tanpa viewBox (x dalam persen, y dalam px) supaya teks tetap 12 px di semua lebar;
 * garis suhu di SVG dalam ber-viewBox yang hanya meregang mendatar (stroke tidak ikut diskalakan).
 */
function RoomChart({ wh, room, from, to, domain, size }: {
  wh: Wh; room: Room; from: number; to: number; domain: [number, number]; size: 'sm' | 'lg'
}) {
  const plotH = SIZE[size].plot
  const H = PAD_TOP + plotH + TICK_Y
  const span = to - from
  const xp = (iso: string) => Math.min(100, Math.max(0, ((Date.parse(iso) - from) / span) * 100))
  const y = (c: number) => PAD_TOP + ((domain[1] - c) / (domain[1] - domain[0])) * plotH
  const yIn = (c: number) => y(c) - PAD_TOP
  const { line, out } = linePaths(room.zone, room.readings, from, to, yIn)
  const band = targetBand(room.zone, domain)
  const ticks = sixHourTicks(from, to)
  const status = tempStatusWord(room)
  const bad = status !== TEMP_WORD.normal
  const note = clashNote(room.clashTimes)
  const id = `suhu-${wh.code}-${room.zone}`
  const times = [...new Set(room.defrost.map((d) => d.time))]
  const clashing = new Set(room.clashTimes)
  const bottom = PAD_TOP + plotH

  return (
    <figure data-testid={id} className="min-w-0">
      {/* kepala setinggi 2 baris: grafik sebaris tetap sejajar walau ada catatan bentrok */}
      <div className="md:min-h-9">
      <figcaption className="flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5 text-ink-2">
        <span className="font-medium text-ink">{ZONE_LABEL[room.zone]}</span>
        <span className="font-mono text-[12px] text-ink tabular-nums">{formatCelsius(room.currentC)}</span>
        <span data-testid={`${id}-status`} className={bad ? 'font-medium text-kritis-ink' : ''}>{roomHeadline(status, TEMP_WORD.normal, room.zone, room.readings)}</span>
      </figcaption>
      {note ? <p data-testid={`${id}-clash`} className="text-[12px] leading-4 font-medium text-kritis-ink">{note}</p> : null}
      </div>
      <p className="sr-only">
        {chartSummary({
          warehouseName: `Gudang ${wh.name}`, zone: room.zone, readings: room.readings, currentC: room.currentC,
          defrostTimes: times, clashTimes: room.clashTimes, status,
        })}
      </p>
      <div className="mt-1.5 pl-7">
        <svg width="100%" height={H} overflow="visible" role="img" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} className="block text-[12px]">
          <title id={`${id}-t`}>{`Suhu ${ZONE_LABEL[room.zone].toLowerCase()} Gudang ${wh.name}, 24 jam`}</title>
          <desc id={`${id}-d`}>Garis suhu tiap 10 menit dengan pita target, arsir defrost, dan bilah jam bongkar truk.</desc>
          <defs>
            <pattern id={`${id}-h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" className="stroke-ink" strokeOpacity={0.28} strokeWidth={1.5} />
            </pattern>
          </defs>
          {/* pita target samar */}
          <rect x="0" width="100%" y={y(band[1])} height={y(band[0]) - y(band[1])} className="fill-ink" fillOpacity={0.045} />
          {/* defrost: arsir abu-abu setinggi plot; yang bentrok diberi garis tepi merah tipis */}
          {room.defrost.map((d) => {
            const x0 = xp(d.start)
            const w = Math.max(xp(d.end) - x0, 0.6)
            return (
              <rect
                key={d.start} x={pc(x0)} width={pc(w)} y={PAD_TOP} height={plotH} fill={`url(#${id}-h)`}
                className={clashing.has(d.time) ? 'stroke-kritis' : undefined} strokeWidth={clashing.has(d.time) ? 1 : 0}
              />
            )
          })}
          {/* garis target putus-putus + label di kiri */}
          {TARGET_LINES[room.zone].map((c) => (
            <g key={c}>
              <line x1="0" x2="100%" y1={y(c)} y2={y(c)} className="stroke-ink" strokeOpacity={0.5} strokeDasharray="3 4" />
              <text x={-5} y={y(c) + 4} textAnchor="end" className="fill-muted tabular-nums">{fmtAxis(c)}</text>
            </g>
          ))}
          <line x1="0" x2="100%" y1={bottom} y2={bottom} className="stroke-hairline-strong" />
          {/* garis suhu: x 0–1000 meregang mendatar, y dalam px */}
          <svg x="0" y={PAD_TOP} width="100%" height={plotH} viewBox={`0 0 1000 ${plotH}`} preserveAspectRatio="none" overflow="visible">
            <path d={line} fill="none" className="stroke-ink-2" strokeWidth={1.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {out ? <path d={out} fill="none" className="stroke-kritis" strokeWidth={2.25} strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}
          </svg>
          {/* jam bongkar truk: gelap = ada truk terdaftar, terang = slot kosong */}
          {wh.unloading.map((u) => {
            const x0 = xp(u.start)
            return (
              <rect
                key={u.start} x={pc(x0)} width={pc(xp(u.end) - x0)} y={bottom + STRIP_GAP} height={STRIP_H} rx={1}
                className={u.booked ? 'fill-ink-2' : 'fill-ink'} fillOpacity={u.booked ? 1 : 0.14}
              />
            )
          })}
          {ticks.map((t) => {
            const x = ((t.ms - from) / span) * 100
            const anchor = x < 6 ? 'start' : x > 94 ? 'end' : 'middle'
            return (
              <g key={t.ms}>
                <line x1={pc(x)} x2={pc(x)} y1={bottom} y2={bottom + 3} className="stroke-hairline-strong" />
                <text x={pc(x)} y={bottom + TICK_Y - 2} textAnchor={anchor} className="fill-muted tabular-nums">{t.label}</text>
              </g>
            )
          })}
        </svg>
      </div>
    </figure>
  )
}

function Swatch({ kind }: { kind: 'line' | 'out' | 'target' | 'defrost' | 'booked' | 'free' }) {
  return (
    <svg aria-hidden width="18" height="10" className="shrink-0">
      {kind === 'line' ? <line x1="1" x2="17" y1="5" y2="5" className="stroke-ink-2" strokeWidth={1.25} /> : null}
      {kind === 'out' ? <line x1="1" x2="17" y1="5" y2="5" className="stroke-kritis" strokeWidth={2.25} strokeLinecap="round" /> : null}
      {kind === 'target' ? (
        <>
          <rect width="18" height="10" className="fill-ink" fillOpacity={0.06} />
          <line x1="0" x2="18" y1="0.5" y2="0.5" className="stroke-ink" strokeOpacity={0.5} strokeDasharray="3 4" />
        </>
      ) : null}
      {kind === 'defrost' ? (
        <>
          <defs>
            <pattern id="suhu-legend-h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" className="stroke-ink" strokeOpacity={0.28} strokeWidth={1.5} />
            </pattern>
          </defs>
          <rect x="4" width="10" height="10" fill="url(#suhu-legend-h)" />
        </>
      ) : null}
      {kind === 'booked' ? <rect y="2.5" width="18" height="5" rx="1" className="fill-ink-2" /> : null}
      {kind === 'free' ? <rect y="2.5" width="18" height="5" rx="1" className="fill-ink" fillOpacity={0.14} /> : null}
    </svg>
  )
}

const LEGEND: { kind: Parameters<typeof Swatch>[0]['kind']; text: string }[] = [
  { kind: 'line', text: 'suhu tiap 10 menit' },
  { kind: 'out', text: 'di luar target' },
  { kind: 'target', text: 'target: chilled 2–8 °C, frozen ≤ −18 °C' },
  { kind: 'defrost', text: 'defrost' },
  { kind: 'booked', text: 'jam bongkar, ada truk' },
  { kind: 'free', text: 'jam bongkar, slot kosong' },
]

/** Kartu "Suhu 24 jam": small multiples gudang × ruang dengan jadwal defrost dan jam bongkar truk. */
export function TempChart24({ data, className = '' }: { data: TowerData['temps24h']; className?: string }) {
  const from = Date.parse(data.from)
  const to = Date.parse(data.to)
  const one = data.warehouses.length === 1
  const size = one ? 'lg' : 'sm'
  const domains = Object.fromEntries((['chilled', 'frozen'] as const).map((z) => [
    z, zoneDomain(z, data.warehouses.flatMap((w) => w.rooms.filter((r) => r.zone === z).flatMap((r) => r.readings.map((x) => x.c)))),
  ])) as Record<ZoneName, [number, number]>

  return (
    <Card id="suhu" aria-labelledby="suhu-title" className={`flex min-w-0 flex-col scroll-mt-4 ${className}`}>
      <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
        <div className="max-w-[760px]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <CardTitle id="suhu-title">Suhu 24 jam</CardTitle>
            <TermInfo term="defrost" />
          </div>
          <p className="mt-1 text-[13px] leading-5 text-ink-2">
            Tiap ruang sejak kemarin jam ini. Jadwal defrost sebaiknya tidak jatuh di jam bongkar truk, saat pintu sering terbuka.
          </p>
        </div>
        <p className="pt-0.5 text-[13px] whitespace-nowrap text-muted tabular-nums">
          {clockWIB(data.from)} kemarin – {clockWIB(data.to)} WIB
        </p>
      </div>
      <ul aria-label="Keterangan grafik" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-4 text-ink-2">
        {LEGEND.map((l) => <li key={l.kind} className="inline-flex items-center gap-1.5"><Swatch kind={l.kind} />{l.text}</li>)}
      </ul>

      {data.warehouses.length === 0 ? (
        <p className="mt-6 rounded-card border border-dashed border-hairline-strong p-6 text-[13px] text-muted">Belum ada data suhu untuk filter ini.</p>
      ) : (
        <div className={`mt-5 grid gap-x-8 gap-y-6 ${one ? '' : 'md:grid-cols-2 xl:grid-cols-4'}`}>
          {data.warehouses.map((w) => (
            <section key={w.code} id={`suhu-${w.code}`} aria-labelledby={`suhu-${w.code}-title`} className="min-w-0 scroll-mt-4">
              <h3 id={`suhu-${w.code}-title`} className="border-b border-hairline pb-1.5 text-[14px] leading-5 font-medium text-ink">Gudang {w.name}</h3>
              <div className={`mt-3 grid gap-x-8 gap-y-5 ${one ? 'md:grid-cols-2' : ''}`}>
                {w.rooms.map((r) => (
                  <RoomChart key={r.zone} wh={w} room={r} from={from} to={to} domain={domains[r.zone]} size={size} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Card>
  )
}
