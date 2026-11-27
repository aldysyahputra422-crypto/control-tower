import { formatDateShort, formatDecimal, formatHours } from '@/lib/format'

type Point = { date: string; avgHours: number | null; trips: number }

const W = 640
const H = 200
const PAD = { left: 30, right: 6, top: 34, bottom: 26 }
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom
const INK = '#1C1C1E'
const LIME = '#D4F36B'
const STUB = '#DCDCE1'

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
 * Batang vertikal membulat (tinta), batang terbaru yang ada datanya disorot lime,
 * garis target putus-putus. SVG murni, diskalakan seragam.
 */
export function LeadTimeBars({ data, targetHours }: { data: Point[]; targetHours: number }) {
  const n = data.length
  const withData = data.filter((p) => p.avgHours !== null)
  const maxVal = Math.max(targetHours, ...withData.map((p) => p.avgHours!))
  const yMax = niceMax(maxVal * 1.12)
  const y = (h: number) => PAD.top + PLOT_H - (h / yMax) * PLOT_H
  const slot = PLOT_W / n
  const barW = Math.min(slot * 0.6, 30)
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

  return (
    <figure className="m-0">
      <ul aria-hidden className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-neutral-500">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-1.5 rounded-full bg-ink" />rata-rata harian</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-1.5 rounded-full bg-lime" />hari terakhir</li>
        <li className="flex items-center gap-1.5">
          <svg viewBox="0 0 16 4" className="h-1 w-4"><line x1="0" x2="16" y1="2" y2="2" stroke={INK} strokeOpacity={0.55} strokeDasharray="3 3" /></svg>
          target {formatDecimal(targetHours)} jam
        </li>
      </ul>
      <div role="img" aria-label={summary}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden>
          {/* grid tipis + label sumbu Y */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#000" strokeOpacity={t === 0 ? 0.1 : 0.05} />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8E8E93" className="tabular-nums">
                {formatDecimal(t)}
              </text>
            </g>
          ))}
          <text x={PAD.left - 8} y={PAD.top - 14} textAnchor="end" fontSize="11" fill="#8E8E93">jam</text>

          {data.map((p, i) => {
            const cx = PAD.left + slot * i + slot / 2
            if (p.avgHours === null) {
              return <rect key={p.date} x={cx - barW / 2} y={y(0) - 4} width={barW} height={4} rx={2} fill={STUB} />
            }
            const top = Math.min(y(p.avgHours), y(0) - barW)
            return (
              <rect key={p.date} x={cx - barW / 2} y={top} width={barW} height={y(0) - top} rx={barW / 2}
                fill={i === hi ? LIME : INK} />
            )
          })}

          {/* garis target */}
          {targetHours > 0 ? (
            <g>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(targetHours)} y2={y(targetHours)}
                stroke={INK} strokeOpacity={0.55} strokeWidth={1} strokeDasharray="3 4" />
            </g>
          ) : null}

          {/* gelembung nilai di atas batang sorotan */}
          {hi >= 0 ? (() => {
            const cx = PAD.left + slot * hi + slot / 2
            const label = `${formatDecimal(data[hi].avgHours!)} j`
            const bw = 14 + label.length * 6.4
            const top = Math.min(y(data[hi].avgHours!), y(0) - barW)
            const bx = Math.min(Math.max(cx - bw / 2, PAD.left), W - PAD.right - bw)
            return (
              <g>
                <rect x={bx} y={top - 28} width={bw} height={20} rx={10} fill="#fff" stroke="#000" strokeOpacity={0.08} />
                <text x={bx + bw / 2} y={top - 14} textAnchor="middle" fontSize="11" fontWeight={500} fill={INK}>{label}</text>
              </g>
            )
          })() : null}

          {/* label sumbu X */}
          {data.map((p, i) => {
            const show = (n - 1 - i) % every === 0
            if (!show) return null
            const cx = PAD.left + slot * i + slot / 2
            return (
              <text key={p.date} x={i === n - 1 ? Math.min(cx + barW / 2, W - PAD.right) : cx} y={H - 6}
                textAnchor={i === n - 1 ? 'end' : 'middle'} fontSize="11" fill={i === hi ? INK : '#8E8E93'}>
                {formatDateShort(p.date)}
              </text>
            )
          })}
        </svg>
      </div>
      <table className="sr-only">
        <caption>Rata-rata lead time pabrik → gudang per hari kedatangan</caption>
        <thead><tr><th scope="col">Tanggal</th><th scope="col">Rata-rata (jam)</th><th scope="col">Perjalanan</th></tr></thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.date}>
              <td>{formatDateShort(p.date)}</td>
              <td>{p.avgHours === null ? 'tidak ada kedatangan' : formatDecimal(p.avgHours)}</td>
              <td>{p.trips}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
