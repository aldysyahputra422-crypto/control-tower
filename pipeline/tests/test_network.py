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
