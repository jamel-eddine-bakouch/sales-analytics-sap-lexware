-- Every B2B customer has map coordinates (an unknown city spelling would drop it from the map and the regions page)
select customer_key, city from {{ ref('dim_customer') }}
where customer_key <> 'ONLINE' and (lat is null or lon is null)
