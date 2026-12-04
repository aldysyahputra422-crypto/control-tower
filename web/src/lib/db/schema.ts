import {
  boolean, check, date, index, integer, numeric, pgTable, primaryKey, smallint, text,
  timestamp, unique, uuid,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

// Kolom mengikuti pipeline/out/seed/SCHEMA.md. date -> string 'YYYY-MM-DD' (mode string).
const d = (name: string) => date(name, { mode: 'string' })
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })

export const warehouses = pgTable('warehouses', {
  code: text('code').primaryKey(), name: text('name').notNull(), city: text('city').notNull(),
})

export const factories = pgTable('factories', {
  code: text('code').primaryKey(), name: text('name').notNull(), city: text('city').notNull(),
})

export const distances = pgTable('distances', {
  fromCode: text('from_code').notNull(), toCode: text('to_code').notNull(),
  km: numeric('km').notNull(),
}, (t) => [primaryKey({ columns: [t.fromCode, t.toCode] })])

export const routes = pgTable('routes', {
  id: text('id').primaryKey(),
  factoryCode: text('factory_code').notNull(), warehouseCode: text('warehouse_code').notNull(),
  distanceKm: numeric('distance_km').notNull(), targetHours: numeric('target_hours').notNull(),
})

export const skus = pgTable('skus', {
  code: text('code').primaryKey(), name: text('name').notNull(), zone: text('zone').notNull(),
  shelfLifeDays: integer('shelf_life_days').notNull(), unitCostRp: integer('unit_cost_rp').notNull(),
  pack: text('pack').notNull(),
})

export const batches = pgTable('batches', {
  id: text('id').primaryKey(),
  skuCode: text('sku_code').notNull(), warehouseCode: text('warehouse_code').notNull(),
  qtyCartons: integer('qty_cartons').notNull(), expiryDate: d('expiry_date').notNull(),
  damaged: boolean('damaged').notNull(), receivedDate: d('received_date').notNull(),
  // Lot produksi `<pabrik>-<kode SKU>-<NNN>` (tanpa tanggal); satu lot bisa tersebar di beberapa gudang.
  lotCode: text('lot_code').notNull(), factoryCode: text('factory_code').notNull(),
  sjCode: text('sj_code'),
}, (t) => [index('batches_lot_code_idx').on(t.lotCode)])

export const defrostSchedules = pgTable('defrost_schedules', {
  warehouseCode: text('warehouse_code').notNull(), zone: text('zone').notNull(),
  startTime: text('start_time').notNull(), minutes: integer('minutes').notNull(),
}, (t) => [primaryKey({ columns: [t.warehouseCode, t.zone, t.startTime] })])

export const demandDaily = pgTable('demand_daily', {
  date: d('date').notNull(), warehouseCode: text('warehouse_code').notNull(),
  skuCode: text('sku_code').notNull(), cartons: integer('cartons').notNull(),
}, (t) => [primaryKey({ columns: [t.date, t.warehouseCode, t.skuCode] })])

export const temperatureReadings = pgTable('temperature_readings', {
  warehouseCode: text('warehouse_code').notNull(), zone: text('zone').notNull(),
  ts: ts('ts').notNull(), celsius: numeric('celsius').notNull(),
}, (t) => [index('temperature_readings_wh_zone_ts_idx').on(t.warehouseCode, t.zone, t.ts)])

export const cycleCounts = pgTable('cycle_counts', {
  warehouseCode: text('warehouse_code').notNull(), skuCode: text('sku_code').notNull(),
  countDate: d('count_date').notNull(), systemQty: integer('system_qty').notNull(),
  physicalQty: integer('physical_qty').notNull(),
})

export const receipts = pgTable('receipts', {
  sjCode: text('sj_code').notNull(), warehouseCode: text('warehouse_code').notNull(),
  receiptDate: d('receipt_date').notNull(), qtyReceived: integer('qty_received').notNull(),
  qtyDamaged: integer('qty_damaged').notNull(), qtyReturned: integer('qty_returned').notNull(),
})

export const shipments = pgTable('shipments', {
  sjCode: text('sj_code').primaryKey(),
  factoryCode: text('factory_code').notNull(), warehouseCode: text('warehouse_code').notNull(),
  routeId: text('route_id').notNull(), plannedDate: d('planned_date').notNull(),
  departedAt: ts('departed_at'), arrivedAt: ts('arrived_at'),
  targetHours: numeric('target_hours').notNull(), demo: boolean('demo').notNull().default(false),
})

export const bookings = pgTable('bookings', {
  id: uuid('id').primaryKey().defaultRandom(),
  scope: text('scope').notNull().default('shared'),
  warehouseCode: text('warehouse_code').notNull(), date: d('date').notNull(),
  slot: smallint('slot').notNull(), sjCode: text('sj_code').notNull(),
  driverName: text('driver_name').notNull(), phone: text('phone').notNull(), plate: text('plate').notNull(),
  photoTruckKey: text('photo_truck_key'), photoDocKey: text('photo_doc_key'),
  gatePass: text('gate_pass').notNull(), status: text('status').notNull(),
  waStatus: text('wa_status').notNull(), waText: text('wa_text'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [
  check('bookings_slot_check', sql`${t.slot} in (1, 2)`),
  unique('bookings_wh_date_slot_scope_uq').on(t.warehouseCode, t.date, t.slot, t.scope),
  unique('bookings_sj_scope_uq').on(t.sjCode, t.scope),
])

export const rejections = pgTable('rejections', {
  id: uuid('id').primaryKey().defaultRandom(), scope: text('scope').notNull().default('shared'),
  warehouseCode: text('warehouse_code').notNull(), date: d('date').notNull(),
  plate: text('plate').notNull(), driverName: text('driver_name').notNull(),
  reason: text('reason').notNull(), createdAt: ts('created_at').notNull().defaultNow(),
})

export const adviceActions = pgTable('advice_actions', {
  id: uuid('id').primaryKey().defaultRandom(), scope: text('scope').notNull(),
  adviceKey: text('advice_key').notNull(), status: text('status').notNull(),
  actor: text('actor').notNull(), createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [
  check('advice_actions_status_check', sql`${t.status} in ('dikerjakan', 'selesai')`),
  index('advice_actions_scope_key_idx').on(t.scope, t.adviceKey),
])

export const lotHolds = pgTable('lot_holds', {
  id: uuid('id').primaryKey().defaultRandom(), scope: text('scope').notNull(),
  lotCode: text('lot_code').notNull(), actor: text('actor').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [unique('lot_holds_scope_lot_uq').on(t.scope, t.lotCode)])

export const attempts = pgTable('attempts', {
  scope: text('scope').notNull(), day: d('day').notNull(), count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.scope, t.day] })])
