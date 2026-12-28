with l as (
    select * from {{ source('raw', 'lexware_invoice_lines') }}
    union all
    select * from {{ source('raw', 'lexware_creditnote_lines') }}
)
select
    voucher_id || '-' || line_no                                 as voucher_line_id,
    voucher_id,
    cast(line_no as integer)                                     as line_no,
    article_id,
    line_name,
    try_cast(quantity as decimal(18, 3))                         as quantity,
    case when unit_name in ('Karton', 'Krt.') then 'carton'
         when unit_name = 'Stück' then 'piece' end              as unit,
    unit_name                                                    as unit_raw,
    try_cast(unit_net_price as decimal(18, 4))                   as unit_net_price,
    try_cast(line_net_amount as decimal(18, 2))                  as line_net_amount
from l
