-- Invoices never carry negative revenue or quantity, credit notes never positive
select sales_line_id, document_type, net_revenue, quantity_cartons
from {{ ref('fct_sales') }}
where (document_type = 'invoice'    and (net_revenue < 0 or quantity_cartons <= 0))
   or (document_type = 'creditnote' and (net_revenue > 0 or quantity_cartons >= 0))
