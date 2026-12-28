"""
Write docs/data_dictionary.md from the dbt schema files, so the documentation can never drift from the model.

    python tools/make_data_dictionary.py        (also: make dictionary)
"""
from pathlib import Path

import duckdb
import yaml

ROOT = Path(__file__).resolve().parents[1]
LAYERS = [("Marts (clean data for the dashboard and analysts)", "marts"), ("Intermediate (matching)", "intermediate"), ("Staging (typed, one model per source table)", "staging")]


def main():
    wh = ROOT / "data" / "warehouse.duckdb"
    con = duckdb.connect(str(wh), read_only=True) if wh.exists() else None
    out = ["# Data dictionary", "", "Generated from the dbt schema files by `tools/make_data_dictionary.py`. Do not edit by hand.", ""]
    for title, layer in LAYERS:
        spec = yaml.safe_load((ROOT / "transform" / "models" / layer / "schema.yml").read_text())
        out += [f"## {title}", ""]
        for m in spec["models"]:
            meta = m.get("meta", {})
            rows = ""
            if con:
                try:
                    rows = f" · {con.execute(f'select count(*) from {layer}.{m['name']}').fetchone()[0]:,} rows"
                except duckdb.Error:
                    pass
            out += [f"### `{m['name']}`{rows}", "", m.get("description", "").strip(), ""]
            if meta:
                out += [" · ".join(f"**{k.replace('_', ' ')}:** {v}" for k, v in meta.items()), ""]
            cols = m.get("columns", [])
            types = {}
            if con:
                try:
                    types = {r[0]: r[1] for r in con.execute(f"describe {layer}.{m['name']}").fetchall()}
                except duckdb.Error:
                    pass
            if cols:
                out += ["| Column | Type | Description | Tests |", "|---|---|---|---|"]
                for c in cols:
                    tests = []
                    for t in c.get("data_tests", []):
                        if isinstance(t, str):
                            tests.append(t)
                        else:
                            k = next(iter(t))
                            args = t[k].get("arguments", t[k])
                            tests.append(f"{k} ({', '.join(map(str, args['values']))})" if k == "accepted_values" else f"{k} → {args.get('to', '')}".replace("ref('", "").replace("')", "") if k == "relationships" else k)
                    out.append(f"| `{c['name']}` | {types.get(c['name'], '')} | {c.get('description', '')} | {'; '.join(tests)} |")
                out.append("")
    singular = sorted((ROOT / "transform" / "tests").glob("*.sql"))
    out += ["## Business-rule tests (transform/tests)", "", "| Test | Rule |", "|---|---|"]
    for f in singular:
        first = f.read_text().splitlines()[0].lstrip("- ").strip()
        out.append(f"| `{f.stem}` | {first} |")
    (ROOT / "docs" / "data_dictionary.md").write_text("\n".join(out) + "\n")
    print("wrote docs/data_dictionary.md")


if __name__ == "__main__":
    main()
