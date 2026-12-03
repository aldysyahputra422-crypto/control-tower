import fs from 'node:fs'
import path from 'node:path'
import { parse } from 'csv-parse/sync'
import { addDays } from '../domain/dates'
import { pool } from './client'

type Kind = 'date' | 'ts'
// Kolom bertipe date/timestamptz per tabel (pipeline/out/seed/SCHEMA.md); sisanya disalin apa adanya.
const TABLES: { table: string; file: string; shift: Record<string, Kind> }[] = [
  { table: 'warehouses', file: 'warehouses.csv', shift: {} },
  { table: 'factories', file: 'factories.csv', shift: {} },
  { table: 'distances', file: 'distances.csv', shift: {} },
  { table: 'routes', file: 'routes.csv', shift: {} },
  { table: 'skus', file: 'skus.csv', shift: {} },
  { table: 'batches', file: 'batches.csv', shift: { expiry_date: 'date', received_date: 'date' } },
  { table: 'demand_daily', file: 'demand_daily.csv', shift: { date: 'date' } },
  // start_time = jam harian 'HH:MM' (WIB), tidak bergantung tanggal → tidak digeser.
  { table: 'defrost_schedules', file: 'defrost_schedules.csv', shift: {} },
  { table: 'temperature_readings', file: 'temperature_readings.csv', shift: { ts: 'ts' } },
  { table: 'cycle_counts', file: 'cycle_counts.csv', shift: { count_date: 'date' } },
  { table: 'receipts', file: 'receipts.csv', shift: { receipt_date: 'date' } },
  {
    table: 'shipments',
    file: 'shipments.csv',
    shift: { planned_date: 'date', departed_at: 'ts', arrived_at: 'ts' },
  },
  { table: 'bookings', file: 'bookings.csv', shift: { date: 'date', created_at: 'ts' } },
  { table: 'rejections', file: 'rejections.csv', shift: { date: 'date', created_at: 'ts' } },
]
// Tabel milik sesi pengunjung (scope = cookie ct_sid): dikosongkan setiap seed/reset harian.
const APP_ONLY_TABLES = ['attempts', 'advice_actions', 'lot_holds']
const MAX_PARAMS = 30_000

function dayDiff(a: string, b: string): number {
  const t = (s: string) => Date.parse(`${s}T00:00:00Z`)
  return Math.round((t(a) - t(b)) / 86_400_000)
}

/** Geser timestamp ISO sebesar n hari utuh (WIB tanpa DST, jadi 24 jam per hari aman). */
function shiftTs(v: string, n: number): string {
  return new Date(Date.parse(v) + n * 86_400_000).toISOString()
}

export function gatePass(code: string, date: string, slot: string | number): string {
  const [y, m, d] = date.split('-')
  return `GP-${code}-${d}${m}${y.slice(2)}-${slot}`
}

type Row = Record<string, string>

function readCsv(dir: string, file: string): Row[] {
  return parse(fs.readFileSync(path.join(dir, file)), {
    columns: true,
    skip_empty_lines: true,
    bom: true,
  }) as Row[]
}

export async function loadSeed(dir: string, today: string): Promise<void> {
  const root = path.resolve(dir)
  const meta = readCsv(root, 'meta.csv')[0]
  const shift = dayDiff(today, meta.anchor_date)

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(
      `TRUNCATE ${[...TABLES.map((t) => t.table), ...APP_ONLY_TABLES].join(', ')}`,
    )
    for (const { table, file, shift: kinds } of TABLES) {
      const rows = readCsv(root, file)
      if (!rows.length) continue
      const cols = Object.keys(rows[0])
      const values = rows.map((r) => {
        const out: Row = { ...r }
        for (const [c, kind] of Object.entries(kinds)) {
          if (!out[c]) continue
          out[c] = kind === 'date' ? addDays(out[c], shift) : shiftTs(out[c], shift)
        }
        if (table === 'bookings') {
          out.gate_pass = gatePass(out.warehouse_code, out.date, out.slot)
        }
        return cols.map((c) => (out[c] === '' ? null : out[c]))
      })
      const perChunk = Math.max(1, Math.floor(MAX_PARAMS / cols.length))
      for (let i = 0; i < values.length; i += perChunk) {
        const chunk = values.slice(i, i + perChunk)
        const placeholders = chunk
          .map((_, r) => `(${cols.map((_, c) => `$${r * cols.length + c + 1}`).join(',')})`)
          .join(',')
        await client.query(
          `INSERT INTO ${table} (${cols.join(',')}) VALUES ${placeholders}`,
          chunk.flat(),
        )
      }
    }
    await client.query('COMMIT')
  } catch (e) {
    await client.query('ROLLBACK')
    throw e
  } finally {
    client.release()
  }
}
