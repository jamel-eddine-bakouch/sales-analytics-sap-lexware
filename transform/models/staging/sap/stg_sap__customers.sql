-- SAP customer master: typed, test customer flagged, segment from the account group, city spelling unified
with src as (select * from {{ source('raw', 'sap_kna1') }})
select
    src.kunnr                                   as sap_customer_id,
    trim(src.name1)                             as customer_name_sap,
    {{ name_key('src.name1') }}                 as name_key,
    trim(src.stras)                             as street,
    trim(src.pstlz)                             as postal_code,
    trim(src.ort01)                             as city_raw,
    coalesce(c.city, trim(src.ort01))           as city,
    c.city is not null                          as city_recognised,
    c.city <> trim(src.ort01)                   as city_was_fixed,
    nullif(trim(src.stceg), '')                 as vat_id,
    src.ktokd                                   as account_group,
    s.segment,
    {{ sap_date('src.erdat') }}                 as created_on,
    upper(src.name1) like '%TEST%'              as is_test_customer
from src
left join {{ ref('city_aliases') }} c on c.city_key = {{ city_key('src.ort01') }}
left join {{ ref('customer_segments') }} s on s.account_group = src.ktokd
