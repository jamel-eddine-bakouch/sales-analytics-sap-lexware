select
    matnr                                as material_id,
    cast(lfgja as integer)               as fiscal_year,
    {{ sap_number('stprs') }} / cast(peinh as integer) as standard_cost_per_carton
from {{ source('raw', 'sap_mbew') }}
