# Seed CSV — skema

Dihasilkan oleh `uv run pipeline build` (`pipeline/src/pipeline/simulate.py`). Semua data fiktif/simulasi
kecuali pola lead time dan musiman yang diambil dari DataCo (lihat `meta.dataco_used`).

Konvensi: header snake_case; tanggal `YYYY-MM-DD`; timestamp ISO 8601 dengan offset `+07:00`;
bool `true`/`false`; sel kosong = NULL; uang dalam Rupiah bulat. Semua kolom bertipe `date`/`timestamptz`
digeser oleh pemuat seed sebesar `hari ini − meta.anchor_date` hari; `bookings.gate_pass` memuat tanggal
sehingga harus dihitung ulang setelah digeser.


## `warehouses.csv`

| kolom | tipe | arti |
|---|---|---|
| `code` | text pk | Kode gudang (KJY, SDA, MJK, SBY) |
| `name` | text | Nama gudang |
| `city` | text | Kota/kabupaten |

## `factories.csv`

| kolom | tipe | arti |
|---|---|---|
| `code` | text pk | Kode pabrik (PDN, GRS) |
| `name` | text | Nama pabrik |
| `city` | text | Kota/kabupaten |

## `distances.csv`

| kolom | tipe | arti |
|---|---|---|
| `from_code` | text | Kode asal (gudang/pabrik) |
| `to_code` | text | Kode tujuan; setiap pasangan ditulis dua arah |
| `km` | numeric | Jarak jalan estimasi (km); tidak ada baris PDN–GRS |

## `routes.csv`

| kolom | tipe | arti |
|---|---|---|
| `id` | text pk | `<pabrik>-<gudang>`, mis. `PDN-KJY` |
| `factory_code` | text | Pabrik asal |
| `warehouse_code` | text | Gudang tujuan |
| `distance_km` | numeric | Jarak jalan (km) |
| `target_hours` | numeric | Target lead time = distance_km / 40 + 1,5 jam |

## `skus.csv`

| kolom | tipe | arti |
|---|---|---|
| `code` | text pk | Kode SKU |
| `name` | text | Nama produk (fiktif) |
| `zone` | text | `chilled` (2–8 °C) atau `frozen` (≤ −18 °C) |
| `shelf_life_days` | int | Umur simpan sejak produksi/terima (hari) |
| `unit_cost_rp` | int | Harga pokok per karton (Rp) |
| `pack` | text | Isi per karton |

## `batches.csv`

| kolom | tipe | arti |
|---|---|---|
| `id` | text pk | `B-0001…`, urut gudang → SKU → kedaluwarsa; dua batch terakhir = lot unggulan di KJY & MJK |
| `sku_code` | text | SKU |
| `warehouse_code` | text | Gudang penyimpan |
| `qty_cartons` | int | Stok saat ini (karton) |
| `expiry_date` | date | Tanggal kedaluwarsa; FEFO = expiry_date − hari ini |
| `damaged` | bool | Ditandai rusak → status hitam apa pun tanggalnya |
| `received_date` | date | Tanggal masuk gudang (= expiry_date − shelf_life_days = tanggal produksi lot) |
| `lot_code` | text | Lot produksi `<pabrik>-<kode pendek SKU>-<NNN>` (nomor urut per pabrik × SKU menurut tanggal produksi, tanpa tanggal), mis. `GRS-YGS-017`; tanggal produksi = expiry_date − shelf_life_days; satu lot bisa ada di beberapa gudang |
| `factory_code` | text | Pabrik pembuat lot |
| `sj_code` | text null | SJ kedatangan (FK shipments.sj_code) bila tiba dalam jendela shipments; kosong = arsip |

## `demand_daily.csv`

| kolom | tipe | arti |
|---|---|---|
| `date` | date | Tanggal (anchor−29 … anchor) |
| `warehouse_code` | text | Gudang |
| `sku_code` | text | SKU |
| `cartons` | int | Permintaan keluar hari itu (karton); rata-rata harian = AVG(cartons) |

## `temperature_readings.csv`

| kolom | tipe | arti |
|---|---|---|
| `warehouse_code` | text | Gudang |
| `zone` | text | `chilled` / `frozen` |
| `ts` | timestamptz | Waktu baca tiap 10 menit, ISO +07:00, sampai anchor 23:50 (saring `ts <= now`). Demo: MJK frozen di luar target anchor−1 22:00 – anchor 00:40, sehingga sepanjang hari anchor statusnya menyimpang / sempat menyimpang |
| `celsius` | numeric | Suhu (°C, 1 desimal); tonjolan kecil saat defrost tetap di dalam target |

## `defrost_schedules.csv`

| kolom | tipe | arti |
|---|---|---|
| `warehouse_code` | text | Gudang |
| `zone` | text | `chilled` / `frozen` |
| `start_time` | text | Jam mulai defrost harian `HH:MM` (WIB, tidak digeser) |
| `minutes` | int | Lama defrost (frozen 25, chilled 20); jam bongkar = 08–11 & 13–16 |

## `cycle_counts.csv`

| kolom | tipe | arti |
|---|---|---|
| `warehouse_code` | text | Gudang |
| `sku_code` | text | SKU yang dihitung |
| `count_date` | date | Tanggal cycle count |
| `system_qty` | int | Stok menurut sistem (karton) |
| `physical_qty` | int | Stok hasil hitung fisik (karton) |

## `receipts.csv`

| kolom | tipe | arti |
|---|---|---|
| `sj_code` | text | Surat Jalan yang diterima (shipment yang tiba) |
| `warehouse_code` | text | Gudang penerima |
| `receipt_date` | date | Tanggal terima (tanggal lokal arrived_at) |
| `qty_received` | int | Karton diterima |
| `qty_damaged` | int | Karton rusak saat terima |
| `qty_returned` | int | Karton diretur ke pabrik |

## `shipments.csv`

| kolom | tipe | arti |
|---|---|---|
| `sj_code` | text pk | Nomor Surat Jalan `SJ-PDN-xxxxx` / `SJ-GRS-xxxxx` = Kode Booking |
| `factory_code` | text | Pabrik asal |
| `warehouse_code` | text | Gudang tujuan |
| `route_id` | text | FK routes.id |
| `planned_date` | date | Tanggal rencana tiba; booking sah bila |planned_date − tanggal booking| ≤ 1 |
| `departed_at` | timestamptz null | Berangkat dari pabrik; kosong = belum/tidak berangkat |
| `arrived_at` | timestamptz null | Tiba di gudang; kosong untuk masa depan dan booking tidak_datang |
| `target_hours` | numeric | Target lead time rute (jam) |
| `demo` | bool | `true` = 3 kode contoh portal demo, tidak dipakai booking seed |

## `bookings.csv`

| kolom | tipe | arti |
|---|---|---|
| `id` | uuid pk | ID booking |
| `scope` | text | `shared` untuk seed; sesi pengunjung memakai ID sesi |
| `warehouse_code` | text | Gudang |
| `date` | date | Tanggal bongkar |
| `slot` | smallint | 1 (08.00–11.00) atau 2 (13.00–16.00); unik (gudang, date, slot, scope) |
| `sj_code` | text | FK shipments.sj_code; unik (sj_code, scope) |
| `driver_name` | text | Nama sopir (fiktif) |
| `phone` | text | Nomor WA format lokal `08…` (fiktif) |
| `plate` | text | Plat nomor, mis. `L 1234 AB` |
| `photo_truck_key` | text null | Kunci foto truk (kosong di seed) |
| `photo_doc_key` | text null | Kunci foto SJ (kosong di seed) |
| `gate_pass` | text | `GP-<gudang>-<DDMMYY>-<slot>`; turunan dari date → hitung ulang setelah tanggal digeser |
| `status` | text | `terjadwal` | `tiba` | `selesai` | `tidak_datang` |
| `wa_status` | text | `terkirim` | `gagal` | `pratinjau` |
| `wa_text` | text null | Teks WA terkirim (kosong di seed; bergantung tanggal) |
| `created_at` | timestamptz | Waktu pendaftaran, ISO +07:00 |

## `rejections.csv`

| kolom | tipe | arti |
|---|---|---|
| `id` | uuid pk | ID penolakan |
| `scope` | text | `shared` untuk seed |
| `warehouse_code` | text | Gudang yang penuh |
| `date` | date | Tanggal yang diminta (selalu tanggal dengan 2/2 booking) |
| `plate` | text | Plat truk; unik per (plate, date) → dasar KPI demurrage |
| `driver_name` | text | Nama sopir (fiktif) |
| `reason` | text | `kuota_penuh` |
| `created_at` | timestamptz | Waktu percobaan daftar, ISO +07:00 |

## `meta.csv`

| kolom | tipe | arti |
|---|---|---|
| `anchor_date` | date | "Hari ini" skenario; pemuat seed menggeser semua tanggal sebesar hari ini − anchor_date |
| `seed` | int | Seed acak |
| `dataco_used` | bool | `true` bila pola lead time & musiman dari DataCo asli, `false` = fallback lognormal |
| `period_start` | date | Awal riwayat (anchor−29) |
| `horizon_end` | date | Akhir jadwal masa depan (anchor+14) |
| `timezone` | text | Zona waktu semua timestamp |
