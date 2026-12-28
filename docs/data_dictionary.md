# Data dictionary

Generated from the dbt schema files by `tools/make_data_dictionary.py`. Do not edit by hand.

## Marts (clean data for the dashboard and analysts)

### `fct_sales` · 173,649 rows

One row per invoice line or credit-note line (grain). Net revenue comes from the Lexware invoice; product, quantity in cartons and standard cost come from SAP. Voided invoices are excluded, credit notes are negative, the SAP test customer is excluded. Revenue reconciles to Lexware to the cent (singular test assert_revenue_reconciles).

**owner:** Sales analytics · **source of truth:** revenue: Lexware · product, quantity, cost: SAP · **refresh:** daily

| Column | Type | Description | Tests |
|---|---|---|---|
| `sales_line_id` | VARCHAR | Surrogate key, Lexware voucher line id. Unique per row. | unique; not_null |
| `invoice_date` | DATE | Voucher date of the invoice or credit note (Lexware voucherDate, Europe/Berlin). | not_null |
| `invoice_number` | VARCHAR | Lexware voucher number, RE… for invoices and GS… for credit notes. | not_null |
| `document_type` | VARCHAR | invoice or creditnote. Credit notes carry negative revenue and quantity. | accepted_values (invoice, creditnote) |
| `customer_key` | VARCHAR | Conformed customer key (SAP customer number, or ONLINE for the online shop). See dim_customer. | not_null; relationships → dim_customer |
| `product_key` | VARCHAR | Conformed product key (SAP material number). See dim_product. | not_null; relationships → dim_product |
| `sap_order_id` | VARCHAR | SAP sales order (VBELN, 10 digits) the invoice was matched to. Empty for online-shop invoices. |  |
| `source_system` | VARCHAR | 'SAP + Lexware' when the invoice was matched to an SAP order, 'Lexware only' for online-shop invoices. | accepted_values (SAP + Lexware, Lexware only) |
| `order_match_method` | VARCHAR | How the invoice was tied to SAP. remark_reference (SAP number found in the remark), customer_date_amount (fallback), lexware_only. | accepted_values (remark_reference, customer_date_amount, lexware_only) |
| `quantity_cartons` | DOUBLE | Quantity in cartons. Lexware lines invoiced in pieces are converted with the SAP unit conversion (MARM). | not_null |
| `quantity_pieces` | DOUBLE | Quantity in single packs (cartons × pieces per carton). |  |
| `net_revenue` | DECIMAL(18,2) | Net line amount in EUR after discounts, before VAT. Negative for credit notes. | not_null |
| `cost_of_goods` | DECIMAL(18,2) | Quantity × SAP standard cost per carton (MBEW) of the invoice's fiscal year. | not_null |
| `gross_profit` | DECIMAL(18,2) | net_revenue − cost_of_goods. | not_null |

### `dim_customer` · 191 rows

One row per customer, merged across SAP (KNA1) and Lexware contacts, plus one row for the online shop.

**owner:** Sales operations · **source of truth:** keys, address: SAP · name: Lexware · segment: SAP account group + seed customer_segments

| Column | Type | Description | Tests |
|---|---|---|---|
| `customer_key` | VARCHAR | SAP customer number (KUNNR, 10 digits) or ONLINE. | unique; not_null |
| `customer_name` | VARCHAR | Company name, Lexware spelling first (as on the invoice), SAP name otherwise. | not_null |
| `segment` | VARCHAR | Customer account group from SAP KNA1-KTOKD (Z001–Z004), translated with the seed customer_segments. | not_null; accepted_values (Maghreb grocer, Oriental supermarket, Restaurant & catering, Wholesaler, Online shop) |
| `city` | VARCHAR | City with spellings unified by the seed city_aliases (e.g. "Frankfurt a.M." → "Frankfurt am Main"). | not_null |
| `state` | VARCHAR | German federal state of the city. |  |
| `lat` | DOUBLE | City latitude for the map (from city_aliases). Empty only for the online shop. |  |
| `lon` | DOUBLE | City longitude for the map. |  |
| `postal_code` | VARCHAR | Postcode from SAP. |  |
| `vat_id` | VARCHAR | EU VAT ID (business identifier, used for matching). May be empty. |  |
| `source_systems` | VARCHAR | Systems the customer exists in. |  |
| `first_invoice` | DATE | Date of the first invoice. |  |
| `last_invoice` | DATE | Date of the latest invoice. |  |
| `status` | VARCHAR | lost = no invoice for more than 90 days before the latest data date; otherwise active. | accepted_values (active, lost, no sales) |

### `dim_product` · 28 rows

One row per product (SAP material), with Lexware article mapping, brand, category and pack photo.

**owner:** Purchasing · **source of truth:** SAP material master (MARA, MAKT, MARM)

| Column | Type | Description | Tests |
|---|---|---|---|
| `product_key` | VARCHAR | SAP material number (MATNR, 18 digits). | unique; not_null |
| `product_code` | VARCHAR | Short readable code used in the dashboard (e.g. W-HLE = Warda Hlelem). | unique; not_null |
| `product_name` | VARCHAR | English product name. | not_null |
| `product_name_de` | VARCHAR | German material text from SAP MAKT. |  |
| `brand` | VARCHAR | Warda, Randa or the house brand Medina Select. | not_null |
| `category` | VARCHAR | Product category (Pasta, Couscous, Olive oil, Tuna, Sardines, Harissa, Dates, Pantry). | not_null |
| `ean` | VARCHAR | EAN / GTIN of the single pack. | unique |
| `pieces_per_carton` | DOUBLE | Packs per carton (SAP MARM). Used to convert pieces to cartons. | not_null |
| `carton_gross_kg` | DECIMAL(18,3) | Gross weight of one carton in kg. |  |
| `photo_file` | VARCHAR | Pack photo in dashboard/public/packs (seed product_photos). Empty = placeholder pack in the dashboard. |  |
| `has_photo` | BOOLEAN | true when a pack photo exists. |  |

### `dim_date` · 1,186 rows

Calendar 2024-01-01 to 2027-03-31 with ISO weeks and the Ramadan calendar (seed ramadan_calendar).

**owner:** Sales analytics

| Column | Type | Description | Tests |
|---|---|---|---|
| `date_day` | DATE | The calendar day. | unique; not_null |
| `is_ramadan` | BOOLEAN | Day falls inside Ramadan. |  |
| `is_pre_ramadan` | BOOLEAN | One of the three weeks before Ramadan, when shops stock up. |  |

### `fct_plan` · 96 rows

Monthly net revenue plan 2026 per category (seed sales_plan_2026, owned by sales management).

**owner:** Sales management · **source of truth:** seed sales_plan_2026

| Column | Type | Description | Tests |
|---|---|---|---|
| `plan_month` | DATE | First day of the plan month. | not_null |
| `category` | VARCHAR | Product category, same values as dim_product.category. | not_null; relationships → dim_product |
| `plan_net_eur` | DOUBLE | Planned net revenue in EUR. | not_null |

### `mart_data_quality` · 18 rows

One row per pipeline check (what was extracted, cleaned, matched, reconciled). Monitored by the data team; not shown in the dashboard.

**owner:** Data engineering

| Column | Type | Description | Tests |
|---|---|---|---|
| `stage` | VARCHAR | extract, clean, match or reconcile. | accepted_values (extract, clean, match, reconcile) |
| `check_name` | VARCHAR | What was counted. | unique; not_null |
| `value` | DECIMAL(38,2) | The count (or EUR amount for the reconciliation row). | not_null |
| `detail` | VARCHAR | Short explanation. |  |

## Intermediate (matching)

### `int_product_map` · 28 rows

Maps every Lexware article to an SAP material: GTIN = EAN first, product title as fallback.

| Column | Type | Description | Tests |
|---|---|---|---|
| `material_id` | VARCHAR |  | not_null |

### `int_customer_map` · 191 rows

Maps every Lexware contact to an SAP customer: VAT ID first, normalised name + postcode as fallback; online shop → ONLINE.

| Column | Type | Description | Tests |
|---|---|---|---|
| `customer_key` | VARCHAR |  | not_null |

### `int_voucher_order_match` · 32,385 rows

Ties every Lexware invoice to its SAP order: remark reference first, then customer + date (0–5 days) + amount (±6 %); online shop marked lexware_only; anything left is kept as unmatched.

| Column | Type | Description | Tests |
|---|---|---|---|
| `voucher_id` | VARCHAR |  | unique; not_null |
| `match_method` | VARCHAR |  | accepted_values (remark_reference, customer_date_amount, lexware_only, unmatched) |

### `int_sales_lines` · 173,649 rows

Invoice and credit-note lines enriched with the SAP product, cartons (pieces converted via MARM) and the standard cost of the invoice's fiscal year.

| Column | Type | Description | Tests |
|---|---|---|---|
| `voucher_line_id` | VARCHAR |  | unique; not_null |
| `material_id` | VARCHAR |  | not_null |

## Staging (typed, one model per source table)

### `stg_sap__customers` · 191 rows

SAP customer master (KNA1): keys padded, names trimmed, city spellings unified with the city_aliases seed, test customer flagged.

| Column | Type | Description | Tests |
|---|---|---|---|
| `sap_customer_id` | VARCHAR |  | unique; not_null |
| `city_recognised` | BOOLEAN |  | accepted_values (True) |

### `stg_sap__materials` · 28 rows

SAP material master (MARA + MAKT + MARM): EAN, texts, pieces per carton.

| Column | Type | Description | Tests |
|---|---|---|---|
| `material_id` | VARCHAR |  | unique; not_null |
| `ean` | VARCHAR |  | unique; not_null |

### `stg_sap__order_headers` · 24,826 rows

SAP sales order headers (VBAK): German dates parsed, order type (TA order, RE return).

| Column | Type | Description | Tests |
|---|---|---|---|
| `sap_order_id` | VARCHAR |  | unique; not_null |
| `order_date` | DATE |  | not_null |

### `stg_sap__order_items` · 160,425 rows

SAP order items (VBAP) from 36 overlapping monthly files: deduplicated per order + item, SAP numbers (1.234,50-) parsed, rejected items flagged.

| Column | Type | Description | Tests |
|---|---|---|---|
| `order_item_id` | VARCHAR |  | unique; not_null |
| `sap_order_id` | VARCHAR |  | relationships → stg_sap__order_headers |

### `stg_lexware__vouchers` · 32,551 rows

Lexware invoice and credit-note headers: dates, status (voided flagged), sign (+1 invoice, −1 credit note), SAP order number extracted from the remark in its 4 spellings.

| Column | Type | Description | Tests |
|---|---|---|---|
| `voucher_id` | VARCHAR |  | unique; not_null |
| `voucher_number` | VARCHAR |  | unique |

### `stg_lexware__voucher_lines` · 174,677 rows

Lexware voucher lines: unit names unified (Karton / Krt. / Stück), net amounts.

| Column | Type | Description | Tests |
|---|---|---|---|
| `unit` | VARCHAR |  | not_null |

### `stg_sap__standard_costs` · 84 rows

SAP standard cost per carton and fiscal year (MBEW).

| Column | Type | Description | Tests |
|---|---|---|---|
| `material_id` | VARCHAR |  | not_null |
| `standard_cost_per_carton` | DOUBLE |  | not_null |

### `stg_lexware__contacts` · 191 rows

Lexware contacts (customers): company name, normalised name key, VAT ID, postcode. Business data only, no contact persons, e-mails or phone numbers are loaded.

| Column | Type | Description | Tests |
|---|---|---|---|
| `contact_id` | VARCHAR |  | unique; not_null |

### `stg_lexware__articles` · 28 rows

Lexware articles with GTIN, article number and a normalised title key for matching.

| Column | Type | Description | Tests |
|---|---|---|---|
| `article_id` | VARCHAR |  | unique; not_null |

## Business-rule tests (transform/tests)

| Test | Rule |
|---|---|
| `assert_b2b_customers_on_map` | Every B2B customer has map coordinates (an unknown city spelling would drop it from the map and the regions page) |
| `assert_dates_inside_data_window` | No sales before the first export or after the latest Lexware voucher (catches date-parsing errors such as swapped day and month) |
| `assert_document_signs` | Invoices never carry negative revenue or quantity, credit notes never positive |
| `assert_invoice_lines_sum_to_header` | Line amounts of every Lexware voucher add up to its header net total |
| `assert_no_order_item_duplicates_left` | select order_item_id from {{ ref('stg_sap__order_items') }} group by 1 having count(*) > 1 |
| `assert_plan_complete` | The 2026 plan must have exactly one row per category and month, for every category sold |
| `assert_product_margin_plausible` | Gross margin per product must stay between 5 % and 60 %: outside that, a unit conversion or a standard cost is wrong |
| `assert_revenue_reconciles` | Revenue in the model must equal what Lexware invoiced (valid invoices minus credit notes), to the cent |
| `assert_unmatched_b2b_invoices_below_1pct` | B2B invoices that could not be tied to an SAP order must stay below 1 % |
