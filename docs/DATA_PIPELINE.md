# From SAP and Lexware exports to a trusted dashboard

How the data in this project travels, step by step: **export → extract → clean → match → model → validate → publish**,
and the **data governance** rules around it. Every number below comes from the current run of the pipeline.

> The company and all data are fictional and simulated (`source_simulator/`), but the exports copy the real formats:
> SAP SE16N text files in Windows-1252 with German number and date formats, and paged JSON from the Lexware Office API.

```mermaid
flowchart LR
  A["1 · Export<br/>SAP SE16N files<br/>Lexware API pages"] --> B["2 · Extract<br/>raw.* as text<br/>contracts + load log"]
  B --> C["3 · Clean<br/>dbt staging<br/>types · dedupe · flags"]
  C --> D["4 · Match<br/>dbt intermediate<br/>orders · customers · products"]
  D --> E["5 · Model<br/>dbt marts<br/>star schema"]
  E --> F["6 · Validate<br/>81 dbt tests<br/>55 Python tests"]
  F --> G["7 · Publish<br/>Parquet + dashboard<br/>GitHub Pages"]
  F -. any failure .-> X(("stop:<br/>nothing<br/>deployed"))
```

| Step | Code | Command | Result |
|---|---|---|---|
| 1 Export | `source_simulator/generate.py` | `make data` | 42 SAP files, 68 Lexware JSON pages in `data/raw/` |
| 2 Extract | `extract/run.py` | `make extract` | 13 raw tables + `raw._load_log` in `data/warehouse.duckdb` |
| 3–5 Clean, match, model | `transform/` (dbt) | `make transform` | 9 staging views, 4 intermediate and 6 mart tables, 81 data tests |
| 6 Validate | `transform/tests/`, `tests/` | `make transform test` | dbt tests during the build, Python tests after it |
| 7 Publish | `export/export_dashboard.py`, `dashboard/` | `make export dashboard` | `data/clean/*.parquet`, `dashboard/dist`, live site |

`make pipeline` runs steps 1–5 and the export in about 2½ minutes; GitHub Actions runs everything on every push.

---

## 1. Export: getting the data out of the source systems

| System | What is exported | Format | How (in a real company) |
|---|---|---|---|
| **SAP S/4HANA** (ERP: orders, products, costs) | `KNA1` customers, `MARA` + `MAKT` products and texts, `MARM` unit conversions, `MBEW` standard costs, `VBAK` order headers, `VBAP` order items (one file per month) | `;`-separated text, Windows-1252, `05.03.2026` dates, `1.234,50` numbers, trailing minus `12,50-`, keys zero-padded | Transaction **SE16N** → table → download as text, run as a scheduled job. The same contract works for a later switch to CDS views / OData. |
| **Lexware Office** (invoicing: invoices, credit notes) | contacts, articles, invoices, credit notes | Paged JSON (`content`, `totalPages`, `totalElements`), one file per page | Lexware Office REST API with an API key, every page saved as it came. |

Rules for the export:

- **Nothing is changed on the way out.** Files are saved exactly as the source delivers them, so any later question can be answered from the original.
- **Monthly order files may overlap** (here by two days) so that no order is lost at a month boundary; the overlap is removed later, on purpose and visibly.
- `data/sample/` keeps a short excerpt of every file type for reviewers; the full raw files are generated, not committed.

## 2. Extract: landing the files, with contracts

`extract/run.py` loads every file into the `raw` schema of DuckDB.

- **Everything stays text.** `1.234,50-` is stored as `1.234,50-`. Conversions happen in dbt, where they are visible and tested, not in a silent pandas cast.
- **Data contracts at the door.** Each SAP table has a list of expected columns (`SAP_TABLES`): a missing or renamed column stops the load with a clear message. Each Lexware folder must hold exactly `totalElements` records: an interrupted download stops the load.
- **Lineage columns.** Every raw row keeps its source file; `raw._load_log` records source, table, file, SHA-256 hash and load time for all **110 files**.
- **Encoding** is fixed per source (cp1252 for SAP, UTF-8 for Lexware), so `Öl`, `Großhandel` and `Épicerie` survive.

Tested by `tests/unit/test_extract.py` (layout change, text preservation, incomplete download) and `tests/data/test_outputs.py::test_every_raw_file_was_loaded_unchanged` (file count and hashes).

## 3. Clean: dbt staging (one model per source table)

| Model | What it fixes |
|---|---|
| `stg_sap__order_items` | 169,692 exported rows → **9,267 duplicates removed** (overlapping monthly files), SAP numbers parsed, **1,918 rejected items** flagged |
| `stg_sap__customers` | **104 city spellings unified** (`Frankfurt a.M.`, `FRANKFURT`, `Muenchen` …) with the `city_aliases` seed, which also adds coordinates; the test customer flagged (**4 test orders excluded**) |
| `stg_sap__materials`, `stg_sap__standard_costs`, `stg_sap__order_headers` | EAN, texts, pieces per carton, standard cost per fiscal year, order type (order / return) |
| `stg_lexware__vouchers` | **32,551 vouchers**; **166 voided invoices excluded**; **364 credit notes** get sign −1; the SAP order number is pulled out of the free-text remark in its 4 spellings |
| `stg_lexware__voucher_lines` | unit names unified (`Karton`, `Krt.`, `Stück`) |
| `stg_lexware__contacts`, `stg_lexware__articles` | name and title keys for matching; business data only |

The parsing rules live in small macros (`transform/macros/sap.sql`): `sap_number`, `sap_date`, `name_key`, `city_key`.
`tests/unit/test_cleaning_rules.py` runs the exact macro SQL against tricky inputs (`12,50-`, `32.01.2026`, `Großhandel` vs `Grosshandel`, `Köln` vs `Koln`, all 4 remark spellings).

## 4. Match: joining two systems that don't share keys

SAP and Lexware use different customer numbers, product codes and units. The intermediate models match them, best evidence first,
and record **how** each match was made:

| What | First rule | Fallback | Result |
|---|---|---|---|
| Invoice → SAP order (`int_voucher_order_match`) | SAP number found in the invoice remark | same customer, date 0–5 days later, amount within ±6 % | **24,082** by remark, **740** by fallback, **7,563** online-shop invoices (no SAP order exists), **0 unmatched** |
| Customer (`int_customer_map`) | VAT ID | normalised company name + postcode | **158** by VAT ID, **32** by name + postcode |
| Product (`int_product_map`) | Lexware GTIN = SAP EAN | normalised article title | **25** by GTIN, **3** by title |
| Units (`int_sales_lines`) | Lexware line in cartons | pieces → cartons with SAP `MARM` | **21,447** lines converted |

Nothing is silently dropped: an invoice that matches nothing is kept with `match_method = 'unmatched'`, and a test fails if more than 1 % of B2B invoices end up there.

## 5. Model: the star schema

| Table | Grain | Rows |
|---|---|---|
| `fct_sales` | one invoice or credit-note line | 173,649 |
| `dim_customer` | one customer (190 B2B + online shop) | 191 |
| `dim_product` | one product | 28 |
| `dim_date` | one day, with the Ramadan calendar, 2024-01-01 to 2027-03-31 | 1,186 |
| `fct_plan` | category × month, 2026 plan | 96 |
| `mart_data_quality` | one pipeline check (what was found and fixed) | 18 |

**Each system is the source of truth for what it owns:** revenue always comes from the Lexware invoice (so discounts, credit notes and voids are right);
product, quantity in cartons and standard cost come from SAP. Every column is described in the **[data dictionary](data_dictionary.md)**.

## 6. Validation: four layers of tests

A change is only published when **all** of them pass; in CI a single failure stops the deployment.

| Layer | Where | How many | What it proves |
|---|---|---|---|
| **Extract contracts** | `extract/run.py` | 7 SAP layouts + 4 Lexware folders | a changed export or a broken download fails loudly |
| **dbt schema tests** | `transform/models/*/schema.yml` | 71 | keys unique and not null, every fact points to an existing customer and product, only allowed values (document types, segments, match methods, statuses) |
| **dbt business-rule tests** | `transform/tests/*.sql` | 10 | see the table below |
| **Python tests** | `tests/` | 55 | cleaning rules, an independent reconciliation, exported files, the dashboard in a real browser |

Business rules checked by dbt on every build:

| Test | Rule |
|---|---|
| `assert_revenue_reconciles` | revenue in the model = valid Lexware invoices − credit notes, to the cent |
| `assert_invoice_lines_sum_to_header` | the lines of every Lexware voucher add up to its header total |
| `assert_no_order_item_duplicates_left` | no SAP order item survives twice |
| `assert_unmatched_b2b_invoices_below_1pct` | fewer than 1 % of B2B invoices may stay unmatched |
| `assert_document_signs` | invoices are never negative, credit notes never positive |
| `assert_dates_inside_data_window` | no sale before 2024 or after the latest voucher (catches swapped day and month) |
| `assert_product_margin_plausible` | every product's gross margin is between 5 % and 60 % (catches a wrong unit conversion or cost) |
| `assert_plan_complete` | the plan has exactly one row per category and month |
| `assert_b2b_customers_on_map` | every B2B customer has coordinates (an unknown city spelling would vanish from the map) |
| *(schema)* `city_recognised` | every SAP city spelling is known to the alias table |

Python tests (`make test`):

| Group | File | Tests | What it checks |
|---|---|---|---|
| Unit | `tests/unit/test_extract.py`, `test_cleaning_rules.py` | 30 | extractor contracts; the SQL macros and the remark regex on edge cases |
| Data | `tests/data/test_outputs.py` | 12 | **independent reconciliation**: the raw Lexware JSON is re-added in plain Python (no dbt, no SQL) and must equal the dashboard's data **per year, to the cent**; all 110 raw files loaded unchanged (hashes); the Parquet and gzip CSV files equal the warehouse row for row and cent for cent; the browser's join keeps every row with no gaps; revenue − cost = profit on every line; `meta.json` matches the data; no personal data in the clean layer |
| Browser | `tests/e2e/test_dashboard.py` | 13 | the built site in Chromium: all 8 pages render with no JavaScript error and no `NaN` / `undefined` on screen; the revenue KPI equals the data; clicking a category, a product row or a region changes the numbers to the right values; on a phone screen nothing is wider than the screen and no chart is squashed |

**What testing found and fixed in this project:** gross profit was rounded separately from cost, so 66 lines were one cent off (€1.36 in total).
`fct_sales` now computes profit from the two rounded amounts, and `test_gross_profit_is_revenue_minus_cost` keeps it exact.

The counts of what the pipeline found and fixed are stored in `marts.mart_data_quality`, so a drift (say, suddenly 5 % of invoices unmatched) is visible from one table.

## 7. Publish

`export/export_dashboard.py` writes the marts twice: as **Parquet** (`data/clean/`, the clean data deliverable for analysts) and as **gzip CSV**
plus `meta.json` for the dashboard. The dashboard (React, DuckDB-WASM, ECharts, three.js) loads these files and runs every chart as SQL **in the browser**,
so the published site needs no server and no database.

GitHub Actions (`.github/workflows/pipeline.yml`) on every push: lint → unit tests → full pipeline with dbt tests → data tests → dashboard build →
browser tests → deploy to GitHub Pages. Because the simulator uses a fixed seed, every run rebuilds exactly the same numbers.

---

## Data governance

How the project keeps data trustworthy, explainable and safe. In a real company these rules would be agreed with the data owners; here they are written down and enforced in code.

### Ownership and source of truth

| Data | Owner | Source of truth | Where it is used |
|---|---|---|---|
| Revenue, invoices, credit notes | Accounting | **Lexware** | `fct_sales.net_revenue` |
| Products, units, standard costs | Purchasing | **SAP** (MARA, MAKT, MARM, MBEW) | `dim_product`, `fct_sales.cost_of_goods` |
| Orders, customer master | Sales operations | **SAP** (VBAK, VBAP, KNA1) | matching, `dim_customer` |
| Customer segments, city aliases, Ramadan calendar | Sales analytics | seed files in `transform/seeds/`, versioned in git | `dim_customer`, `dim_date` |
| Sales plan 2026 | Sales management | seed `sales_plan_2026.csv` | `fct_plan`, targets |

Owner and source of truth are also stored as `meta` on every mart in dbt, so they show up in `dbt docs` and in the [data dictionary](data_dictionary.md).

### Definitions (one meaning per word)

| Term | Definition |
|---|---|
| Net revenue | invoiced line amount after discounts, before VAT; credit notes negative; voided invoices excluded |
| Gross profit / margin | net revenue − quantity × SAP standard cost; margin = gross profit ÷ net revenue |
| Active customer | B2B customer with at least one invoice in the selected period (the online shop is not counted) |
| Lost customer | no invoice for more than 90 days before the latest data date |
| Overdue customer | no order for more than twice the customer's usual gap between orders (median), at least 14 days |
| Target | same period last year × the growth the 2026 plan implies (plan 2026 ÷ actual 2025) |
| ABC class | A = products making the first 80 % of revenue, B = up to 95 %, C = the rest |
| Lift (cross-sell) | how much more often two products share an invoice than chance would give; 1.0 = chance |

The dashboard uses exactly these definitions; changing one means changing it here, in the dbt model and in the dashboard query in the same commit.

### Lineage

- File → raw table: `raw._load_log` (file, hash, load time).
- Raw → staging → intermediate → marts: the dbt graph (`make docs` opens it), with layers in separate schemas.
- Every fact row keeps how it was matched (`order_match_method`) and which system it came from (`source_system`), so any number on the dashboard can be traced back to an invoice and an SAP order.

### Quality gates

- Contracts at the door (extract), tests at every layer (dbt), independent checks after the build (Python), and the real page in a browser.
- **No deploy on red:** the GitHub Pages deployment depends on the build job, which fails on any test.
- Severity is "error" everywhere: there are no warnings to ignore.

### Privacy and security

- The data is **business-to-business**: company names, business addresses, VAT IDs. No contact persons, e-mail addresses, phone numbers or bank details are loaded into the clean layer; `test_no_personal_data_in_the_clean_layer` checks the columns and scans the exported customer file for e-mail addresses.
- No secrets in the repository: the simulator replaces the SAP connection and the Lexware API key. In production the key would come from the CI secret store.
- The live dashboard is public **only because the data is fictional**. With real data the same static site would sit behind the company's single sign-on, or be rebuilt per region so a regional manager only receives the data of their region.

### Change management and reproducibility

- Everything is code in git: SQL, tests, seeds, dashboard. A change is a pull request, and CI runs the full pipeline and every test on it before anything is merged.
- Versions are pinned in `requirements*.txt` and `dashboard/package-lock.json`; the simulator has a fixed seed, so the same commit always produces the same numbers.
- Raw exports can be regenerated at any time (`make data`), and the clean data is versioned with the code (`data/clean/*.parquet`).
