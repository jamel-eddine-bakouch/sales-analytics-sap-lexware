select
    contact_id,
    customer_number                      as lexware_customer_number,
    company_name,
    {{ name_key('company_name') }}       as name_key,
    nullif(trim(vat_id), '')             as vat_id,
    nullif(trim(zip), '')                as postal_code,
    nullif(trim(city), '')               as city_raw,
    company_name like 'Online-Shop%'     as is_online_shop
from {{ source('raw', 'lexware_contacts') }}
