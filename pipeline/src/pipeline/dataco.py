"""Profil lead time dan musiman dari dataset DataCo Smart Supply Chain."""

from pathlib import Path

import numpy as np
import pandas as pd

REAL = "Days for shipping (real)"
SCHEDULED = "Days for shipment (scheduled)"
LATE = "Late_delivery_risk"
ORDER_DATE = "order date (DateOrders)"
QTY = "Order Item Quantity"
USED_COLUMNS = [REAL, SCHEDULED, LATE, ORDER_DATE, QTY]

RATIO_MIN, RATIO_MAX = 0.6, 2.5


def load_dataco(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path, encoding="latin-1")
    df[ORDER_DATE] = pd.to_datetime(df[ORDER_DATE])
    return df.dropna(subset=USED_COLUMNS).reset_index(drop=True)


def delay_ratio_profile(df: pd.DataFrame) -> np.ndarray:
    """Rasio real/scheduled (hanya scheduled > 0), di-clip ke [0.6, 2.5]."""
    d = df[df[SCHEDULED] > 0]
    ratio = d[REAL].to_numpy(dtype=float) / d[SCHEDULED].to_numpy(dtype=float)
    return np.clip(ratio, RATIO_MIN, RATIO_MAX)


def weekday_seasonality(df: pd.DataFrame) -> dict[int, float]:
    """Indeks musiman per hari (0=Senin..6=Minggu), rata-rata 1.0."""
    totals = df.groupby(df[ORDER_DATE].dt.day_of_week)[QTY].sum().reindex(range(7), fill_value=0)
    mean = totals.mean()
    return {int(k): float(v / mean) for k, v in totals.items()}
