select
    vbeln                                as sap_order_id,
    auart                                as order_type,
    auart = 'RE'                         as is_return,
    {{ sap_date('erdat') }}              as order_date,
    {{ sap_date('vdatu') }}              as requested_delivery_date,
    kunnr                                as sap_customer_id,
    {{ sap_number('netwr') }}            as order_net_value,
    waerk                                as currency
from {{ source('raw', 'sap_vbak') }}
