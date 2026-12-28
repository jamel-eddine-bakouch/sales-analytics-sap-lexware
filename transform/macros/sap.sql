{# SAP SE16N exports write numbers as "1.234,50" and negatives with a trailing minus: "12,50-" #}
{% macro sap_number(col) -%}
  (case when trim({{ col }}) like '%-' then -1 else 1 end)
  * try_cast(replace(replace(rtrim(trim({{ col }}), '-'), '.', ''), ',', '.') as decimal(18, 3))
{%- endmacro %}

{# SAP dates in exports: dd.mm.yyyy #}
{% macro sap_date(col) -%}
  try_strptime(nullif(trim({{ col }}), ''), '%d.%m.%Y')::date
{%- endmacro %}

{# a matching key for company names: lower case, no accents, ß -> ss, no legal form, letters and digits only #}
{% macro name_key(col) -%}
  regexp_replace(
    regexp_replace(lower(strip_accents(replace(replace({{ col }}, 'ß', 'ss'), 'ẞ', 'ss'))),
                   '\b(gmbh|ug|haftungsbeschrankt|e\.?\s?k\.?|ohg|kg|ag)\b', '', 'g'),
    '[^a-z0-9]', '', 'g')
{%- endmacro %}

{# a matching key for city spellings #}
{% macro city_key(col) -%}
  regexp_replace(lower(strip_accents(trim({{ col }}))), '[^a-z]', '', 'g')
{%- endmacro %}

{# write each layer to its own schema name (staging, intermediate, marts) instead of main_staging #}
{% macro generate_schema_name(custom_schema_name, node) -%}
  {{ custom_schema_name if custom_schema_name else target.schema }}
{%- endmacro %}
