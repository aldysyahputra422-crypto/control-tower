"""CLI: `uv run pipeline build --anchor 2026-11-27 --out out/seed`."""

import argparse
from datetime import date
from pathlib import Path

from pipeline.export import export
from pipeline.simulate import build

DEFAULT_DATACO = Path(__file__).parents[2] / "data/raw/DataCoSupplyChainDataset.csv"


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="pipeline")
    sub = parser.add_subparsers(dest="command", required=True)
    b = sub.add_parser("build", help="simulasikan dan ekspor seed CSV")
    b.add_argument("--anchor", type=date.fromisoformat, required=True, help="tanggal 'hari ini' (YYYY-MM-DD)")
    b.add_argument("--out", type=Path, required=True, help="folder keluaran CSV")
    b.add_argument("--seed", type=int, default=42)
    b.add_argument("--dataco", type=Path, default=DEFAULT_DATACO, help="CSV DataCo (default: data/raw)")
    b.add_argument("--no-dataco", action="store_true", help="paksa fallback lognormal")
    args = parser.parse_args(argv)

    dataco_path = None if args.no_dataco or not args.dataco.exists() else args.dataco
    tables = build(args.anchor, seed=args.seed, dataco_path=dataco_path)
    paths = export(tables, args.out)
    total = sum(p.stat().st_size for p in args.out.iterdir() if p.is_file())
    used = bool(tables["meta"].dataco_used.iloc[0])
    print(f"{len(paths)} CSV → {args.out} ({total / 1e6:.2f} MB), dataco_used={str(used).lower()}")


if __name__ == "__main__":
    main()
