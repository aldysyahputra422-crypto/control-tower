export const DEMURRAGE_COST_PER_NIGHT = 750_000
export const TRANSPORT_COST_PER_CARTON_KM = 120
export const TRUCK_COST_PER_HOUR = 85_000
export const MAX_TRUCKS_PER_DAY = 2
export const BOOKING_HORIZON_DAYS = 14
/** Jendela tanggal sah untuk satu surat jalan: rencana −1 s.d. rencana +3 hari (spec §7.4). */
export const SJ_WINDOW_BEFORE_DAYS = 1
export const SJ_WINDOW_AFTER_DAYS = 3
export const SESSION_DAILY_ATTEMPT_LIMIT = 20
/** Catatan saran (dikerjakan/selesai) per sesi per hari; 6 saran × 2 langkah masih jauh di bawahnya. */
export const ADVICE_DAILY_ACTION_LIMIT = 40
/** Tahan / lepas lot per sesi per hari. */
export const LOT_DAILY_HOLD_LIMIT = 30
export const ACCURACY_THRESHOLD = 0.98
export const LATE_ROUTE_THRESHOLD = 0.2
export const QUOTA_BUSY_THRESHOLD = 0.8
export const COVER_DAYS_TARGET = 7
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024
/** Batas pengaman file mentah di browser sebelum diubah jadi gambar 3 nada. */
export const PHOTO_RAW_MAX_BYTES = 25 * 1024 * 1024

export const SLOT_WINDOWS = { 1: '08.00–11.00', 2: '13.00–16.00' } as const

export const CHILLED_MIN_C = 2
export const CHILLED_MAX_C = 8
export const FROZEN_MAX_C = -18
export const EXCURSION_MIN_CONSECUTIVE = 4

/** Urutan gudang dari pabrik: Kejayan, Sidoarjo, Mojokerto, Surabaya. */
export const WAREHOUSE_ORDER = ['KJY', 'SDA', 'MJK', 'SBY'] as const
export type WarehouseCode = (typeof WAREHOUSE_ORDER)[number]
