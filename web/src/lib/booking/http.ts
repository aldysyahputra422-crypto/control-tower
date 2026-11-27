import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { warehouses } from '@/lib/db/schema'
import { PHOTO_MAX_BYTES, SLOT_WINDOWS } from '@/lib/domain/constants'
import { maskPhone } from '@/lib/domain/phone'
import type { BookingRow } from '@/lib/booking/service'

export const PHOTO_TYPES: Record<string, string> = {
  // Portal mengirim PNG hasil stylisasi 3 nada (§9); JPEG/HEIC tetap diterima untuk klien lama.
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heic',
}

export type PhotoCheck = { ok: true; file: File | null } | { ok: false; message: string }

/** Validasi satu file foto. required=false → boleh kosong. */
export function checkPhoto(v: FormDataEntryValue | null, required: boolean): PhotoCheck {
  const present = typeof v !== 'string' && v !== null && v.size > 0
  if (!present) return required ? { ok: false, message: 'Foto truk wajib diunggah.' } : { ok: true, file: null }
  if (!(v.type in PHOTO_TYPES)) return { ok: false, message: 'File harus berupa foto (JPG, PNG, atau HEIC).' }
  if (v.size > PHOTO_MAX_BYTES) return { ok: false, message: 'Ukuran foto maksimal 5 MB.' }
  return { ok: true, file: v }
}

export async function warehouseName(code: string): Promise<string> {
  const [w] = await db.select({ name: warehouses.name }).from(warehouses).where(eq(warehouses.code, code))
  return w?.name ?? code
}

export const UUID_PARAM = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function bookingView(b: BookingRow, name: string) {
  const slot = b.slot as 1 | 2
  return {
    gatePass: b.gatePass, slot, slotWindow: SLOT_WINDOWS[slot], date: b.date,
    warehouseCode: b.warehouseCode, warehouseName: name, phoneMasked: maskPhone(b.phone.replace(/^0/, '62')),
  }
}
