-- SAP material master joined with texts (DE/EN) and the carton size from MARM
with mara as (select * from {{ source('raw', 'sap_mara') }}),
makt as (
    select matnr,
           max(case when spras = 'D' then maktx end) as name_de,
           max(case when spras = 'E' then maktx end) as name_en
    from {{ source('raw', 'sap_makt') }} group by matnr
),
marm as (select matnr, cast(umrez as integer) / cast(umren as integer) as pieces_per_carton from {{ source('raw', 'sap_marm') }} where meinh = 'KAR')
select
    mara.matnr                                                   as material_id,
    nullif(trim(mara.ean11), '')                                 as ean,
    case mara.matkl when 'OLIVE_OIL' then 'Olive oil'
                    else upper(substr(mara.matkl, 1, 1)) || lower(substr(mara.matkl, 2)) end as category,
    case mara.mfrnr when 'MEDINA SELECT' then 'Medina Select'
                    else upper(substr(mara.mfrnr, 1, 1)) || lower(substr(mara.mfrnr, 2)) end as brand,
    {{ sap_number('mara.brgew') }}                               as carton_gross_kg,
    makt.name_de,
    makt.name_en,
    marm.pieces_per_carton
from mara
left join makt using (matnr)
left join marm using (matnr)
