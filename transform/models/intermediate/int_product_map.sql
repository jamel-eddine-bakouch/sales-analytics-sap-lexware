-- Lexware article -> SAP material. 1st: GTIN = EAN. 2nd: article title = English SAP text.
with a as (select * from {{ ref('stg_lexware__articles') }}),
m as (select * from {{ ref('stg_sap__materials') }}),
by_gtin as (select a.article_id, m.material_id, 'gtin' as match_method from a join m on a.gtin = m.ean),
by_title as (
    select a.article_id, m.material_id, 'title' as match_method
    from a join m on a.title_key = lower(trim(m.name_en))
    where a.article_id not in (select article_id from by_gtin)
)
select a.article_id, a.article_number, a.product_code, coalesce(g.material_id, t.material_id) as material_id,
       coalesce(g.match_method, t.match_method, 'unmatched') as match_method
from a
left join by_gtin g using (article_id)
left join by_title t using (article_id)
