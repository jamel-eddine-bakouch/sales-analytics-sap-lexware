"""
Export the clean marts:
  * data/clean/*.parquet           the clean data set (the project's data deliverable)
  * dashboard/public/data/*.csv.gz the same tables for the browser (DuckDB-WASM reads gzip CSV natively,
                                   so the live dashboard needs no extension download)

    python export/export_dashboard.py
"""

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dashboard" / "public" / "data"
CLEAN = ROOT / "data" / "clean"
TABLES = ["fct_sales", "dim_customer", "dim_product", "dim_date", "fct_plan", "mart_data_quality"]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    CLEAN.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.parquet"):
        old.unlink()
    con = duckdb.connect(str(ROOT / "data" / "warehouse.duckdb"), read_only=True)
    meta = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "tables": {}}
    for t in TABLES:
        pq, gz = CLEAN / f"{t}.parquet", OUT / f"{t}.csv.gz"
        con.execute(f"copy (select * from marts.{t}) to '{pq}' (format parquet, compression zstd)")
        con.execute(f"copy (select * from marts.{t}) to '{gz}' (format csv, header true, compression gzip)")
        n = con.execute(f"select count(*) from marts.{t}").fetchone()[0]
        meta["tables"][t] = {"rows": n, "bytes": gz.stat().st_size}
        print(f"  {t:<20} {n:>8,} rows  parquet {pq.stat().st_size / 1024:>6.0f} KB  csv.gz {gz.stat().st_size / 1024:>6.0f} KB")
    meta["data_end"] = str(con.execute("select max(invoice_date) from marts.fct_sales").fetchone()[0])
    meta["data_start"] = str(con.execute("select min(invoice_date) from marts.fct_sales").fetchone()[0])
    (OUT / "meta.json").write_text(json.dumps(meta, indent=2))
    # pack photos and the map outline travel with the data
    packs = ROOT / "dashboard" / "public" / "packs"
    packs.mkdir(parents=True, exist_ok=True)
    for f in (ROOT / "assets" / "packs").glob("*.webp"):
        shutil.copy(f, packs / f.name)
    shutil.copy(ROOT / "assets" / "germany.json", ROOT / "dashboard" / "public" / "germany.json")
    print(f"Exported to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
