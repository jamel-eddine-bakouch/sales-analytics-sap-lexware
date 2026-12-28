# Data issues and how the pipeline handles them

The source simulator plants ten problems that real SAP and Lexware exports have. Each one is fixed in a named
dbt model and counted in `marts.mart_data_quality`, which the data team monitors (the dashboard itself stays focused on sales).

| # | Issue in the source data | Where it is handled | How | Count (current run) |
|---|---|---|---|---|
| 1 | Monthly VBAP exports overlap by two days, so order items arrive twice | `stg_sap__order_items` | `row_number()` per `VBELN`+`POSNR`, keep the first copy; a test asserts no duplicates remain | 9,267 rows removed |
| 2 | Rejected order items (`ABGRU` set) are never invoiced | `stg_sap__order_items` | flagged `is_rejected`; revenue comes from Lexware, so they never inflate sales | 1,918 items |
| 3 | The SAP order number hides in the Lexware remark, written 4 ways (`SAP 0000123456`, `Auftrag 123456`, `AB-Nr. 123456`, `SO-123456`) or missing | `stg_lexware__vouchers`, `int_voucher_order_match` | regex extracts and zero-pads the number; when it is missing, match on customer + date (0–5 days) + amount (±6 %) | 24,082 by remark, 740 by fallback, 0 unmatched |
| 4 | Customer numbers differ between systems; names spelled differently (`ß`/`ss`, legal form dropped, case); some VAT IDs missing | `int_customer_map` | match on VAT ID first, then on a normalised name key + postcode | 158 by VAT ID, 32 by name + postcode |
| 5 | Cities spelled several ways (`Frankfurt a.M.`, `FRANKFURT`, `Muenchen`…) | `stg_sap__customers` | accent-free key joined to the `city_aliases` seed, which also adds coordinates; a test fails on any unknown spelling | 104 fixed |
| 6 | Lexware articles without GTIN; some lines invoiced in pieces (`Stück`) instead of cartons | `int_product_map`, `int_sales_lines` | GTIN = SAP EAN, else article title = SAP English text; pieces → cartons with SAP `MARM` | 25 by GTIN, 3 by title; 21,447 lines converted |
| 7 | Voided invoices (re-issued with a new number); returns as SAP order type `RE` with a Lexware credit note | `stg_lexware__vouchers` | voided vouchers excluded; credit notes booked with sign −1 | 166 voided, 364 credit notes |
| 8 | A test customer with test orders in SAP | `stg_sap__customers` | `is_test_customer` flag, excluded from `dim_customer` and matching | 4 orders |
| 9 | Online-shop sales exist only in Lexware (no SAP order) | `int_voucher_order_match` | kept as `lexware_only`, mapped to one collective customer "Online shop" | 7,563 invoices |
| 10 | Invoice prices differ from order prices (agreed discounts) | `fct_sales` | revenue is always the invoiced amount; SAP supplies product, quantity and standard cost (`MBEW`) | — |

## Reconciliation

`tests/assert_revenue_reconciles.sql` checks that revenue in `fct_sales` equals what Lexware invoiced
(valid invoices minus credit notes), **to the cent**. Further singular tests check that each voucher's lines add up
to its header, that no duplicate order item survives, and that fewer than 1 % of B2B invoices stay unmatched.
A second, independent reconciliation in `tests/data/test_outputs.py` re-adds the raw Lexware JSON in Python, without dbt,
and compares it per year with the files the dashboard reads. See [DATA_PIPELINE.md](DATA_PIPELINE.md#6-validation-four-layers-of-tests).
