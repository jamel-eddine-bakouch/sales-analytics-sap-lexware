# Sales analytics: SAP + Lexware → clean data → interactive 3D dashboard

End-to-end analytics engineering project for a food wholesaler. Sales orders live in **SAP S/4HANA** and invoices in **Lexware Office**.
The pipeline extracts both, cleans and matches them in **dbt + DuckDB**, tests the result, and serves an **interactive dashboard** that runs SQL
in the browser (**DuckDB-WASM**) with a **three.js** product stage.

**Live demo:** https://jamel-eddine-bakouch.github.io/sales-analytics-sap-lexware/ &nbsp;·&nbsp; deployed by GitHub Actions on every push

![Sales overview](docs/screenshots/overview.png)

> The company (Medina Foods GmbH), its customers and every figure are **fictional and simulated**. Warda and Randa are real brands,
> used here only as product names; the numbers do not describe them. Product photos: Warda.

---

## The three parts

| | Part | What happens | Tools |
|---|---|---|---|
| 1 | **Extract** | SAP tables exported via SE16N (`KNA1`, `MARA`, `MAKT`, `MARM`, `MBEW`, `VBAK`, `VBAP`) and Lexware Office API pages (contacts, articles, invoices, credit notes) are landed **unchanged, as text**, with file hashes and a load log. Layout changes and incomplete API downloads fail loudly. | Python, DuckDB |
| 2 | **Clean & model** | Typed staging models, then the two systems are matched (orders ↔ invoices, customers, products), then a star schema. **81 dbt tests** guard it; revenue reconciles to Lexware **to the cent**. | dbt-core, dbt-duckdb, SQL |
| 3 | **Dashboard** | Eight pages for sales and regional managers, global filters, 3D product spotlight. All numbers are SQL queries on the clean data, executed in the browser. | React, TypeScript, DuckDB-WASM, ECharts, three.js (react-three-fiber), Vite |

```mermaid
flowchart LR
  subgraph Sources
    SAP["SAP S/4HANA<br/>SE16N exports · cp1252<br/>KNA1 MARA MAKT MARM MBEW VBAK VBAP"]
    LEX["Lexware Office API<br/>JSON pages<br/>contacts articles invoices credit notes"]
  end
  SAP --> EX[extract/run.py<br/>raw.* as text + load log]
  LEX --> EX
  EX --> STG[dbt staging<br/>parse · dedupe · flag]
  STG --> INT[dbt intermediate<br/>match orders · customers · products]
  INT --> MART[dbt marts<br/>fct_sales · dim_* · fct_plan · mart_data_quality]
  MART --> PQ[(data/clean/*.parquet)]
  MART --> WEB[dashboard/public/data<br/>gzip CSV]
  WEB --> APP[React + DuckDB-WASM + three.js<br/>GitHub Pages]
  T{{81 dbt tests + 63 Python tests<br/>revenue reconciles}} -.-> MART
```

## Documentation

| Document | For whom | What's inside |
|---|---|---|
| **[docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md)** | data teams, recruiters | every step from the SAP and Lexware exports to the dashboard: extraction contracts, cleaning, matching, the star schema, the four layers of tests, and data governance (ownership, definitions, lineage, quality gates, privacy, change management) |
| **[docs/DASHBOARD_GUIDE.md](docs/DASHBOARD_GUIDE.md)** | dashboard users | how to navigate, filter and click, what each page answers, how to read the numbers, how to reuse the dashboard with your own data |
| **[docs/data_dictionary.md](docs/data_dictionary.md)** | analysts | every table and column with type, description, owner and tests, generated from dbt |
| **[docs/data_issues.md](docs/data_issues.md)** | data teams | the ten source-data problems and how each is fixed |

## Tested at every layer

Nothing is deployed unless every check passes (GitHub Actions, on every push).

| Layer | Checks |
|---|---|
| Extract | expected columns for each SAP table; Lexware record counts; file hashes in a load log |
| dbt (81) | keys, relationships, allowed values, and 10 business rules: revenue reconciles to Lexware to the cent, invoice lines add up, no duplicates, signs, dates, plausible margins, complete plan, every customer on the map |
| Python (55) | cleaning rules on edge cases; an **independent reconciliation** that re-adds the raw Lexware JSON without dbt and matches the dashboard data per year to the cent; exported files = warehouse; no personal data; all 8 pages in a real browser on desktop and phone, with click-to-filter checked against the data |

## What the cleaning layer fixes

Ten problems real exports have are planted on purpose and fixed in named models. Full table: **[docs/data_issues.md](docs/data_issues.md)**. The counts live in the dbt mart `mart_data_quality` for the data team; the dashboard itself stays focused on sales.

| Issue | Fix | Count |
|---|---|---|
| Overlapping monthly VBAP files → duplicate order items | dedupe per order + item | 9,267 removed |
| SAP order number written 4 ways in the invoice remark, or missing | regex + fallback match on customer, date, amount | 24,082 + 740 matched, **0 unmatched** |
| Different customer numbers, spellings, missing VAT IDs | VAT ID, then normalised name + postcode | 158 + 32 |
| City spelled several ways | alias seed with coordinates | 104 fixed |
| Lexware article without GTIN; units in pieces vs cartons | title match; SAP `MARM` conversion | 3 + 21,447 lines |
| Voided invoices, credit notes for returns, test customer, online shop only in Lexware, discounts | excluded / signed / flagged / kept | see doc |

## Data model

```mermaid
erDiagram
  fct_sales }o--|| dim_customer : customer_key
  fct_sales }o--|| dim_product  : product_key
  fct_sales }o--|| dim_date     : invoice_date
  fct_plan  }o--|| dim_product  : category
  fct_sales {
    varchar sales_line_id PK
    date    invoice_date
    varchar invoice_number
    varchar document_type "invoice | creditnote"
    varchar sap_order_id
    varchar source_system "SAP + Lexware | Lexware only"
    decimal quantity_cartons
    decimal net_revenue "from Lexware"
    decimal cost_of_goods "SAP MBEW standard cost"
    decimal gross_profit
  }
  dim_customer { varchar customer_key PK
    varchar segment
    varchar city
    double lat
    varchar status "active | lost" }
  dim_product { varchar product_key PK
    varchar product_code
    varchar brand
    varchar category
    varchar photo_file }
  dim_date { date date_day PK
    boolean is_ramadan
    boolean is_pre_ramadan }
```

Grain of `fct_sales`: one row per invoice or credit-note line (173,649 rows, 2024–2026). Revenue always comes from the invoice;
SAP supplies the product, the quantity in cartons and the standard cost.

## The dashboard

| Page | What you can do |
|---|---|
| **Sales overview** | KPIs vs last year (revenue, gross profit, invoices, average invoice, active customers, cartons), revenue **daily / weekly / monthly / yearly** with last year and the 2026 plan, categories, actual vs plan by month, findings written from the data |
| **Product spotlight** | Any of the 28 products on a 3D stage: real pack photos (Farfalle 2, Hlelem, Nouasser), a placeholder pack with an **Add photo** button for the rest. KPIs, Ramadan effect, category share and rank, top cities, monthly trend vs last year, price per pack, top customers |
| **Products & ABC** | Sortable product table, ABC (Pareto) chart, **price-volume-mix** bridge vs last year, brand split |
| **Customers & regions** | Map of Germany, segments, active customers and churn (won / lost per month), top customers |
| **Regions & targets** | Four sales regions with actual vs target gauges (target = last year × 2026 plan growth), a month × region heatmap of target attainment, fastest-growing and falling product per region. Click a region to filter the whole dashboard to its cities |
| **Customers at risk** | Learns each customer's ordering rhythm (median days between orders) and flags customers who are more than 2× overdue, with revenue at risk, a profile of what they usually buy and a one-click filter |
| **Forecast & Ramadan plan** | Q1 forecast from the recent level, weekday pattern and the measured pre-Ramadan / Ramadan uplift, shifted to the 2027 Ramadan dates; daily view of the buying window and a carton **stock plan** with the supplier order date |
| **Cross-sell** | Market-basket analysis: lift heatmap of the top products, strongest pairs, and a call list of customers who buy one product regularly but rarely its strongest partner, with the yearly potential |

**Works on desktop, tablet and phone.** **Filters on every page:** date range (2026 YTD, last 12 months, 2025, Ramadan 2026, all time, or any custom range), customer segment, city, brand, category.

**Look:** soft mauve "frosted glass" theme (violet accent, striped highlights, translucent cards on a peach-to-lilac backdrop). Add `?theme=orange` to the URL for the first, orange design.

**Click to filter (cross-filtering):** every chart is a filter. Click a category, brand slice, product row, ABC bar, city bubble, segment or customer and the whole dashboard (all pages) recalculates for that selection. The chart you clicked keeps all its items and highlights your choice. Click a month or week on a time chart to drill into that period; the chart switches to a finer grain (year → month → day). Active selections show as chips above the page; click a chip to remove it, or **Clear all**.

| | |
|---|---|
| ![Spotlight](docs/screenshots/spotlight_hlelem_ramadan.png) | ![Products](docs/screenshots/products.png) |
| ![Customers](docs/screenshots/customers.png) | ![Overview](docs/screenshots/overview.png) |
| ![Regions](docs/screenshots/regions.png) | ![Customers at risk](docs/screenshots/risk.png) |
| ![Forecast](docs/screenshots/forecast.png) | ![Cross-sell](docs/screenshots/crosssell.png) |

## Run it

```bash
pip install -r requirements-dev.txt && playwright install chromium
make pipeline      # simulate sources -> extract -> dbt build (81 tests) -> export   (~3 min)
make dashboard     # production build in dashboard/dist
make test          # 63 Python tests: unit, data (raw vs warehouse vs files), browser (8 pages, desktop + phone, security, author credit)
make dev           # hot-reload dashboard on http://localhost:5173
make docs          # dbt docs with the lineage graph
```

The clean data is committed (`data/clean/*.parquet`, `dashboard/public/data/`), so the dashboard also runs without the pipeline.
Raw exports are generated (`data/raw/`, ignored by git); `data/sample/` holds short excerpts of every source file.

**Add a pack photo:** save it as `assets/packs/<name>.webp`, add a row to `transform/seeds/product_photos.csv`, run `make transform export`.

## Design decisions

- **Raw layer stays text.** SAP writes `1.234,50-` and `05.03.2026`; every conversion is a visible, tested macro (`sap_number`, `sap_date`) instead of a silent pandas cast.
- **DuckDB + dbt** gives a real warehouse workflow (layers, tests, docs, lineage) with zero infrastructure; switching the adapter to Postgres or Snowflake keeps the SQL.
- **Revenue from the invoice, product and cost from SAP.** Each system is the source of truth for what it owns, so discounts, credit notes and voids land correctly.
- **DuckDB-WASM in the browser.** Filters re-run SQL on 173k rows client-side, so a static GitHub Pages site behaves like a BI tool. The browser reads gzip CSV, which DuckDB reads without downloading an extension.
- **Deterministic simulator** (fixed seed): CI rebuilds the exact same numbers on every run.

## Structure

```
source_simulator/generate.py   fictional SAP + Lexware exports with 10 planted issues
extract/run.py                 land raw files in DuckDB (raw.*), load log, layout guards
transform/                     dbt project: staging · intermediate · marts, seeds, 81 tests, macros
export/export_dashboard.py     clean Parquet + dashboard data
dashboard/                     React + TypeScript app (DuckDB-WASM, ECharts, three.js)
data/clean/                    the clean data set (Parquet)
data/sample/                   excerpts of the raw exports
tests/unit · data · e2e        cleaning rules · raw vs warehouse vs files · the site in a real browser
tools/make_data_dictionary.py  docs/data_dictionary.md from the dbt schema files
docs/                          pipeline & governance, dashboard guide, data dictionary, data issues, screenshots
.github/workflows/             lint, all tests, pipeline, build, deploy to GitHub Pages
```

Designed & built by **Jamel Eddine Bakouch** · Data Analyst / Data Engineer · SAP SAC Consultant · [LinkedIn](https://www.linkedin.com/in/jamell-eddine-bakouch/) · [GitHub](https://github.com/jamel-eddine-bakouch)

## Licence

MIT with an attribution requirement: you may use, change and share this project, but any copy or deployment must keep the visible credit *"Designed & built by Jamel Eddine Bakouch"* with the LinkedIn link in the dashboard. See [LICENSE](LICENSE).
