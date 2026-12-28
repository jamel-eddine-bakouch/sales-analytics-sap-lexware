"""
Extract: land the SAP and Lexware exports in DuckDB exactly as delivered (all columns as text),
plus lineage columns and a load log. Parsing and cleaning happen later, in dbt.

    python extract/run.py                    # -> data/warehouse.duckdb, schema raw

Why text: SAP writes numbers like "1.234,50-" and dates like "05.03.2026". Loading them as text keeps the
raw layer a faithful copy, so every conversion is visible, testable SQL in the staging models.
"""

import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import duckdb
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
DB = ROOT / "data" / "warehouse.duckdb"
LOADED_AT = datetime.now(timezone.utc).replace(microsecond=0).isoformat()

SAP_TABLES = {  # table -> expected columns (a changed export layout should fail loudly, not silently)
    "KNA1": ["KUNNR", "NAME1", "STRAS", "PSTLZ", "ORT01", "LAND1", "STCEG", "KTOKD", "ERDAT"],
    "MARA": ["MATNR", "MTART", "MATKL", "MEINS", "BRGEW", "GEWEI", "EAN11", "MFRNR"],
    "MAKT": ["MATNR", "SPRAS", "MAKTX"],
    "MARM": ["MATNR", "MEINH", "UMREZ", "UMREN"],
    "MBEW": ["MATNR", "BWKEY", "LFGJA", "VPRSV", "STPRS", "PEINH", "MEINS"],
    "VBAK": ["VBELN", "AUART", "ERDAT", "VDATU", "KUNNR", "VKORG", "VTWEG", "NETWR", "WAERK"],
    "VBAP": ["VBELN", "POSNR", "MATNR", "ARKTX", "KWMENG", "VRKME", "NETPR", "NETWR", "ABGRU"],
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def read_sap(path, expected):
    df = pd.read_csv(path, sep=";", encoding="cp1252", dtype=str, keep_default_na=False)
    missing = set(expected) - set(df.columns)
    if missing:
        raise SystemExit(f"{path.name}: export layout changed, missing columns {sorted(missing)}")
    df = df[expected].copy()
    df["_source_file"] = path.name
    df["_row_number"] = range(1, len(df) + 1)
    df["_loaded_at"] = LOADED_AT
    return df


def lex_pages(folder):
    files = sorted((RAW / "lexware" / folder).glob("page_*.json"))
    records, total = [], None
    for f in files:
        page = json.loads(f.read_text(encoding="utf-8"))
        total = page["totalElements"]
        for r in page["content"]:
            r["_source_file"] = f"{folder}/{f.name}"
            records.append(r)
    if total is not None and total != len(records):
        raise SystemExit(f"lexware/{folder}: expected {total} records from the API, got {len(records)}")
    return records, files


def flatten_vouchers(records, kind):
    heads, lines = [], []
    for v in records:
        tp = v.get("totalPrice", {})
        heads.append(dict(voucher_id=v["id"], voucher_type=kind, voucher_number=v["voucherNumber"], voucher_date=v["voucherDate"],
                          voucher_status=v["voucherStatus"], contact_id=v["address"]["contactId"], remark=v.get("remark", ""),
                          total_net=str(tp.get("totalNetAmount")), total_tax=str(tp.get("totalTaxAmount")), total_gross=str(tp.get("totalGrossAmount")),
                          currency=tp.get("currency"), _source_file=v["_source_file"]))
        for k, li in enumerate(v["lineItems"], 1):
            up = li.get("unitPrice", {})
            lines.append(dict(voucher_id=v["id"], line_no=k, article_id=li.get("id"), line_name=li.get("name"), quantity=str(li.get("quantity")),
                              unit_name=li.get("unitName"), unit_net_price=str(up.get("netAmount")), tax_rate=str(up.get("taxRatePercentage")),
                              line_net_amount=str(li.get("lineItemAmount")), _source_file=v["_source_file"]))
    return pd.DataFrame(heads), pd.DataFrame(lines)


def main():
    if not (RAW / "sap").exists():
        sys.exit("No raw data. Run: python source_simulator/generate.py")
    con = duckdb.connect(str(DB))
    con.execute("create schema if not exists raw")
    log = []

    def land(df, table, source, files):
        df = df.copy()
        df["_loaded_at"] = LOADED_AT
        con.register("df", df)
        con.execute(f"create or replace table raw.{table} as select * from df")
        con.unregister("df")
        for f in files:
            log.append(dict(source=source, table_name=table, file=f.name if hasattr(f, "name") else str(f), sha256=sha(f), loaded_at=LOADED_AT))
        print(f"  raw.{table:<26} {len(df):>8,} rows  from {len(files)} file(s)")

    print("SAP S/4HANA exports")
    for t, cols in SAP_TABLES.items():
        files = sorted((RAW / "sap").glob(f"{t}_*.csv")) if t == "VBAP" else [RAW / "sap" / f"{t}.csv"]
        df = pd.concat([read_sap(f, cols) for f in files], ignore_index=True)
        land(df, f"sap_{t.lower()}", "SAP", files)

    print("Lexware Office API")
    contacts, cf = lex_pages("contacts")
    land(pd.DataFrame([dict(contact_id=c["id"], customer_number=str(c["roles"]["customer"]["number"]), company_name=c["company"]["name"],
                            vat_id=c["company"].get("vatRegistrationId"), street=c["addresses"]["billing"][0]["street"], zip=c["addresses"]["billing"][0]["zip"],
                            city=c["addresses"]["billing"][0]["city"], _source_file=c["_source_file"]) for c in contacts]), "lexware_contacts", "Lexware", cf)
    arts, af = lex_pages("articles")
    land(pd.DataFrame([dict(article_id=a["id"], article_number=a["articleNumber"], title=a["title"], gtin=a.get("gtin"), unit_name=a["unitName"],
                            list_net_price=str(a["price"]["netPrice"]), _source_file=a["_source_file"]) for a in arts]), "lexware_articles", "Lexware", af)
    for folder, kind in [("invoices", "invoice"), ("credit-notes", "creditnote")]:
        recs, ff = lex_pages(folder)
        h, l = flatten_vouchers(recs, kind)
        land(h, f"lexware_{kind}s", "Lexware", ff)
        land(l, f"lexware_{kind}_lines", "Lexware", [])

    lg = pd.DataFrame(log)
    con.register("lg", lg)
    con.execute("create or replace table raw._load_log as select * from lg")
    con.close()
    print(f"Loaded into {DB.relative_to(ROOT)}  ({len(lg)} files logged)")


if __name__ == "__main__":
    main()
