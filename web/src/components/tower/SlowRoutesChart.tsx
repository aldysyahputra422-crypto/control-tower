import { LATE_ROUTE_THRESHOLD } from '@/lib/domain/constants'
import { formatDecimal1, formatDelay, formatPct } from '@/lib/format'

type Route = { routeId: string; label: string; avgHours: number; targetHours: number; delayPct: number; trips: number }

const INK = '#16181B'
const LATE = 'rgba(22,24,27,0.35)'
const EARLY = 'rgba(22,24,27,0.12)'
const TRACK = '#EEF0F2'
const GRID = 'rgba(22,24,27,0.12)' // = --color-hairline
const CRITICAL = '#D03A1E' // = --color-kritis; batang > 1,5× target
/** Selisih lebih dari 50% = lama perjalanan di atas 1,5× target. */
const CRITICAL_DELAY = 0.5

/**
 * Batang horizontal bersudut: label kiri, keterlambatan kanan. Tanpa warna status (warna status hanya di FEFO):
 * melewati ambang = tinta penuh, terlambat = tinta 35%, tepat waktu = tinta 12%.
 */
export function SlowRoutesChart({ routes }: { routes: Route[] }) {
  if (routes.length === 0) {
    return <p className="py-6 text-[13px] text-muted">Belum ada perjalanan selesai di rentang ini.</p>
  }
  const scale = Math.max(LATE_ROUTE_THRESHOLD, ...routes.map((r) => r.delayPct))
  const late = routes.filter((r) => r.delayPct > 0)
  const summary = late.length === 0
    ? `Semua ${routes.length} rute tiba sesuai atau lebih cepat dari target.`
    : `Rute paling lambat: ${routes[0].label}, ${formatPct(routes[0].delayPct, { signed: true })} dari target. `
      + `${late.length} dari ${routes.length} rute melewati target.`

  return (
    <figure className="m-0">
      {/* role=img di pembungkus (bukan di <ol>, yang akan kehilangan semantik daftar); angka lengkap di tabel sr-only */}
      <div role="img" aria-label={summary}>
      <ol aria-hidden className="flex flex-col gap-3.5">
        {routes.map((r, i) => {
          const worst = i === 0 && r.delayPct > LATE_ROUTE_THRESHOLD
          const frac = Math.max(0, r.delayPct) / scale
          const over = r.delayPct > LATE_ROUTE_THRESHOLD
          const color = r.delayPct > CRITICAL_DELAY ? CRITICAL : r.delayPct <= 0 ? EARLY : over ? INK : LATE
          return (
            <li
              key={r.routeId}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.2fr)_minmax(72px,1fr)_9.5rem]"
            >
              <span className="order-1 truncate text-[13px] text-ink" title={r.label}>{r.label}</span>
              <svg className="order-3 col-span-2 h-2 w-full sm:order-2 sm:col-span-1" aria-hidden>
                <rect x="0" y="0" width="100%" height="8" fill={TRACK} />
                {[25, 50, 75].map((g) => <line key={g} x1={`${g}%`} x2={`${g}%`} y1="0" y2="8" stroke={GRID} />)}
                <rect x="0" y="0" width={`${Math.max(frac * 100, 3)}%`} height="8" fill={color} />
                <rect x="0" y="0" width="2" height="8" fill={INK} />
              </svg>
              <span className={`order-2 text-right text-[13px] whitespace-nowrap tabular-nums sm:order-3 ${worst ? 'font-medium text-ink' : r.delayPct <= 0 ? 'text-muted' : 'text-ink-2'}`}>
                {formatDelay(r.delayPct)}
              </span>
            </li>
          )
        })}
      </ol>
      </div>
      <p aria-hidden className="mt-3 text-[12px] text-muted">
        <span className="mr-2 inline-block h-2.5 w-0.5 bg-ink align-baseline" />garis hitam = target lead time rute; batang merah = lebih dari 1,5× target
      </p>
      {/* sr-only di pembungkus, bukan di <table>: tabel mengabaikan lebar 1px dan melebarkan halaman di HP */}
      <div className="sr-only">
      <table>
        <caption>5 rute paling lambat terhadap target lead time</caption>
        <thead><tr><th scope="col">Rute</th><th scope="col">Rata-rata (jam)</th><th scope="col">Target (jam)</th><th scope="col">Selisih</th><th scope="col">Perjalanan</th></tr></thead>
        <tbody>
          {routes.map((r) => (
            <tr key={r.routeId}>
              <td>{r.label}</td><td>{formatDecimal1(r.avgHours)}</td><td>{formatDecimal1(r.targetHours)}</td>
              <td>{formatPct(r.delayPct, { signed: true })}</td><td>{r.trips}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  )
}
