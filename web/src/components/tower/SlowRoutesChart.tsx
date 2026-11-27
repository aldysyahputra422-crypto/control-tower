import { LATE_ROUTE_THRESHOLD } from '@/lib/domain/constants'
import { formatDecimal, formatPct } from '@/lib/format'

type Route = { routeId: string; label: string; avgHours: number; targetHours: number; delayPct: number; trips: number }

const INK = '#1C1C1E'
const MERAH = '#D64545'
const TRACK = '#E6E6EA'

/** Batang horizontal membulat: label kiri, keterlambatan kanan. Merah hanya untuk yang terburuk bila > 20%. */
export function SlowRoutesChart({ routes }: { routes: Route[] }) {
  if (routes.length === 0) {
    return <p className="py-6 text-[13px] text-neutral-500">Belum ada perjalanan selesai di rentang ini.</p>
  }
  const scale = Math.max(LATE_ROUTE_THRESHOLD, ...routes.map((r) => r.delayPct))
  const late = routes.filter((r) => r.delayPct > 0)
  const summary = late.length === 0
    ? `Semua ${routes.length} rute tiba sesuai atau lebih cepat dari target.`
    : `Rute paling lambat: ${routes[0].label}, ${formatPct(routes[0].delayPct, { signed: true })} dari target. `
      + `${late.length} dari ${routes.length} rute melewati target.`

  return (
    <figure className="m-0">
      <ol role="img" aria-label={summary} className="flex flex-col gap-3.5">
        {routes.map((r, i) => {
          const worst = i === 0 && r.delayPct > LATE_ROUTE_THRESHOLD
          const frac = Math.max(0, r.delayPct) / scale
          const color = r.delayPct <= 0 ? '#B9B9C0' : worst ? MERAH : INK
          return (
            <li key={r.routeId} className="grid grid-cols-[minmax(0,1fr)_minmax(72px,1.1fr)_3.25rem] items-center gap-3">
              <span className="truncate text-[13px] text-ink" title={r.label}>{r.label}</span>
              <svg className="h-2.5 w-full" aria-hidden>
                <rect x="0" y="0" width="100%" height="10" rx="5" fill={TRACK} />
                <rect x="0" y="0" width={`${Math.max(frac * 100, 8)}%`} height="10" rx="5" fill={color} />
              </svg>
              <span className={`text-right text-[13px] font-medium tabular-nums ${worst ? 'text-merah' : r.delayPct <= 0 ? 'text-neutral-500' : 'text-ink'}`}>
                {formatPct(r.delayPct, { signed: true, digits: 0 })}
              </span>
            </li>
          )
        })}
      </ol>
      <table className="sr-only">
        <caption>5 rute paling lambat terhadap target lead time</caption>
        <thead><tr><th scope="col">Rute</th><th scope="col">Rata-rata (jam)</th><th scope="col">Target (jam)</th><th scope="col">Selisih</th><th scope="col">Perjalanan</th></tr></thead>
        <tbody>
          {routes.map((r) => (
            <tr key={r.routeId}>
              <td>{r.label}</td><td>{formatDecimal(r.avgHours)}</td><td>{formatDecimal(r.targetHours)}</td>
              <td>{formatPct(r.delayPct, { signed: true })}</td><td>{r.trips}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
