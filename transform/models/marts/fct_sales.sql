-- One row per invoice or credit-note line: the single source of truth for revenue and margin
select
    voucher_line_id                    as sales_line_id,
    voucher_date                       as invoice_date,
    voucher_number                     as invoice_number,
    voucher_type                       as document_type,
    customer_key,
    material_id                        as product_key,
    sap_order_id,
    case when match_method = 'lexware_only' then 'Lexware only' else 'SAP + Lexware' end as source_system,
    match_method                       as order_match_method,
    round(quantity_cartons, 3)         as quantity_cartons,
    round(quantity_pieces, 0)          as quantity_pieces,
    round(net_revenue, 2)::decimal(18, 2)   as net_revenue,
    round(cost_of_goods, 2)::decimal(18, 2) as cost_of_goods,
    -- profit from the two rounded amounts, so revenue − cost = profit holds to the cent on every line
    (round(net_revenue, 2) - round(cost_of_goods, 2))::decimal(18, 2) as gross_profit
from {{ ref('int_sales_lines') }}
