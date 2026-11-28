import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { bookings } from '@/lib/db/schema'
import { createBooking } from '@/lib/booking/service'
import { PHOTO_TYPES, bookingView, checkPhoto, warehouseName } from '@/lib/booking/http'
import { SLOT_WINDOWS } from '@/lib/domain/constants'
import { formatTanggal, todayWIB } from '@/lib/domain/dates'
import { normalizePhone } from '@/lib/domain/phone'
import { waAccepted, waRejected } from '@/lib/domain/templates'
import { photoStore } from '@/lib/storage/photos'
import { scopeFromRequest } from '@/lib/session'
import { sendWa } from '@/lib/wa/openwa'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'


const FIELDS = ['driverName', 'phone', 'warehouseCode', 'date', 'plate', 'sjCode'] as const
const bad = (body: unknown, status = 400) => Response.json(body, { status })
const photoError = (message: string) => bad({ result: 'invalid', reason: 'photo_invalid', message })

export async function POST(req: Request) {
  await ensureSeeded()
  let form: FormData
  try { form = await req.formData() } catch { return bad({ result: 'invalid', reason: 'bad_request', message: 'Permintaan tidak valid.' }) }

  const truck = checkPhoto(form.get('photoTruck'), true)
  if (!truck.ok) return photoError(truck.message)
  const doc = checkPhoto(form.get('photoDoc'), false)
  if (!doc.ok) return photoError(doc.message)

  const v: Record<(typeof FIELDS)[number], string> = {} as never
  for (const f of FIELDS) {
    const raw = form.get(f)
    v[f] = typeof raw === 'string' ? raw.trim() : ''
    if (!v[f]) return bad({ result: 'invalid', reason: 'field_required', field: f, message: 'Wajib diisi.' })
  }

  const scope = scopeFromRequest(req)
  const today = todayWIB()
  const id = crypto.randomUUID()
  const truckFile = truck.file!
  const truckKey = `p-${id}-truck.${PHOTO_TYPES[truckFile.type]}`
  const docKey = doc.file ? `p-${id}-doc.${PHOTO_TYPES[doc.file.type]}` : undefined

  const r = await createBooking({
    driverName: v.driverName, phone: v.phone, warehouseCode: v.warehouseCode, date: v.date,
    plate: v.plate, sjCode: v.sjCode, photoTruckKey: truckKey, photoDocKey: docKey,
  }, { scope, today })

  if (r.result === 'rate_limited') {
    return bad({ result: 'rate_limited', message: 'Terlalu banyak percobaan hari ini. Coba lagi besok.' }, 429)
  }
  if (r.result === 'invalid') return bad(r)

  const gudang = await warehouseName(v.warehouseCode)

  if (r.result === 'accepted') {
    const b = r.booking
    const view = bookingView(b, gudang)
    if (r.duplicate) {
      return Response.json({
        result: 'accepted', duplicate: true, booking: view,
        wa: { status: b.waStatus, text: b.waText ?? '' },
      })
    }
    try {
      await photoStore.put(truckKey, new Uint8Array(await truckFile.arrayBuffer()), truckFile.type)
      if (doc.file && docKey) await photoStore.put(docKey, new Uint8Array(await doc.file.arrayBuffer()), doc.file.type)
    } catch (e) {
      console.error('gagal menyimpan foto', e)
    }
    const text = waAccepted({
      nama: b.driverName, plat: b.plate, gudang, tanggal: formatTanggal(b.date),
      jam: SLOT_WINDOWS[b.slot as 1 | 2], kode: b.gatePass,
    })
    const wa = await sendWa(normalizePhone(b.phone) ?? b.phone, text)
    await db.update(bookings).set({ waStatus: wa.status, waText: text }).where(eq(bookings.id, b.id))
    return Response.json({ result: 'accepted', duplicate: false, booking: view, wa: { status: wa.status, text } })
  }

  // rejected_quota
  const names = new Map<string, string>()
  for (const c of new Set([v.warehouseCode, ...r.alternatives.map((a) => a.warehouseCode)])) {
    names.set(c, await warehouseName(c))
  }
  const alternatives = r.alternatives.map((a) => ({ ...a, warehouseName: names.get(a.warehouseCode)! }))
  const text = waRejected({
    nama: v.driverName, gudang, tanggal: formatTanggal(v.date),
    alternatif: alternatives.map((a) =>
      `${formatTanggal(a.date)}, Gudang ${a.warehouseName}, jam ${SLOT_WINDOWS[a.slot]}`
      + (a.kind === 'cadangan' ? ' (perlu konfirmasi admin logistik)' : '')),
    link: process.env.PUBLIC_PORTAL_URL || 'http://localhost:3000/checkin',
  })
  const wa = await sendWa(normalizePhone(v.phone) ?? v.phone, text)
  return Response.json({ result: 'rejected_quota', alternatives, wa: { status: wa.status, text } })
}
