"""Konstanta jaringan: gudang, pabrik, jarak jalan, dan katalog SKU (fiktif)."""

from dataclasses import dataclass
from typing import Literal

Zone = Literal["chilled", "frozen"]


@dataclass(frozen=True)
class Warehouse:
    code: str
    name: str
    city: str


@dataclass(frozen=True)
class Factory:
    code: str
    name: str
    city: str


@dataclass(frozen=True)
class Sku:
    code: str
    name: str
    zone: Zone
    shelf_life_days: int
    unit_cost_rp: int  # harga pokok per karton
    pack: str


WAREHOUSES: dict[str, Warehouse] = {
    "KJY": Warehouse("KJY", "Kejayan", "Pasuruan"),
    "SDA": Warehouse("SDA", "Sidoarjo", "Sidoarjo"),
    "MJK": Warehouse("MJK", "Mojokerto", "Mojokerto"),
    "SBY": Warehouse("SBY", "Surabaya", "Surabaya"),
}

FACTORIES: dict[str, Factory] = {
    "PDN": Factory("PDN", "Pabrik Pandaan", "Pasuruan"),
    "GRS": Factory("GRS", "Pabrik Gresik", "Gresik"),
}

# Jarak jalan estimasi (km), simetris.
_DISTANCES: dict[frozenset[str], float] = {
    frozenset(k): v
    for k, v in {
        ("PDN", "KJY"): 25,
        ("PDN", "SDA"): 35,
        ("PDN", "MJK"): 45,
        ("PDN", "SBY"): 50,
        ("GRS", "KJY"): 85,
        ("GRS", "SDA"): 45,
        ("GRS", "MJK"): 55,
        ("GRS", "SBY"): 20,
        ("KJY", "SDA"): 45,
        ("KJY", "MJK"): 65,
        ("KJY", "SBY"): 62,
        ("SDA", "MJK"): 40,
        ("SDA", "SBY"): 25,
        ("MJK", "SBY"): 50,
    }.items()
}


def distance_km(a: str, b: str) -> float:
    """Jarak jalan antar dua lokasi (gudang/pabrik), simetris."""
    try:
        return _DISTANCES[frozenset((a, b))]
    except KeyError:
        raise KeyError(f"Jarak {a}-{b} tidak terdefinisi") from None


SKUS: list[Sku] = [
    # Susu UHT (suhu dingin, umur simpan panjang)
    Sku("UHT-COK-250", "Susu UHT Cokelat 250 ml", "chilled", 180, 96_000, "24 pcs/karton"),
    Sku("UHT-VAN-250", "Susu UHT Vanila 250 ml", "chilled", 180, 96_000, "24 pcs/karton"),
    Sku("UHT-FUL-1L", "Susu UHT Full Cream 1 L", "chilled", 180, 168_000, "12 pcs/karton"),
    Sku("UHT-LOW-1L", "Susu UHT Rendah Lemak 1 L", "chilled", 180, 172_000, "12 pcs/karton"),
    # Susu pasteurisasi umur panjang (ESL)
    Sku("ESL-FUL-946", "Susu ESL Full Cream 946 ml", "chilled", 60, 210_000, "12 pcs/karton"),
    Sku("ESL-STR-300", "Susu ESL Stroberi 300 ml", "chilled", 60, 132_000, "24 pcs/karton"),
    # Yoghurt
    Sku("YOG-PLN-200", "Yoghurt Plain 200 ml", "chilled", 45, 118_000, "24 cup/karton"),
    Sku("YOG-STR-200", "Yoghurt Stroberi 200 ml", "chilled", 45, 124_000, "24 cup/karton"),
    Sku("YOG-DRK-250", "Yoghurt Minum Mangga 250 ml", "chilled", 45, 130_000, "24 btl/karton"),
    # Keju
    Sku("KEJ-CHD-165", "Keju Cheddar Slice 165 g", "chilled", 120, 285_000, "24 pak/karton"),
    Sku("KEJ-MOZ-200", "Keju Mozzarella Parut 200 g", "chilled", 90, 312_000, "20 pak/karton"),
    Sku("KEJ-KRM-140", "Keju Krim Oles 140 g", "chilled", 90, 264_000, "24 pak/karton"),
    # Mentega
    Sku("MTG-TWR-200", "Mentega Tawar 200 g", "chilled", 150, 340_000, "40 pak/karton"),
    Sku("MTG-GRM-200", "Mentega Asin 200 g", "chilled", 150, 335_000, "40 pak/karton"),
    # Es krim (beku)
    Sku("ESK-VAN-1L", "Es Krim Vanila 1 L", "frozen", 365, 420_000, "8 tub/karton"),
    Sku("ESK-COK-1L", "Es Krim Cokelat 1 L", "frozen", 365, 428_000, "8 tub/karton"),
    Sku("ESK-STK-80", "Es Krim Stik Cokelat 80 ml", "frozen", 270, 175_000, "36 pcs/karton"),
    # Frozen food (beku)
    Sku("FRZ-NUG-500", "Nugget Ayam Beku 500 g", "frozen", 270, 480_000, "12 pak/karton"),
    Sku("FRZ-SOS-500", "Sosis Sapi Beku 500 g", "frozen", 240, 455_000, "12 pak/karton"),
    Sku("FRZ-KNT-750", "Kentang Goreng Beku 750 g", "frozen", 365, 390_000, "10 pak/karton"),
]
