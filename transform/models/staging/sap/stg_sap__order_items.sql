-- The monthly VBAP exports overlap by two days, so the same item can arrive twice. Keep one copy.
with src as (
    select *,
           row_number() over (partition by vbeln, posnr order by _source_file, _row_number) as copy_no,
           count(*)     over (partition by vbeln, posnr)                                    as copies
    from {{ source('raw', 'sap_vbap') }}
)
select
    vbeln || '-' || posnr                as order_item_id,
    vbeln                                as sap_order_id,
    posnr                                as item_no,
    matnr                                as material_id,
    {{ sap_number('kwmeng') }}           as quantity_cartons,
    vrkme                                as sales_unit,
    {{ sap_number('netpr') }}            as net_price_per_carton,
    {{ sap_number('netwr') }}            as item_net_value,
    nullif(trim(abgru), '')              as rejection_reason,
    nullif(trim(abgru), '') is not null  as is_rejected,
    copies - 1                           as duplicate_copies_dropped,
    _source_file
from src
where copy_no = 1
