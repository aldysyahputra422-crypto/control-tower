"""Simulasi deterministik data control tower cold-chain (4 gudang fiktif di Jawa Timur).

`build(anchor, seed, dataco_path)` menghasilkan semua tabel seed sebagai DataFrame. Semua tanggal
berupa string ISO (`YYYY-MM-DD`), semua waktu ISO dengan offset `+07:00` (WIB). "Hari ini" = `anchor`;
riwayat 30 hari = `anchor-29 … anchor`, jadwal & SJ masa depan sampai `anchor+14`.

Keputusan implementer (yang tidak ditetapkan brief):
- Keacakan: setiap komponen memakai `np.random.default_rng([seed, k])` sendiri, sehingga mengubah satu
  komponen tidak menggeser angka acak komponen lain. Tidak ada iterasi atas `set`.
- Lead time: `actual_hours = target_hours × ratio`, ratio diambil acak dari `delay_ratio_profile`
  (dibatasi pita keandalan rute, lihat di bawah)
  (DataCo) atau, tanpa DataCo, lognormal median 1,1 (σ = 0,25) di-clip [0,6; 2,5]. Truk berangkat
  `target_hours + U(0; 0,75) jam` sebelum awal slot (08.00 / 13.00), lalu tiba `actual_hours` kemudian
  (dibulatkan ke menit).
- Pita keandalan rute: tiap rute mengambil ratio hanya dari jendela kuantil tetap distribusi empiris
  (DataCo, atau fallback), sehingga perbedaan antar-rute adalah sinyal, bukan derau. Dua rute lambat:
  GRS-KJY (koridor terpanjang, 85 km, melintasi Surabaya lalu jalur Porong–Pasuruan) jendela q70–q100, dan
  PDN-SBY (masuk Surabaya lewat tol Porong–Waru yang padat di jam sibuk) q50–q95. Enam rute lain di
  jendela bawah q0–q57, makin pendek/lancar makin rendah, dengan margin di bawah ambang Advisor 1,2
  karena jumlah trip per rute kecil (±10–35).
- Musiman tanpa DataCo: indeks hari tetap yang ringan (Jumat tertinggi, Minggu terendah).
- Permintaan rata-rata (karton/hari) = basis kategori SKU × skala gudang × lognormal(0; 0,25);
  harian = rata-rata × musiman × lognormal(0; 0,15), dibulatkan.
- Batch: 2–4 batch per gudang×SKU. Warna dibagi dengan kuota per gudang (55/25/15/5 %), SKU berumur
  simpan ≤ 90 hari (yoghurt, ESL) tak mungkin hijau, maks. satu batch hitam per gudang×SKU. Hitam = 65 %
  kedaluwarsa, 35 % rusak. Stok layak jual setiap gudang×SKU ≥ 10 hari permintaan, kecuali kasus
  Advisor yang ditanam: KJY punya batch merah Yoghurt Stroberi (sisa 18 hari, surplus ±120 karton),
  SBY hanya punya ±3 hari permintaan SKU itu.
- Suhu: chilled setpoint ±4,5 °C, frozen ±−21 °C, siklus harian + derau; beberapa lonjakan buka-pintu
  1–2 pembacaan (bukan penyimpangan). Tepat 2 penyimpangan (≥ 4 pembacaan berturut-turut): SDA chilled
  pada anchor−12 14.00 (11 pembacaan) dan MJK frozen mulai anchor−1 22.00 sampai anchor 00.40 (17 pembacaan
  > −18 °C). Status zona = ≥ 4 pembacaan berturut-turut di luar target dalam 24 jam terakhir, jadi sepanjang
  hari anchor (00.00–23.59 WIB) MJK frozen selalu "menyimpang" (00.00–00.40, masih di luar target) atau
  "sempat menyimpang" (kini normal); lima pembacaan terakhir (00.00–00.40) masih masuk jendela sampai 23.59.
  Pembacaan berlanjut sampai anchor 23.50; aplikasi wajib menyaring `ts <= now`.
- Cycle count mingguan (4×/gudang, 10 SKU bergiliran); selisih dikalibrasi ke target akurasi per gudang.
- Booking: satu booking per tanggal selalu di slot 1 (sistem mengambil slot kosong terkecil). Status
  lampau: selesai / tidak_datang (7 %) / tiba (20 % pada 3 hari terakhir, belum ditutup manajer);
  anchor & masa depan: terjadwal. Shipment booking `tidak_datang` tidak punya departed/arrived.
  `wa_text`, `photo_*_key` kosong (NULL).
- Penolakan hanya pada (gudang, tanggal lampau) yang 2/2, plat unik per tanggal dan bukan plat yang
  sudah terbooking hari itu; `created_at` jatuh setelah booking terakhir hari itu dan sebelum 07.00.
  `created_at` booking: 06.00–21.59, 1–5 hari sebelum tanggal bongkar dan selalu sebelum hari anchor.
- Receipt = satu per shipment yang tiba; rusak ±0,6 %, retur ±0,4 % dari qty diterima.
- Lot produksi: tanggal produksi = `received_date` (= expiry − umur simpan), jadi satu lot = SKU + pabrik +
  tanggal produksi dan selalu punya satu tanggal kedaluwarsa. Batch di gudang berbeda dengan SKU & tanggal
  kedaluwarsa sama otomatis satu lot (tersebar). Pabrik lot dipilih dari pabrik yang truknya memang tiba di
  gudang-gudang itu pada tanggal terima (bila ada), kalau tidak acak berbobot `FACTORY_WEIGHT`. `sj_code`
  = SJ truk dari pabrik lot yang tiba di gudang itu pada tanggal terima; kosong bila tidak ada (arsip
  sebelum jendela shipments). Kode lot `<pabrik>-<kode pendek SKU>-<NNN>` tanpa tanggal (tanggal seed
  digeser tiap hari, kode tetap); kode pendek = huruf ke-1, 3, 5 kode SKU (YOG-STR-200 → YGS), NNN = nomor
  urut lot per pabrik × SKU menurut tanggal produksi. Tanggal produksi dibaca dari expiry − umur simpan.
- Lot unggulan demo: batch yoghurt stroberi SDA yang paling cepat kedaluwarsa (B-0078, sumber saran mutasi
  SDA → SBY). Tidak ada gudang lain yang kebetulan punya tanggal kedaluwarsa sama, jadi dua batch kecil
  lot yang sama ditambahkan di KJY dan MJK dengan ID lanjutan (`B-0240`, `B-0241`, di luar urutan
  gudang → SKU). Jumlahnya ≤ separuh permintaan sampai kedaluwarsa (tak memicu saran mutasi baru) dan SBY
  (tujuan mutasi) sengaja tidak ikut. Batch lama (ID, qty, tanggal) tidak berubah.
- Defrost: `DEFROST_SCHEDULE` (frozen 4×25 menit, chilled 2×20 menit sehari). Satu-satunya bentrok dengan
  jam bongkar (08–11, 13–16) disengaja: KJY frozen 09.30 dan 14.00. Setiap hari pembacaan di jendela
  defrost (+ satu pembacaan pemulihan) dinaikkan sedikit, dibatasi ≤ −18,3 °C (frozen) / ≤ 7,6 °C
  (chilled); pembacaan yang sudah di luar target (lonjakan pintu, penyimpangan) tidak disentuh, sehingga
  hasil deteksi penyimpangan tetap sama. Komponen ini memakai RNG sendiri, angka lain tidak bergeser.
"""

from __future__ import annotations

import math
import uuid
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from pipeline import dataco
from pipeline.network import FACTORIES, SKUS, WAREHOUSES, distance_km

WIB = timezone(timedelta(hours=7))
HISTORY_DAYS = 30
HORIZON_DAYS = 14
SPEED_KMH = 40
HANDLING_HOURS = 1.5
SLOT_START = {1: time(8, 0), 2: time(13, 0)}
READING_STEP_MIN = 10

WH = list(WAREHOUSES)  # urutan tetap: KJY, SDA, MJK, SBY
FAC = list(FACTORIES)  # PDN, GRS
SKU_BY_CODE = {s.code: s for s in SKUS}

# jendela kuantil (bawah, atas) distribusi ratio per rute; lihat docstring untuk alasannya
ROUTE_RATIO_BAND = {
    "GRS-KJY": (0.70, 1.00),
    "PDN-SBY": (0.50, 0.95),
    "GRS-MJK": (0.12, 0.57),
    "PDN-MJK": (0.10, 0.55),
    "GRS-SDA": (0.08, 0.52),
    "PDN-SDA": (0.05, 0.50),
    "GRS-SBY": (0.03, 0.48),
    "PDN-KJY": (0.00, 0.45),
}
FALLBACK_RATIO_MEDIAN = 1.1
FALLBACK_RATIO_SIGMA = 0.25
FALLBACK_SEASONALITY = {0: 1.03, 1: 0.98, 2: 0.97, 3: 1.00, 4: 1.07, 5: 1.03, 6: 0.92}

WAREHOUSE_SCALE = {"KJY": 0.9, "SDA": 1.1, "MJK": 0.85, "SBY": 1.4}
CATEGORY_BASE = {"UHT": 30, "ESL": 14, "YOG": 12, "KEJ": 6, "MTG": 5, "ESK": 8, "FRZ": 10}
FACTORY_WEIGHT = {"KJY": 0.7, "SDA": 0.5, "MJK": 0.55, "SBY": 0.3}  # peluang dari PDN
PAST_OCCUPANCY_P = {  # peluang 0/1/2 booking per tanggal lampau
    "KJY": [0.05, 0.30, 0.65],
    "SDA": [0.10, 0.40, 0.50],
    "MJK": [0.20, 0.45, 0.35],
    "SBY": [0.08, 0.37, 0.55],
}
ANCHOR_OCCUPANCY = {"KJY": 2, "SDA": 1, "MJK": 0, "SBY": 1}
KJY_NEXT_WEEK = [2, 1, 1, 2, 2, 2, 2]  # anchor+1 … +7 → 86 % terisi (Advisor kuota)
ACCURACY_TARGET = {"KJY": 0.992, "SDA": 0.976, "MJK": 0.985, "SBY": 0.990}
FEFO_SHARE = {"kuning": 0.25, "merah": 0.15, "hitam": 0.05}  # sisanya hijau
MUTATION_SKU = "YOG-STR-200"
FLAGSHIP_WAREHOUSE = "SDA"  # batch lot unggulan (sumber saran mutasi)
FLAGSHIP_SPREAD = ("KJY", "MJK")  # gudang lain yang ikut menerima lot unggulan (bukan SBY = tujuan mutasi)

UNLOADING_WINDOWS = [(time(8, 0), time(11, 0)), (time(13, 0), time(16, 0))]
DEFROST_MINUTES = {"frozen": 25, "chilled": 20}
DEFROST_SCHEDULE = {  # (gudang, zona) -> jam mulai; KJY frozen 09.30 & 14.00 sengaja bentrok jam bongkar
    ("KJY", "chilled"): ["05:00", "17:00"],
    ("KJY", "frozen"): ["03:30", "09:30", "14:00", "21:00"],
    ("SDA", "chilled"): ["04:30", "16:30"],
    ("SDA", "frozen"): ["00:00", "06:00", "11:30", "18:00"],
    ("MJK", "chilled"): ["05:30", "17:30"],
    ("MJK", "frozen"): ["02:00", "07:00", "12:00", "19:00"],
    ("SBY", "chilled"): ["04:00", "16:30"],
    ("SBY", "frozen"): ["05:00", "11:30", "17:00", "23:00"],
}
DEFROST_RISE = {"chilled": 2.0, "frozen": 2.4}  # kenaikan puncak (°C) sebelum dibatasi
DEFROST_PEAK_CAP = {"chilled": 7.6, "frozen": -18.3}
DEFROST_SHAPE = [0.55, 1.0, 0.85]  # fraksi kenaikan per pembacaan 10 menit selama defrost
DEFROST_RECOVERY = 0.4  # pembacaan sesudah defrost selesai

FIRST_NAMES = [
    "Agus", "Bambang", "Budi", "Dedi", "Didik", "Dwi", "Eko", "Fajar", "Hadi", "Hendra", "Heru",
    "Imam", "Joko", "Khoirul", "Mamat", "Nur", "Rudi", "Slamet", "Sugeng", "Supri", "Teguh", "Wahyu",
    "Yanto", "Yusuf", "Arif", "Samsul", "Rizky", "Anang",
]
LAST_NAMES = [
    "Santoso", "Prasetyo", "Wibowo", "Hidayat", "Saputra", "Kurniawan", "Setiawan", "Susanto",
    "Purnomo", "Gunawan", "Hartono", "Wijaya", "Firmansyah", "Rahmadi", "Syahputra", "Mulyono",
]
PHONE_PREFIX = ["0812", "0813", "0821", "0822", "0852", "0857", "0878", "0896", "0838", "0819"]
PLATE_REGION = ["L", "L", "L", "W", "W", "N", "N", "S", "P", "AG"]
N_DRIVERS = 48


def _rng(seed: int, k: int) -> np.random.Generator:
    return np.random.default_rng([seed, k])


def _d(anchor: date, n: int) -> date:
    return anchor + timedelta(days=n)


def _ts(dt: datetime) -> str:
    return dt.astimezone(WIB).isoformat(timespec="seconds")


def _at(d: date, t: time) -> datetime:
    return datetime.combine(d, t, tzinfo=WIB)


def _office_time(rng: np.random.Generator, d: date) -> datetime:
    """Waktu acak 06.00–21.59 pada tanggal d (jam pendaftaran yang wajar)."""
    secs = int(rng.integers(6 * 3600, 22 * 3600))
    return _at(d, time(0)) + timedelta(seconds=secs)


def _uuid(rng: np.random.Generator) -> str:
    return str(uuid.UUID(bytes=rng.bytes(16), version=4))


# --- tabel statis -------------------------------------------------------------

def _static_tables() -> dict[str, pd.DataFrame]:
    warehouses = pd.DataFrame([vars(w) for w in WAREHOUSES.values()])
    factories = pd.DataFrame([vars(f) for f in FACTORIES.values()])
    nodes = FAC + WH
    dist = []
    for a in nodes:
        for b in nodes:
            if a == b:
                continue
            try:
                dist.append({"from_code": a, "to_code": b, "km": float(distance_km(a, b))})
            except KeyError:
                continue  # PDN–GRS tidak terdefinisi (tak ada rute antar-pabrik)
    routes = pd.DataFrame(
        [
            {
                "id": f"{f}-{w}",
                "factory_code": f,
                "warehouse_code": w,
                "distance_km": float(distance_km(f, w)),
                "target_hours": distance_km(f, w) / SPEED_KMH + HANDLING_HOURS,
            }
            for f in FAC
            for w in WH
        ]
    )
    skus = pd.DataFrame([vars(s) for s in SKUS])
    return {
        "warehouses": warehouses,
        "factories": factories,
        "distances": pd.DataFrame(dist),
        "routes": routes,
        "skus": skus,
    }


# --- profil DataCo -------------------------------------------------------------

def _profiles(dataco_path: Path | None, seed: int) -> tuple[np.ndarray, dict[int, float], bool]:
    if dataco_path is not None and Path(dataco_path).exists():
        df = dataco.load_dataco(Path(dataco_path))
        return dataco.delay_ratio_profile(df), dataco.weekday_seasonality(df), True
    rng = _rng(seed, 99)
    pool = rng.lognormal(math.log(FALLBACK_RATIO_MEDIAN), FALLBACK_RATIO_SIGMA, 20_000)
    return np.clip(pool, dataco.RATIO_MIN, dataco.RATIO_MAX), dict(FALLBACK_SEASONALITY), False


# --- permintaan ---------------------------------------------------------------

def _demand(anchor: date, seed: int, season: dict[int, float]) -> tuple[pd.DataFrame, dict]:
    rng = _rng(seed, 1)
    base = {
        (w, s.code): CATEGORY_BASE[s.code[:3]] * WAREHOUSE_SCALE[w] * rng.lognormal(0, 0.25)
        for w in WH
        for s in SKUS
    }
    rows = []
    for i in range(-HISTORY_DAYS + 1, 1):
        d = _d(anchor, i)
        for w in WH:
            for s in SKUS:
                qty = base[w, s.code] * season[d.weekday()] * rng.lognormal(0, 0.15)
                rows.append({"date": d.isoformat(), "warehouse_code": w, "sku_code": s.code,
                             "cartons": int(round(qty))})
    df = pd.DataFrame(rows)
    avg = df.groupby(["warehouse_code", "sku_code"]).cartons.mean().to_dict()
    return df, avg


# --- batch / FEFO --------------------------------------------------------------

def _batches(anchor: date, seed: int, avg: dict) -> pd.DataFrame:
    rng = _rng(seed, 2)
    rows = []
    for w in WH:
        items = []  # [sku, status, forced_left]
        for s in SKUS:
            k = 1 if (w, s.code) == ("SBY", MUTATION_SKU) else int(rng.integers(2, 5))
            items += [[s, None, None] for _ in range(k)]
        if w == "KJY":
            first = next(it for it in items if it[0].code == MUTATION_SKU)
            first[1], first[2] = "merah", 18
        if w == "SBY":
            only = next(it for it in items if it[0].code == MUTATION_SKU)
            only[1], only[2] = "kuning", 38
        n = len(items)
        quota = {c: int(round(p * n)) for c, p in FEFO_SHARE.items()}
        for it in items:
            if it[1]:
                quota[it[1]] -= 1
        free = [i for i, it in enumerate(items) if it[1] is None]
        # hitam: maks. satu per SKU, hanya SKU dengan ≥ 2 batch agar selalu ada stok layak jual
        multi = [i for i in free if sum(x[0].code == items[i][0].code for x in items) >= 2]
        order = rng.permutation(len(multi))
        used_sku: list[str] = []
        for j in order:
            i = multi[j]
            if quota["hitam"] == 0:
                break
            if items[i][0].code in used_sku:
                continue
            items[i][1] = "hitam"
            used_sku.append(items[i][0].code)
            quota["hitam"] -= 1
        pool = ["kuning"] * quota["kuning"] + ["merah"] * quota["merah"]
        pool = [pool[j] for j in rng.permutation(len(pool))]
        short = [i for i, it in enumerate(items) if it[1] is None and it[0].shelf_life_days <= 90]
        if len(short) > len(pool):
            raise ValueError(f"{w}: terlalu banyak batch umur pendek untuk kuota non-hijau")
        for i in short:
            items[i][1] = pool.pop()
        rest = [i for i, it in enumerate(items) if it[1] is None]
        rest = [rest[j] for j in rng.permutation(len(rest))]
        for i in rest:
            items[i][1] = pool.pop() if pool else "hijau"

        for s, status, forced_left in items:
            shelf = s.shelf_life_days
            demand = avg[w, s.code]
            damaged = False
            if forced_left is not None:
                left = forced_left
            elif status == "hijau":
                left = int(rng.integers(91, shelf))
            elif status == "kuning":
                left = int(rng.integers(31, min(90, shelf - 1) + 1))
            elif status == "merah":
                left = int(rng.integers(1, 31))
            else:  # hitam
                if rng.random() < 0.35:
                    damaged = True
                    left = int(rng.integers(1, shelf))
                else:
                    left = int(rng.integers(-12, 1))
            if status == "hitam":
                qty = int(rng.integers(5, 41)) if damaged else max(5, int(round(demand * rng.uniform(1, 4))))
            else:
                qty = max(5, int(round(demand * rng.uniform(4, 12))))
            expiry = _d(anchor, left)
            rows.append({
                "sku_code": s.code, "warehouse_code": w, "qty_cartons": qty,
                "expiry_date": expiry, "damaged": damaged,
                "received_date": expiry - timedelta(days=shelf), "_status": status,
            })
    df = pd.DataFrame(rows)

    # kasus Advisor mutasi + jaminan stok layak jual ≥ 10 hari di pasangan lain
    for (w, sku), g in df.groupby(["warehouse_code", "sku_code"], sort=True):
        demand = avg[w, sku]
        if (w, sku) == ("SBY", MUTATION_SKU):
            df.loc[g.index, "qty_cartons"] = max(5, int(round(demand * 3)))
            continue
        if (w, sku) == ("KJY", MUTATION_SKU):
            planted = g.index[(g._status == "merah") & ((g.expiry_date - anchor).map(lambda x: x.days) == 18)][0]
            df.loc[planted, "qty_cartons"] = int(math.ceil(demand * 18)) + 120
            g = df.loc[g.index]
        sellable = g[g._status != "hitam"]
        need = int(math.ceil(10 * demand)) - int(sellable.qty_cartons.sum())
        if need > 0:
            top = sellable.qty_cartons.idxmax()
            df.loc[top, "qty_cartons"] += need

    df["_w"] = df.warehouse_code.map(WH.index)
    df["_s"] = df.sku_code.map([s.code for s in SKUS].index)
    df = df.sort_values(["_w", "_s", "expiry_date", "qty_cartons"], kind="stable").reset_index(drop=True)
    df.insert(0, "id", [f"B-{i:04d}" for i in range(1, len(df) + 1)])
    df["expiry_date"] = df.expiry_date.map(date.isoformat)
    df["received_date"] = df.received_date.map(date.isoformat)
    return df[["id", "sku_code", "warehouse_code", "qty_cartons", "expiry_date", "damaged", "received_date"]]


# --- suhu ----------------------------------------------------------------------

def _temperatures(anchor: date, seed: int) -> pd.DataFrame:
    rng = _rng(seed, 3)
    start = _at(_d(anchor, -HISTORY_DAYS + 1), time(0, 0))
    n = HISTORY_DAYS * 24 * 60 // READING_STEP_MIN
    idx = np.arange(n)
    hours = (idx * READING_STEP_MIN / 60) % 24
    stamps = [_ts(start + timedelta(minutes=int(i) * READING_STEP_MIN)) for i in idx]
    per_day = 24 * 60 // READING_STEP_MIN

    def at(day_offset: int, hh: int, mm: int) -> int:
        return (day_offset + HISTORY_DAYS - 1) * per_day + (hh * 60 + mm) // READING_STEP_MIN

    excursions = {
        ("SDA", "chilled"): (at(-12, 14, 0), [8.4, 9.1, 9.8, 10.2, 10.4, 10.1, 9.7, 9.2, 8.8, 8.5, 8.2]),
        ("MJK", "frozen"): (at(-1, 22, 0), [
            -17.6, -16.9, -16.0, -15.2, -14.8, -14.5, -14.9, -15.5, -16.0,
            -16.4, -16.8, -17.0, -17.2, -17.4, -17.6, -17.7, -17.8,
        ]),
    }
    frames = []
    for w in WH:
        for zone in ("chilled", "frozen"):
            if zone == "chilled":
                setpoint = 4.5 + rng.uniform(-0.4, 0.4)
                vals = setpoint + 0.4 * np.sin(2 * np.pi * (hours - 9) / 24) + rng.normal(0, 0.25, n)
                vals = np.clip(vals, 2.6, 7.4)
                blip = lambda: rng.uniform(8.1, 8.9)  # noqa: E731
            else:
                setpoint = -21.0 + rng.uniform(-0.5, 0.5)
                vals = setpoint + 0.5 * np.sin(2 * np.pi * (hours - 9) / 24) + rng.normal(0, 0.3, n)
                vals = np.clip(vals, -23.5, -18.6)
                blip = lambda: rng.uniform(-17.9, -17.2)  # noqa: E731
            # lonjakan buka pintu 1–2 pembacaan, satu per blok 6 jam terpilih → tak pernah ≥ 4 berurutan
            block = 36
            blocks = rng.choice(n // block, size=8, replace=False)
            exc = excursions.get((w, zone))
            for b in sorted(int(x) for x in blocks):
                pos = b * block + int(rng.integers(2, block - 4))
                if exc and abs(pos - exc[0]) < per_day:
                    continue
                for j in range(int(rng.integers(1, 3))):
                    vals[pos + j] = blip()
            if exc:
                s0, seq = exc
                vals[s0:s0 + len(seq)] = seq
            frames.append(pd.DataFrame({
                "warehouse_code": w, "zone": zone, "ts": stamps, "celsius": np.round(vals, 1),
            }))
    return pd.concat(frames, ignore_index=True)


def _defrost_schedules() -> pd.DataFrame:
    rows = [
        {"warehouse_code": w, "zone": z, "start_time": hhmm, "minutes": DEFROST_MINUTES[z]}
        for w in WH
        for z in ("chilled", "frozen")
        for hhmm in DEFROST_SCHEDULE[w, z]
    ]
    return pd.DataFrame(rows)


def _defrost_bumps(temps: pd.DataFrame, schedule: pd.DataFrame, seed: int) -> pd.DataFrame:
    """Tonjolan kecil di setiap jendela defrost; tetap di dalam target, pembacaan di luar target tak disentuh."""
    rng = _rng(seed, 10)
    temps = temps.copy()
    per_day = 24 * 60 // READING_STEP_MIN
    for w in WH:
        for zone in ("chilled", "frozen"):
            mask = (temps.warehouse_code == w) & (temps.zone == zone)
            idx = temps.index[mask]
            vals = temps.loc[idx, "celsius"].to_numpy(dtype=float).copy()
            lim = 8.0 if zone == "chilled" else -18.0
            cap = DEFROST_PEAK_CAP[zone]
            sched = schedule[(schedule.warehouse_code == w) & (schedule.zone == zone)]
            for r in sched.itertuples():
                h, m = map(int, r.start_time.split(":"))
                first = (h * 60 + m) // READING_STEP_MIN
                n_in = -(-r.minutes // READING_STEP_MIN)
                shape = DEFROST_SHAPE[:n_in] + [DEFROST_RECOVERY]
                for day in range(len(vals) // per_day):
                    rise = DEFROST_RISE[zone] * rng.uniform(0.85, 1.1)
                    for k, frac in enumerate(shape):
                        i = day * per_day + first + k
                        if i >= len(vals) or vals[i] > lim or (zone == "chilled" and vals[i] < 2.0):
                            continue  # di luar target: lonjakan pintu / penyimpangan tetap apa adanya
                        vals[i] = min(cap, max(vals[i], vals[i] + rise * frac))
            temps.loc[idx, "celsius"] = np.round(vals, 1)
    return temps


# --- lot produksi & surat jalan -------------------------------------------------

def _sku_short(code: str) -> str:
    return code[0] + code[2] + code[4]


def _lots(anchor: date, seed: int, batches: pd.DataFrame, shipments: pd.DataFrame, avg: dict) -> pd.DataFrame:
    rng = _rng(seed, 11)
    b = batches.copy()

    # lot unggulan: tambah batch kecil di gudang lain dengan lot (SKU + tanggal produksi) yang sama
    g = b[(b.warehouse_code == FLAGSHIP_WAREHOUSE) & (b.sku_code == MUTATION_SKU) & ~b.damaged
          & (b.expiry_date > anchor.isoformat())].sort_values(["expiry_date", "id"])
    if len(g):
        f = g.iloc[0]
        left = (date.fromisoformat(f.expiry_date) - anchor).days
        n = len(b)
        extra = []
        for k, w in enumerate(FLAGSHIP_SPREAD):
            qty = max(4, int(avg[w, MUTATION_SKU] * left * 0.5))
            extra.append({"id": f"B-{n + k + 1:04d}", "sku_code": MUTATION_SKU, "warehouse_code": w,
                          "qty_cartons": qty, "expiry_date": f.expiry_date, "damaged": False,
                          "received_date": f.received_date})
        b = pd.concat([b, pd.DataFrame(extra)], ignore_index=True)

    arrived = shipments[shipments.arrived_at.notna()]
    trucks: dict[tuple[str, str, str], list[str]] = {}  # (gudang, pabrik, tanggal tiba) -> [SJ]
    for s in arrived.itertuples():
        trucks.setdefault((s.warehouse_code, s.factory_code, s.arrived_at[:10]), []).append(s.sj_code)

    factory, sj = {}, {}
    groups = b.groupby(["sku_code", "received_date"], sort=True)
    for (sku, received), grp in groups:
        whs = sorted(set(grp.warehouse_code), key=WH.index)
        hits = {f: sum((w, f, received) in trucks for w in whs) for f in FAC}
        best = max(hits.values())
        if best > 0:
            cands = [f for f in FAC if hits[f] == best]
            fac = cands[int(rng.integers(len(cands)))]
        else:
            p_pdn = float(np.mean([FACTORY_WEIGHT[w] for w in whs]))
            fac = "PDN" if rng.random() < p_pdn else "GRS"
        for i, row in grp.iterrows():
            factory[i] = fac
            opts = trucks.get((row.warehouse_code, fac, received), [])
            sj[i] = opts[int(rng.integers(len(opts)))] if opts else None
    b["factory_code"] = b.index.map(factory)
    # kode lot tanpa tanggal (tanggal seed digeser tiap hari, kode tidak): nomor urut per pabrik × SKU,
    # urut tanggal produksi lalu ID batch pertama lot → deterministik
    lots = (b.assign(fac=b.factory_code)
            .groupby(["fac", "sku_code", "received_date"], sort=False).id.min().reset_index()
            .sort_values(["fac", "sku_code", "received_date", "id"]))
    lots["n"] = lots.groupby(["fac", "sku_code"]).cumcount() + 1
    code = {(r.fac, r.sku_code, r.received_date): f"{r.fac}-{_sku_short(r.sku_code)}-{r.n:03d}" for r in lots.itertuples()}
    b["lot_code"] = [code[f, s, r] for f, s, r in zip(b.factory_code, b.sku_code, b.received_date)]
    b["sj_code"] = b.index.map(sj)
    return b


# --- cycle count ---------------------------------------------------------------

def _cycle_counts(anchor: date, seed: int, avg: dict) -> pd.DataFrame:
    rng = _rng(seed, 4)
    rows = []
    codes = [s.code for s in SKUS]
    for wi, w in enumerate(WH):
        target = ACCURACY_TARGET[w] + rng.uniform(-0.001, 0.001)
        wrows = []
        for k, off in enumerate((-27, -20, -13, -6)):
            d = _d(anchor, off + wi)
            for code in codes[(k % 2) * 10:(k % 2) * 10 + 10]:
                sys_qty = max(10, int(round(avg[w, code] * rng.uniform(8, 20))))
                wrows.append({"warehouse_code": w, "sku_code": code, "count_date": d.isoformat(),
                              "system_qty": sys_qty})
        total_sys = sum(r["system_qty"] for r in wrows)
        total_diff = int(round((1 - target) * total_sys))
        nz = rng.random(len(wrows)) < 0.45
        nz[int(rng.integers(len(wrows)))] = True
        weights = np.where(nz, rng.dirichlet(np.ones(len(wrows))), 0)
        diffs = rng.multinomial(total_diff, weights / weights.sum())
        for r, dlt in zip(wrows, diffs):
            dlt = int(min(dlt, r["system_qty"]))
            sign = -1 if rng.random() < 0.75 else 1
            r["physical_qty"] = r["system_qty"] + sign * dlt
        rows += wrows
    return pd.DataFrame(rows)


# --- sopir ---------------------------------------------------------------------

def _drivers(seed: int) -> list[dict]:
    rng = _rng(seed, 5)
    out, names, phones, plates = [], [], [], []
    while len(out) < N_DRIVERS:
        name = f"{FIRST_NAMES[rng.integers(len(FIRST_NAMES))]} {LAST_NAMES[rng.integers(len(LAST_NAMES))]}"
        phone = PHONE_PREFIX[rng.integers(len(PHONE_PREFIX))] + "".join(str(x) for x in rng.integers(0, 10, 8))
        letters = "".join(chr(65 + int(x)) for x in rng.integers(0, 26, int(rng.integers(2, 4))))
        plate = f"{PLATE_REGION[rng.integers(len(PLATE_REGION))]} {int(rng.integers(1000, 10000))} {letters}"
        if name in names or phone in phones or plate in plates:
            continue
        names.append(name)
        phones.append(phone)
        plates.append(plate)
        out.append({"driver_name": name, "phone": phone, "plate": plate})
    return out


# --- booking, shipment, penolakan, receipt -------------------------------------

def _occupancy(anchor: date, seed: int) -> dict[tuple[str, date], int]:
    rng = _rng(seed, 6)
    occ = {}
    for w in WH:
        for i in range(-HISTORY_DAYS + 1, 0):
            occ[w, _d(anchor, i)] = int(rng.choice(3, p=PAST_OCCUPANCY_P[w]))
        occ[w, anchor] = ANCHOR_OCCUPANCY[w]
        for i in range(1, 8):
            if w == "KJY":
                v = KJY_NEXT_WEEK[i - 1]
            else:
                v = int(rng.choice(3, p=[0.35, 0.45, 0.20]))
            occ[w, _d(anchor, i)] = v
        if w != "KJY":  # jaga < 80 % agar hanya KJY yang memicu Advisor kuota
            week = [_d(anchor, i) for i in range(1, 8)]
            while sum(occ[w, d] for d in week) > 9:
                d = max(week, key=lambda x: (occ[w, x], x))
                occ[w, d] -= 1
        for i in range(8, HORIZON_DAYS + 1):
            occ[w, _d(anchor, i)] = int(rng.choice(3, p=[0.45, 0.40, 0.15]))
    occ["MJK", _d(anchor, 1)] = 1  # kode demo MJK anchor+1 harus tetap bisa diterima
    return occ


def _bookings_shipments(anchor: date, seed: int, ratios: np.ndarray, routes: pd.DataFrame):
    rng = _rng(seed, 7)
    drivers = _drivers(seed)
    occ = _occupancy(anchor, seed)
    target = {(r.factory_code, r.warehouse_code): r.target_hours for r in routes.itertuples()}
    first, last = _d(anchor, -HISTORY_DAYS + 1), _d(anchor, HORIZON_DAYS)
    created_cap = _at(_d(anchor, -1), time(21, 59, 59))
    pool = np.sort(ratios)
    band = {r: (int(lo * len(pool)), max(int(lo * len(pool)) + 1, int(hi * len(pool))))
            for r, (lo, hi) in ROUTE_RATIO_BAND.items()}

    bookings, shipments = [], []
    booked_plates: dict[date, list[str]] = {}
    for i in range(-HISTORY_DAYS + 1, HORIZON_DAYS + 1):
        d = _d(anchor, i)
        day_drivers = [drivers[j] for j in rng.permutation(len(drivers))]
        for w in WH:
            for slot in range(1, occ[w, d] + 1):
                drv = day_drivers.pop()
                booked_plates.setdefault(d, []).append(drv["plate"])
                fac = "PDN" if rng.random() < FACTORY_WEIGHT[w] else "GRS"
                planned = d
                if rng.random() < 0.1:
                    cand = d + timedelta(days=int(rng.choice([-1, 1])))
                    # rencana lampau tetap lampau, rencana hari ini/masa depan tetap ≥ anchor
                    if first <= cand <= last and (cand < anchor) == (d < anchor):
                        planned = cand
                if i < 0:
                    if rng.random() < 0.07:
                        status = "tidak_datang"
                    elif i >= -3 and rng.random() < 0.2:
                        status = "tiba"
                    else:
                        status = "selesai"
                else:
                    status = "terjadwal"
                dep = arr = None
                th = target[fac, w]
                if status in ("tiba", "selesai"):
                    lo, hi = band[f"{fac}-{w}"]
                    ratio = float(pool[int(rng.integers(lo, hi))])
                    dep_dt = _at(d, SLOT_START[slot]) - timedelta(hours=th + rng.uniform(0, 0.75))
                    dep_dt = dep_dt.replace(second=0, microsecond=0)
                    arr_dt = dep_dt + timedelta(minutes=round(th * ratio * 60))
                    dep, arr = _ts(dep_dt), _ts(arr_dt)
                created = _office_time(rng, d - timedelta(days=int(rng.integers(1, 6))))
                if created > created_cap:
                    created = _office_time(rng, anchor - timedelta(days=int(rng.integers(1, 5))))
                key = len(shipments)
                shipments.append({"_key": key, "factory_code": fac, "warehouse_code": w,
                                  "planned_date": planned, "departed_at": dep, "arrived_at": arr,
                                  "target_hours": th, "demo": False})
                bookings.append({
                    "id": _uuid(rng), "scope": "shared", "warehouse_code": w, "date": d, "slot": slot,
                    "_key": key, "driver_name": drv["driver_name"], "phone": drv["phone"],
                    "plate": drv["plate"], "photo_truck_key": None, "photo_doc_key": None,
                    "gate_pass": f"GP-{w}-{d:%d%m%y}-{slot}", "status": status,
                    "wa_status": "gagal" if rng.random() < 0.08 else "terkirim", "wa_text": None,
                    "created_at": _ts(created),
                })

    # SJ masa depan cadangan (≥ 3 per gudang per tanggal) + 3 kode demo
    demo_targets = [("KJY", anchor), ("SDA", anchor), ("MJK", _d(anchor, 1))]
    for i in range(0, HORIZON_DAYS + 1):
        d = _d(anchor, i)
        for w in WH:
            extra = int(rng.integers(3, 6)) + sum(1 for t in demo_targets if t == (w, d))
            for e in range(extra):
                fac = "PDN" if rng.random() < FACTORY_WEIGHT[w] else "GRS"
                shipments.append({"_key": len(shipments), "factory_code": fac, "warehouse_code": w,
                                  "planned_date": d, "departed_at": None, "arrived_at": None,
                                  "target_hours": target[fac, w], "demo": e == 0 and (w, d) in demo_targets})

    # nomor SJ berurutan per pabrik menurut tanggal rencana, dengan celah acak
    ship = pd.DataFrame(shipments)
    ship["_w"] = ship.warehouse_code.map(WH.index)
    ship = ship.sort_values(["planned_date", "_w", "_key"], kind="stable").reset_index(drop=True)
    counters = {"PDN": 24000 + int(rng.integers(0, 500)), "GRS": 51000 + int(rng.integers(0, 500))}
    codes = []
    for f in ship.factory_code:
        counters[f] += int(rng.integers(1, 4))
        codes.append(f"SJ-{f}-{counters[f]:05d}")
    ship["sj_code"] = codes
    ship["route_id"] = ship.factory_code + "-" + ship.warehouse_code
    key_to_sj = dict(zip(ship._key, ship.sj_code))
    ship["planned_date"] = ship.planned_date.map(date.isoformat)
    ship = ship[["sj_code", "factory_code", "warehouse_code", "route_id", "planned_date",
                 "departed_at", "arrived_at", "target_hours", "demo"]]

    bk = pd.DataFrame(bookings)
    bk.insert(5, "sj_code", bk._key.map(key_to_sj))
    bk["date"] = bk.date.map(date.isoformat)
    bk = bk.drop(columns="_key")

    last_created = {}
    for x in bookings:
        k = (x["warehouse_code"], x["date"])
        last_created[k] = max(last_created.get(k, ""), x["created_at"])
    rejections = _rejections(anchor, seed, occ, drivers, booked_plates, last_created)
    return bk, ship, rejections


def _rejections(anchor, seed, occ, drivers, booked_plates, last_created) -> pd.DataFrame:
    """Penolakan terjadi setelah kedua slot terisi dan sebelum 07.00 pada hari bongkar."""
    rng = _rng(seed, 8)
    full = [(w, d) for (w, d), v in sorted(occ.items(), key=lambda x: (x[0][1], WH.index(x[0][0])))
            if v == 2 and d < anchor]
    weight = np.array([2.0 if w == "KJY" else 1.0 for w, _ in full])
    count = int(rng.integers(28, 37))
    per_slot: dict[tuple[str, date], int] = {}
    rejected: dict[date, list[str]] = {}
    rows = []
    while len(rows) < count:
        w, d = full[int(rng.choice(len(full), p=weight / weight.sum()))]
        if per_slot.get((w, d), 0) >= 3:
            continue
        taken = booked_plates.get(d, []) + rejected.get(d, [])
        cands = [x for x in drivers if x["plate"] not in taken]
        drv = cands[int(rng.integers(len(cands)))]
        per_slot[w, d] = per_slot.get((w, d), 0) + 1
        rejected.setdefault(d, []).append(drv["plate"])
        lo = datetime.fromisoformat(last_created[w, d]) + timedelta(minutes=5)
        hi = _at(d, time(6, 59))
        created = lo + timedelta(seconds=int(rng.integers(0, int((hi - lo).total_seconds()))))
        rows.append({"id": _uuid(rng), "scope": "shared", "warehouse_code": w, "date": d,
                     "plate": drv["plate"], "driver_name": drv["driver_name"], "reason": "kuota_penuh",
                     "created_at": _ts(created)})
    df = pd.DataFrame(rows)
    df["_w"] = df.warehouse_code.map(WH.index)
    df = df.sort_values(["date", "_w", "created_at"], kind="stable").reset_index(drop=True)
    df["date"] = df.date.map(date.isoformat)
    return df.drop(columns="_w")


def _receipts(seed: int, shipments: pd.DataFrame) -> pd.DataFrame:
    rng = _rng(seed, 9)
    arrived = shipments[shipments.arrived_at.notna()]
    rows = []
    for s in arrived.itertuples():
        qty = int(rng.integers(250, 520))
        rows.append({
            "sj_code": s.sj_code, "warehouse_code": s.warehouse_code,
            "receipt_date": s.arrived_at[:10], "qty_received": qty,
            "qty_damaged": int(rng.binomial(qty, 0.006)), "qty_returned": int(rng.binomial(qty, 0.004)),
        })
    return pd.DataFrame(rows)


# --- entry point ---------------------------------------------------------------

def build(anchor: date, seed: int = 42, dataco_path: Path | None = None) -> dict[str, pd.DataFrame]:
    """Bangun semua tabel seed. Sama `anchor` + `seed` (+ sumber DataCo) → keluaran identik."""
    ratios, season, dataco_used = _profiles(dataco_path, seed)
    tables = _static_tables()
    demand, avg = _demand(anchor, seed, season)
    batches = _batches(anchor, seed, avg)
    tables["demand_daily"] = demand
    tables["defrost_schedules"] = _defrost_schedules()
    tables["temperature_readings"] = _defrost_bumps(_temperatures(anchor, seed), tables["defrost_schedules"], seed)
    tables["cycle_counts"] = _cycle_counts(anchor, seed, avg)
    bookings, shipments, rejections = _bookings_shipments(anchor, seed, ratios, tables["routes"])
    tables["batches"] = _lots(anchor, seed, batches, shipments, avg)
    tables["receipts"] = _receipts(seed, shipments)
    tables["shipments"] = shipments
    tables["bookings"] = bookings
    tables["rejections"] = rejections
    tables["meta"] = pd.DataFrame([{
        "anchor_date": anchor.isoformat(),
        "seed": seed,
        "dataco_used": dataco_used,
        "period_start": _d(anchor, -HISTORY_DAYS + 1).isoformat(),
        "horizon_end": _d(anchor, HORIZON_DAYS).isoformat(),
        "timezone": "Asia/Jakarta",
    }])
    return tables
