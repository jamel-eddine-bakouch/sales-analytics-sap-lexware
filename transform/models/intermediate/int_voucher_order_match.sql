-- Every valid Lexware voucher gets its SAP order: from the remark if it points to a real order,
-- otherwise by customer + date + amount (invoice within 0-5 days of the order, amount within 6 %).
with v as (
    select v.*, cm.customer_key
    from {{ ref('stg_lexware__vouchers') }} v
    left join {{ ref('int_customer_map') }} cm using (contact_id)
    where not v.is_voided
),
o as (select * from {{ ref('stg_sap__order_headers') }}),
by_ref as (
    select v.voucher_id, o.sap_order_id, 'remark_reference' as match_method
    from v join o on o.sap_order_id = v.sap_order_ref
),
fallback as (
    select v.voucher_id, o.sap_order_id, 'customer_date_amount' as match_method,
           row_number() over (partition by v.voucher_id order by abs(v.voucher_date - o.order_date), abs(v.total_net - abs(o.order_net_value))) as rk
    from v
    join o on o.sap_customer_id = v.customer_key
          and v.voucher_date - o.order_date between 0 and 5
          and abs(v.total_net - abs(o.order_net_value)) <= 0.06 * abs(o.order_net_value)
          and o.is_return = (v.voucher_type = 'creditnote')
    where v.voucher_id not in (select voucher_id from by_ref)
)
select v.voucher_id, v.voucher_number, v.voucher_type, v.voucher_date, v.customer_key, v.sign,
       coalesce(r.sap_order_id, f.sap_order_id) as sap_order_id,
       case when r.sap_order_id is not null then 'remark_reference'
            when f.sap_order_id is not null then 'customer_date_amount'
            when v.customer_key = 'ONLINE' then 'lexware_only'
            else 'unmatched' end as match_method
from v
left join by_ref r using (voucher_id)
left join (select * from fallback where rk = 1) f using (voucher_id)
