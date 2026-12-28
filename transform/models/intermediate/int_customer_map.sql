-- Lexware contact -> SAP customer. 1st: VAT ID. 2nd: normalised company name + postal code.
-- The online shop is a Lexware-only collective account.
with c as (select * from {{ ref('stg_lexware__contacts') }}),
s as (select * from {{ ref('stg_sap__customers') }} where not is_test_customer),
by_vat as (select c.contact_id, s.sap_customer_id, 'vat_id' as match_method from c join s on c.vat_id = s.vat_id),
by_name as (
    select c.contact_id, s.sap_customer_id, 'name_and_zip' as match_method
    from c join s on c.name_key = s.name_key and c.postal_code = s.postal_code
    where c.contact_id not in (select contact_id from by_vat)
)
select c.contact_id, c.lexware_customer_number, c.company_name,
       case when c.is_online_shop then 'ONLINE' else coalesce(v.sap_customer_id, n.sap_customer_id) end as customer_key,
       case when c.is_online_shop then 'online_shop' else coalesce(v.match_method, n.match_method, 'unmatched') end as match_method
from c
left join by_vat v using (contact_id)
left join by_name n using (contact_id)
