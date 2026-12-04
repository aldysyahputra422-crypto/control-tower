/**
 * Kartu "Lacak & tahan lot" dan rak FEFO berbicara lewat dua event window (keduanya klien tipis, tanpa store bersama):
 * - ct:lot-hold  {lotCode, held}  kartu → rak: tandai / lepas tanda "Ditahan" di balok lot itu
 * - ct:lot-track {lotCode}        rak → kartu: isi pencarian dengan lot itu dan gulir ke #lot
 */
export const LOT_HOLD_EVENT = 'ct:lot-hold'
export const LOT_TRACK_EVENT = 'ct:lot-track'

/** Akhiran nama aksesibel balok yang lotnya ditahan. */
export const HELD_ARIA = ', lot ditahan'

export type LotHoldDetail = { lotCode: string; held: boolean }

export function announceHold(lotCode: string, held: boolean) {
  window.dispatchEvent(new CustomEvent<LotHoldDetail>(LOT_HOLD_EVENT, { detail: { lotCode, held } }))
}

/** Permintaan lacak yang belum diambil kartu lot (kartu bisa belum terhidrasi saat balok rak diklik). */
let pendingTrack: string | null = null

export function takePendingTrack(): string | null {
  const x = pendingTrack
  pendingTrack = null
  return x
}

export function trackLot(lotCode: string) {
  pendingTrack = lotCode
  window.dispatchEvent(new CustomEvent<{ lotCode: string }>(LOT_TRACK_EVENT, { detail: { lotCode } }))
}

/** Pasang / lepas data-held dan akhiran nama aksesibel pada semua balok lot di dalam `root`. */
export function markRack(root: ParentNode, lotCode: string, held: boolean) {
  for (const el of root.querySelectorAll<HTMLElement>(`[data-batch][data-lot="${CSS.escape(lotCode)}"]`)) {
    const label = el.getAttribute('aria-label') ?? ''
    const base = label.endsWith(HELD_ARIA) ? label.slice(0, -HELD_ARIA.length) : label
    if (held) el.dataset.held = '1'
    else delete el.dataset.held
    el.setAttribute('aria-label', held ? base + HELD_ARIA : base)
  }
}
