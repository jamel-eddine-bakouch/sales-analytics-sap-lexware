-- B2B invoices that could not be tied to an SAP order must stay below 1 %
with m as (select * from {{ ref('int_voucher_order_match') }} where customer_key <> 'ONLINE' or customer_key is null)
select count(*) filter (where match_method = 'unmatched') * 1.0 / count(*) as share_unmatched
from m having share_unmatched > 0.01
