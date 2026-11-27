# Control Tower Multi-Gudang & Cold-Chain — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bangun aplikasi portofolio Control Tower 4 gudang dingin di Jawa Timur: dasbor manajer (FEFO, KPI, rute, Advisor, Log Gate-In), portal check-in sopir dengan kuota 2 truk/gudang/tanggal, dan notifikasi WhatsApp via OpenWA. Online di Netlify.

**Architecture:** Pipeline Python (`pipeline/`, uv) mengubah DataCo + simulasi berasumsi tertulis menjadi CSV seed. Aplikasi Next.js full-stack (`web/`) memuat seed ke Postgres, menghitung KPI/FEFO/Advisor di modul domain TypeScript murni, menegakkan kuota di transaksi database, menyimpan foto di Netlify Blobs (lokal: filesystem), dan mengirim WA lewat OpenWA bila dikonfigurasi (jika tidak: mode pratinjau).

**Tech Stack:** Python 3.12 + uv + pandas + pytest · Next.js (App Router, versi stabil terbaru saat scaffold) + TypeScript + Tailwind CSS v4 + Geist · Drizzle ORM + `pg` · Postgres 16 (lokal: Homebrew; produksi: Neon via Netlify) · Vitest · Playwright · `@netlify/blobs` · `browser-image-compression` · OpenWA (Node 22, dari source, `ENGINE_TYPE=baileys`).

**Spec:** `docs/superpowers/specs/2026-11-27-control-tower-design.md` (baca utuh sebelum task mana pun).

## Global Constraints

- Root repo: `/Users/mac/Documents/Claude/control-tower` (git di-init di Task 1). Commit lokal saja; **tidak ada push** tanpa persetujuan pemilik.
- Tanpa Docker. Postgres lokal: `brew install postgresql@16`; DB `control_tower` (dev) dan `control_tower_test` (uji).
- "Hari ini" selalu dihitung di zona **Asia/Jakarta (WIB)**, tidak pernah dari jam server UTC.
- 4 gudang, kode tetap: `KJY` Kejayan (Pasuruan), `SDA` Sidoarjo, `MJK` Mojokerto, `SBY` Surabaya. Pabrik fiktif: `PDN` Pabrik Pandaan, `GRS` Pabrik Gresik.
- Perusahaan fiktif; **tanpa** nama/logo merek nyata di UI, seed, maupun README.
- FEFO: Hijau > 90 hari; Kuning 31–90; Merah 1–30; Hitam ≤ 0 atau rusak. VaR = Merah + Hitam; Nilai Waspada = Kuning.
- Kuota: maks. 2 truk per gudang per tanggal. Slot 1 = 08.00–11.00, slot 2 = 13.00–16.00. Batas maju 14 hari. Tanggal lampau ditolak.
- Gate pass: `GP-<KODE>-<DDMMYY>-<slot>` (contoh `GP-SDA-021226-1`). Kode Booking = nomor Surat Jalan `SJ-<PABRIK>-<5 digit>` (contoh `SJ-PDN-24117`).
- Suhu: chilled 2–8 °C, frozen ≤ −18 °C, pembacaan tiap 10 menit; Menyimpang = ≥ 4 pembacaan berturut-turut di luar rentang dalam 24 jam terakhir.
- Konstanta bisnis (semua di `web/src/lib/domain/constants.ts`): `DEMURRAGE_COST_PER_NIGHT = 750_000`, `TRANSPORT_COST_PER_CARTON_KM = 120`, `TRUCK_COST_PER_HOUR = 85_000`, `MAX_TRUCKS_PER_DAY = 2`, `BOOKING_HORIZON_DAYS = 14`, `SESSION_DAILY_ATTEMPT_LIMIT = 20`, `ACCURACY_THRESHOLD = 0.98`, `LATE_ROUTE_THRESHOLD = 0.2`, `QUOTA_BUSY_THRESHOLD = 0.8`, `COVER_DAYS_TARGET = 7`, `PHOTO_MAX_BYTES = 5 * 1024 * 1024`. (Nilai 120 Rp/karton/km dan 85.000 Rp/jam adalah keputusan plan ini, ditampilkan sebagai asumsi di UI.)
- Bahasa UI: Indonesia. Portal sopir memakai kalimat pendek sehari-hari. Istilah FEFO/Lead Time/Value at Risk dipertahankan dengan keterangan singkat. Tanpa emoji, tanpa gradien hiasan.
- Token visual: latar `#F2F3F5`, kartu `#FFFFFF`/`#F7F7F8`, radius 24px, tinta `#1C1C1E`, aksen lime `#D4F36B` (hanya aksen), status `#2E9E5B` / `#E8A317` / `#D64545` / `#111111`. Font Geist, angka `tabular-nums`.
- Template WA: salin persis dari spec §8.
- Nomor WA selalu disamarkan di UI: `0812****6789`.
- Mode: `DEMO_MODE=true` → sandbox per pengunjung (cookie `ct_sid`). WA sungguhan hanya jika `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID` terisi; selain itu status `pratinjau`.
- Atribusi data: "DataCo SMART SUPPLY CHAIN FOR BIG DATA ANALYSIS, Constante et al., Mendeley Data, CC BY 4.0, https://data.mendeley.com/datasets/8gx2fvg2k6/5".

## Review Focus

1. **Tengah malam WIB vs UTC.** Server Netlify berjalan UTC; pukul 00.30 WIB "hari ini" tetap tanggal WIB. → uji `todayWIB` di Task 4.
2. **Sopir menekan "Kirim" dua kali / jaringan mengulang request.** Booking kedua dengan SJ yang sama di scope yang sama harus mengembalikan booking yang sudah ada (hasil `accepted`, `duplicate: true`), bukan ditolak kuota. → uji di Task 6.
3. **Plat yang sama mendaftar dua kali di gudang & tanggal yang sama dengan SJ berbeda.** Tolak dengan pesan "Truk {plat} sudah terdaftar di {gudang} tanggal ini." → uji di Task 6.
4. **OpenWA mati/lambat.** Booking tetap tersimpan, `waStatus = 'gagal'`, respons API selesai ≤ 9 detik (timeout fetch 8 detik). → uji di Task 8.
5. **Foto hilang, bukan gambar, atau > 5 MB.** API mengembalikan 400 dengan pesan Indonesia yang jelas dan tidak membuat booking. → uji di Task 9.

---

## Struktur file

```
control-tower/
├─ docs/superpowers/{specs,plans}/
├─ research/x_posts_raw.csv
├─ pipeline/                      # Python (uv)
│  ├─ pyproject.toml
│  ├─ src/pipeline/
│  │  ├─ network.py               # gudang, pabrik, jarak, SKU (konstanta)
│  │  ├─ dataco.py                # baca & bersihkan DataCo → profil lead time & musiman
│  │  ├─ simulate.py              # seluruh simulasi (deterministik, seed tetap)
│  │  ├─ export.py                # tulis CSV seed
│  │  └─ cli.py                   # `uv run pipeline build`
│  ├─ tests/
│  ├─ notebooks/analysis.ipynb
│  ├─ data/raw/                   # DataCo (gitignored)
│  └─ out/seed/*.csv              # di-commit (kecil) agar Netlify build tidak butuh Python
└─ web/                           # Next.js
   ├─ src/lib/domain/             # fungsi murni: constants, dates, fefo, kpi, phone, gatepass, templates, alternatives, advisor
   ├─ src/lib/db/                 # schema.ts, client.ts, seed.ts
   ├─ src/lib/booking/service.ts  # transaksi booking & kuota
   ├─ src/lib/queries/            # tower.ts (data dasbor)
   ├─ src/lib/wa/openwa.ts
   ├─ src/lib/storage/photos.ts
   ├─ src/lib/session.ts
   ├─ src/middleware.ts
   ├─ src/app/{page.tsx, checkin/, studi-kasus/, api/}
   ├─ src/components/{ui,tower,checkin}/
   ├─ netlify/functions/daily-reset.mts
   ├─ tests/{unit,db,e2e}/
   └─ netlify.toml
```

---

### Task 1: Repo, proyek pipeline, dan konstanta jaringan

**Files:**
- Create: `.gitignore`, `README.md` (judul + atribusi saja), `pipeline/pyproject.toml`, `pipeline/src/pipeline/__init__.py`, `pipeline/src/pipeline/network.py`
- Test: `pipeline/tests/test_network.py`

**Interfaces:**
- Produces: `WAREHOUSES: dict[str, Warehouse]` (`code, name, city`), `FACTORIES: dict[str, Factory]`, `distance_km(a: str, b: str) -> float`, `SKUS: list[Sku]` (`code, name, zone: Literal["chilled","frozen"], shelf_life_days: int, unit_cost_rp: int, pack: str`).

- [ ] **Step 1:** `git init` di root; `.gitignore` berisi `node_modules/`, `.next/`, `.env*`, `pipeline/data/raw/`, `.venv/`, `web/.data/`, `__pycache__/`. `uv init --package pipeline` dengan Python 3.12 (`uv python install 3.12`), dependensi `pandas`, `numpy`; dev `pytest`.
- [ ] **Step 2: Tulis test gagal**

```python
from pipeline.network import WAREHOUSES, FACTORIES, SKUS, distance_km

def test_codes():
    assert set(WAREHOUSES) == {"KJY", "SDA", "MJK", "SBY"}
    assert set(FACTORIES) == {"PDN", "GRS"}

def test_distance_symmetric_and_known():
    assert distance_km("KJY", "SBY") == distance_km("SBY", "KJY") == 62
    for a in [*WAREHOUSES, *FACTORIES]:
        for b in WAREHOUSES:
            if a != b:
                assert distance_km(a, b) > 0

def test_skus():
    assert 18 <= len(SKUS) <= 22
    assert {s.zone for s in SKUS} == {"chilled", "frozen"}
    assert all(s.unit_cost_rp > 0 and s.shelf_life_days >= 45 for s in SKUS)
    assert len({s.code for s in SKUS}) == len(SKUS)
```

- [ ] **Step 3:** `uv run pytest pipeline/tests/test_network.py -v` → FAIL (modul belum ada).
- [ ] **Step 4:** Implementasikan `network.py`. Jarak jalan (km, estimasi, simetris): PDN–KJY 25, PDN–SDA 35, PDN–MJK 45, PDN–SBY 50, GRS–KJY 85, GRS–SDA 45, GRS–MJK 55, GRS–SBY 20, KJY–SDA 45, KJY–MJK 65, KJY–SBY 62, SDA–MJK 40, SDA–SBY 25, MJK–SBY 50. SKU: produk dingin fiktif bermerek generik (susu UHT, susu pasteurisasi umur panjang ESL, yoghurt, keju, mentega, es krim, frozen food), umur simpan realistis ≥ 45 hari (hindari produk 14 hari agar matriks tidak didominasi merah), harga pokok per karton dalam Rp.
- [ ] **Step 5:** Test PASS. **Commit:** `chore: scaffold repo and pipeline network constants`.

---

### Task 2: Unduh & bersihkan DataCo → profil lead time dan musiman

**Files:**
- Create: `pipeline/src/pipeline/dataco.py`
- Test: `pipeline/tests/test_dataco.py`, `pipeline/tests/fixtures/dataco_sample.csv` (12 baris tulisan tangan, kolom asli DataCo)

**Interfaces:**
- Produces: `load_dataco(path: Path) -> pd.DataFrame` (encoding `latin-1`), `delay_ratio_profile(df) -> np.ndarray` (rasio real/scheduled, hanya `scheduled > 0`, di-clip ke `[0.6, 2.5]`), `weekday_seasonality(df) -> dict[int, float]` (0=Senin…6=Minggu, rata-rata = 1.0, dari jumlah `Order Item Quantity` per hari `order date (DateOrders)`).

- [ ] **Step 1 (manual, butuh izin pemilik):** Buka `https://www.kaggle.com/datasets/shashwatwork/dataco-smart-supply-chain-for-big-data-analysis` di browser bawaan (pemilik sudah login). Laporkan nama file dan ukurannya ke pemilik, **tunggu persetujuan**, baru unduh. Ekstrak `DataCoSupplyChainDataset.csv` ke `pipeline/data/raw/`. Jangan unduh file lain.
- [ ] **Step 2: Tulis test gagal**

```python
def test_delay_profile_excludes_same_day_and_clips(sample_df):
    r = delay_ratio_profile(sample_df)
    assert len(r) == 10            # fixture: 2 baris scheduled == 0
    assert r.min() >= 0.6 and r.max() <= 2.5

def test_weekday_seasonality_normalised(sample_df):
    s = weekday_seasonality(sample_df)
    assert set(s) == set(range(7))
    assert abs(sum(s.values()) / 7 - 1.0) < 1e-9

def test_real_file_shape():   # dilewati bila file belum diunduh
    p = Path("pipeline/data/raw/DataCoSupplyChainDataset.csv")
    if not p.exists(): pytest.skip("DataCo belum diunduh")
    df = load_dataco(p)
    assert len(df) > 150_000
    assert {"Days for shipping (real)", "Days for shipment (scheduled)", "Late_delivery_risk"} <= set(df.columns)
```

- [ ] **Step 3:** Jalankan → FAIL. **Step 4:** Implementasikan. **Step 5:** PASS.
- [ ] **Step 6: Commit** `feat(pipeline): DataCo lead-time and seasonality profiles`.

---

### Task 3: Simulasi deterministik + ekspor seed CSV

**Files:**
- Create: `pipeline/src/pipeline/simulate.py`, `pipeline/src/pipeline/export.py`, `pipeline/src/pipeline/cli.py`; `pipeline/out/seed/*.csv`
- Test: `pipeline/tests/test_simulate.py`

**Interfaces:**
- Consumes: Task 1 & 2.
- Produces: `build(anchor: date, seed: int = 42, dataco_path: Path | None) -> dict[str, pd.DataFrame]` dan CLI `uv run pipeline build --anchor 2026-11-27 --out pipeline/out/seed`. CSV (header snake_case, tanggal ISO, berbasis `anchor`; Task 5 menggesernya): `warehouses, factories, distances, routes, skus, batches, demand_daily, temperature_readings, cycle_counts, receipts, shipments, bookings, rejections, meta`. Kolom persis mengikuti tabel Drizzle di Task 5. `meta.csv` berisi `anchor_date` dan `seed`.

Aturan simulasi (semua yang tidak disebut: keputusan implementer, dicatat di docstring):
- Periode 30 hari: `anchor − 29 … anchor`; jadwal & SJ masa depan sampai `anchor + 14`.
- Rute = 2 pabrik × 4 gudang. `target_hours = distance_km / 40 + 1.5`. `actual_hours = target_hours × ratio` (ratio diambil acak dari `delay_ratio_profile`; tanpa DataCo → lognormal dengan median 1.1, sebut di meta `dataco_used=false`).
- Permintaan harian per gudang×SKU × `weekday_seasonality`.
- Batch: sebaran per jumlah batch ≈ Hijau 55% · Kuning 25% · Merah 15% · Hitam 5% (toleransi ±5 poin), setiap gudang punya minimal satu batch tiap warna, ID `B-0001…`.
- Minimal satu kasus mutasi yang memicu Advisor: KJY punya batch Kuning/Merah SKU yoghurt yang tak habis sebelum kedaluwarsa, sementara SBY punya stok SKU itu < 7 hari permintaan.
- Suhu tiap 10 menit, 8 zona, 30 hari. Tepat 2 kejadian penyimpangan dalam 30 hari terakhir, satu di antaranya dalam 24 jam terakhir pada zona frozen `MJK` (≥ 5 pembacaan berturut-turut di atas −18 °C).
- Cycle count: akurasi per gudang 97,0–99,6%, `SDA` di bawah 98%.
- Riwayat penolakan 30 hari: 25–40 baris unik per (plat, tanggal), alasan `kuota_penuh`.
- Shipments: SJ unik `SJ-PDN-xxxxx`/`SJ-GRS-xxxxx`, historis (berangkat/tiba, untuk Lead Time) + masa depan (untuk validasi booking).
- **Skenario demo pada `anchor`**: booking shared `KJY` 2/2, `SDA` 1/2, `MJK` 0/2, `SBY` 1/2; `KJY anchor+1` 2/2. Tiga SJ masa depan belum terpakai ditandai `demo=true`: satu untuk `KJY` di `anchor` (akan ditolak kuota), satu `SDA` di `anchor`, satu `MJK` di `anchor+1`.
- Booking historis dengan status campuran (`terjadwal`, `tiba`, `selesai`, `tidak_datang`), sopir dan nomor fiktif (`0812…`).

- [ ] **Step 1: Tulis test gagal**

```python
def test_deterministic():
    a = build(date(2026, 11, 27), seed=42, dataco_path=None)
    b = build(date(2026, 11, 27), seed=42, dataco_path=None)
    assert a["batches"].equals(b["batches"])

def test_fefo_distribution(tables):
    share = fefo_share(tables["batches"], anchor=date(2026, 11, 27))
    assert abs(share["hijau"] - .55) <= .05 and abs(share["hitam"] - .05) <= .05

def test_demo_scenario(tables):
    occ = tables["bookings"].query("date == '2026-11-27'").groupby("warehouse_code").size()
    assert occ.get("KJY") == 2 and occ.get("SDA") == 1 and occ.get("MJK", 0) == 0 and occ.get("SBY") == 1
    demo = tables["shipments"].query("demo")
    assert len(demo) == 3 and demo.sj_code.is_unique

def test_slots_never_exceed_two(tables):
    assert tables["bookings"].groupby(["warehouse_code", "date"]).size().max() <= 2

def test_one_recent_frozen_excursion(tables):
    assert recent_excursions(tables["temperature_readings"], anchor=date(2026, 11, 27)) == [("MJK", "frozen")]
```

(`fefo_share` dan `recent_excursions` adalah helper uji di `tests/conftest.py`; `tables` fixture = `build(...)` sekali per sesi.)
- [ ] **Step 2:** FAIL. **Step 3:** Implementasikan. **Step 4:** PASS. **Step 5:** `uv run pipeline build --anchor 2026-11-27 --out pipeline/out/seed`; pastikan total ukuran folder < 15 MB.
- [ ] **Step 6: Commit** `feat(pipeline): deterministic cold-chain simulation and seed export`.

---

### Task 4: Proyek web, design token, skema database, dan pemuat seed

**Files:**
- Create: `web/` (create-next-app: TypeScript, App Router, Tailwind, `src/`, ESLint), `web/src/app/globals.css` (token), `web/src/lib/domain/dates.ts`, `web/src/lib/db/schema.ts`, `web/src/lib/db/client.ts`, `web/src/lib/db/seed.ts`, `web/drizzle.config.ts`, `web/vitest.config.ts`, `web/.env.example`
- Test: `web/tests/unit/dates.test.ts`, `web/tests/db/seed.test.ts`

**Interfaces:**
- Produces: `todayWIB(now?: Date): string` ('YYYY-MM-DD', zona `Asia/Jakarta`); `addDays(d: string, n: number): string`; `formatTanggal(d: string): string` → `"Rabu, 2 Des 2026"` (Intl `id-ID`).
- Produces: tabel Drizzle (nama kolom = header CSV Task 3):
  - `warehouses(code pk, name, city)`, `factories(code pk, name)`, `distances(from_code, to_code, km)`, `routes(id, factory_code, warehouse_code, target_hours)`
  - `skus(code pk, name, zone, shelf_life_days, unit_cost_rp, pack)`
  - `batches(id pk, sku_code, warehouse_code, qty_cartons, expiry_date date, damaged bool, received_date date)`
  - `demand_daily(warehouse_code, sku_code, avg_cartons numeric)`
  - `temperature_readings(warehouse_code, zone, ts timestamptz, celsius numeric)` + index `(warehouse_code, zone, ts)`
  - `cycle_counts(warehouse_code, sku_code, count_date, system_qty, physical_qty)`
  - `receipts(warehouse_code, receipt_date, qty_received, qty_damaged, qty_returned)`
  - `shipments(sj_code pk, factory_code, warehouse_code, planned_date date, departed_at, arrived_at, target_hours, demo bool)`
  - `bookings(id uuid pk, scope text not null default 'shared', warehouse_code, date date, slot smallint check (slot in (1,2)), sj_code, driver_name, phone, plate, photo_truck_key, photo_doc_key, gate_pass, status, wa_status, wa_text, created_at)` + `unique(warehouse_code, date, slot, scope)` + `unique(sj_code, scope)`
  - `rejections(id, scope, warehouse_code, date, plate, driver_name, reason, created_at)`
  - `attempts(scope, day date, count int, pk(scope, day))`
- `db` (Drizzle atas `pg.Pool`, `DATABASE_URL`), `loadSeed(dir: string, today: string): Promise<void>` (truncate semua tabel, salin CSV, geser semua kolom tanggal/waktu sebesar `today − anchor_date` hari).

- [ ] **Step 1:** `brew install postgresql@16 && brew services start postgresql@16`; buat DB `control_tower` dan `control_tower_test`. Scaffold Next.js di `web/` dengan Node 24 (yang sudah terpasang). Pasang `drizzle-orm pg drizzle-kit vitest geist csv-parse`. Tulis token warna/radius/font dari Global Constraints sebagai tema Tailwind v4 di `globals.css`. `.env.example`: `DATABASE_URL`, `DATABASE_URL_TEST`, `DEMO_MODE`, `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID`, `PUBLIC_PORTAL_URL`.
- [ ] **Step 2: Tulis test gagal** (`dates.test.ts` murni; `seed.test.ts` memakai `DATABASE_URL_TEST`)

```ts
test('todayWIB memakai WIB, bukan UTC (Review Focus 1)', () => {
  expect(todayWIB(new Date('2026-12-01T17:30:00Z'))).toBe('2026-12-02')
  expect(todayWIB(new Date('2026-12-01T16:59:00Z'))).toBe('2026-12-01')
})
test('formatTanggal', () => expect(formatTanggal('2026-12-02')).toBe('Rabu, 2 Des 2026'))
```
```ts
it('menggeser tanggal seed ke hari ini', async () => {
  await loadSeed('../pipeline/out/seed', '2026-12-05')            // anchor 2026-11-27 → +8 hari
  const r = await db.select().from(bookings).where(eq(bookings.date, '2026-12-05'))
  expect(r.filter(b => b.warehouseCode === 'KJY')).toHaveLength(2)
})
it('jumlah baris sama dengan CSV', async () => {
  expect(await count(batches)).toBe(csvRowCount('../pipeline/out/seed/batches.csv'))
})
```

- [ ] **Step 3:** FAIL → implementasikan `dates.ts`, skema, migrasi (`drizzle-kit generate`), `loadSeed`, skrip `npm run db:seed` (memakai `todayWIB()`) → PASS.
- [ ] **Step 4: Commit** `feat(web): scaffold, design tokens, schema and seed loader`.

---

### Task 5: Modul domain murni

**Files:**
- Create: `web/src/lib/domain/{constants,fefo,kpi,phone,gatepass,templates,alternatives}.ts`
- Test: `web/tests/unit/domain.test.ts`

**Interfaces (Produces):**
- Consumes: `todayWIB`, `addDays`, `formatTanggal` dari Task 4.
- `type FefoStatus = 'hijau'|'kuning'|'merah'|'hitam'`; `fefoStatus(expiry: string, today: string, damaged: boolean): FefoStatus`; `valueAtRisk(batches, today): { var: number; waspada: number }`.
- `stockAccuracy(counts: {systemQty, physicalQty}[]): number`; `damageReturnRate(r: {received, damaged, returned}[]): number`; `avgLeadTimeHours(s: {departedAt, arrivedAt}[]): number`; `slowestRoutes(rows, n = 5): {routeId, avgHours, targetHours, delayPct}[]`; `demurrageSavings(rejections: {plate, date}[]): {trucks: number; rupiah: number}` (unik per plat×tanggal × `DEMURRAGE_COST_PER_NIGHT`); `zoneStatus(readings, zone, now): 'normal'|'menyimpang'`.
- `normalizePhone(input: string): string | null` (→ `62…`), `maskPhone(p62: string): string` (→ `0812****6789`), `toChatId(p62): string` (→ `…@c.us`).
- `gatePass(code: string, date: string, slot: 1|2): string`.
- `waAccepted(v: {nama, plat, gudang, tanggal, jam, kode}): string`, `waRejected(v: {nama, gudang, tanggal, alternatif: string[], link}): string` — teks persis spec §8.
- `type Alternative = { warehouseCode: string; date: string; slot: 1|2; kind: 'utama'|'cadangan' }`; `findAlternatives(input: { warehouseCode; date; today; occupied: Set<string> /* "KJY|2026-12-02|1" */; distances: (a,b)=>number }): Alternative[]`.

- [ ] **Step 1: Tulis test gagal** (pilihan inti; implementer menambah kasus batas lain bila perlu)

```ts
test.each([
  ['2027-02-26', false, 'hijau'],  // 91 hari
  ['2027-02-25', false, 'kuning'], // 90 hari
  ['2026-12-28', false, 'kuning'], // 31 hari
  ['2026-12-27', false, 'merah'],  // 30 hari
  ['2026-11-28', false, 'merah'],  // 1 hari
  ['2026-11-27', false, 'hitam'],  // 0 hari
  ['2027-06-01', true, 'hitam'],
])('fefo %s rusak=%s → %s', (exp, dmg, want) => expect(fefoStatus(exp, '2026-11-27', dmg)).toBe(want))
test('demurrage unik per plat×tanggal', () => {
  expect(demurrageSavings([{plate:'L 1234 AB',date:'2026-11-20'},{plate:'L 1234 AB',date:'2026-11-20'},{plate:'W 9 X',date:'2026-11-20'}]))
    .toEqual({ trucks: 2, rupiah: 1_500_000 })
})
test('nomor', () => {
  expect(normalizePhone('0812-3456-6789')).toBe('6281234566789')
  expect(normalizePhone('+62 812 3456 6789')).toBe('6281234566789')
  expect(normalizePhone('12345')).toBeNull()
  expect(maskPhone('6281234566789')).toBe('0812****6789')
})
test('gate pass', () => expect(gatePass('SDA', '2026-12-02', 1)).toBe('GP-SDA-021226-1'))
test('alternatif: 2 utama + 1 cadangan terdekat', () => {
  const occupied = new Set(['KJY|2026-11-27|1','KJY|2026-11-27|2','SDA|2026-11-27|1'])
  const alts = findAlternatives({ warehouseCode:'KJY', date:'2026-11-27', today:'2026-11-27', occupied, distances: kmFromSpec })
  expect(alts).toEqual([
    { warehouseCode:'KJY', date:'2026-11-28', slot:1, kind:'utama' },
    { warehouseCode:'KJY', date:'2026-11-29', slot:1, kind:'utama' },
    { warehouseCode:'SDA', date:'2026-11-27', slot:2, kind:'cadangan' },
  ])
})
test('zona menyimpang setelah 4 pembacaan berturut-turut', () => { /* 3 berturut → normal, 4 → menyimpang */ })
```

Aturan `findAlternatives`: kandidat utama = gudang sama, tanggal `date+1 … date+3` (≤ `today+14`), slot kosong terkecil per tanggal; kandidat cadangan = gudang lain pada `date`, slot kosong terkecil, urut jarak naik. Hasil = maks. 2 utama pertama, lalu 1 cadangan terdekat; jika tak ada cadangan, isi dengan utama ke-3. Maks. 3 item.
- [ ] **Step 2:** FAIL → implementasikan → PASS. **Step 3: Commit** `feat(web): pure domain functions`.

---

### Task 6: Layanan booking & kuota (transaksi database)

**Files:**
- Create: `web/src/lib/booking/service.ts`
- Test: `web/tests/db/booking.test.ts`

**Interfaces:**
- Consumes: Task 4 (`db`, tabel), Task 5.
- Produces:
  - `getOccupancy(scope: string, warehouseCode: string, date: string): Promise<{ used: number; capacity: 2 }>` — menghitung booking `scope='shared'` **ditambah** booking `scope = <scope>` (di mode non-demo `scope` selalu `'shared'`).
  - `createBooking(input: BookingInput, ctx: { scope: string; today: string }): Promise<BookingResult>`
  - `BookingInput = { driverName; phone; warehouseCode; date; plate; sjCode; photoTruckKey; photoDocKey?: string }`
  - `BookingResult = | { result: 'accepted'; booking: BookingRow; duplicate: boolean } | { result: 'rejected_quota'; alternatives: Alternative[] } | { result: 'invalid'; reason: 'sj_not_found'|'sj_other_warehouse'|'sj_date_mismatch'|'sj_used'|'plate_duplicate'|'date_out_of_range'|'phone_invalid'; message: string } | { result: 'rate_limited' }`
  - `setBookingStatus(id, scope, status)`, `listBookings(scope, from, to, warehouseCode?)`.

Algoritma `createBooking` (satu transaksi):
1. `attempts` scope×today naik 1; jika > `SESSION_DAILY_ATTEMPT_LIMIT` (hanya bila `DEMO_MODE`) → `rate_limited`.
2. Validasi tanggal (`today ≤ date ≤ today+14`), nomor (`normalizePhone`).
3. Jika sudah ada booking scope ini dengan `sj_code` sama → `accepted, duplicate: true` (idempoten).
4. Validasi SJ: ada; `warehouse_code` sama; `|planned_date − date| ≤ 1`; belum dipakai di `shared` maupun scope ini. Pesan: "Kode booking tidak ditemukan." / "Kode ini untuk Gudang {nama}." / "Tanggal tidak sesuai jadwal kirim (rencana {tanggal})." / "Kode booking ini sudah dipakai."
5. Plat sama di gudang+tanggal yang sama (shared ∪ scope) → `plate_duplicate`.
6. `pg_advisory_xact_lock(hashtext(warehouse||date))`; hitung slot terpakai (shared ∪ scope); jika 2 → tulis `rejections` lalu kembalikan `rejected_quota` + `findAlternatives` (occupied = shared ∪ scope di jendela tanggal terkait).
7. Ambil slot kosong terkecil, `gate_pass`, insert dengan status `terjadwal`, `wa_status` sementara `pratinjau`.

- [ ] **Step 1: Tulis test gagal** (DB uji, `loadSeed` hari `2026-11-27` sebelum tiap test)

```ts
it('SDA sisa 1 slot → diterima slot 2', async () => {
  const r = await createBooking(input({ warehouseCode:'SDA', sjCode: demoSj('SDA') }), ctx('shared'))
  expect(r).toMatchObject({ result:'accepted', booking:{ slot:2, gatePass:'GP-SDA-271126-2' } })
})
it('KJY penuh → ditolak + alternatif + tercatat', async () => {
  const r = await createBooking(input({ warehouseCode:'KJY', sjCode: demoSj('KJY') }), ctx('shared'))
  expect(r.result).toBe('rejected_quota')
  expect(await countRejectionsToday('KJY')).toBe(1)
})
it('dua request serentak untuk slot terakhir → tepat satu diterima', async () => {
  const [a, b] = await Promise.all([
    createBooking(input({ warehouseCode:'SDA', sjCode: futureSj('SDA', 0), plate:'L 1 A' }), ctx('shared')),
    createBooking(input({ warehouseCode:'SDA', sjCode: futureSj('SDA', 1), plate:'L 2 B' }), ctx('shared')),
  ])
  expect([a.result, b.result].sort()).toEqual(['accepted', 'rejected_quota'])
})
it('kirim ulang SJ yang sama → booking yang sama (Review Focus 2)', async () => {
  const a = await createBooking(input({ warehouseCode:'SDA', sjCode: demoSj('SDA') }), ctx('s1'))
  const b = await createBooking(input({ warehouseCode:'SDA', sjCode: demoSj('SDA') }), ctx('s1'))
  expect(b).toMatchObject({ result:'accepted', duplicate:true, booking:{ id: a.booking.id } })
})
it('plat ganda gudang & tanggal sama ditolak (Review Focus 3)', async () => { /* SJ berbeda, plat sama → plate_duplicate */ })
it('sandbox: booking pengunjung s1 tidak terlihat oleh s2', async () => {
  await createBooking(input({ warehouseCode:'SDA', sjCode: demoSj('SDA') }), ctx('s1'))
  expect(await getOccupancy('s2', 'SDA', '2026-11-27')).toEqual({ used:1, capacity:2 })
})
it('SJ untuk gudang lain', async () => { /* → invalid sj_other_warehouse, pesan memuat "Gudang Mojokerto" */ })
it('tanggal lampau / > 14 hari', async () => { /* → invalid date_out_of_range */ })
it('batas 20 percobaan per sesi di DEMO_MODE', async () => { /* percobaan ke-21 → rate_limited */ })
```

- [ ] **Step 2:** FAIL → implementasikan → PASS (jalankan uji serentak 20× untuk memastikan tidak flaky).
- [ ] **Step 3: Commit** `feat(web): quota-enforced booking service with sandbox scopes`.

---

### Task 7: Advisor

**Files:**
- Create: `web/src/lib/domain/advisor.ts`
- Test: `web/tests/unit/advisor.test.ts`

**Interfaces:**
- Produces: `type Advice = { kind: 'mutasi'|'rute'|'suhu'|'kuota'|'akurasi'; title: string; reason: string; impactRp: number; warehouseCode: string }`; `buildAdvice(input: AdvisorInput): Advice[]` (urut `impactRp` turun, maks. 5). `AdvisorInput` = batch + SKU, permintaan harian, stok per gudang×SKU, jarak, ringkasan rute, status zona + nilai batch zona, okupansi 7 hari ke depan, cycle count. Kueri pengisinya dibuat di Task 10.

Rumus (spec §7.5, nilai dari Global Constraints):
- **mutasi:** untuk batch Kuning/Merah di X: `surplus = qty − demandX × sisaHari` (> 0). Untuk Y ≠ X dengan `stokY / demandY < 7`: `defisit = ceil(7 × demandY − stokY)`; `qty = min(surplus, defisit, floor(demandY × sisaHari))`. `impact = qty × unit_cost − qty × km(X,Y) × 120`. Ambil Y dengan impact terbesar; hanya jika > 0. Judul: `Pindahkan {qty} karton {SKU} (batch {id}) dari {X} ke {Y} (± {km} km)`. Alasan: `Sisa umur {n} hari; di {X} baru habis dalam {m} hari.`
- **rute:** `delayPct > 0.2` → `impact = (avgHours − targetHours) × trips30hari × 85_000`.
- **suhu:** zona `menyimpang` → `impact = Σ nilai batch di zona itu`.
- **kuota:** okupansi 7 hari ke depan ≥ 80% → `impact = jumlahHariPenuh × 750_000`; saran menggeser jadwal kirim pabrik ke hari terlonggar (sebut harinya).
- **akurasi:** akurasi < 98% → `impact = Σ |sistem − fisik| × unit_cost`.

- [ ] **Step 1: Tulis test gagal**

```ts
test('mutasi KJY→SBY dengan angka persis', () => {
  const a = buildAdvice(fixtureMutasi())   // 300 karton, sisa 18 hari, demand KJY 5/hari, SBY stok 10 demand 20/hari, unit 150.000, 62 km
  expect(a[0]).toMatchObject({ kind:'mutasi', warehouseCode:'KJY',
    title:'Pindahkan 130 karton Yoghurt Stroberi 200 ml (batch B-0412) dari Kejayan ke Surabaya (± 62 km)',
    impactRp: 130 * 150_000 - 130 * 62 * 120 })
})
test('tidak ada saran mutasi bila dampak ≤ 0', () => { /* jarak sangat jauh → tidak ada kind mutasi */ })
test('urut menurut impactRp dan maks. 5', () => { /* 7 kandidat → 5, terurut */ })
test('akurasi SDA < 98% memunculkan saran cycle count', () => { /* … */ })
```

(130 = min(surplus 300−5×18=210, defisit 7×20−10=130, 20×18=360).)
- [ ] **Step 2:** FAIL → implementasikan → PASS. **Step 3: Commit** `feat(web): rule-based advisor with rupiah impact`.

---

### Task 8: Klien OpenWA dan penyimpanan foto

**Files:**
- Create: `web/src/lib/wa/openwa.ts`, `web/src/lib/storage/photos.ts`
- Test: `web/tests/unit/openwa.test.ts`, `web/tests/unit/photos.test.ts`

**Interfaces:**
- Produces: `sendWa(phone62: string, text: string, fetchImpl = fetch): Promise<{ status: 'terkirim'|'gagal'|'pratinjau'; error?: string }>` — tanpa env OpenWA → `pratinjau` tanpa memanggil fetch. Dengan env → `POST {OPENWA_URL}/api/sessions/{OPENWA_SESSION_ID}/messages/send-text`, header `X-API-Key`, `Content-Type: application/json`, body `{ chatId: toChatId(phone62), text }`, `AbortSignal.timeout(8000)`; HTTP non-2xx/timeout → `gagal`.
- `photoStore: { put(key: string, data: Uint8Array, contentType: string): Promise<void>; get(key: string): Promise<{ data: Uint8Array; contentType: string } | null> }` — `@netlify/blobs` store `photos` bila berjalan di Netlify (`process.env.NETLIFY`), selain itu filesystem `web/.data/photos/`.

- [ ] **Step 1: Tulis test gagal**

```ts
test('tanpa env → pratinjau, fetch tidak dipanggil', async () => {
  const f = vi.fn(); expect(await sendWa('6281234566789', 'x', f)).toEqual({ status:'pratinjau' }); expect(f).not.toHaveBeenCalled()
})
test('request sesuai kontrak OpenWA', async () => { /* cek URL, header X-API-Key, body chatId "6281234566789@c.us" */ })
test('OpenWA timeout → gagal dalam ≤ 9 detik (Review Focus 4)', async () => {
  const hang = () => new Promise<Response>(() => {})
  const t0 = Date.now(); const r = await sendWa('62812', 'x', hang as any)
  expect(r.status).toBe('gagal'); expect(Date.now() - t0).toBeLessThan(9000)
}, 10_000)
test('photo store filesystem: put lalu get mengembalikan byte yang sama', async () => { /* … */ })
```

- [ ] **Step 2:** FAIL → implementasikan (catatan: fetch tiruan yang menggantung harus tetap terputus oleh timeout; bungkus dengan `Promise.race` terhadap `AbortSignal.timeout`) → PASS. **Step 3: Commit** `feat(web): OpenWA client and photo store`.

---

### Task 9: API route + sesi sandbox

**Files:**
- Create: `web/src/middleware.ts`, `web/src/lib/session.ts`, `web/src/app/api/bookings/route.ts` (POST multipart), `web/src/app/api/quota/route.ts` (GET), `web/src/app/api/bookings/[id]/status/route.ts` (POST), `web/src/app/api/bookings/[id]/resend/route.ts` (POST), `web/src/app/api/photos/[key]/route.ts` (GET)
- Test: `web/tests/db/api.test.ts` (memanggil handler langsung dengan `Request`)

**Interfaces:**
- `middleware` menyetel cookie `ct_sid` (UUID, httpOnly, 30 hari) bila belum ada. `getScope(): string` = `DEMO_MODE === 'true' ? cookie : 'shared'`.
- `POST /api/bookings` form fields: `driverName, phone, warehouseCode, date, plate, sjCode, photoTruck (File), photoDoc? (File)`. Respons JSON = `BookingResult` + `wa: { status, text }` (untuk `accepted` dan `rejected_quota`). Status HTTP: 200 untuk accepted/rejected_quota, 400 untuk invalid/foto, 429 untuk rate_limited.
- Alur accepted: simpan foto (`photos/{bookingId}-truck.jpg`) → `sendWa(waAccepted)` → update `wa_status`, `wa_text`. Alur rejected: `sendWa(waRejected)` dengan alternatif `formatTanggal`, link `PUBLIC_PORTAL_URL`. Booking duplikat tidak mengirim WA lagi.
- `GET /api/quota?warehouse=SDA&date=2026-11-27` → `{ used, capacity: 2 }`.
- `GET /api/demo-codes` → 3 SJ `demo=true` yang belum terpakai di scope ini (hanya bila `DEMO_MODE`).

- [ ] **Step 1: Tulis test gagal**

```ts
it('foto hilang → 400 "Foto truk wajib diunggah." (Review Focus 5)', async () => { /* tidak ada booking dibuat */ })
it('foto bukan gambar → 400 "File harus berupa foto (JPG, PNG, atau HEIC)."', async () => { /* … */ })
it('foto > 5 MB → 400 "Ukuran foto maksimal 5 MB."', async () => { /* … */ })
it('accepted mengembalikan wa.text sesuai template', async () => { /* memuat "Kode Gate Pass: GP-SDA-" */ })
it('OpenWA gagal tidak membatalkan booking', async () => { /* booking ada, wa.status gagal */ })
it('status booking: terjadwal → tiba → selesai', async () => { /* status route */ })
```

- [ ] **Step 2:** FAIL → implementasikan → PASS. **Step 3: Commit** `feat(web): booking API, quota API, sandbox sessions`.

---

### Task 10: Portal Sopir `/checkin`

**Files:**
- Create: `web/src/app/checkin/page.tsx`, `web/src/components/checkin/{CheckinForm,QuotaHint,PhotoInput,ResultAccepted,ResultRejected,WaBubble}.tsx`
- Test: `web/tests/e2e/checkin.spec.ts` (Playwright, viewport 390×844)

**Ketentuan:**
- Satu kolom, tombol tinggi ≥ 52px, label pendek ("Nama sopir", "No. WhatsApp", "Gudang tujuan", "Tanggal datang", "Plat nomor", "Kode booking (No. Surat Jalan)", "Foto truk & plat nomor", "Foto surat jalan (boleh dilewati)").
- `PhotoInput`: `<input type="file" accept="image/*" capture="environment">`; kompres di browser (`browser-image-compression`, sisi terpanjang 1600px, kualitas 0,8); jika kompresi gagal (mis. HEIC di non-Safari) kirim file asli. Pratinjau thumbnail.
- `QuotaHint`: setelah gudang & tanggal dipilih, panggil `/api/quota` → "Sisa 1 slot" / "Penuh (2/2)".
- Mode demo: kotak kecil "Coba kode ini" berisi 3 SJ dari `/api/demo-codes` (ketuk → mengisi gudang, tanggal, kode) dan catatan data dihapus harian.
- Diterima: kode gate pass besar, jam slot, `WaBubble` berisi teks WA + label status (terkirim / pratinjau / gagal).
- Ditolak: alasan, daftar alternatif (cadangan diberi label "perlu konfirmasi admin logistik"), ketuk alternatif → isian gudang & tanggal terisi, `WaBubble`.
- Invalid: pesan dari API di bawah field terkait.

- [ ] **Step 1: Tulis test e2e gagal** (server dev + DB uji ber-seed, `DEMO_MODE=true`)

```ts
test('kode demo SDA → DITERIMA dengan gate pass', async ({ page }) => { /* isi form, unggah fixture jpg, lihat "GP-SDA-" dan gelembung WA */ })
test('kode demo KJY → DITOLAK + alternatif bisa diketuk', async ({ page }) => { /* lihat "PENUH", ketuk alternatif pertama → field tanggal berubah */ })
test('kode salah → pesan di bawah field kode', async ({ page }) => { /* "Kode booking tidak ditemukan." */ })
```

- [ ] **Step 2:** FAIL → implementasikan → PASS. **Step 3: Commit** `feat(web): driver check-in portal`.

---

### Task 11: Control Tower `/` — kerangka, filter, KPI, grafik, truk hari ini

**Files:**
- Create: `web/src/app/page.tsx`, `web/src/lib/queries/tower.ts`, `web/src/components/ui/{Card,CardTitle,Pill,Badge,BigNumber,Rail}.tsx`, `web/src/components/tower/{ProjectStrip,Filters,KpiCard,LeadTimeBars,SlowRoutesChart,TrucksToday}.tsx`
- Test: `web/tests/db/tower-queries.test.ts`, `web/tests/e2e/tower.spec.ts`

**Interfaces:**
- `getTowerData({ scope, warehouse: 'ALL'|code, rangeDays: 7|14|30, today }): Promise<TowerData>` — memanggil fungsi domain Task 5 & 7 dan mengembalikan semua angka kartu, data grafik, data matriks FEFO, advice, dan log Gate-In (dipakai juga Task 12).
- Filter lewat URL: `/?gudang=SDA&rentang=30`. Default `ALL`, 30.

**Ketentuan visual:** bento grid mengikuti sketsa spec §10.2; judul dua tingkat ("Control Tower" tipis abu + "Gudang Dingin Jatim" tebal); setiap judul kartu diawali kotak lime 12px; grafik **SVG buatan sendiri** (batang hitam membulat, sorotan lime pada batang terpilih, tanpa library grafik); angka besar ringan `tabular-nums`; badge perubahan vs periode sebelumnya; di bawah KPI demurrage tampil "Asumsi Rp 750.000/truk/malam". Strip proyek di paling atas: "Proyek portofolio · Baca studi kasus (2 menit) · Coba portal sopir".

- [ ] **Step 1: Tulis test gagal**

```ts
it('KPI mengikuti filter gudang', async () => {
  const all = await getTowerData({ scope:'shared', warehouse:'ALL', rangeDays:30, today:'2026-11-27' })
  const sda = await getTowerData({ scope:'shared', warehouse:'SDA', rangeDays:30, today:'2026-11-27' })
  expect(sda.kpi.stockAccuracy).toBeLessThan(0.98)
  expect(sda.kpi.valueAtRisk).toBeLessThan(all.kpi.valueAtRisk)
})
it('demurrage dari riwayat seed, tidak berubah oleh penolakan sesi demo', async () => { /* tolak 1 booking di scope s1 → kpi.demurrage.rupiah tetap; kpi.demurrageSession.trucks = 1 */ })
```
```ts
test('halaman utama memuat semua kartu tanpa error konsol', async ({ page }) => { /* lihat "Value at Risk", "5 Rute Paling Lambat", "Truk Hari Ini" */ })
```

- [ ] **Step 2:** FAIL → implementasikan → PASS. **Step 3: Commit** `feat(web): control tower shell, KPIs and charts`.

---

### Task 12: Control Tower — Matriks FEFO, Advisor, Log Gate-In

**Files:**
- Create: `web/src/components/tower/{FefoMatrix,BatchDetail,TempIndicator,Legend,AdvisorList,GateInLog,PhotoModal}.tsx`
- Test: `web/tests/e2e/tower-panels.spec.ts`

**Ketentuan:**
- `FefoMatrix`: baris = gudang, isi = kotak per batch berwarna status (urut sisa umur naik), suhu terkini per zona + status Normal/Menyimpang, legenda empat warna dengan arti dari spec. Klik kotak → `BatchDetail` (SKU, qty, kedaluwarsa, sisa hari, nilai Rp). Kotak memiliki `aria-label` lengkap.
- `AdvisorList`: maks. 5 kartu, tiap kartu: judul aksi, alasan, dampak Rp tebal.
- `GateInLog`: tabel booking dalam rentang filter (scope-aware): tanggal, gudang, slot, plat, sopir, nomor tersamar, thumbnail foto (klik → `PhotoModal`), status + tombol "Tandai tiba"/"Selesai"/"Tidak datang", status WA + tombol "Kirim ulang" bila `gagal`.
- Setiap kartu punya keadaan kosong & error ("Belum ada truk terdaftar di rentang ini.").

- [ ] **Step 1: Tulis test e2e gagal**

```ts
test('klik kotak merah membuka detail batch dengan nilai Rp', async ({ page }) => { /* … */ })
test('advisor menampilkan saran mutasi KJY → SBY', async ({ page }) => { /* teks "dari Kejayan ke Surabaya" */ })
test('zona frozen MJK berstatus Menyimpang', async ({ page }) => { /* … */ })
test('booking dari portal muncul di Log Gate-In dengan thumbnail, lalu bisa ditandai tiba', async ({ page }) => { /* … */ })
```

- [ ] **Step 2:** FAIL → implementasikan → PASS. **Step 3: Commit** `feat(web): FEFO matrix, advisor panel, gate-in log`.

---

### Task 13: Studi Kasus, notebook, README

**Files:**
- Create: `web/src/app/studi-kasus/page.tsx`, `pipeline/notebooks/analysis.ipynb`, `README.md` (lengkap)
- Test: `web/tests/e2e/case-study.spec.ts`

**Ketentuan:**
- Studi Kasus (dibaca ≤ 2 menit): Masalah (FEFO, truk menginap, biaya logistik) → Pendekatan (arsitektur singkat, aturan kuota, Advisor) → Dampak (angka VaR, demurrage, akurasi, ditarik langsung dari `getTowerData`, bukan ditulis tangan) → Tabel asal data (spec §6.1) → Atribusi DataCo → Slot video `public/demo-wa.mp4` (jika file belum ada, tampilkan poster "Video demo WhatsApp menyusul") → link GitHub. **Draf teks ditunjukkan ke pemilik sebelum commit.**
- Notebook: memuat DataCo, menunjukkan pembersihan, distribusi rasio keterlambatan, musiman per hari, dan semua asumsi simulasi dengan grafik matplotlib sederhana. Dijalankan bersih dari atas ke bawah.
- README: satu paragraf masalah, tangkapan layar, cara menjalankan lokal (Postgres Homebrew, pipeline, web, OpenWA), atribusi.

- [ ] **Step 1:** Tulis test e2e: halaman memuat angka VaR yang sama dengan kartu di `/`, memuat teks atribusi CC BY 4.0. FAIL → implementasikan → PASS.
- [ ] **Step 2:** `uv run jupyter nbconvert --execute --to notebook pipeline/notebooks/analysis.ipynb` sukses.
- [ ] **Step 3: Commit** `feat: case study page, analysis notebook, README`.

---

### Task 14: Reset harian & deploy Netlify (checkpoint pemilik)

**Files:**
- Create: `web/netlify/functions/daily-reset.mts`, `netlify.toml` (base `web`, build `npm run build`)
- Test: `web/tests/db/reset.test.ts`

**Interfaces:** `dailyReset(today: string): Promise<void>` = `loadSeed(seedDir, today)` + hapus semua blob foto unggahan pengunjung. Scheduled function `schedule: '0 17 * * *'` (00.00 WIB). Seed dibaca dari `pipeline/out/seed` yang ikut di-bundle (`included_files`).

- [ ] **Step 1:** Test gagal: setelah booking di scope `s1`, `dailyReset('2026-11-28')` → booking `s1` hilang dan skenario demo bergeser ke `2026-11-28` (KJY 2/2). FAIL → implementasikan → PASS. Commit `feat(web): daily demo reset`.
- [ ] **Step 2 (checkpoint, butuh izin pemilik):** Tanyakan ke pemilik sebelum: membuat site Netlify, memasang Neon (Netlify DB), dan men-deploy publik. Setelah disetujui: set env `DATABASE_URL`, `DEMO_MODE=true`, `PUBLIC_PORTAL_URL`; jalankan migrasi + `db:seed` ke Neon; deploy.
- [ ] **Step 3:** Verifikasi di URL produksi: `/` terbuka tanpa error, alur diterima & ditolak di HP (Playwright terhadap URL produksi), Lighthouse desktop Performance ≥ 90 untuk `/`. Laporkan angka nyata ke pemilik.

---

### Task 15: OpenWA lokal & verifikasi WA sungguhan (bersama pemilik)

**Files:**
- Create: `docs/openwa-setup.md`
- Modify: `web/.env.local` (tidak di-commit)

- [ ] **Step 1:** `nvm install 22`; clone OpenWA ke `~/OpenWA` (di luar repo); set `ENGINE_TYPE=baileys` di `.env` OpenWA; `npm ci && npm run dev`. Pastikan `http://localhost:2785/api/docs` terbuka.
- [ ] **Step 2 (pemilik):** pemilik membuat sesi dan memindai QR dengan **nomor cadangan** di dasbor OpenWA (`http://localhost:2886`). Claude tidak menyentuh QR maupun API key selain membaca `data/.api-key` ke `.env.local` atas izin pemilik.
- [ ] **Step 3:** Jalankan web lokal dengan `DEMO_MODE=false` dan env OpenWA. Pemilik mendaftar dengan nomor WA pribadinya: satu diterima (SDA), satu ditolak (KJY). Verifikasi dua pesan masuk dan isinya sama dengan template; `wa_status = terkirim` di Log Gate-In.
- [ ] **Step 4:** Tulis `docs/openwa-setup.md` (langkah di atas + peringatan risiko blokir Baileys). Pemilik merekam video ≤ 60 detik → `web/public/demo-wa.mp4` (≤ 8 MB). Commit `docs: OpenWA setup and demo video`.

---

## Self-review (dijalankan penulis plan)

- Cakupan spec: §6 → T1–T3; §7.1–7.3 → T5, T11, T12; §7.4 → T5, T6, T9, T10; §7.5 → T7, T12; §8 → T5, T8, T15; §9 → T6, T9, T14; §10 → T10–T13; §11 → uji tiap task + T14 Step 3; uji 60 detik ke 3 orang → dilakukan pemilik setelah T14 (bukan tugas kode).
- Keputusan plan yang belum ada di spec: filter rentang = preset 7/14/30 hari (via URL), grafik SVG buatan sendiri tanpa library, biaya angkut 120 Rp/karton/km, biaya truk 85.000 Rp/jam, OpenWA & Postgres tanpa Docker.
- Nama konsisten: `todayWIB`, `findAlternatives`, `createBooking`, `getOccupancy`, `getTowerData`, `buildAdvice`, `sendWa`, `photoStore`, `loadSeed`, `dailyReset`.
