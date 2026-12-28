-- Invoice and credit-note lines with product, customer, cartons, pieces, revenue and SAP standard cost
with l as (select * from {{ ref('stg_lexware__voucher_lines') }}),
v as (select * from {{ ref('int_voucher_order_match') }}),
pm as (select * from {{ ref('int_product_map') }}),
mat as (select * from {{ ref('stg_sap__materials') }}),
cost as (select * from {{ ref('stg_sap__standard_costs') }})
select
    l.voucher_line_id,
    v.voucher_id, v.voucher_number, v.voucher_type, v.voucher_date,
    v.customer_key, v.sap_order_id, v.match_method,
    pm.material_id, pm.match_method                                        as product_match_method,
    l.unit_raw,
    case when l.unit = 'piece' then l.quantity / mat.pieces_per_carton else l.quantity end * v.sign as quantity_cartons,
    case when l.unit = 'piece' then l.quantity else l.quantity * mat.pieces_per_carton end * v.sign as quantity_pieces,
    l.line_net_amount * v.sign                                             as net_revenue,
    case when l.unit = 'piece' then l.quantity / mat.pieces_per_carton else l.quantity end * v.sign
        * cost.standard_cost_per_carton                                    as cost_of_goods
from l
join v using (voucher_id)
left join pm using (article_id)
left join mat on mat.material_id = pm.material_id
left join cost on cost.material_id = pm.material_id and cost.fiscal_year = year(v.voucher_date)
