-- Revenue in the model must equal what Lexware invoiced (valid invoices minus credit notes), to the cent
select * from {{ ref('mart_data_quality') }}
where check_name = 'Revenue difference Lexware vs model (EUR)' and value > 0.01
