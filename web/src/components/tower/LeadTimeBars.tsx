import { formatDateShort, formatDecimal1, formatHours } from '@/lib/format'

type Point = { date: string; avgHours: number | null; trips: number }

/**
 * Satu SVG responsif tanpa viewBox: koordinat x dalam persen lebar, y dalam px, jadi teks tidak ikut diskalakan
 * (13 px di md+, 14 px di HP lewat kelas CSS) dan tidak perlu dua salinan grafik. Label sumbu Y di luar kiri
 * area plot (overflow visible, pembungkus memberi padding kiri).
 */
const H = 190
const PAD = { top: 36, bottom: 28 }
/** Batang = 60% lebar slot, maks. 5% lebar plot (± 30 px di desktop). */
const BAR_MAX_PCT = 5
const INK = '#16181B'
const BAR = 'rgba(22,24,27,0.2)' // tinta 20%: tanpa lime pada data
const STUB = 'rgba(22,24,27,0.08)'
const MUTED = '#666C74' // = --color-muted

function niceMax(v: number): number {
  const steps = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]
  return steps.find((s) => s >= v) ?? Math.ceil(v / 4) * 4
}

/** Label sumbu X: cukup jarang agar tidak bertumpuk; hari terakhir selalu tampil. */
function labelEvery(n: number): number {
  if (n <= 7) return 1
  if (n <= 14) return 2
  return 7
}

/**
 * Batang vertikal bersudut tinta 20%, hari terakhir yang ada datanya tinta penuh,
 * target sebagai garis putus-putus berlabel. SVG murni, diskalakan seragam.
 */
export function LeadTimeBars({ data, targetHours }: { data: Point[]; targetHours: number }) {
  const n = data.length
  const withData = data.filter((p) => p.avgHours !== null)
  const maxVal = Math.max(targetHours, ...withData.map((p) => p.avgHours!))
  const yMax = niceMax(maxVal * 1.12)
  let hi = -1
  for (let i = n - 1; i >= 0; i--) if (data[i].avgHours !== null) { hi = i; break }
  const every = labelEvery(n)
  const ticks = [0, yMax / 2, yMax]
  const peak = withData.reduce<Point | null>((a, p) => (a === null || p.avgHours! > a.avgHours! ? p : a), null)

  const summary = withData.length === 0
    ? 'Belum ada kedatangan truk di rentang ini.'
    : `Lead time harian ${formatDateShort(data[0].date)}–${formatDateShort(data[n - 1].date)}. `
      + `Tertinggi ${formatHours(peak!.avgHours!)} pada ${formatDateShort(peak!.date)}; `
      + `terbaru ${formatHours(data[hi].avgHours!)} pada ${formatDateShort(data[hi].date)}; target ${formatHours(targetHours)}.`

  const PLOT_H = H - PAD.top - PAD.bottom
  const y = (h: number) => Math.round((PAD.top + PLOT_H - (h / yMax) * PLOT_H) * 10) / 10
  const slot = 100 / n
  const barW = Math.min(slot * 0.6, BAR_MAX_PCT)
  const pc = (x: number) => `${+x.toFixed(2)}%`
  const cxOf = (i: number) => slot * i + slot / 2

  const chart = (
    <svg width="100%" height={H} overflow="visible" className="block text-[14px] md:text-[13px]" aria-hidden>
      {/* grid tipis + label sumbu Y */}
      {ticks.map((t) => (
        <g key={t}>
          <line x1="0" x2="100%" y1={y(t)} y2={y(t)} stroke="#000" strokeOpacity={t === 0 ? 0.1 : 0.05} />
          <text x={-6} y={y(t) + 5} textAnchor="end" fill={MUTED} className="tabular-nums">{formatDecimal1(t)}</text>
        </g>
      ))}
      <text x={-6} y={PAD.top - 16} textAnchor="end" fill={MUTED}>jam</text>

      {data.map((p, i) => {
        const x = pc(cxOf(i) - barW / 2)
        if (p.avgHours === null) return <rect key={p.date} x={x} y={y(0) - 2} width={pc(barW)} height={2} fill={STUB} />
        const top = Math.min(y(p.avgHours), y(0) - 2)
        return <rect key={p.date} x={x} y={top} width={pc(barW)} height={+(y(0) - top).toFixed(1)} rx={1} fill={i === hi ? INK : BAR} />
      })}

      {/* garis target */}
      {targetHours > 0 ? (
        <g>
          <line x1="0" x2="100%" y1={y(targetHours)} y2={y(targetHours)}
            stroke={INK} strokeOpacity={0.7} strokeWidth={1} strokeDasharray="3 4" />
          <text x={4} y={y(targetHours) - 5} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke">
            target {formatDecimal1(targetHours)} jam
          </text>
        </g>
      ) : null}

      {/* gelembung nilai di atas batang sorotan */}
      {hi >= 0 ? (() => {
        const cx = cxOf(hi)
        const top = Math.min(y(data[hi].avgHours!), y(0) - 2)
        const end = cx > 94
        return (
          <text x={pc(end ? Math.min(cx + barW / 2, 100) : cx)} y={top - 6} textAnchor={end ? 'end' : 'middle'}
            fontWeight={500} fill={INK} className="tabular-nums">{`${formatDecimal1(data[hi].avgHours!)} jam`}</text>
        )
      })() : null}

      {/* label sumbu X */}
      {data.map((p, i) => {
        if ((n - 1 - i) % every !== 0) return null
        const last = i === n - 1
        return (
          <text key={p.date} x={pc(last ? Math.min(cxOf(i) + barW / 2, 100) : cxOf(i))} y={H - 8}
            textAnchor={last ? 'end' : 'middle'} fill={i === hi ? INK : MUTED}>
            {formatDateShort(p.date)}
          </text>
        )
      })}
    </svg>
  )

  return (
    <figure className="m-0">
      <ul aria-hidden className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2 bg-ink/20" />rata-rata harian</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2 bg-ink" />hari terakhir</li>
        <li className="flex items-center gap-1.5">
          <svg viewBox="0 0 16 4" className="h-1 w-4"><line x1="0" x2="16" y1="2" y2="2" stroke={INK} strokeOpacity={0.7} strokeDasharray="3 3" /></svg>
          target {formatDecimal1(targetHours)} jam
        </li>
      </ul>
      <div role="img" aria-label={summary} className="pl-[32px]">
        {chart}
      </div>
      {/* sr-only di pembungkus, bukan di <table>: tabel mengabaikan lebar 1px dan melebarkan halaman di HP */}
      <div className="sr-only">
      <table>
        <caption>Rata-rata lead time pabrik → gudang per hari kedatangan</caption>
        <thead><tr><th scope="col">Tanggal</th><th scope="col">Rata-rata (jam)</th><th scope="col">Perjalanan</th></tr></thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.date}>
              <td>{formatDateShort(p.date)}</td>
              <td>{p.avgHours === null ? 'tidak ada kedatangan' : formatDecimal1(p.avgHours)}</td>
              <td>{p.trips}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  )
}
