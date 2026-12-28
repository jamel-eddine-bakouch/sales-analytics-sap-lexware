select
    article_id,
    article_number,
    regexp_extract(article_number, '^(.*)-(K|KRT)$', 1) as product_code,
    title,
    lower(trim(title))                   as title_key,
    nullif(trim(gtin), '')               as gtin
from {{ source('raw', 'lexware_articles') }}
