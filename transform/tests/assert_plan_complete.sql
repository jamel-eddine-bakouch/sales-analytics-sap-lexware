-- The 2026 plan must have exactly one row per category and month, for every category sold
with expected as (
    select c.category, m.plan_month
    from (select distinct category from {{ ref('dim_product') }}) c
    cross join (select distinct month_start as plan_month from {{ ref('dim_date') }} where year = 2026) m
)
select e.category, e.plan_month, count(p.plan_net_eur) as rows_found
from expected e left join {{ ref('fct_plan') }} p using (category, plan_month)
group by 1, 2
having count(p.plan_net_eur) <> 1
