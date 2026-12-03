import { transferHours } from '@/lib/domain/advisor'
import { formatDecimal1 } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'

type Net = TowerData['network']

/** Rata-rata lebih dari 1,5× target = merah (sama dengan batang merah di "5 rute paling lambat"). */
const CRITICAL_RATIO = 1.5

type Pt = { x: number; y: number }
type LabelSide = 'left' | 'right' | 'below' | 'above' | 'aboveStart'

/** Label garis: posisi pada garis (t, dari ujung pertama kunci), lalu geser (dx, dy) dan perataan. */
type EdgeCfg = { c?: Pt; c1?: Pt; c2?: Pt; t?: number; dx?: number; dy?: number; anchor?: 'start' | 'middle' | 'end' }

/** Satu tata letak peta: kotak pandang, posisi kota, bentuk garis, dan ukuran huruf (unit SVG). */
type Layout = {
  w: number; h: number
  pos: Record<string, Pt & { label: LabelSide }>
  edge: Record<string, EdgeCfg>
  /** Ukuran huruf: nama kota, kota/km biasa, label rute lambat. */
  font: { name: number; small: number; strong: number }
  /**
   * Layar sempit: nama tanpa "Pabrik"/"Gudang" (bentuk titik + legenda yang membedakan), dan baris kota
   * hanya bila berbeda dari nama.
   */
  compact: boolean
}

/**
 * Posisi skematis (bukan skala): utara di atas, Selat Madura di kanan.
 * Gresik barat laut Surabaya; Sidoarjo di selatan Surabaya; Mojokerto di barat; Pandaan dan Kejayan (Pasuruan) di selatan.
 * Garis Gresik → Kejayan memutar lewat sisi laut agar tidak menembus Surabaya/Sidoarjo.
 */
const WIDE: Layout = {
  // ditampilkan selebar 440 px → 1 unit ≈ 1,16 px: huruf 10,5 unit ≈ 12 px
  w: 380, h: 292,
  pos: {
    GRS: { x: 96, y: 36, label: 'left' },
    SBY: { x: 222, y: 60, label: 'right' },
    SDA: { x: 212, y: 150, label: 'right' },
    MJK: { x: 64, y: 160, label: 'below' },
    PDN: { x: 134, y: 246, label: 'below' },
    KJY: { x: 318, y: 252, label: 'below' },
  },
  edge: {
    'GRS-KJY': { c1: { x: 300, y: -40 }, c2: { x: 392, y: 120 }, t: 0.8, dx: -4 },
    'PDN-SBY': { c: { x: 150, y: 120 }, t: 0.45 },
    'GRS-SBY': { t: 0.5 },
    'GRS-SDA': { t: 0.3 },
    'GRS-MJK': { t: 0.5 },
    'PDN-SDA': { t: 0.62 },
    'PDN-MJK': { t: 0.5 },
    'PDN-KJY': { t: 0.5 },
    'SBY-SDA': { t: 0.5, dx: 8, anchor: 'start' },
  },
  font: { name: 11.5, small: 10.5, strong: 11 },
  compact: false,
}

const NARROW: Layout = {
  // HP 390: peta ±316 px untuk 316 unit → 1 unit ≈ 1 px; semua huruf ≥ 12,5 unit
  w: 316, h: 352,
  pos: {
    GRS: { x: 44, y: 58, label: 'above' },
    SBY: { x: 176, y: 84, label: 'above' },
    SDA: { x: 166, y: 190, label: 'right' },
    MJK: { x: 26, y: 214, label: 'aboveStart' },
    PDN: { x: 146, y: 296, label: 'below' },
    KJY: { x: 262, y: 300, label: 'below' },
  },
  edge: {
    'GRS-KJY': { c1: { x: 292, y: -30 }, c2: { x: 336, y: 196 }, t: 0.82, dx: -8, anchor: 'end' },
    'PDN-SBY': { c: { x: 140, y: 170 }, t: 0.5, dx: -12, anchor: 'end' },
    'GRS-SBY': { t: 0.3 },
    'GRS-SDA': { t: 0.38 },
    'GRS-MJK': { t: 0.42 },
    'PDN-SDA': { t: 0.42, dx: 8, anchor: 'start' },
    'PDN-MJK': { t: 0.5 },
    'PDN-KJY': { t: 0.5 },
    'SBY-SDA': { t: 0.5, dx: 8, anchor: 'start' },
  },
  font: { name: 13, small: 12.5, strong: 13 },
  compact: true,
}

const r1 = (n: number) => Math.round(n * 10) / 10

function curve(L: Layout, a: Pt, b: Pt, key: string, reverse = false) {
  const e = L.edge[key] ?? {}
  const [p0, p1] = reverse ? [b, a] : [a, b]
  const t = e.t ?? 0.5
  const u = 1 - t
  const M = `M${r1(p0.x)} ${r1(p0.y)}`
  // label dihitung pada arah a → b (tidak terpengaruh `reverse`)
  let at: Pt = { x: u * a.x + t * b.x, y: u * a.y + t * b.y }
  let d = `${M} L${r1(p1.x)} ${r1(p1.y)}`
  if (e.c1 && e.c2) {
    const [k1, k2] = reverse ? [e.c2, e.c1] : [e.c1, e.c2]
    at = {
      x: u ** 3 * a.x + 3 * u * u * t * e.c1.x + 3 * u * t * t * e.c2.x + t ** 3 * b.x,
      y: u ** 3 * a.y + 3 * u * u * t * e.c1.y + 3 * u * t * t * e.c2.y + t ** 3 * b.y,
    }
    d = `${M} C${k1.x} ${k1.y} ${k2.x} ${k2.y} ${r1(p1.x)} ${r1(p1.y)}`
  } else if (e.c) {
    at = { x: u * u * a.x + 2 * u * t * e.c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * e.c.y + t * t * b.y }
    d = `${M} Q${e.c.x} ${e.c.y} ${r1(p1.x)} ${r1(p1.y)}`
  }
  return { d, label: { x: r1(at.x + (e.dx ?? 0)), y: r1(at.y + (e.dy ?? 0)), anchor: e.anchor ?? 'middle' } }
}

const pairKey = (a: string, b: string) => [a, b].sort().join('-')

const km = (n: number) => `${Math.round(n)} km`
const jam = (n: number) => `${formatDecimal1(n)} j`

type Place = { kind: 'Pabrik' | 'Gudang'; name: string; city: string }

/** Satu SVG peta untuk satu tata letak; hanya rute pabrik → gudang + satu mutasi yang disarankan yang digambar. */
function NetworkSvg({ L, id, places, routes, advised, advisedKm, desc, className }: {
  L: Layout; id: string; places: Map<string, Place>; routes: Net['routes']; advised: Net['advised']
  advisedKm: number | null; desc: string; className: string
}) {
  const halo = { strokeWidth: 3, paintOrder: 'stroke' as const }
  return (
    <svg viewBox={`0 0 ${L.w} ${L.h}`} role="img" aria-labelledby={`${id}-title ${id}-desc`} className={className}>
      <title id={`${id}-title`}>Jaringan kirim Jawa Timur (skematis)</title>
      <desc id={`${id}-desc`}>{desc}</desc>
      <defs>
        <marker id={`${id}-arrow`} viewBox="0 0 8 8" refX="12" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 z" className="fill-ink" />
        </marker>
      </defs>

      {/* rute pabrik → gudang (padat): yang lambat merah + "km · target", sisanya km saja, lebih tipis */}
      {[...routes].sort((a, b) => Number(slow(a)) - Number(slow(b))).map((r) => {
        const pa = L.pos[r.factoryCode]
        const pb = L.pos[r.warehouseCode]
        if (!pa || !pb) return null
        const g = curve(L, pa, pb, `${r.factoryCode}-${r.warehouseCode}`)
        const bad = slow(r)
        return (
          <g key={r.id} data-slow={bad || undefined}>
            <path d={g.d} fill="none" className={bad ? 'stroke-kritis' : 'stroke-ink/45'} strokeWidth={bad ? 2 : 1.25} />
            <text x={g.label.x} y={g.label.y} textAnchor={g.label.anchor} dominantBaseline="middle" {...halo}
              className={`stroke-card tabular-nums ${bad ? 'fill-kritis-ink font-medium' : 'fill-muted'}`}
              style={{ fontSize: bad ? L.font.strong : L.font.small }}>
              {bad ? `${km(r.km)} · ${jam(r.targetHours)}` : km(r.km)}
            </text>
          </g>
        )
      })}

      {/* mutasi yang disarankan: putus-putus tebal, panah di gudang tujuan */}
      {advised && L.pos[advised.from] && L.pos[advised.to] ? (() => {
        const key = pairKey(advised.from, advised.to)
        const [k0, k1] = key.split('-')
        const g = curve(L, L.pos[k0], L.pos[k1], key, k0 !== advised.from)
        return (
          <g data-advised>
            <path d={g.d} fill="none" className="stroke-ink" strokeWidth={2.25} strokeDasharray="5 3" markerEnd={`url(#${id}-arrow)`} />
            {advisedKm !== null ? (
              <text x={g.label.x} y={g.label.y} textAnchor={g.label.anchor} dominantBaseline="middle" {...halo}
                className="fill-ink stroke-card font-medium tabular-nums" style={{ fontSize: L.font.strong }}>
                {km(advisedKm)} · ±{transferHours(advisedKm)} jam
              </text>
            ) : null}
          </g>
        )
      })() : null}

      {/* titik: pabrik = kotak hitam, gudang = lingkaran putih */}
      {[...places.entries()].map(([code, p]) => {
        const pos = L.pos[code]
        if (!pos) return null
        const side = pos.label
        const showCity = !L.compact || p.city !== p.name
        const lx = side === 'left' ? pos.x - 9 : side === 'right' ? pos.x + 9 : side === 'aboveStart' ? pos.x + 7 : pos.x
        const anchor = side === 'left' ? 'end' : side === 'right' || side === 'aboveStart' ? 'start' : 'middle'
        const lh = L.font.small + 2
        const ly = side === 'below' ? pos.y + L.font.name + 6
          : side === 'above' || side === 'aboveStart' ? pos.y - 10 - (showCity ? lh : 0)
          : pos.y - (showCity ? 2 : -L.font.name / 3)
        return (
          <g key={code}>
            {p.kind === 'Pabrik'
              ? <rect x={pos.x - 5} y={pos.y - 5} width={10} height={10} className="fill-ink" />
              : <circle cx={pos.x} cy={pos.y} r={5} className="fill-card stroke-ink" strokeWidth={1.75} />}
            <text x={lx} y={ly} textAnchor={anchor} {...halo} className="fill-ink stroke-card font-medium" style={{ fontSize: L.font.name }}>
              {L.compact ? p.name : `${p.kind} ${p.name}`}
            </text>
            {showCity ? (
              <text x={lx} y={ly + lh} textAnchor={anchor} {...halo} className="fill-muted stroke-card" style={{ fontSize: L.font.small }}>
                {p.city}
              </text>
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

const slow = (r: Net['routes'][number]) => r.avgHours !== null && r.avgHours > CRITICAL_RATIO * r.targetHours

/** Kartu "Jaringan kirim": peta skematis rute pabrik → gudang dan mutasi yang sedang disarankan. */
export function ShippingNetwork({ network }: { network: Net }) {
  const { factories, warehouses, routes, lanes, advised } = network
  const places = new Map<string, Place>([
    ...factories.map((f) => [f.code, { kind: 'Pabrik' as const, name: f.name.replace(/^Pabrik /, ''), city: f.city }] as const),
    ...warehouses.map((w) => [w.code, { kind: 'Gudang' as const, name: w.name, city: w.city }] as const),
  ])
  const full = (code: string) => {
    const p = places.get(code)
    return p ? `${p.kind} ${p.name} (${p.city})` : code
  }
  const short = (code: string) => {
    const p = places.get(code)
    return p ? `${p.kind} ${p.name}` : code
  }
  const isAdvised = (a: string, b: string) => advised !== null && pairKey(a, b) === pairKey(advised.from, advised.to)
  const advisedKm = lanes.find((l) => isAdvised(l.a, l.b))?.km ?? null
  const slowCount = routes.filter(slow).length

  const desc = [
    `${routes.length} rute pabrik ke gudang, ${slowCount} rata-rata lebih dari 1,5 kali target.`,
    advised ? `Mutasi yang disarankan: ${full(advised.from)} ke ${full(advised.to)}.` : '',
  ].join(' ').trim()
  const common = { places, routes, advised, advisedKm, desc }

  return (
    <figure className="m-0">
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,440px)_minmax(0,1fr)] sm:items-start">
        <div>
          <NetworkSvg {...common} L={WIDE} id="net-w" className="hidden h-auto w-full max-w-[440px] overflow-visible sm:block" />
          <NetworkSvg {...common} L={NARROW} id="net-n" className="block h-auto w-full overflow-visible sm:hidden" />
        </div>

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
            <svg width="22" height="4" className="shrink-0"><line x1="0" x2="22" y1="2" y2="2" className="stroke-ink/45" strokeWidth={1.25} /></svg>
            rute pabrik → gudang: jarak
          </p>
          <p className="flex items-center gap-2">
            <svg width="22" height="4" className="shrink-0"><line x1="0" x2="22" y1="2" y2="2" className="stroke-kritis" strokeWidth={2} /></svg>
            rata-rata lebih dari 1,5× target: jarak · target jam
          </p>
          {advised ? (
            <p className="mt-1 border-t border-hairline pt-2 text-ink">
              <span className="flex items-center gap-2">
                <svg width="22" height="6" className="shrink-0"><line x1="0" x2="22" y1="3" y2="3" className="stroke-ink" strokeWidth={2.25} strokeDasharray="5 3" /></svg>
                <span className="font-medium">mutasi yang disarankan</span>
              </span>
              <span className="mt-1 block text-ink-2">
                {advised.batchId ? `Pindahkan ${advised.batchId}: ` : ''}{short(advised.from)} → {short(advised.to)}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      {/* versi teks lengkap untuk pembaca layar, termasuk jalur mutasi yang tidak digambar */}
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
