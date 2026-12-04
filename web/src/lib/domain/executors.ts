import type { Advice, AdviceKind } from './advisor'

/** Pelaksana fiktif untuk log saran. Nama dan jabatan contoh, bukan orang sungguhan. */
export type Executor = { id: string; name: string; role: string; place: string }

type Role = 'admin' | 'kepala' | 'coldroom' | 'qa'

const ROLE: Record<Role, string> = {
  admin: 'Admin Gudang', kepala: 'Kepala Gudang', coldroom: 'Supervisor Cold Room', qa: 'Supervisor QA',
}

const SITES: Record<string, { place: string; people: Record<Role, string> }> = {
  KJY: { place: 'Kejayan', people: { admin: 'Lina', kepala: 'Wahyu', coldroom: 'Eko', qa: 'Nur' } },
  SDA: { place: 'Sidoarjo', people: { admin: 'Rina', kepala: 'Hendra', coldroom: 'Agus', qa: 'Andi' } },
  MJK: { place: 'Mojokerto', people: { admin: 'Siti', kepala: 'Joko', coldroom: 'Fajar', qa: 'Rudi' } },
  SBY: { place: 'Surabaya', people: { admin: 'Dewi', kepala: 'Bambang', coldroom: 'Yoga', qa: 'Tari' } },
}

/** Kantor pusat yang mengatur armada dan jadwal kirim pabrik. */
export const CENTRAL_OFFICE = 'Kantor Logistik Surabaya'
const CENTRAL: Executor[] = [
  { id: 'PST-planner', name: 'Maya', role: 'Planner Transport', place: CENTRAL_OFFICE },
  { id: 'PST-armada', name: 'Teguh', role: 'Koordinator Armada', place: CENTRAL_OFFICE },
]

function site(code: string, role: Role): Executor | null {
  const s = SITES[code]
  if (!s) return null
  return { id: `${code}-${role}`, name: s.people[role], role: ROLE[role], place: `Gudang ${s.place}` }
}

/** Siapa yang lazim mengerjakan tiap jenis saran; urutan pertama = pilihan bawaan. */
const ROLES: Record<AdviceKind, Role[]> = {
  mutasi: ['admin', 'kepala'],
  suhu: ['coldroom', 'kepala'],
  defrost: ['coldroom', 'kepala'],
  akurasi: ['admin', 'kepala'],
  // rute & kuota diatur kantor pusat; kepala gudang tujuan ikut sebagai cadangan
  rute: ['kepala'],
  kuota: ['kepala'],
}

/** Daftar pelaksana yang boleh dipilih untuk satu saran (2–3 orang). */
export function executorsFor(a: Pick<Advice, 'kind' | 'warehouseCode'>): Executor[] {
  const local = ROLES[a.kind].map((r) => site(a.warehouseCode, r)).filter((e): e is Executor => e !== null)
  return a.kind === 'rute' || a.kind === 'kuota' ? [...CENTRAL, ...local] : local
}

/**
 * Penahan lot: Supervisor QA tiap gudang yang menyimpan lot itu, lalu Kepala Gudang tempat stok terbanyak.
 * `codes` urut karton terbanyak dulu; pilihan pertama = bawaan.
 */
export function lotExecutors(codes: string[]): Executor[] {
  const qa = codes.map((c) => site(c, 'qa')).filter((e): e is Executor => e !== null)
  const head = codes.length ? site(codes[0], 'kepala') : null
  return head ? [...qa, head] : qa
}

const ALL = new Map<string, Executor>([
  ...CENTRAL.map((e) => [e.id, e] as const),
  ...Object.keys(SITES).flatMap((c) => (Object.keys(ROLE) as Role[]).map((r) => site(c, r)!)).map((e) => [e.id, e] as const),
])

export const executorById = (id: string): Executor | undefined => ALL.get(id)

/** "Rina, Admin Gudang Sidoarjo"; pelaksana kantor pusat: "Maya, Planner Transport Kantor Logistik Surabaya". */
export function executorLabel(e: Executor): string {
  const place = e.place.startsWith('Gudang ') && e.role.endsWith('Gudang') ? e.place.slice('Gudang '.length) : e.place
  return `${e.name}, ${e.role} ${place}`
}
