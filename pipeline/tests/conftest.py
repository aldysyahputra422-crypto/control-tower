from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

import pandas as pd
import pytest

from pipeline.dataco import load_dataco

FIXTURE = Path(__file__).parent / "fixtures" / "dataco_sample.csv"
ANCHOR = date(2026, 11, 27)
WIB = timezone(timedelta(hours=7))
ZONE_LIMITS = {"chilled": (2.0, 8.0), "frozen": (None, -18.0)}
MIN_RUN = 4  # spec §7.2: >= 4 pembacaan berturut-turut di luar rentang


@pytest.fixture
def sample_df() -> pd.DataFrame:
    return load_dataco(FIXTURE)


@pytest.fixture(scope="session")
def tables() -> dict[str, pd.DataFrame]:
    from pipeline.simulate import build

    return build(ANCHOR, seed=42, dataco_path=None)


def fefo_status(expiry: str, today: date, damaged: bool) -> str:
    """Spec §7.1: hijau > 90, kuning 31-90, merah 1-30, hitam <= 0 atau rusak."""
    if damaged:
        return "hitam"
    left = (date.fromisoformat(expiry) - today).days
    if left > 90:
        return "hijau"
    if left > 30:
        return "kuning"
    if left > 0:
        return "merah"
    return "hitam"


def fefo_share(batches: pd.DataFrame, anchor: date) -> dict[str, float]:
    """Pangsa jumlah batch per warna FEFO."""
    status = [fefo_status(e, anchor, bool(d)) for e, d in zip(batches.expiry_date, batches.damaged)]
    counts = pd.Series(status).value_counts()
    return {k: float(counts.get(k, 0)) / len(status) for k in ("hijau", "kuning", "merah", "hitam")}


def out_of_range(zone: str, celsius: float) -> bool:
    lo, hi = ZONE_LIMITS[zone]
    return (lo is not None and celsius < lo) or celsius > hi


def excursion_runs(readings: pd.DataFrame, min_run: int = MIN_RUN) -> list[tuple[str, str, pd.Timestamp, pd.Timestamp, int]]:
    """Semua rangkaian >= min_run pembacaan berturut-turut di luar rentang: (gudang, zona, mulai, akhir, n)."""
    runs = []
    for (wh, zone), g in readings.groupby(["warehouse_code", "zone"], sort=True):
        g = g.assign(t=pd.to_datetime(g.ts)).sort_values("t")
        bad = [out_of_range(zone, c) for c in g.celsius]
        start = None
        for i, b in enumerate(bad + [False]):
            if b and start is None:
                start = i
            elif not b and start is not None:
                if i - start >= min_run:
                    runs.append((wh, zone, g.t.iloc[start], g.t.iloc[i - 1], i - start))
                start = None
    return runs


def recent_excursions(readings: pd.DataFrame, anchor: date, now: time = time(12, 0)) -> list[tuple[str, str]]:
    """(gudang, zona) yang punya penyimpangan dalam 24 jam sebelum `now` pada hari anchor (WIB)."""
    now_ts = pd.Timestamp(datetime.combine(anchor, now, tzinfo=WIB))
    past = readings[pd.to_datetime(readings.ts) <= now_ts]
    found = {
        (wh, zone)
        for wh, zone, _start, end, _n in excursion_runs(past)
        if end > now_ts - pd.Timedelta(hours=24)
    }
    return sorted(found)
