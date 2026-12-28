select plan_month, category, plan_net_eur from {{ ref('sales_plan_2026') }}
