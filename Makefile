# One command per stage; `make all` runs the whole project end to end.
PY ?= python

.PHONY: all data extract transform export pipeline dashboard dev test test-unit test-data test-e2e lint clean dictionary docs

all: pipeline dashboard

data:            ## simulate the SAP and Lexware exports (fictional, deterministic)
	$(PY) source_simulator/generate.py

extract:         ## land the raw exports in DuckDB
	$(PY) extract/run.py

transform:       ## dbt: seeds, staging, matching, marts, tests
	cd transform && dbt build --profiles-dir .

export:          ## clean Parquet + dashboard data
	$(PY) export/export_dashboard.py

pipeline: data extract transform export dictionary

dashboard:       ## production build of the dashboard -> dashboard/dist
	cd dashboard && npm ci && npm run build

dev:             ## dashboard with hot reload on http://localhost:5173
	cd dashboard && npm run dev

dictionary:      ## docs/data_dictionary.md from the dbt schema files
	$(PY) tools/make_data_dictionary.py

docs:            ## dbt docs with lineage graph on http://localhost:8080
	cd transform && dbt docs generate --profiles-dir . && dbt docs serve --profiles-dir .

test-unit:       ## cleaning rules and extractor guards (no data needed)
	$(PY) -m pytest -q tests/unit

test-data:       ## after `make pipeline`: raw files vs warehouse vs exported files, to the cent
	$(PY) -m pytest -q tests/data

test-e2e:        ## after `make dashboard`: all pages in a real browser, desktop and phone
	$(PY) -m pytest -q tests/e2e

test: test-unit test-data test-e2e   ## everything (dbt tests run inside `make transform`)

lint:
	ruff check .

clean:
	rm -rf data/raw data/warehouse.duckdb transform/target transform/logs dashboard/dist
