with m as (select * from {{ ref('stg_sap__materials') }}),
codes as (select material_id, min(product_code) as product_code from {{ ref('int_product_map') }} group by material_id)
select
    m.material_id                    as product_key,
    codes.product_code,
    m.name_en                        as product_name,
    m.name_de                        as product_name_de,
    m.brand,
    m.category,
    m.ean,
    m.pieces_per_carton,
    m.carton_gross_kg,
    p.photo_file,
    p.photo_file is not null         as has_photo
from m
left join codes using (material_id)
left join {{ ref('product_photos') }} p using (product_code)
