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
/** Warna lewat token CSS (kelas fill-/stroke- Tailwind), bukan salinan hex. */
const CRITICAL_RATIO = 1.5

function niceMax(v: number): number {
  const steps = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]
  return steps.find((s) => s >= v) ?? Math.ceil(v / 4) * 4
}

/** Label sumbu X: cukup jarang agar tidak bertumpuk; hari terakhir selalu tampil. */
function labelEvery(n: number): number {
  if (n <= 7) return 1
  if (n <= 14) return 2
  return 10
}

/**
 * Batang vertikal bersudut tinta 20%, hari terakhir yang ada datanya tinta penuh,
 * target sebagai garis putus-putus tipis berlabel di margin kanan, batang di atas 1,5× target merah. SVG murni, diskalakan seragam.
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

  const MIN_GAP_PCT = 9
  const crit = (p: Point) => p.avgHours !== null && p.avgHours > targetHours * CRITICAL_RATIO
  const peakIdx = peak ? data.indexOf(peak) : -1
  // ≤ 14 hari: semua batang. Lebih dari itu: hari terakhir, batang > 1,5× target, puncak; label yang bertabrakan
  // dilepas (batang kritis tetap punya arsiran sebagai tanda selain warna).
  const wanted = n <= 14
    ? data.flatMap((p, i) => (p.avgHours === null ? [] : [i]))
    : [hi, ...data.flatMap((p, i) => (crit(p) ? [i] : [])), peakIdx]
  const picked: number[] = []
  for (const i of wanted) {
    if (i < 0 || picked.includes(i)) continue
    if (n > 14 && picked.some((j) => Math.abs(j - i) * (100 / n) < MIN_GAP_PCT)) continue
    picked.push(i)
  }
  const valueLabels = picked.sort((a, b) => a - b)

  const PLOT_H = H - PAD.top - PAD.bottom
  const y = (h: number) => Math.round((PAD.top + PLOT_H - (h / yMax) * PLOT_H) * 10) / 10
  const slot = 100 / n
  const barW = Math.min(slot * 0.6, BAR_MAX_PCT)
  const pc = (x: number) => `${+x.toFixed(2)}%`
  const cxOf = (i: number) => slot * i + slot / 2
  const labelY = (i: number) => Math.min(y(data[i].avgHours!), y(0) - 2) - 5

  // Teks target (dua baris) di margin kanan. Posisi bawaan: di sekitar garis. Bila baris yang sama dengan label nilai
  // hari terakhir (angka pertama yang dicari GM), teks target pindah ke atas atau bawah garis; label hari terakhir
  // tidak pernah dibuang.
  const ty = y(targetHours)
  const clash = (rows: number[], ly: number) => rows.some((r) => Math.abs(r - ly) < 14)
  const targetRows = (() => {
    const cands = [[ty - 1, ty + 14], [ty - 16, ty - 1], [ty + 15, ty + 30], [ty - 32, ty - 17], [ty + 31, ty + 46]]
    if (hi < 0) return cands[0]
    const ly = labelY(hi)
    return cands.find((c) => !clash(c, ly)) ?? cands[3]
  })()

  const chart = (
    <svg width="100%" height={H} overflow="visible" className="block text-[14px] md:text-[13px]" aria-hidden>
      <defs>
        <pattern id="lt-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" style={{ fill: 'var(--color-kritis)' }} />
          <rect width="2" height="6" style={{ fill: 'var(--color-card)' }} />
        </pattern>
      </defs>
      {/* garis bantu: vertikal tiap 25% lebar, horizontal di tiap tick; label sumbu Y */}
      {[25, 50, 75].map((g) => (
        <line key={g} x1={`${g}%`} x2={`${g}%`} y1={y(yMax)} y2={y(0)} className="stroke-hairline" />
      ))}
      {ticks.map((t) => (
        <g key={t}>
          <line x1="0" x2="100%" y1={y(t)} y2={y(t)} className={t === 0 ? 'stroke-hairline-strong' : 'stroke-hairline'} />
          <text x={-6} y={y(t) + 5} textAnchor="end" className="fill-muted tabular-nums">{formatDecimal1(t)}</text>
        </g>
      ))}
      <text x={-6} y={PAD.top - 16} textAnchor="end" className="fill-muted">jam</text>

      {data.map((p, i) => {
        const x = pc(cxOf(i) - barW / 2)
        if (p.avgHours === null) return <rect key={p.date} x={x} y={y(0) - 2} width={pc(barW)} height={2} className="fill-ink/10" />
        const top = Math.min(y(p.avgHours), y(0) - 2)
        const h = +(y(0) - top).toFixed(1)
        if (crit(p)) return <rect key={p.date} x={x} y={top} width={pc(barW)} height={h} rx={1} fill="url(#lt-hatch)" />
        return <rect key={p.date} x={x} y={top} width={pc(barW)} height={h} rx={1} className={i === hi ? 'fill-ink' : 'fill-ink/20'} />
      })}

      {/* garis target putus-putus tipis; teks di margin kanan, di luar area batang */}
      {targetHours > 0 ? (
        <g>
          <line x1="0" x2="100%" y1={y(targetHours)} y2={y(targetHours)} className="stroke-ink" strokeOpacity={0.7} strokeWidth={1} strokeDasharray="3 4" />
          <text x="100%" dx={8} y={targetRows[0]} className="fill-ink">target</text>
          <text x="100%" dx={8} y={targetRows[1]} className="fill-ink tabular-nums">{formatDecimal1(targetHours)} jam</text>
        </g>
      ) : null}

      {/* nilai di ujung batangnya sendiri */}
      {valueLabels.map((i) => {
        const p = data[i]
        const cx = cxOf(i)
        const top = Math.min(y(p.avgHours!), y(0) - 2)
        // label lain tidak di baris yang sama dengan teks target (dibuang); label hari terakhir selalu tampil
        if (i !== hi && targetHours > 0 && clash(targetRows, top - 5)) return null
        const end = cx > 96
        // hari terakhir dengan slot kosong di kanannya: label mulai dari tepi kiri batang dan meluber ke slot kosong,
        // bukan ke batang tetangga
        const spill = i === hi && i + 1 < n && data[i + 1].avgHours === null
        return (
          <text key={p.date} x={pc(spill ? cx - barW / 2 : end ? Math.min(cx + barW / 2, 100) : cx)} y={top - 5}
            textAnchor={spill ? 'start' : end ? 'end' : 'middle'}
            fontWeight={i === hi ? 500 : 400} strokeWidth={3} paintOrder="stroke"
            className="fill-ink stroke-card tabular-nums">{formatDecimal1(p.avgHours!)}</text>
        )
      })}

      {/* label sumbu X */}
      {data.map((p, i) => {
        if ((n - 1 - i) % every !== 0) return null
        const last = i === n - 1
        return (
          <text key={p.date} x={pc(last ? Math.min(cxOf(i) + barW / 2, 100) : cxOf(i))} y={H - 8}
            textAnchor={last ? 'end' : 'middle'} className={i === hi ? 'fill-ink' : 'fill-muted'}>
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
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2 bg-kritis" style={{ backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 2px, var(--color-card) 2px 3px)' }} />lebih dari 1,5× target (arsir)</li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t border-dotted border-ink/70" />
          target {formatDecimal1(targetHours)} jam
        </li>
      </ul>
      <div role="img" aria-label={summary} className="pr-[60px] pl-[32px] md:pr-[56px]">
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
