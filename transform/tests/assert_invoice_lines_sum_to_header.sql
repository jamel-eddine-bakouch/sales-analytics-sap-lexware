-- Line amounts of every Lexware voucher add up to its header net total
select v.voucher_id, v.total_net, sum(l.line_net_amount) as lines_total
from {{ ref('stg_lexware__vouchers') }} v join {{ ref('stg_lexware__voucher_lines') }} l using (voucher_id)
group by 1, 2 having abs(v.total_net - sum(l.line_net_amount)) > 0.05
