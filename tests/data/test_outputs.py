"""
Data tests that run after `make pipeline`. They check the result from *outside* dbt:

  raw source files  ──>  warehouse (dbt marts)  ──>  exported files the dashboard reads

  * revenue re-added straight from the raw Lexware JSON equals the dashboard data, per year, to the cent
  * every raw file was loaded, unchanged (hashes)
  * the exported Parquet / gzip CSV files hold exactly what the warehouse holds
  * the join the browser builds keeps every row, with no missing values in the columns the charts use
  * no personal data reaches the clean layer
"""
import hashlib
import json
from pathlib import Path

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[2]
RAW, WH, WEB, CLEAN = ROOT / "data" / "raw", ROOT / "data" / "warehouse.duckdb", ROOT / "dashboard" / "public" / "data", ROOT / "data" / "clean"
if not (RAW.exists() and WH.exists()):
    pytest.skip("run `make pipeline` first", allow_module_level=True)

wh = duckdb.connect(str(WH), read_only=True)
web = duckdb.connect()
for t in ["fct_sales", "dim_customer", "dim_product", "dim_date", "fct_plan"]:
    web.execute(f"create table {t} as select * from read_csv('{WEB / (t + '.csv.gz')}', header = true, auto_detect = true)")
# the same wide table the dashboard builds in the browser (dashboard/src/db.ts)
web.execute("""
    create table sales as
    select f.invoice_date, f.invoice_number, f.document_type, f.customer_key, f.product_key, f.source_system,
           f.quantity_cartons::double cartons, f.net_revenue::double revenue, f.cost_of_goods::double cost, f.gross_profit::double profit,
           c.customer_name, c.segment, c.city, p.product_code, p.product_name, p.brand, p.category
    from fct_sales f join dim_customer c using (customer_key) join dim_product p using (product_key)""")


def raw_lexware_revenue_by_year():
    """Net revenue per year from the raw API pages: valid invoices minus credit notes (no dbt, no SQL)."""
    out: dict[int, float] = {}
    for folder, sign in [("invoices", 1), ("credit-notes", -1)]:
        for page in sorted((RAW / "lexware" / folder).glob("*.json")):
            for v in json.loads(page.read_text())["content"]:
                if v["voucherStatus"] == "voided":
                    continue
                year = int(v["voucherDate"][:4])
                out[year] = out.get(year, 0.0) + sign * v["totalPrice"]["totalNetAmount"]
    return {y: round(v, 2) for y, v in out.items()}


def test_revenue_reconciles_with_raw_lexware_files_per_year():
    raw = raw_lexware_revenue_by_year()
    dash = {y: round(v, 2) for y, v in web.execute("select year(invoice_date), sum(revenue) from sales group by 1").fetchall()}
    assert raw.keys() == dash.keys()
    for y in raw:
        assert abs(raw[y] - dash[y]) <= 0.01, f"{y}: raw Lexware {raw[y]:,.2f} vs dashboard {dash[y]:,.2f}"


def test_every_raw_file_was_loaded_unchanged():
    files = [f for f in RAW.rglob("*") if f.is_file() and f.suffix in (".csv", ".json") and not f.name.startswith("_")]
    log = wh.execute("select file, sha256 from raw._load_log").fetchall()
    assert len(log) == len(files), f"{len(files)} raw files, {len(log)} in the load log"
    digests = {}
    for f in files:
        digests.setdefault(f.name, set()).add(hashlib.sha256(f.read_bytes()).hexdigest()[:16])
    for name, digest in log:
        assert digest in digests.get(Path(name).name, set()), f"{name} is missing or changed after loading"


@pytest.mark.parametrize("table", ["fct_sales", "dim_customer", "dim_product", "dim_date", "fct_plan"])
def test_exported_files_equal_the_warehouse(table):
    n_wh = wh.execute(f"select count(*) from marts.{table}").fetchone()[0]
    n_csv = web.execute(f"select count(*) from {table}").fetchone()[0]
    n_pq = web.execute(f"select count(*) from read_parquet('{CLEAN / (table + '.parquet')}')").fetchone()[0]
    assert n_wh == n_csv == n_pq


def test_exported_money_columns_equal_the_warehouse():
    q = "select round(sum(net_revenue), 2), round(sum(cost_of_goods), 2), round(sum(gross_profit), 2), count(distinct invoice_number) from {}"
    a = wh.execute(q.format("marts.fct_sales")).fetchone()
    b = web.execute(q.format("fct_sales")).fetchone()
    c = web.execute(q.format(f"read_parquet('{CLEAN / 'fct_sales.parquet'}')")).fetchone()
    assert tuple(map(float, a)) == tuple(map(float, b)) == tuple(map(float, c))


def test_browser_join_keeps_every_row_and_has_no_gaps():
    assert web.execute("select count(*) from sales").fetchone()[0] == web.execute("select count(*) from fct_sales").fetchone()[0]
    nulls = web.execute("""select count(*) filter (where invoice_date is null or revenue is null or cost is null or customer_name is null
                                    or segment is null or city is null or product_name is null or brand is null or category is null) from sales""").fetchone()[0]
    assert nulls == 0


def test_meta_json_matches_the_data():
    meta = json.loads((WEB / "meta.json").read_text())
    lo, hi = web.execute("select min(invoice_date)::varchar, max(invoice_date)::varchar from sales").fetchone()
    assert (meta["data_start"], meta["data_end"]) == (lo, hi)
    for t, info in meta["tables"].items():
        if t != "mart_data_quality":
            assert info["rows"] == web.execute(f"select count(*) from {t}").fetchone()[0]


def test_gross_profit_is_revenue_minus_cost():
    off = web.execute("select count(*) from fct_sales where net_revenue::decimal(18, 2) - cost_of_goods::decimal(18, 2) <> gross_profit::decimal(18, 2)").fetchone()[0]
    assert off == 0


def test_no_personal_data_in_the_clean_layer():
    allowed = {"customer_key", "customer_name", "segment", "city", "state", "lat", "lon", "postal_code", "vat_id",
               "source_systems", "first_invoice", "last_invoice", "status"}
    assert {r[0] for r in web.execute("describe dim_customer").fetchall()} == allowed
    for t in ["fct_sales", "dim_customer", "dim_product"]:
        cols = " ".join(r[0] for r in web.execute(f"describe {t}").fetchall()).lower()
        assert not any(w in cols for w in ["email", "phone", "iban", "contact_person", "birth"])
    text = (WEB / "dim_customer.csv.gz").read_bytes()
    import gzip
    assert b"@" not in gzip.decompress(text), "an e-mail address reached the exported customer table"
