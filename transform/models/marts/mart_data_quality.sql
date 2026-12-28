-- What the pipeline found and fixed, one row per check. Monitored by the data team (not shown in the dashboard).
with
vbap_raw   as (select count(*) n from {{ source('raw', 'sap_vbap') }}),
vbap_clean as (select count(*) n, sum(duplicate_copies_dropped) dup, sum(case when is_rejected then 1 else 0 end) rej from {{ ref('stg_sap__order_items') }}),
cust       as (select count(*) n, sum(case when city_was_fixed then 1 else 0 end) city_fix, sum(case when is_test_customer then 1 else 0 end) test from {{ ref('stg_sap__customers') }}),
test_orders as (select count(*) n from {{ ref('stg_sap__order_headers') }} o join {{ ref('stg_sap__customers') }} c using (sap_customer_id) where c.is_test_customer),
vouch      as (select count(*) n, sum(case when is_voided then 1 else 0 end) voided, sum(case when voucher_type = 'creditnote' then 1 else 0 end) credits,
                      sum(case when sap_order_ref is null then 1 else 0 end) no_ref from {{ ref('stg_lexware__vouchers') }}),
om         as (select match_method, count(*) n from {{ ref('int_voucher_order_match') }} group by 1),
pm         as (select match_method, count(*) n from {{ ref('int_product_map') }} group by 1),
cm         as (select match_method, count(*) n from {{ ref('int_customer_map') }} group by 1),
units      as (select count(*) n from {{ ref('stg_lexware__voucher_lines') }} where unit = 'piece'),
rec        as (select (select sum(total_net * sign) from {{ ref('stg_lexware__vouchers') }} where not is_voided) as lex_total,
                      (select sum(net_revenue) from {{ ref('fct_sales') }}) as fact_total)
select * from (values
    ('extract',  'SAP order items exported',                 (select n from vbap_raw),      'rows in 36 monthly VBAP files'),
    ('clean',    'Duplicate order items removed',           (select dup from vbap_clean),  'monthly exports overlap by two days'),
    ('clean',    'Rejected order items (not invoiced)',     (select rej from vbap_clean),  'SAP rejection reason ABGRU set'),
    ('clean',    'Test customer orders excluded',           (select n from test_orders),   'customer TEST KUNDE in KNA1'),
    ('clean',    'City spellings unified',                  (select city_fix from cust),   'e.g. Frankfurt a.M. -> Frankfurt am Main'),
    ('extract',  'Lexware vouchers read',                   (select n from vouch),         'invoices + credit notes from the API'),
    ('clean',    'Voided invoices excluded',                (select voided from vouch),    'status voided, re-issued with a new number'),
    ('clean',    'Credit notes booked as negative revenue', (select credits from vouch),   'returns, SAP order type RE'),
    ('clean',    'Invoice lines converted from pieces',     (select n from units),         'unit Stück -> cartons via SAP MARM'),
    ('match',    'Invoices matched by remark reference',    coalesce((select n from om where match_method = 'remark_reference'), 0), 'SAP number found in 4 spellings'),
    ('match',    'Invoices matched by customer, date, amount', coalesce((select n from om where match_method = 'customer_date_amount'), 0), 'remark had no usable reference'),
    ('match',    'Online-shop invoices (Lexware only)',     coalesce((select n from om where match_method = 'lexware_only'), 0), 'no SAP order exists'),
    ('match',    'Invoices left unmatched',                 coalesce((select n from om where match_method = 'unmatched'), 0), 'kept, flagged for review'),
    ('match',    'Articles matched by GTIN',                coalesce((select n from pm where match_method = 'gtin'), 0), 'Lexware GTIN = SAP EAN'),
    ('match',    'Articles matched by title',               coalesce((select n from pm where match_method = 'title'), 0), 'GTIN missing in Lexware'),
    ('match',    'Customers matched by VAT ID',             coalesce((select n from cm where match_method = 'vat_id'), 0), 'different customer numbers in each system'),
    ('match',    'Customers matched by name + postcode',    coalesce((select n from cm where match_method = 'name_and_zip'), 0), 'VAT ID missing, names spelled differently'),
    ('reconcile','Revenue difference Lexware vs model (EUR)', (select round(abs(lex_total - fact_total), 2) from rec), 'should be 0')
) t(stage, check_name, value, detail)
