with s as (select * from {{ ref('stg_sap__customers') }} where not is_test_customer),
lex as (select customer_key, min(company_name) as company_name from {{ ref('int_customer_map') }} where customer_key is not null group by 1),
sales as (select customer_key, min(voucher_date) as first_invoice, max(voucher_date) as last_invoice from {{ ref('int_sales_lines') }} group by 1),
geo as (select distinct city, state, lat, lon from {{ ref('city_aliases') }}),
b2b as (
    select s.sap_customer_id as customer_key, coalesce(lex.company_name, s.customer_name_sap) as customer_name, s.segment,
           s.city, geo.state, geo.lat, geo.lon, s.postal_code, s.vat_id, 'SAP + Lexware' as source_systems
    from s left join lex on lex.customer_key = s.sap_customer_id left join geo on geo.city = s.city
),
online as (
    select 'ONLINE', 'Online shop (B2C customers)', 'Online shop', 'Germany-wide', null, null, null, null, null, 'Lexware only'
),
allc as (select * from b2b union all select * from online)
select allc.*, sales.first_invoice, sales.last_invoice,
       case when sales.last_invoice is null then 'no sales'
            when sales.last_invoice < (select max(voucher_date) from {{ ref('int_sales_lines') }}) - 90 then 'lost'
            else 'active' end as status
from allc left join sales using (customer_key)
