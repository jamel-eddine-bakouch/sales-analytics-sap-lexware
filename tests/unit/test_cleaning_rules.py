"""
The cleaning rules are SQL (dbt macros and staging models). These tests run the *exact* SQL text from the project
files in DuckDB against tricky inputs, so a careless edit to a macro or a regex fails here before any data is touched.
"""
import re
from pathlib import Path

import duckdb
import pytest

ROOT = Path(__file__).resolve().parents[2]
MACROS = (ROOT / "transform" / "macros" / "sap.sql").read_text()
VOUCHERS = (ROOT / "transform" / "models" / "staging" / "lexware" / "stg_lexware__vouchers.sql").read_text()
con = duckdb.connect()


def macro(name: str, value: str) -> str:
    """Body of a dbt macro with {{ col }} replaced by a SQL literal."""
    body = re.search(r"{%-?\s*macro " + name + r"\(col\)\s*-?%}(.*?){%-?\s*endmacro", MACROS, re.S).group(1)
    return body.replace("{{ col }}", "'" + value.replace("'", "''") + "'")


def run(sql: str):
    return con.execute(f"select {sql}").fetchone()[0]


@pytest.mark.parametrize("raw, expected", [
    ("1.234,50", 1234.5), ("12,50-", -12.5), ("  0,042 ", 0.042), ("1.000.000,00", 1_000_000), ("7", 7), ("", None), ("abc", None),
])
def test_sap_number(raw, expected):
    got = run(macro("sap_number", raw))
    assert (got is None and expected is None) or float(got) == pytest.approx(expected)


@pytest.mark.parametrize("raw, expected", [("05.03.2026", "2026-03-05"), ("31.12.2024", "2024-12-31"), ("", None), ("2026-03-05", None), ("32.01.2026", None)])
def test_sap_date_is_day_first(raw, expected):
    got = run(macro("sap_date", raw))
    assert (str(got) if got else None) == expected


@pytest.mark.parametrize("a, b", [
    ("Orient Markt Djerba GmbH", "ORIENT-MARKT DJERBA"),
    ("Sfax Import & Handel UG (haftungsbeschränkt)", "SFAX IMPORT & HANDEL UG"),
    ("Großhandel Tunis e.K.", "Grosshandel Tunis"),
    ("Épicerie Bizerte GmbH", "Epicerie Bizerte"),
])
def test_company_name_key_matches_spelling_variants(a, b):
    assert run(macro("name_key", a)) == run(macro("name_key", b))


def test_company_name_key_keeps_different_companies_apart():
    assert run(macro("name_key", "Orient Markt Djerba GmbH")) != run(macro("name_key", "Orient Markt Sousse GmbH"))


@pytest.mark.parametrize("a, b", [("Frankfurt am Main", "frankfurt am main "), ("Köln", "Koln"), ("Düsseldorf", "Dusseldorf")])
def test_city_key(a, b):
    assert run(macro("city_key", a)) == run(macro("city_key", b))


SAP_REF = re.search(r"regexp_extract\(remark, '(.+?)', 1\)", VOUCHERS).group(1)


@pytest.mark.parametrize("remark, expected", [
    ("Bestellnr.: SO-100001", "0000100001"),
    ("SAP 0000123456", "0000123456"),
    ("Auftrag 123456 vom 05.03.", "0000123456"),
    ("AB-Nr. 654321", "0000654321"),
    ("Retoure zu RE2024-000019 / SAP 0000100017", "0000100017"),
    ("Danke für Ihren Einkauf", None),
    ("Tel. 0611 12345", None),
])
def test_sap_order_reference_in_invoice_remark(remark, expected):
    sql = f"nullif(lpad(regexp_extract('{remark}', '{SAP_REF}', 1), 10, '0'), '0000000000')"
    assert run(sql) == expected
