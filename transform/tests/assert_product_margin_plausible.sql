-- Gross margin per product must stay between 5 % and 60 %: outside that, a unit conversion or a standard cost is wrong
select p.product_code, sum(f.gross_profit) / nullif(sum(f.net_revenue), 0) as margin
from {{ ref('fct_sales') }} f join {{ ref('dim_product') }} p using (product_key)
group by 1
having margin < 0.05 or margin > 0.60
