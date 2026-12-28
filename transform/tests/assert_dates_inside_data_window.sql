-- No sales before the first export or after the latest Lexware voucher (catches date-parsing errors such as swapped day and month)
select sales_line_id, invoice_date
from {{ ref('fct_sales') }}
where invoice_date < date '2024-01-01'
   or invoice_date > (select max(voucher_date) from {{ ref('stg_lexware__vouchers') }})
