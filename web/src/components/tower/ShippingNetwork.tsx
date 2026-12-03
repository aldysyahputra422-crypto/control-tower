import { transferHours } from '@/lib/domain/advisor'
import { formatDecimal1 } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'

type Net = TowerData['network']

/** Rata-rata lebih dari 1,5× target = merah (sama dengan batang merah di "5 rute paling lambat"). */
const CRITICAL_RATIO = 1.5

const W = 380
const H = 292

type Pt = { x: number; y: number }
type LabelSide = 'left' | 'right' | 'below' | 'belowLeft' | 'belowRight' | 'aboveRight'

/**
 * Posisi skematis (bukan skala): utara di atas, Selat Madura di kanan.
 * Gresik barat laut Surabaya; Sidoarjo di selatan Surabaya; Mojokerto di barat; Pandaan dan Kejayan (Pasuruan) di selatan.
 */
const POS: Record<string, Pt & { label: LabelSide }> = {
  GRS: { x: 96, y: 36, label: 'left' },
  SBY: { x: 222, y: 60, label: 'right' },
  SDA: { x: 212, y: 150, label: 'right' },
  MJK: { x: 64, y: 160, label: 'below' },
  PDN: { x: 134, y: 246, label: 'below' },
  KJY: { x: 318, y: 252, label: 'below' },
}

/**
 * Bentuk tiap garis: titik kendali (kuadrat `c`, atau kubik `c1`+`c2`) agar garis panjang memutar lewat sisi laut
 * dan tidak menembus kota lain; label duduk di atas garis pada posisi `t` (0–1). Tanpa entri: garis lurus, label di tengah.
 */
const EDGE: Record<string, { c?: Pt; c1?: Pt; c2?: Pt; t?: number }> = {
  'GRS-KJY': { c1: { x: 300, y: -40 }, c2: { x: 392, y: 120 }, t: 0.62 },
  'PDN-SBY': { c: { x: 150, y: 120 }, t: 0.45 },
  'KJY-MJK': { c: { x: 176, y: 228 }, t: 0.3 },
  'KJY-SBY': { c: { x: 370, y: 112 }, t: 0.5 },
  'MJK-SBY': { c: { x: 124, y: 84 }, t: 0.3 },
  'GRS-SDA': { t: 0.4 },
  'GRS-MJK': { t: 0.5 },
  'MJK-SDA': { t: 0.72 }, // t dihitung dari Sidoarjo (urutan gudang)
  'PDN-SDA': { t: 0.55 },
  'KJY-SDA': { t: 0.45 },
}

const r1 = (n: number) => Math.round(n * 10) / 10

function curve(a: Pt, b: Pt, key: string, reverse = false) {
  const e = EDGE[key] ?? {}
  const [p0, p1] = reverse ? [b, a] : [a, b]
  const t = e.t ?? 0.5
  const u = 1 - t
  const M = `M${r1(p0.x)} ${r1(p0.y)}`
  // label dihitung pada arah a → b (tidak terpengaruh `reverse`)
  if (e.c1 && e.c2) {
    const [k1, k2] = reverse ? [e.c2, e.c1] : [e.c1, e.c2]
    const at = {
      x: u ** 3 * a.x + 3 * u * u * t * e.c1.x + 3 * u * t * t * e.c2.x + t ** 3 * b.x,
      y: u ** 3 * a.y + 3 * u * u * t * e.c1.y + 3 * u * t * t * e.c2.y + t ** 3 * b.y,
    }
    return { d: `${M} C${k1.x} ${k1.y} ${k2.x} ${k2.y} ${r1(p1.x)} ${r1(p1.y)}`, label: { x: r1(at.x), y: r1(at.y) } }
  }
  if (e.c) {
    const at = { x: u * u * a.x + 2 * u * t * e.c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * e.c.y + t * t * b.y }
    return { d: `${M} Q${e.c.x} ${e.c.y} ${r1(p1.x)} ${r1(p1.y)}`, label: { x: r1(at.x), y: r1(at.y) } }
  }
  return { d: `${M} L${r1(p1.x)} ${r1(p1.y)}`, label: { x: r1(u * a.x + t * b.x), y: r1(u * a.y + t * b.y) } }
}

const pairKey = (a: string, b: string) => [a, b].sort().join('-')
const routeKey = (f: string, w: string) => `${f}-${w}`

const km = (n: number) => `${Math.round(n)} km`
const jam = (n: number) => `${formatDecimal1(n)} j`

/** Kartu "Jaringan kirim": peta skematis pabrik → gudang dan jalur mutasi antargudang. */
export function ShippingNetwork({ network }: { network: Net }) {
  const { factories, warehouses, routes, lanes, advised } = network
  const place = new Map<string, { kind: 'Pabrik' | 'Gudang'; name: string; city: string }>([
    ...factories.map((f) => [f.code, { kind: 'Pabrik' as const, name: f.name.replace(/^Pabrik /, ''), city: f.city }] as const),
    ...warehouses.map((w) => [w.code, { kind: 'Gudang' as const, name: w.name, city: w.city }] as const),
  ])
  const full = (code: string) => {
    const p = place.get(code)
    return p ? `${p.kind} ${p.name} (${p.city})` : code
  }
  const slow = (r: Net['routes'][number]) => r.avgHours !== null && r.avgHours > CRITICAL_RATIO * r.targetHours
  const isAdvised = (a: string, b: string) => advised !== null && pairKey(a, b) === pairKey(advised.from, advised.to)
  const slowCount = routes.filter(slow).length

  const desc = [
    `${routes.length} rute pabrik ke gudang, ${slowCount} rata-rata lebih dari 1,5 kali target.`,
    `${lanes.length} jalur mutasi antargudang.`,
    advised ? `Mutasi yang disarankan: ${full(advised.from)} ke ${full(advised.to)}.` : '',
  ].join(' ').trim()

  return (
    <figure className="m-0">
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,440px)_minmax(0,1fr)] sm:items-start">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby="net-title net-desc"
          className="block h-auto w-full max-w-[440px] overflow-visible"
        >
          <title id="net-title">Jaringan kirim Jawa Timur (skematis)</title>
          <desc id="net-desc">{desc}</desc>
          <defs>
            <marker id="net-arrow" viewBox="0 0 8 8" refX="12" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0 0 L8 4 L0 8 z" className="fill-ink" />
            </marker>
          </defs>


          {/* jalur mutasi gudang ↔ gudang (putus-putus) */}
          {lanes.map((l) => {
            if (isAdvised(l.a, l.b)) return null
            const g = curve(POS[l.a], POS[l.b], pairKey(l.a, l.b))
            return (
              <g key={`lane-${l.a}-${l.b}`}>
                <path d={g.d} fill="none" className="stroke-ink/40" strokeWidth={1} strokeDasharray="3 3" />
                <text x={g.label.x} y={g.label.y} textAnchor="middle" dominantBaseline="middle" 
                  className="fill-muted stroke-card text-[10.5px] max-sm:text-[12px]" strokeWidth={3} paintOrder="stroke">{km(l.km)}</text>
              </g>
            )
          })}

          {/* rute pabrik → gudang (padat) */}
          {routes.map((r) => {
            if (!POS[r.factoryCode] || !POS[r.warehouseCode]) return null
            const g = curve(POS[r.factoryCode], POS[r.warehouseCode], routeKey(r.factoryCode, r.warehouseCode))
            const bad = slow(r)
            return (
              <g key={r.id}>
                <path d={g.d} fill="none" className={bad ? 'stroke-kritis' : 'stroke-ink/55'} strokeWidth={bad ? 2 : 1.25} />
                <text x={g.label.x} y={g.label.y} textAnchor="middle" dominantBaseline="middle"
                  className={`stroke-card text-[10.5px] tabular-nums max-sm:text-[12px] ${bad ? 'fill-kritis-ink font-medium' : 'fill-ink-2'}`} strokeWidth={3} paintOrder="stroke">
                  {km(r.km)} · {jam(r.targetHours)}
                </text>
              </g>
            )
          })}

          {/* mutasi yang disarankan: di atas semua garis, berpanah */}
          {advised && POS[advised.from] && POS[advised.to] ? (() => {
            const lane = lanes.find((l) => isAdvised(l.a, l.b))
            const key = pairKey(advised.from, advised.to)
            const g = curve(POS[advised.from], POS[advised.to], key)
            // panah di ujung tujuan: kalau urutan kunci terbalik, gambar garis dari tujuan dan pasang panah di awal
            // kunci jalur urut abjad; arah gambar dibalik bila asal mutasi bukan ujung pertama, panah selalu di tujuan
            const [k0] = key.split('-')
            const gd = curve(POS[k0], POS[key.split('-')[1]], key, k0 !== advised.from)
            return (
              <g data-advised>
                <path d={gd.d} fill="none" className="stroke-ink" strokeWidth={2} strokeDasharray="5 3" markerEnd="url(#net-arrow)" />
                <text x={g.label.x} y={g.label.y} textAnchor="middle" dominantBaseline="middle"
                  className="fill-ink stroke-card text-[10.5px] font-medium tabular-nums max-sm:text-[12px]" strokeWidth={3} paintOrder="stroke">
                  {lane ? km(lane.km) : ''}{advised.batchId ? ` · ${advised.batchId}` : ''}
                </text>
              </g>
            )
          })() : null}

          {/* titik: pabrik = kotak hitam, gudang = lingkaran putih */}
          {[...place.entries()].map(([code, p]) => {
            const pos = POS[code]
            if (!pos) return null
            const side = pos.label
            const lx = side === 'left' || side === 'belowLeft' ? pos.x - 9 : side === 'right' || side === 'belowRight' || side === 'aboveRight' ? pos.x + 9 : pos.x
            const anchor = side === 'left' || side === 'belowLeft' ? 'end' : side === 'below' ? 'middle' : 'start'
            const ly = side === 'below' ? pos.y + 17 : side === 'belowLeft' || side === 'belowRight' ? pos.y + 14 : side === 'aboveRight' ? pos.y - 18 : pos.y - 2
            return (
              <g key={code}>
                {p.kind === 'Pabrik'
                  ? <rect x={pos.x - 5} y={pos.y - 5} width={10} height={10} className="fill-ink" />
                  : <circle cx={pos.x} cy={pos.y} r={5} className="fill-card stroke-ink" strokeWidth={1.75} />}
                <text x={lx} y={ly} textAnchor={anchor} className="fill-ink stroke-card text-[11.5px] font-medium max-sm:text-[13px]" strokeWidth={3} paintOrder="stroke">
                  {p.kind} {p.name}
                </text>
                <text x={lx} y={ly + 12.5} textAnchor={anchor} className="fill-muted stroke-card text-[10.5px] max-sm:text-[12px]" strokeWidth={3} paintOrder="stroke">
                  {p.city}
                </text>
              </g>
            )
          })}
        </svg>

        <div aria-hidden className="flex flex-col gap-2 text-[12px] leading-4 text-ink-2">
          <p className="flex items-center gap-2">
            <svg width="22" height="8" className="shrink-0"><rect x="7" y="0" width="8" height="8" className="fill-ink" /></svg>
            pabrik
          </p>
          <p className="flex items-center gap-2">
            <svg width="22" height="10" className="shrink-0"><circle cx="11" cy="5" r="4" className="fill-card stroke-ink" strokeWidth={1.5} /></svg>
            gudang
          </p>
          <p className="flex items-center gap-2">
            <svg width="22" height="4" className="shrink-0"><line x1="0" x2="22" y1="2" y2="2" className="stroke-ink/55" strokeWidth={1.25} /></svg>
            rute pabrik → gudang: jarak · target jam
          </p>
          <p className="flex items-center gap-2">
            <svg width="22" height="4" className="shrink-0"><line x1="0" x2="22" y1="2" y2="2" className="stroke-kritis" strokeWidth={2} /></svg>
            rata-rata lebih dari 1,5× target
          </p>
          <p className="flex items-center gap-2">
            <svg width="22" height="4" className="shrink-0"><line x1="0" x2="22" y1="2" y2="2" className="stroke-ink/40" strokeDasharray="3 3" /></svg>
            jalur mutasi antargudang: jarak
          </p>
          {advised ? (
            <p className="mt-1 border-t border-hairline pt-2 text-ink">
              <span className="flex items-center gap-2">
                <svg width="22" height="6" className="shrink-0"><line x1="0" x2="22" y1="3" y2="3" className="stroke-ink" strokeWidth={2} strokeDasharray="5 3" /></svg>
                <span className="font-medium">mutasi yang disarankan</span>
              </span>
              <span className="mt-1 block text-ink-2">{full(advised.from)} → {full(advised.to)}</span>
            </p>
          ) : null}
        </div>
      </div>

      {/* versi teks lengkap untuk pembaca layar */}
      <div className="sr-only">
        <p>Rute pabrik ke gudang</p>
        <ul>
          {routes.map((r) => (
            <li key={r.id}>
              {full(r.factoryCode)} ke {full(r.warehouseCode)}: {km(r.km)}, target {formatDecimal1(r.targetHours)} jam
              {r.avgHours !== null ? `, rata-rata ${formatDecimal1(r.avgHours)} jam` : ', belum ada perjalanan di periode ini'}
              {slow(r) ? ', lebih dari 1,5 kali target' : ''}
            </li>
          ))}
        </ul>
        <p>Jalur mutasi antargudang</p>
        <ul>
          {lanes.map((l) => (
            <li key={`${l.a}-${l.b}`}>
              {full(l.a)} – {full(l.b)}: {km(l.km)}, sekitar {transferHours(l.km)} jam perjalanan
              {isAdvised(l.a, l.b) ? ' (mutasi yang disarankan)' : ''}
            </li>
          ))}
        </ul>
      </div>
    </figure>
  )
}
