"""Extractor guards: a changed SAP layout or an incomplete Lexware API download must fail loudly."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "extract"))
import run as extract  # noqa: E402


def test_sap_layout_change_is_rejected(tmp_path):
    f = tmp_path / "VBAK.csv"
    f.write_text("VBELN;AUART;ERDAT\n0000100001;TA;05.03.2026\n", encoding="cp1252")
    with pytest.raises(SystemExit, match="missing columns"):
        extract.read_sap(f, extract.SAP_TABLES["VBAK"])


def test_sap_values_stay_text(tmp_path):
    f = tmp_path / "VBAP.csv"
    cols = extract.SAP_TABLES["VBAP"]
    f.write_text(";".join(cols) + "\n0000100001;000010;000000000000100100;Öl;1,000;KAR;1.234,50;12,50-;\n", encoding="cp1252")
    df = extract.read_sap(f, cols)
    assert df.loc[0, "NETWR"] == "12,50-"      # trailing minus kept for the staging model to parse
    assert df.loc[0, "NETPR"] == "1.234,50"
    assert df.loc[0, "ARKTX"] == "Öl"          # cp1252 decoded


def test_lexware_incomplete_download_is_rejected(tmp_path, monkeypatch):
    folder = tmp_path / "lexware" / "invoices"
    folder.mkdir(parents=True)
    (folder / "page_0000.json").write_text(json.dumps({"content": [{"id": "a"}], "totalElements": 2, "totalPages": 2}))
    monkeypatch.setattr(extract, "RAW", tmp_path)
    with pytest.raises(SystemExit, match="expected 2 records"):
        extract.lex_pages("invoices")
