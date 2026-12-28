# One command per stage; `make all` runs the whole project end to end.
PY ?= python

.PHONY: all data extract transform export pipeline dashboard dev test lint clean

all: pipeline dashboard

data:            ## simulate the SAP and Lexware exports (fictional, deterministic)
	$(PY) source_simulator/generate.py

extract:         ## land the raw exports in DuckDB
	$(PY) extract/run.py

transform:       ## dbt: seeds, staging, matching, marts, tests
	cd transform && dbt build --profiles-dir .

export:          ## clean Parquet + dashboard data
	$(PY) export/export_dashboard.py

pipeline: data extract transform export

dashboard:       ## production build of the dashboard -> dashboard/dist
	cd dashboard && npm ci && npm run build

dev:             ## dashboard with hot reload on http://localhost:5173
	cd dashboard && npm run dev

docs:            ## dbt docs with lineage graph on http://localhost:8080
	cd transform && dbt docs generate --profiles-dir . && dbt docs serve --profiles-dir .

test:
	$(PY) -m pytest -q

lint:
	ruff check .

clean:
	rm -rf data/raw data/warehouse.duckdb transform/target transform/logs dashboard/dist
