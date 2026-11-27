from pathlib import Path

import pytest

from pipeline.dataco import delay_ratio_profile, load_dataco, weekday_seasonality

RAW = Path(__file__).parents[1] / "data/raw/DataCoSupplyChainDataset.csv"


def test_delay_profile_excludes_same_day_and_clips(sample_df):
    r = delay_ratio_profile(sample_df)
    assert len(r) == 10  # fixture: 2 baris scheduled == 0
    assert r.min() >= 0.6 and r.max() <= 2.5
    assert r.min() == 0.6 and r.max() == 2.5  # clip benar-benar teruji


def test_weekday_seasonality_normalised(sample_df):
    s = weekday_seasonality(sample_df)
    assert set(s) == set(range(7))
    assert abs(sum(s.values()) / 7 - 1.0) < 1e-9


def test_real_file_shape():  # dilewati bila file belum diunduh
    if not RAW.exists():
        pytest.skip("DataCo belum diunduh")
    df = load_dataco(RAW)
    assert len(df) > 150_000
    assert {
        "Days for shipping (real)",
        "Days for shipment (scheduled)",
        "Late_delivery_risk",
    } <= set(df.columns)
