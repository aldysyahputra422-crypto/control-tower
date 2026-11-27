/**
 * Ilustrasi vektor truk boks berpendingin (tampak depan, seperti dari kamera gerbang) untuk baris
 * data contoh yang tidak punya foto (spec §9). Palet sama dengan foto sopir yang sudah distilisasi:
 * tinta, graphite, abu tengah, terang. Plat nomor gaya Indonesia: pelat hitam, huruf putih.
 */

const INK = '#16181B'
const GRAPHITE = '#50565E'
const MID = '#9AA0A6'
const LIGHT = '#F3F4F5'
/** Warna boks muatan bervariasi per plat (deterministik), tetap dalam nada terang. */
const BOX = ['#FFFFFF', '#E8EBEE', '#DCE0E4'] as const

function shade(plate: string): string {
  let h = 0
  for (let i = 0; i < plate.length; i++) h = (h * 31 + plate.charCodeAt(i)) >>> 0
  return BOX[h % BOX.length]
}

export function TruckIllustration({ plate, className = '', label }: { plate: string; className?: string; label?: string }) {
  const box = shade(plate)
  const long = plate.length > 10
  return (
    <svg
      viewBox="0 0 280 200"
      role="img"
      aria-label={label ?? `Ilustrasi truk ${plate}`}
      data-testid="truck-illustration"
      className={className}
      preserveAspectRatio="xMidYMid slice"
    >
      {/* latar: dinding dok + lantai */}
      <rect width="280" height="200" fill={LIGHT} />
      <rect y="166" width="280" height="34" fill="#E4E7EA" />
      <ellipse cx="140" cy="172" rx="94" ry="6" fill={INK} opacity=".14" />

      {/* boks muatan + unit pendingin */}
      <rect x="58" y="14" width="164" height="116" rx="3" fill={box} />
      <rect x="58" y="14" width="164" height="5" rx="2" fill={MID} />
      <rect x="58" y="14" width="5" height="116" fill={MID} opacity=".45" />
      <rect x="217" y="14" width="5" height="116" fill={MID} opacity=".45" />
      <rect x="104" y="27" width="72" height="32" rx="3" fill={MID} />
      <g stroke={INK} strokeOpacity=".38" strokeWidth="2" strokeLinecap="round">
        <path d="M113 35h54M113 41h54M113 47h54M113 53h54" />
      </g>

      {/* spion */}
      <g fill={INK}>
        <path d="M76 84l-9 2" stroke={INK} strokeWidth="2.5" />
        <path d="M204 84l9 2" stroke={INK} strokeWidth="2.5" />
        <rect x="58" y="78" width="9" height="26" rx="2" />
        <rect x="213" y="78" width="9" height="26" rx="2" />
      </g>

      {/* kabin */}
      <rect x="74" y="66" width="132" height="92" rx="12" fill={GRAPHITE} />
      <rect x="84" y="74" width="112" height="40" rx="6" fill={MID} />
      <path d="M150 74h22l-30 40h-22z" fill={LIGHT} opacity=".35" />
      <path d="M96 112l20-5M164 112l20-5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <rect x="84" y="121" width="20" height="11" rx="3" fill={LIGHT} />
      <rect x="176" y="121" width="20" height="11" rx="3" fill={LIGHT} />
      <rect x="110" y="119" width="60" height="16" rx="2" fill={INK} />
      <path d="M115 124h50M115 129h50" stroke={GRAPHITE} strokeWidth="1.5" />

      {/* bemper, ban, plat */}
      <rect x="84" y="154" width="24" height="17" rx="3" fill={INK} />
      <rect x="172" y="154" width="24" height="17" rx="3" fill={INK} />
      <rect x="70" y="139" width="140" height="20" rx="3" fill={MID} />
      <rect x="101" y="141" width="78" height="16" rx="1.5" fill={INK} />
      <rect x="102.5" y="142.5" width="75" height="13" rx="1" fill="none" stroke={LIGHT} strokeWidth=".8" />
      <text
        x="140" y="152.6" textAnchor="middle" fill={LIGHT} fontSize="9.5" fontWeight="600" letterSpacing=".4"
        style={{ fontFamily: 'var(--font-geist-mono), ui-monospace, monospace' }}
        {...(long ? { textLength: 70, lengthAdjust: 'spacingAndGlyphs' } : {})}
      >
        {plate}
      </text>
    </svg>
  )
}
