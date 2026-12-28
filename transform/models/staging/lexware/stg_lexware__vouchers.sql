-- Invoices and credit notes in one shape. The SAP order number hides in the free-text remark,
-- written four different ways ("SAP 0000123456", "Auftrag 123456", "AB-Nr. 123456", "SO-123456").
with v as (
    select * from {{ source('raw', 'lexware_invoices') }}
    union all
    select * from {{ source('raw', 'lexware_creditnotes') }}
)
select
    voucher_id,
    voucher_type,
    voucher_number,
    cast(substr(voucher_date, 1, 10) as date)                    as voucher_date,
    voucher_status,
    voucher_status = 'voided'                                    as is_voided,
    contact_id,
    remark,
    nullif(lpad(regexp_extract(remark, '(?:SAP|Auftrag|AB-Nr\.|SO-)\s*(\d{6,10})', 1), 10, '0'), '0000000000') as sap_order_ref,
    case when voucher_type = 'creditnote' then -1 else 1 end     as sign,
    try_cast(total_net as decimal(18, 2))                        as total_net,
    try_cast(total_gross as decimal(18, 2))                      as total_gross
from v
