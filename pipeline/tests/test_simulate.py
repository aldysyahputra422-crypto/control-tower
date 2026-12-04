import math
import re
from datetime import date, time, timedelta
from pathlib import Path

import pandas as pd
import pytest

from conftest import ANCHOR, excursion_runs, fefo_share, fefo_status, recent_excursions
from pipeline.network import SKUS, WAREHOUSES
from pipeline.simulate import build

RAW = Path(__file__).parents[1] / "data/raw/DataCoSupplyChainDataset.csv"
TABLES = [
    "warehouses", "factories", "distances", "routes", "skus", "batches", "demand_daily",
    "temperature_readings", "cycle_counts", "receipts", "shipments", "bookings", "rejections", "meta",
    "defrost_schedules",
]
D = lambda n: (ANCHOR + timedelta(days=n)).isoformat()  # noqa: E731


# --- dari brief ---------------------------------------------------------------

def test_deterministic():
    a = build(date(2026, 11, 27), seed=42, dataco_path=None)
    b = build(date(2026, 11, 27), seed=42, dataco_path=None)
    assert a["batches"].equals(b["batches"])
    for name in TABLES:
        assert a[name].equals(b[name]), name


def test_fefo_distribution(tables):
    share = fefo_share(tables["batches"], anchor=date(2026, 11, 27))
    assert abs(share["hijau"] - .55) <= .05 and abs(share["hitam"] - .05) <= .05
    assert abs(share["kuning"] - .25) <= .05 and abs(share["merah"] - .15) <= .05


def test_demo_scenario(tables):
    occ = tables["bookings"].query("date == '2026-11-27'").groupby("warehouse_code").size()
    assert occ.get("KJY") == 2 and occ.get("SDA") == 1 and occ.get("MJK", 0) == 0 and occ.get("SBY") == 1
    demo = tables["shipments"].query("demo")
    assert len(demo) == 3 and demo.sj_code.is_unique


def test_slots_never_exceed_two(tables):
    assert tables["bookings"].groupby(["warehouse_code", "date"]).size().max() <= 2


def test_one_recent_frozen_excursion(tables):
    assert recent_excursions(tables["temperature_readings"], anchor=date(2026, 11, 27)) == [("MJK", "frozen")]


# --- tambahan implementer -----------------------------------------------------

def test_all_tables_present_and_seed_differs(tables):
    assert set(TABLES) <= set(tables)
    other = build(ANCHOR, seed=7, dataco_path=None)
    assert not other["batches"].equals(tables["batches"])


def test_meta(tables):
    m = tables["meta"].iloc[0]
    assert m.anchor_date == "2026-11-27" and m.seed == 42 and not m.dataco_used


def test_fefo_every_colour_per_warehouse(tables):
    b = tables["batches"]
    assert b.id.is_unique and b.id.str.fullmatch(r"B-\d{4}").all()
    assert b.id.iloc[0] == "B-0001"
    for wh, g in b.groupby("warehouse_code"):
        share = fefo_share(g, ANCHOR)
        assert all(v > 0 for v in share.values()), (wh, share)
    skus = {s.code: s for s in SKUS}
    for r in b.itertuples():
        assert r.received_date <= ANCHOR.isoformat()
        exp = date.fromisoformat(r.expiry_date)
        assert (exp - date.fromisoformat(r.received_date)).days == skus[r.sku_code].shelf_life_days
        assert r.qty_cartons > 0


def avg_demand(tables) -> dict[tuple[str, str], float]:
    d = tables["demand_daily"]
    return d.groupby(["warehouse_code", "sku_code"]).cartons.mean().to_dict()


def test_demand_covers_period_with_seasonality(tables):
    d = tables["demand_daily"]
    assert d.date.min() == D(-29) and d.date.max() == D(0)
    assert len(d) == 30 * 4 * len(SKUS)
    assert (d.cartons >= 0).all()


def test_advisor_mutation_case(tables):
    """KJY punya batch kuning/merah yoghurt yang tak habis sebelum kedaluwarsa; SBY < 7 hari permintaan."""
    b, avg = tables["batches"], avg_demand(tables)
    found = []
    for r in b[b.sku_code.str.startswith("YOG") & (b.warehouse_code == "KJY")].itertuples():
        status = fefo_status(r.expiry_date, ANCHOR, r.damaged)
        left = (date.fromisoformat(r.expiry_date) - ANCHOR).days
        if status in ("kuning", "merah") and r.qty_cartons - avg["KJY", r.sku_code] * left > 0:
            sby_stock = b[(b.warehouse_code == "SBY") & (b.sku_code == r.sku_code)].qty_cartons.sum()
            if sby_stock < 7 * avg["SBY", r.sku_code]:
                found.append(r.id)
    assert found


def test_no_other_stock_shortages(tables):
    """Hanya SBY×yoghurt yang ditanam kekurangan; pasangan lain punya stok layak jual >= 7 hari."""
    b, avg = tables["batches"], avg_demand(tables)
    sellable = b[[fefo_status(e, ANCHOR, d) != "hitam" for e, d in zip(b.expiry_date, b.damaged)]]
    stock = sellable.groupby(["warehouse_code", "sku_code"]).qty_cartons.sum()
    short = sorted(k for k, v in avg.items() if stock.get(k, 0) < 7 * v)
    assert len(short) == 1 and short[0][0] == "SBY" and short[0][1].startswith("YOG")


def test_temperature_grid_and_exactly_two_excursions(tables):
    t = tables["temperature_readings"]
    assert len(t) == 8 * 30 * 144
    assert t.ts.str.endswith("+07:00").all()
    assert t.ts.min() == f"{D(-29)}T00:00:00+07:00" and t.ts.max() == f"{D(0)}T23:50:00+07:00"
    runs = excursion_runs(t)
    assert len(runs) == 2
    mjk = [r for r in runs if r[:2] == ("MJK", "frozen")]
    assert len(mjk) == 1 and mjk[0][4] >= 5
    # mulai anchor−1 22.00, berakhir anchor 00.40: tampil menyimpang/sempat menyimpang di SEMUA jam hari anchor
    assert mjk[0][2] == pd.Timestamp(f"{D(-1)}T22:00:00+07:00") and mjk[0][4] == 17
    for hhmm in (time(0, 0), time(0, 30), time(4, 0), time(12, 0), time(23, 30), time(23, 59)):
        assert recent_excursions(t, ANCHOR, now=hhmm) == [("MJK", "frozen")]


def test_cycle_count_accuracy(tables):
    c = tables["cycle_counts"]
    assert c.count_date.min() >= D(-29) and c.count_date.max() <= D(0)
    acc = {}
    for wh, g in c.groupby("warehouse_code"):
        acc[wh] = 1 - (g.system_qty - g.physical_qty).abs().sum() / g.system_qty.sum()
    assert set(acc) == set(WAREHOUSES)
    assert all(0.970 <= v <= 0.996 for v in acc.values()), acc
    assert acc["SDA"] < 0.98 and all(v >= 0.98 for k, v in acc.items() if k != "SDA")


def test_rejections(tables):
    r, bk = tables["rejections"], tables["bookings"]
    assert 25 <= len(r) <= 40
    assert not r.duplicated(["plate", "date"]).any()
    assert (r.reason == "kuota_penuh").all() and (r.scope == "shared").all()
    assert r.date.min() >= D(-29) and r.date.max() < D(0)
    occ = bk.groupby(["warehouse_code", "date"]).size()
    for x in r.itertuples():
        assert occ.get((x.warehouse_code, x.date), 0) == 2  # hanya ditolak saat penuh
        same_day = bk[(bk.date == x.date)]
        assert x.plate not in set(same_day.plate)
    assert r.created_at.str.endswith("+07:00").all()
    # ditolak setelah kedua slot terisi, dan sebelum hari bongkar dimulai
    last = bk.groupby(["warehouse_code", "date"]).created_at.max()
    for x in r.itertuples():
        assert last[x.warehouse_code, x.date] < x.created_at < x.date + "T07:00:00+07:00"


def test_booking_created_at_office_hours(tables):
    hours = pd.to_datetime(tables["bookings"].created_at).map(lambda t: t.hour)
    assert hours.between(6, 21).all()


def test_shipments(tables):
    s = tables["shipments"]
    assert s.sj_code.is_unique
    assert s.sj_code.str.fullmatch(r"SJ-(PDN|GRS)-\d{5}").all()
    assert (s.sj_code.str[3:6] == s.factory_code).all()
    hist = s[s.arrived_at.notna()]
    assert len(hist) > 100 and hist.planned_date.max() < D(0)
    assert set(zip(hist.factory_code, hist.warehouse_code)) == {(f, w) for f in ("PDN", "GRS") for w in WAREHOUSES}
    dep, arr = pd.to_datetime(hist.departed_at), pd.to_datetime(hist.arrived_at)
    assert (arr > dep).all()
    hours = (arr - dep).dt.total_seconds() / 3600
    ratio = hours / hist.target_hours
    assert ratio.min() >= 0.6 - 0.02 and ratio.max() <= 2.5 + 0.02
    fut = s[s.planned_date >= D(0)]
    assert fut.departed_at.isna().all() and fut.arrived_at.isna().all()
    assert s.planned_date.max() <= D(14)
    for r in tables["routes"].itertuples():
        assert math.isclose(r.target_hours, r.distance_km / 40 + 1.5)


def test_bookings_reference_shipments(tables):
    bk, s = tables["bookings"], tables["shipments"].set_index("sj_code")
    assert bk.sj_code.is_unique and bk.id.is_unique
    assert not bk.duplicated(["warehouse_code", "date", "slot"]).any()
    assert set(bk.slot) <= {1, 2} and (bk.scope == "shared").all()
    for b in bk.itertuples():
        sh = s.loc[b.sj_code]
        assert sh.warehouse_code == b.warehouse_code and not sh.demo
        assert abs((date.fromisoformat(sh.planned_date) - date.fromisoformat(b.date)).days) <= 1
        dt = date.fromisoformat(b.date)
        assert b.gate_pass == f"GP-{b.warehouse_code}-{dt:%d%m%y}-{b.slot}"
        if b.status in ("tiba", "selesai"):
            assert pd.notna(sh.arrived_at)
        else:
            assert pd.isna(sh.arrived_at)
    # single booking per tanggal selalu di slot 1 (sistem ambil slot kosong terkecil)
    assert (bk.groupby(["warehouse_code", "date"]).slot.min() == 1).all()


def test_booking_statuses_and_horizon(tables):
    bk = tables["bookings"]
    assert bk.date.min() >= D(-29) and bk.date.max() == D(14)
    past, now_fut = bk[bk.date < D(0)], bk[bk.date >= D(0)]
    assert set(past.status) == {"tiba", "selesai", "tidak_datang"}
    assert (now_fut.status == "terjadwal").all()
    assert set(bk.wa_status) <= {"terkirim", "gagal", "pratinjau"} and (bk.wa_status == "gagal").any()
    assert (bk.created_at < f"{D(0)}T00:00:00+07:00").all()
    assert (bk.created_at < bk.date + "T08:00:00+07:00").all()
    # satu truk tidak di dua gudang pada hari yang sama
    assert not bk.duplicated(["date", "plate"]).any()
    assert bk.query(f"date == '{D(1)}' and warehouse_code == 'KJY'").shape[0] == 2


def test_driver_identity_formats(tables):
    bk = tables["bookings"]
    assert bk.phone.str.fullmatch(r"08\d{9,11}").all()
    assert bk.plate.str.fullmatch(r"(L|W|N|S|P|AG) \d{1,4} [A-Z]{1,3}").all()
    assert bk.driver_name.str.fullmatch(r"[A-Z][a-z]+( [A-Z][a-z]+)+").all()


def test_kjy_quota_near_full_next_week(tables):
    bk = tables["bookings"]
    occ = bk.groupby(["warehouse_code", "date"]).size()
    week = [D(i) for i in range(1, 8)]
    used = {w: sum(occ.get((w, d), 0) for d in week) / 14 for w in WAREHOUSES}
    assert used["KJY"] >= 0.8 and all(v < 0.8 for k, v in used.items() if k != "KJY"), used
    # KJY masih punya hari longgar untuk disebut Advisor dan alternatif "utama"
    assert any(occ.get(("KJY", d), 0) < 2 for d in (D(2), D(3)))


def test_demo_codes_and_spare_future_codes(tables):
    s, bk = tables["shipments"], tables["bookings"]
    used = set(bk.sj_code)
    demo = s[s.demo]
    assert not (set(demo.sj_code) & used)
    assert sorted(zip(demo.warehouse_code, demo.planned_date)) == sorted(
        [("KJY", D(0)), ("SDA", D(0)), ("MJK", D(1))]
    )
    free = s[~s.sj_code.isin(used) & ~s.demo]
    per = free.groupby(["warehouse_code", "planned_date"]).size()
    for w in WAREHOUSES:
        for i in range(0, 15):
            assert per.get((w, D(i)), 0) >= 3, (w, D(i))
    # MJK anchor+1 masih punya slot untuk kode demo
    assert bk.query(f"date == '{D(1)}' and warehouse_code == 'MJK'").shape[0] < 2


def test_receipts_match_arrivals(tables):
    rc, s = tables["receipts"], tables["shipments"]
    arrived = s[s.arrived_at.notna()]
    assert set(rc.sj_code) == set(arrived.sj_code)
    rate = (rc.qty_damaged + rc.qty_returned).sum() / rc.qty_received.sum()
    assert 0.002 < rate < 0.03
    assert (rc.qty_damaged + rc.qty_returned <= rc.qty_received).all()


def test_static_tables(tables):
    assert list(tables["warehouses"].code) == list(WAREHOUSES)
    assert len(tables["routes"]) == 8 and tables["routes"].id.is_unique
    assert len(tables["skus"]) == 20
    d = tables["distances"]
    assert len(d) == 28  # 14 pasangan terdefinisi × 2 arah
    assert (d.km > 0).all()


def test_export_and_schema(tmp_path, tables):
    from pipeline.export import SCHEMA, export

    export(tables, tmp_path)
    for name in TABLES:
        df = pd.read_csv(tmp_path / f"{name}.csv")
        assert list(df.columns) == [c for c, _t, _m in SCHEMA[name]], name
        assert len(df) == len(tables[name])
    text = (tmp_path / "SCHEMA.md").read_text()
    assert all(f"`{name}.csv`" in text for name in TABLES)
    assert "true" in (tmp_path / "shipments.csv").read_text()
    total = sum(p.stat().st_size for p in tmp_path.iterdir())
    assert total < 15 * 1024 * 1024


def test_cli(tmp_path):
    from pipeline.cli import main

    main(["build", "--anchor", "2026-11-27", "--out", str(tmp_path), "--no-dataco"])
    meta = pd.read_csv(tmp_path / "meta.csv")
    assert meta.anchor_date[0] == "2026-11-27" and not meta.dataco_used[0]


@pytest.mark.skipif(not RAW.exists(), reason="DataCo belum diunduh")
def test_real_dataco_build():
    t = build(ANCHOR, seed=42, dataco_path=RAW)
    assert bool(t["meta"].dataco_used.iloc[0])
    assert recent_excursions(t["temperature_readings"], ANCHOR) == [("MJK", "frozen")]


def route_mean_ratio(shipments: pd.DataFrame) -> pd.Series:
    h = shipments[shipments.arrived_at.notna()]
    hours = (pd.to_datetime(h.arrived_at) - pd.to_datetime(h.departed_at)).dt.total_seconds() / 3600
    return (hours / h.target_hours).groupby(h.route_id).mean().sort_values(ascending=False)


def assert_route_signal(shipments: pd.DataFrame) -> None:
    m = route_mean_ratio(shipments)
    assert len(m) == 8
    assert 2 <= (m > 1.2).sum() <= 3, m.round(3).to_dict()
    assert m.index[0] == "GRS-KJY", m.round(3).to_dict()
    assert m.iloc[0] - m.iloc[4] >= 0.3, m.round(3).to_dict()  # beda jelas yang terlambat vs biasa


def test_route_reliability_bands_fallback(tables):
    assert_route_signal(tables["shipments"])


@pytest.mark.skipif(not RAW.exists(), reason="DataCo belum diunduh")
def test_route_reliability_bands_real_dataco():
    assert_route_signal(build(ANCHOR, seed=42, dataco_path=RAW)["shipments"])


# --- putaran masukan X: lot, surat jalan, defrost ----------------------------

BASELINE = Path(__file__).parent / "fixtures" / "baseline_fallback.json"
UNLOADING = [(8 * 60, 11 * 60), (13 * 60, 16 * 60)]
DEFROST_PEAK_CAP = {"chilled": 7.6, "frozen": -18.3}


def _sha(df: pd.DataFrame) -> str:
    import hashlib

    return hashlib.sha256(df.to_csv(index=False, lineterminator="\n").encode()).hexdigest()


def _defrost_windows(tables) -> set[tuple[str, str, str]]:
    """(gudang, zona, HH:MM) setiap pembacaan di dalam defrost + satu pembacaan pemulihan sesudahnya."""
    out = set()
    for r in tables["defrost_schedules"].itertuples():
        h, m = map(int, r.start_time.split(":"))
        for k in range(0, r.minutes + 10, 10):
            t = (h * 60 + m + k) % (24 * 60)
            out.add((r.warehouse_code, r.zone, f"{t // 60:02d}:{t % 60:02d}"))
    return out


def _flagship(tables) -> pd.Series:
    from pipeline.simulate import FLAGSHIP_WAREHOUSE, MUTATION_SKU

    b = tables["batches"]
    g = b[(b.warehouse_code == FLAGSHIP_WAREHOUSE) & (b.sku_code == MUTATION_SKU) & ~b.damaged
          & (b.expiry_date > ANCHOR.isoformat())]
    return g.sort_values(["expiry_date", "id"]).iloc[0]


def test_existing_tables_unchanged_vs_baseline(tables):
    """Semua kolom lama tetap identik dengan seed sebelum putaran ini; suhu hanya berubah di jendela defrost."""
    import json

    base = json.loads(BASELINE.read_text())
    for name, digest in base["tables"].items():
        df = tables[name]
        if name == "batches":
            df = df[df.id.isin(base["batch_ids"])][base["batch_columns"]]
        assert _sha(df) == digest, name
    t = tables["temperature_readings"]
    win = _defrost_windows(tables)
    key = list(zip(t.warehouse_code, t.zone, t.ts.str[11:16]))
    outside = t[[k not in win for k in key]]
    assert _sha(outside) == base["temperature_outside_defrost"]


def test_batch_lot_columns(tables):
    from pipeline.network import FACTORIES

    b = tables["batches"]
    assert b.lot_code.notna().all() and b.factory_code.isin(list(FACTORIES)).all()
    assert b.lot_code.str.fullmatch(r"(PDN|GRS)-[A-Z]{3}-\d{3}").all()
    assert (b.lot_code.str[:3] == b.factory_code).all()
    # kode tanpa tanggal; satu kode = satu (pabrik, SKU, tanggal produksi), nomor urut naik menurut tanggal
    per_key = b.groupby("lot_code").received_date.nunique()
    assert (per_key == 1).all()
    first = b.groupby("lot_code").agg(f=("factory_code", "first"), s=("sku_code", "first"), r=("received_date", "first"))
    for (_, _), g in first.groupby(["f", "s"]):
        g = g.sort_values("r")
        assert list(g.index.str[-3:].astype(int)) == list(range(1, len(g) + 1))
    # satu lot = satu SKU, satu pabrik, satu tanggal produksi → satu tanggal kedaluwarsa
    per_lot = b.groupby("lot_code").agg(sku=("sku_code", "nunique"), exp=("expiry_date", "nunique"))
    assert (per_lot.sku == 1).all() and (per_lot.exp == 1).all()
    # kode pendek SKU unik
    assert b.groupby(b.lot_code.str[4:7]).sku_code.nunique().max() == 1
    # lot tersebar: beberapa lot ada di ≥ 2 gudang
    spread = b.groupby("lot_code").warehouse_code.nunique()
    assert (spread >= 2).sum() >= 5, spread[spread >= 2]


def test_flagship_lot_in_three_warehouses(tables):
    from pipeline.simulate import MUTATION_SKU

    f = _flagship(tables)
    b = tables["batches"]
    lot = b[b.lot_code == f.lot_code]
    assert set(lot.warehouse_code) == {"SDA", "KJY", "MJK"}
    assert (lot.sku_code == MUTATION_SKU).all() and (lot.expiry_date == f.expiry_date).all()
    assert "SBY" not in set(lot.warehouse_code)  # tujuan mutasi tidak ikut mendapat stok lot ini


@pytest.mark.skipif(not RAW.exists(), reason="DataCo belum diunduh")
def test_flagship_is_b0078_with_real_dataco():
    t = build(ANCHOR, seed=42, dataco_path=RAW)
    f = _flagship(t)
    assert f.id == "B-0078" and f.qty_cartons == 99 and f.expiry_date == "2026-11-30"


def test_batch_sj_code_matches_arrived_shipment(tables):
    b, s = tables["batches"], tables["shipments"]
    arrived = s[s.arrived_at.notna()].set_index("sj_code")
    with_sj = b[b.sj_code.notna()]
    assert len(with_sj) >= 0.5 * (b.received_date >= D(-29)).sum()
    for r in with_sj.itertuples():
        sh = arrived.loc[r.sj_code]
        assert sh.warehouse_code == r.warehouse_code and sh.factory_code == r.factory_code
        assert sh.arrived_at[:10] == r.received_date
    assert b[b.received_date < D(-29)].sj_code.isna().all()


def test_defrost_schedule(tables):
    d = tables["defrost_schedules"]
    assert list(d.columns) == ["warehouse_code", "zone", "start_time", "minutes"]
    per = d.groupby(["warehouse_code", "zone"]).agg(n=("start_time", "size"), m=("minutes", "unique"))
    for (w, z), r in per.iterrows():
        assert r.n == (4 if z == "frozen" else 2) and list(r.m) == [25 if z == "frozen" else 20], (w, z)
    assert len(per) == 8
    clashes = []
    for r in d.itertuples():
        h, m = map(int, r.start_time.split(":"))
        s = h * 60 + m
        if any(s < hi and s + r.minutes > lo for lo, hi in UNLOADING):
            clashes.append((r.warehouse_code, r.zone, r.start_time))
    assert sorted(clashes) == [("KJY", "frozen", "09:30"), ("KJY", "frozen", "14:00")]


def test_defrost_bumps_within_target(tables):
    t = tables["temperature_readings"]
    win = _defrost_windows(tables)
    hhmm = t.ts.str[11:16]
    starts = {(r.warehouse_code, r.zone, r.start_time) for r in tables["defrost_schedules"].itertuples()}
    is_start = pd.Series([k in starts for k in zip(t.warehouse_code, t.zone, hhmm)], index=t.index)
    in_win = pd.Series([k in win for k in zip(t.warehouse_code, t.zone, hhmm)], index=t.index)
    for zone, cap in DEFROST_PEAK_CAP.items():
        z = t[(t.zone == zone) & in_win]
        # pembacaan defrost yang bukan bagian penyimpangan/lonjakan lama tetap di dalam target
        lim = 8.0 if zone == "chilled" else -18.0
        assert (z[z.celsius <= lim].celsius <= cap).all()
    # tonjolan terlihat: rata-rata suhu di jendela defrost lebih hangat dari luar jendela
    for (w, zone), g in t.groupby(["warehouse_code", "zone"]):
        inside = g[in_win.loc[g.index]].celsius.mean()
        outside = g[~in_win.loc[g.index]].celsius.mean()
        assert inside - outside >= 0.8, (w, zone, inside, outside)
    assert is_start.sum() == 30 * len(starts)
